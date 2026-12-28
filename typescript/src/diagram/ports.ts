import type { Shape } from '../shapes/shape.ts'
import { getBottom, getCentre, getRight, type Rect } from './boxes.ts'
import type { Connection, ConnectionEnd } from './edge-lines.ts'
import { type Direction, isHorizontal } from './model.ts'

export type Side = 'top' | 'right' | 'bottom' | 'left'

const OPPOSITE_SIDES: Record<Side, Side> = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' }

export function getOppositeSide(side: Side) {
  return OPPOSITE_SIDES[side]
}

export function isTopOrBottom(side: Side) {
  return side === 'top' || side === 'bottom'
}

/** The space between a shape and the end of a line. */
export const PORT_GAP = 6

/** On which side of the shape, and where along it, both ends of every edge are. */
export function choosePorts(connections: Connection[], direction: Direction) {
  for (const { from, to } of connections) {
    from.side = getFacingSide(from.shape, to.shape, direction)
    to.side = getOppositeSide(from.side)
  }
  const ends = connections.flatMap(({ from, to }) => [from, to])
  for (const shared of groupBySide(ends)) useOtherDiamondCorners(shared)
  for (const shared of groupBySide(ends)) spreadPorts(shared)
  for (const connection of connections) alignPorts(connection, ends)
}

/** When the shapes are apart both ways, the direction of the arrows decides. */
function getFacingSide(from: Rect, to: Rect, direction: Direction): Side {
  const isBelow = to.y >= getBottom(from)
  const isAbove = getBottom(to) <= from.y
  const isRight = to.x >= getRight(from)
  const isLeft = getRight(to) <= from.x
  const prefersSideways = isHorizontal(direction) && (isRight || isLeft)
  if ((isBelow || isAbove) && !prefersSideways) return isBelow ? 'bottom' : 'top'
  if (isRight || isLeft) return isRight ? 'right' : 'left'
  return getCentre(to).x >= getCentre(from).x ? 'right' : 'left'
}

function groupBySide(ends: ConnectionEnd[]) {
  return Map.groupBy(ends, ({ shape, side }) => `${shape.id} ${side}`).values()
}

function getCentreAlong(shape: Shape, side: Side) {
  const { x, y } = getCentre(shape)
  return isTopOrBottom(side) ? x : y
}

/** When several lines leave the same corner of a diamond, those that go far to one side use the corner there. */
function useOtherDiamondCorners(shared: ConnectionEnd[]) {
  const { shape, side } = shared[0]!
  if (shared.length < 2 || shape.kind !== 'diamond') return
  const centre = getCentreAlong(shape, side)
  const reach = (isTopOrBottom(side) ? shape.width : shape.height) / 4
  const [before, after] = isTopOrBottom(side) ? (['left', 'right'] as const) : (['top', 'bottom'] as const)
  for (const end of shared) {
    const distance = getCentreAlong(end.otherShape, side) - centre
    if (distance < -reach) end.side = before
    else if (distance > reach) end.side = after
  }
}

/** Around the middle of the side, in the order of the shapes they lead to. */
function spreadPorts(shared: ConnectionEnd[]) {
  const { shape, side } = shared[0]!
  const ordered = shared.toSorted((a, b) => getCentreAlong(a.otherShape, side) - getCentreAlong(b.otherShape, side))
  const length = isTopOrBottom(side) ? shape.width : shape.height
  const middle = Math.round(getCentreAlong(shape, side))
  const spacing = Math.min(getMaxPortSpacing(shape.kind), length / (ordered.length + 1))
  for (const [index, end] of ordered.entries()) {
    const fromMiddle = index - (ordered.length - 1) / 2
    setPort(end, middle + Math.round(fromMiddle * spacing))
  }
}

const FLAT_SIDE_SPACING = 24

/** 0 for shapes that are only touched in the middle of a side. */
function getMaxPortSpacing(kind: Shape['kind']) {
  if (kind === 'ellipse' || kind === 'diamond') return 20
  return ['start', 'end', 'flow-end'].includes(kind) ? 0 : FLAT_SIDE_SPACING
}

/** Slightly outside the outline. */
function setPort(end: ConnectionEnd, along: number) {
  const { shape, side } = end
  const inset = getInset(shape, side, along)
  switch (side) {
    case 'top':
      end.port = { x: along, y: shape.y + inset - PORT_GAP }
      break
    case 'bottom':
      end.port = { x: along, y: getBottom(shape) - inset + PORT_GAP }
      break
    case 'left':
      end.port = { x: shape.x + inset - PORT_GAP, y: along }
      break
    case 'right':
      end.port = { x: getRight(shape) - inset + PORT_GAP, y: along }
      break
  }
}

/** From the box to the outline of an ellipse or a diamond, at this place along the side. */
function getInset(shape: Shape, side: Side, along: number) {
  const [length, depth] = isTopOrBottom(side) ? [shape.width, shape.height] : [shape.height, shape.width]
  const fromCentre = Math.min(0.9, Math.abs(along - getCentreAlong(shape, side)) / (length / 2))
  if (shape.kind === 'ellipse') return Math.round((depth / 2) * (1 - Math.sqrt(1 - fromCentre * fromCentre)))
  return shape.kind === 'diamond' ? Math.round((depth / 2) * fromCentre) : 0
}

function getPositionAlong({ side, port }: ConnectionEnd) {
  return isTopOrBottom(side) ? port.x : port.y
}

const MAX_ALIGNING_MOVE = 40

/** Makes an edge straight when its ends face each other and are almost in line. */
function alignPorts({ from, to }: Connection, ends: ConnectionEnd[]) {
  const fromAlong = getPositionAlong(from)
  const toAlong = getPositionAlong(to)
  const areFacing = from.side === getOppositeSide(to.side)
  if (!areFacing || fromAlong === toAlong || Math.abs(fromAlong - toAlong) > MAX_ALIGNING_MOVE) return
  if (canMove(to, fromAlong, ends)) setPort(to, fromAlong)
  else if (canMove(from, toAlong, ends)) setPort(from, toAlong)
}

const MIN_DISTANCE_TO_CORNER = 8
const MIN_DISTANCE_BETWEEN_ENDS = 16

/** False when the end would leave its side, or pass or touch another end there. */
function canMove(end: ConnectionEnd, target: number, ends: ConnectionEnd[]) {
  const { shape, side } = end
  if (getMaxPortSpacing(shape.kind) !== FLAT_SIDE_SPACING) return false
  const [first, last] = isTopOrBottom(side) ? [shape.x, getRight(shape)] : [shape.y, getBottom(shape)]
  if (target < first + MIN_DISTANCE_TO_CORNER || target > last - MIN_DISTANCE_TO_CORNER) return false

  const current = getPositionAlong(end)
  const neighbours = ends.filter((other) => other !== end && other.shape === shape && other.side === side)
  return neighbours.every((neighbour) => {
    const along = getPositionAlong(neighbour)
    const isPassed = (along - current) * (along - target) < 0
    return !isPassed && Math.abs(along - target) >= MIN_DISTANCE_BETWEEN_ENDS
  })
}
