import type { DrawingElement } from '../shapes/drawing.ts'
import { NO_COLOUR, type Shape, type SimpleShape } from '../shapes/shape.ts'
import { getBoxAround, type Rect, roundBox } from './boxes.ts'
import { createEdgeLines } from './edge-lines.ts'
import { createShapeLook, ElementIds } from './element-looks.ts'
import { getGroupMargin, getGroupTitleWidth, layOutGroups, type NodePlaces } from './layout-groups.ts'
import { layOutLanes } from './layout-lanes.ts'
import { getEnclosingGroups, type GraphModel, type Group, type Member } from './model.ts'
import { createNodeBox, type NodeBox } from './node-shapes.ts'

export function layOutGraph(model: GraphModel): DrawingElement[] {
  const ids = new ElementIds()
  const nodeBoxes = new Map(model.nodes.map((node) => [node, createNodeBox(node, model)]))
  const lanes = model.lanes.length > 0 ? layOutLanes(model, nodeBoxes, ids.create('pool')) : undefined
  const places = lanes?.places ?? layOutGroups(model, nodeBoxes)

  const shapes = new Map<Member, Shape>()
  const frames = getGroupFrames(model, places)
  for (const [group, frame] of frames) {
    shapes.set(group, createGroupShape(group, frame, ids.create(`g:${group.name}`), model.isHandDrawn))
  }
  const groupShapes = [...shapes.values()]
  const nodeShapes = model.nodes.map((node) => {
    const shape = placeNode(nodeBoxes.get(node)!, places.get(node)!, ids.create(`n:${node.name}`))
    shapes.set(node, shape)
    return shape
  })
  const lines = createEdgeLines(model, shapes, ids)
  return [...(lanes ? [lanes.shape] : []), ...groupShapes, ...lines, ...nodeShapes]
}

function placeNode({ shape }: NodeBox, place: Rect, id: string): Shape {
  return { ...shape, id, x: Math.round(place.x + (place.width - shape.width) / 2), y: Math.round(place.y) }
}

/** In drawing order, the outermost first. */
function getGroupFrames(model: GraphModel, places: NodePlaces) {
  const getDepth = (group: Group) => getEnclosingGroups(group).length
  const groups = model.groups.toSorted((a, b) => getDepth(a) - getDepth(b))
  // A frame also surrounds the frames of its inner groups, so the innermost come first.
  const frames = new Map<Group, Rect>()
  for (const group of groups.toReversed()) {
    const nodes = model.nodes.filter((node) => node.group === group).map((node) => places.get(node)!)
    const innerFrames = model.groups.filter((inner) => inner.group === group).map((inner) => frames.get(inner)!)
    frames.set(group, getGroupFrame(group, [...nodes, ...innerFrames]))
  }
  return groups.map((group) => [group, frames.get(group)!] as const)
}

function getGroupFrame(group: Group, inside: Rect[]): Rect {
  const margin = getGroupMargin(group)
  const titleWidth = getGroupTitleWidth(group)
  const content = getBoxAround(inside)
  if (!content) return { x: 0, y: 0, width: Math.max(160, titleWidth), height: margin.top + 40 }
  return {
    x: content.x - margin.side,
    y: content.y - margin.top,
    width: Math.max(content.width + 2 * margin.side, titleWidth),
    height: content.height + margin.top + margin.bottom,
  }
}

/** About 12%, in hex digits. */
const FILL_OPACITY = '1f'

function createGroupShape({ name, style }: Group, frame: Rect, id: string, isHandDrawn: boolean): SimpleShape {
  const look = createShapeLook(style, isHandDrawn)
  const fill = look.fill === NO_COLOUR ? NO_COLOUR : look.stroke + FILL_OPACITY
  const shape = { ...look, ...roundBox(frame), id, label: name, fill }
  if (style.shape === 'boundary') return { ...shape, kind: 'boundary', labelPlace: 'top-centred' }
  if (style.shape === 'package') return { ...shape, kind: 'package', labelPlace: 'top-left' }
  return { ...shape, kind: 'group', labelPlace: 'top-left', strokeStyle: style.stroke ?? 'dashed' }
}
