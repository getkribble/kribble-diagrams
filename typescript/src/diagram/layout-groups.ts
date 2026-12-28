import { LINE_HEIGHT } from '../shapes/svg.ts'
import { measureLines } from '../shapes/text-width.ts'
import { clamp, getBottom, getBoxAround, getRight, moveBox, type Point, type Rect } from './boxes.ts'
import { type LayerEdge, type LayerItem, type LayerOptions, layOutLayers, MIDDLE_OF_SIDE } from './layers.ts'
import {
  connectsSameMembers,
  type Edge,
  getEnclosingGroups,
  type GraphModel,
  type GraphNode,
  type Group,
  isHorizontal,
  type Member,
} from './model.ts'
import type { NodeBox } from './node-shapes.ts'
import { measureLabel, NAME_FONT_SIZE } from './text-size.ts'

export type NodePlaces = Map<GraphNode, Rect>

/** How often groups are laid out again, once the places around them are known. */
const REFINEMENTS = 3

export function layOutGroups(model: GraphModel, nodeBoxes: Map<GraphNode, NodeBox>) {
  const layouter = new GroupLayouter(model, nodeBoxes)
  let { places } = layouter.layOut(undefined, new Map())
  if (model.groups.length === 0) return places
  for (let i = 0; i < REFINEMENTS; i++) places = layouter.layOut(undefined, layouter.findCrossings(places)).places
  return places
}

export function getGroupMargin({ style }: Group) {
  const titleHeight = NAME_FONT_SIZE * LINE_HEIGHT
  const tabHeight = titleHeight + 8
  const top = style.shape === 'package' ? tabHeight + titleHeight + 16 : titleHeight + 24
  return { top: Math.ceil(top), side: 20, bottom: 20 }
}

export function getGroupTitleWidth({ name }: Group) {
  return measureLines([name], NAME_FONT_SIZE, true) + 40
}

export function createLayerEdge(edge: Edge, from: LayerItem, to: LayerItem, model: GraphModel): LayerEdge {
  const { direction } = model
  const room = getLabelRoom(edge, model)
  return {
    from,
    to,
    fromAt: MIDDLE_OF_SIDE,
    toAt: MIDDLE_OF_SIDE,
    labelAcross: isHorizontal(direction) ? room.height : room.width,
    labelAlong: isHorizontal(direction) ? room.width : room.height,
    hasEndLabels: edge.startLabel !== '' || edge.endLabel !== '',
  }
}

/**
 * Labels of the two outer edges between the same members are outside the lines. Each label between them needs its own
 * place along the lines, and the first of several takes the middle, so these need one place more.
 */
function getLabelRoom(edge: Edge, { edges, direction }: GraphModel) {
  const sizes = edges
    .filter((other) => other.label && connectsSameMembers(other, edge))
    .map(({ label }) => measureLabel(label))
  if (sizes.length === 0) return { width: 0, height: 0 }

  const width = Math.max(...sizes.map((size) => size.width)) + 12
  const height = Math.ceil(Math.max(...sizes.map((size) => size.height))) + 6
  const outerCount = Math.min(2, sizes.length)
  const innerCount = sizes.length - outerCount
  const innerPlaces = innerCount > 1 ? innerCount + 1 : 1
  return isHorizontal(direction)
    ? { width: width * innerPlaces, height: height * outerCount }
    : { width: width * outerCount, height: height * (1 + innerCount) }
}

/** In layout order. A parent class comes before its children, although the arrow points to it. */
function getLayoutEnds({ from, to, operator }: Edge) {
  return operator.pointsBack ? { first: to, second: from } : { first: from, second: to }
}

function doesOrderLayout({ operator }: Edge) {
  return operator.label === ''
}

/** Places are measured from the top left corner of the group. */
interface GroupLayout {
  width: number
  height: number
  /** Includes the nodes of inner groups. */
  places: NodePlaces
}

/** A node or group directly in the group that is being laid out. */
interface Child {
  member: Member
  width: number
  height: number
  /** Undefined for a node. */
  inside?: GroupLayout
  item: LayerItem
}

/** For each edge that crosses the frame of a group, where along its side the other end is, from 0 to 1. */
type Crossings = Map<Group, Map<Edge, number>>

class GroupLayouter {
  private readonly isHorizontal: boolean

  constructor(
    private readonly model: GraphModel,
    private readonly nodeBoxes: Map<GraphNode, NodeBox>,
  ) {
    this.isHorizontal = isHorizontal(model.direction)
  }

  /** Without a group, lays out the whole diagram. Inner groups come first and are then placed as boxes. */
  layOut(group: Group | undefined, crossings: Crossings): GroupLayout {
    const children = this.getChildren(group, crossings)
    if (children.length === 0) return { width: 0, height: 0, places: new Map() }

    const items = children.map(({ item }) => item)
    const { edges, pairs } = this.getEdgesInside(group, children)
    const gaps = this.isHorizontal ? { gapAcross: 40, gapAlong: 72 } : { gapAcross: 48, gapAlong: 64 }
    const options: LayerOptions = { ...gaps, pairs }
    if (group) {
      // Two items without a size stand for everything outside, before and after this group.
      const firstItem = { across: 0, along: 0 }
      const lastItem = { across: 0, along: 0 }
      items.push(firstItem, lastItem)
      edges.push(...this.getEdgesToOutside(group, children, crossings.get(group), firstItem, lastItem))
      Object.assign(options, { firstItem, lastItem })
    }

    const { corners } = layOutLayers(items, edges, options)
    const boxes = children.map(({ item, width, height }) => {
      const { across, along } = corners.get(item)!
      return this.isHorizontal ? { x: along, y: across, width, height } : { x: across, y: along, width, height }
    })
    return this.assemble(children, boxes)
  }

  private getChildren(group: Group | undefined, crossings: Crossings) {
    const nodes = this.model.nodes.filter((node) => node.group === group)
    const groups = this.model.groups.filter((inner) => inner.group === group)
    const children = [
      ...nodes.map((node) => {
        const { shape, layoutWidth } = this.nodeBoxes.get(node)!
        return this.createChild(node, layoutWidth, shape.height)
      }),
      ...groups.map((inner) => {
        const inside = this.layOut(inner, crossings)
        const margin = getGroupMargin(inner)
        const width = Math.max(inside.width + 2 * margin.side, getGroupTitleWidth(inner))
        return this.createChild(inner, width, inside.height + margin.top + margin.bottom, inside)
      }),
    ]
    return children.sort((a, b) => a.member.firstLine - b.member.firstLine)
  }

  private createChild(member: Member, width: number, height: number, inside?: GroupLayout): Child {
    const item = this.isHorizontal ? { across: height, along: width } : { across: width, along: height }
    return { member, width, height, inside, item }
  }

  /** Turns the layout around for the directions up and left. */
  private assemble(children: Child[], boxes: Rect[]): GroupLayout {
    const { direction } = this.model
    const { x, y, width, height } = getBoxAround(boxes)!
    const places: NodePlaces = new Map()
    for (const [index, child] of children.entries()) {
      const place = moveBox(boxes[index]!, -x, -y)
      if (direction === 'up') place.y = height - getBottom(place)
      if (direction === 'left') place.x = width - getRight(place)
      if (child.member.type === 'node') {
        places.set(child.member, place)
        continue
      }
      const offset = getInsideOffset(child)
      for (const [node, inside] of child.inside!.places) {
        places.set(node, moveBox(inside, place.x + offset.x, place.y + offset.y))
      }
    }
    return { width, height, places }
  }

  // ---- edges ----

  /** Edges whose operator doesn't order the layout are returned apart, as pairs to put next to each other. */
  private getEdgesInside(group: Group | undefined, children: Child[]) {
    const edges: LayerEdge[] = []
    const pairs: [LayerItem, LayerItem][] = []
    for (const edge of this.model.edges) {
      const { first, second } = getLayoutEnds(edge)
      const from = findChild(children, first, group)
      const to = findChild(children, second, group)
      if (!from || !to || from === to) continue
      if (doesOrderLayout(edge)) {
        const layerEdge = createLayerEdge(edge, from.item, to.item, this.model)
        edges.push({ ...layerEdge, fromAt: this.getAttachment(first, from), toAt: this.getAttachment(second, to) })
      } else {
        pairs.push([from.item, to.item])
      }
    }
    return { edges, pairs }
  }

  private getEdgesToOutside(
    group: Group,
    children: Child[],
    crossings: Map<Edge, number> | undefined,
    firstItem: LayerItem,
    lastItem: LayerItem,
  ) {
    const noLabels = { labelAcross: 0, labelAlong: 0, hasEndLabels: false }
    const edges: LayerEdge[] = []
    for (const edge of this.model.edges.filter(doesOrderLayout)) {
      const { first, second } = getLayoutEnds(edge)
      const from = findChild(children, first, group)
      const to = findChild(children, second, group)
      const outsideAt = crossings?.get(edge) ?? MIDDLE_OF_SIDE
      if (from && !to) {
        const fromAt = this.getAttachment(first, from)
        edges.push({ from: from.item, fromAt, to: lastItem, toAt: outsideAt, ...noLabels })
      } else if (to && !from) {
        const toAt = this.getAttachment(second, to)
        edges.push({ from: firstItem, fromAt: outsideAt, to: to.item, toAt, ...noLabels })
      }
    }
    return edges
  }

  /** From 0 to 1 along the side of the child. The end can be nested deep in it. */
  private getAttachment(end: Member, child: Child) {
    if (end === child.member) return MIDDLE_OF_SIDE
    const extent = this.getExtent(end, child.inside!.places)
    if (!extent) return MIDDLE_OF_SIDE
    const offset = getInsideOffset(child)
    const middle = (extent.from + extent.to) / 2
    return clamp(this.isHorizontal ? (offset.y + middle) / child.height : (offset.x + middle) / child.width, 0, 1)
  }

  /** Across the direction of the arrows. Undefined when the member has no place. */
  private getExtent(member: Member, places: NodePlaces) {
    const box = getBoxAround([...places].filter(([node]) => isWithin(node, member)).map(([, place]) => place))
    if (!box) return undefined
    return this.isHorizontal ? { from: box.y, to: getBottom(box) } : { from: box.x, to: getRight(box) }
  }

  findCrossings(places: NodePlaces) {
    const crossings: Crossings = new Map()
    for (const group of this.model.groups) {
      const side = this.getExtent(group, places)
      if (!side || side.to <= side.from) continue
      const ofGroup = new Map<Edge, number>()
      crossings.set(group, ofGroup)
      for (const edge of this.model.edges) {
        const isFromInside = isWithin(edge.from, group)
        if (isFromInside === isWithin(edge.to, group)) continue
        const outside = this.getExtent(isFromInside ? edge.to : edge.from, places)
        if (!outside) continue
        const middle = (outside.from + outside.to) / 2
        ofGroup.set(edge, clamp((middle - side.from) / (side.to - side.from), 0, 1))
      }
    }
    return crossings
  }
}

/** True for `outer` itself and for members at any depth in it. */
function isWithin(member: Member, outer: Member) {
  return member === outer || (outer.type === 'group' && getEnclosingGroups(member).includes(outer))
}

/** The child that is or contains the member. Undefined when it isn't in the group. */
function findChild(children: Child[], member: Member, group: Group | undefined) {
  let outermost = member
  while (outermost.group && outermost.group !== group) outermost = outermost.group
  return children.find((child) => child.member === outermost)
}

/** From the corner of the group's frame. */
function getInsideOffset({ member, width, inside }: Child): Point {
  const margin = getGroupMargin(member as Group)
  return { x: margin.side + Math.round((width - 2 * margin.side - inside!.width) / 2), y: margin.top }
}
