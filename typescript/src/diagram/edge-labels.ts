import type { Point } from '../shapes/path.ts'
import type { Shape } from '../shapes/shape.ts'
import { LINE_HEIGHT } from '../shapes/svg.ts'
import { doOverlap, getBottom, getCentre, getRight, getSharedArea, type Rect, widenBox } from './boxes.ts'
import type { Connection, Obstacle } from './edge-lines.ts'
import { connectsSameMembers } from './model.ts'
import { getSegments } from './router.ts'
import { LABEL_FONT_SIZE, measureLabel } from './text-size.ts'

export interface LabelSurroundings {
  connections: Connection[]
  obstacles: Obstacle[]
  placedLabels: Rect[]
}

interface Size {
  width: number
  height: number
}

/** Returns the middle of the label. */
export function placeLabel(connection: Connection, surroundings: LabelSurroundings) {
  const size = measureWithMargin(connection.edge.label)
  const centre = findRoom(connection, size, surroundings)
  surroundings.placedLabels.push(getBoxAt(centre, size))
  return centre
}

/** For the line from a shape to itself, which has its label on the right. */
export function placeLoopLabel(label: string, shape: Shape, loopReach: number, placedLabels: Rect[]) {
  const centre = {
    x: getRight(shape) + loopReach + 6 + Math.ceil(measureLabel(label).width / 2),
    y: Math.round(getCentre(shape).y),
  }
  placedLabels.push(getBoxAt(centre, measureWithMargin(label)))
  return centre
}

function measureWithMargin(label: string): Size {
  const lineCount = label.split('\n').length
  return { width: measureLabel(label).width + 8, height: lineCount * LABEL_FONT_SIZE * LINE_HEIGHT + 4 }
}

function getBoxAt(centre: Point, { width, height }: Size): Rect {
  return { x: centre.x - width / 2, y: centre.y - height / 2, width, height }
}

/** From 0 to 1, the best first. */
const PLACES_ALONG = [0.5, 0.33, 0.67, 0.2, 0.8]

/**
 * Prefers a place that covers nothing, then one that covers only lines, then the one that covers the least. Labels are
 * on their line if possible, but beside it when several labelled edges connect the same two shapes.
 */
function findRoom(connection: Connection, size: Size, surroundings: LabelSurroundings) {
  const important = getShapesAndLabels(connection, surroundings)
  const everything = [...getOtherRoutes(connection, surroundings), ...getFrameLines(surroundings), ...important]
  const { onLine, besideLine } = getPlaces(connection.route, size)
  const places = [...onLine, ...besideLine]
  const isOneOfSeveral = hasLabelledSibling(connection, surroundings)
  const isClear = (centre: Point, boxes: Rect[]) => !boxes.some((box) => doOverlap(getBoxAt(centre, size), box))
  const getCovered = (centre: Point) => sum(important.map((box) => getSharedArea(getBoxAt(centre, size), box)))

  return (
    (isOneOfSeveral ? [...besideLine, ...onLine] : places).find((centre) => isClear(centre, everything)) ??
    places.find((centre) => isClear(centre, important)) ??
    places.toSorted((a, b) => getCovered(a) - getCovered(b))[0]!
  )
}

/** Leaves room for a page font that is wider than the measured one. */
const SPACE_BESIDE_LINE = 7

function getPlaces(route: Point[], size: Size) {
  const segments = route.slice(1).map((to, index) => ({ from: route[index]!, to }))
  segments.sort((a, b) => getLength(b) - getLength(a))

  const onLine: Point[] = []
  const besideLine: Point[] = []
  for (const segment of segments) {
    const isLevel = segment.from.y === segment.to.y
    const dx = isLevel ? 0 : Math.round(size.width / 2 + SPACE_BESIDE_LINE)
    const dy = isLevel ? Math.round(size.height / 2 + SPACE_BESIDE_LINE) : 0
    for (const part of PLACES_ALONG) {
      const { x, y } = getPointOn(segment, part)
      onLine.push({ x, y })
      besideLine.push({ x: x - dx, y: y - dy }, { x: x + dx, y: y + dy })
    }
  }
  return { onLine, besideLine }
}

/** A sibling connects the same two shapes, in either direction. */
function hasLabelledSibling(connection: Connection, { connections }: LabelSurroundings) {
  return connections.some((other) => {
    return other !== connection && other.edge.label !== '' && connectsSameMembers(other.edge, connection.edge)
  })
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0)
}

interface DirectedSegment {
  from: Point
  to: Point
}

function getLength({ from, to }: DirectedSegment) {
  return Math.abs(to.x - from.x) + Math.abs(to.y - from.y)
}

/** `part` is from 0 to 1. */
function getPointOn({ from, to }: DirectedSegment, part: number): Point {
  return { x: Math.round(from.x + (to.x - from.x) * part), y: Math.round(from.y + (to.y - from.y) * part) }
}

const NODE_MARGIN = 14
const ROUTE_MARGIN = 2

/** Nodes have a margin, so that labels don't cover arrowheads there. */
function getShapesAndLabels({ edge, route }: Connection, { obstacles, placedLabels }: LabelSurroundings) {
  const nodes = obstacles.filter(({ member }) => member.type === 'node')
  const boxes = [...nodes.map((node) => widenBox(node, NODE_MARGIN)), ...placedLabels]
  if (edge.operator.endHead !== 'none') boxes.push(getArrowheadBox(route.at(-1)!, route.at(-2)!))
  if (edge.operator.startHead !== 'none') boxes.push(getArrowheadBox(route[0]!, route[1]!))
  return boxes
}

/** `from` is the point before the tip. */
function getArrowheadBox(tip: Point, from: Point): Rect {
  const length = 20
  const width = 16
  if (tip.y === from.y) {
    return { x: from.x < tip.x ? tip.x - length : tip.x, y: tip.y - width / 2, width: length, height: width }
  }
  return { x: tip.x - width / 2, y: from.y < tip.y ? tip.y - length : tip.y, width, height: length }
}

function getFrameLines({ obstacles }: LabelSurroundings) {
  const frames = obstacles.filter(({ member }) => member.type === 'group')
  return frames.flatMap((frame): Rect[] => [
    { ...frame, width: 1 },
    { ...frame, height: 1 },
    { ...frame, x: getRight(frame), width: 1 },
    { ...frame, y: getBottom(frame), height: 1 },
  ])
}

function getOtherRoutes(connection: Connection, { connections }: LabelSurroundings) {
  const segments = connections.filter((other) => other !== connection).flatMap(({ route }) => getSegments(route))
  return segments.map(({ from, to }) => {
    return widenBox({ x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y }, ROUTE_MARGIN)
  })
}
