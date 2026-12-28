// Moves segments of routes that share a line apart, as far as the shapes around them allow. This is known as nudging in
// orthogonal routing.

import { isSamePoint, type Point } from '../shapes/path.ts'
import { clamp, doOverlap, getBottom, getRight, type Rect } from './boxes.ts'
import type { Connection, Obstacle } from './edge-lines.ts'
import { simplifyRoute } from './router.ts'

const ROUTE_GAP = 10
/** When there isn't room for more. */
const MIN_ROUTE_GAP = 5
/** Between a moved segment and a shape or frame. */
const SHAPE_CLEARANCE = 14
/** Larger where the route ends, to leave room for its arrowhead. */
const END_SHAPE_CLEARANCE = 26

export function separateRoutes(connections: Connection[], obstacles: Obstacle[]) {
  for (const connection of connections) connection.route = straightenRoute(connection.route, obstacles)
  // Moving some segments can bring others together.
  for (let round = 0; round < 2; round++) {
    for (const bundle of findBundles(connections)) spreadBundle(bundle, obstacles)
  }
  for (const connection of connections) connection.route = simplifyRoute(connection.route)
}

// ---- jogs ----

const MAX_JOG = 6
const MAX_JOGS_PER_ROUTE = 8

/** Moves the segment before or after a tiny step to the side in line with the next. */
function straightenRoute(route: Point[], obstacles: Obstacle[]) {
  let straighter = route
  for (let i = 0; i < MAX_JOGS_PER_ROUTE; i++) {
    const next = removeOneJog(straighter, obstacles)
    if (!next) break
    straighter = next
  }
  return straighter
}

/** Undefined when no jog can be removed. A segment is given by the index of its first point. */
function removeOneJog(route: Point[], obstacles: Obstacle[]) {
  for (let segment = 1; segment + 2 < route.length; segment++) {
    // The jog comes after this segment, or before it.
    for (const step of [1, -1]) {
      const line = getLineBeyondJog(route, segment, segment + step, segment + 2 * step)
      if (line === undefined) continue
      const moved = moveSegment(route, segment, isSegmentVertical(route, segment), line)
      if (isClearOfNodes(moved[segment]!, moved[segment + 1]!, obstacles)) return simplifyRoute(moved)
    }
  }
  return undefined
}

/** Undefined when the jog is too long or the segment beyond it isn't parallel to this one. */
function getLineBeyondJog(route: Point[], segment: number, jog: number, beyond: number) {
  const a = route[beyond]
  const b = route[beyond + 1]
  if (!a || !b) return undefined
  const jogStart = route[jog]!
  const jogEnd = route[jog + 1]!
  if (Math.abs(jogEnd.x - jogStart.x) + Math.abs(jogEnd.y - jogStart.y) > MAX_JOG) return undefined
  const isVertical = isSegmentVertical(route, segment)
  if (isSamePoint(a, b) || isSegmentVertical(route, beyond) !== isVertical) return undefined
  return isVertical ? a.x : a.y
}

function isSegmentVertical(route: Point[], segment: number) {
  return route[segment]!.x === route[segment + 1]!.x
}

function moveSegment(route: Point[], segment: number, isVertical: boolean, line: number) {
  return route.map((point, index) => {
    if (index !== segment && index !== segment + 1) return point
    return isVertical ? { x: line, y: point.y } : { x: point.x, y: line }
  })
}

function isClearOfNodes(a: Point, b: Point, obstacles: Obstacle[]) {
  const box: Rect = {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
  return !obstacles.some((obstacle) => obstacle.member.type === 'node' && doOverlap(obstacle, box))
}

// ---- bundles ----

/** A segment that can move to the side. `line` is its place across its direction. */
interface RouteSegment {
  connection: Connection
  /** The index of its first point in the route. */
  first: number
  isVertical: boolean
  line: number
  from: number
  to: number
  turns: Turn[]
}

/** Where a segment ends and the next one goes to the side. */
interface Turn {
  at: number
  /** Negative for left or up, positive for right or down, and 0 at the end of the route. */
  side: number
}

/** Segments that lie too close to each other. */
interface Bundle {
  segments: RouteSegment[]
  /** Segments at the ports, which stay in place, with the same direction. */
  fixed: RouteSegment[]
}

function createRouteSegment(connection: Connection, first: number): RouteSegment {
  const { route } = connection
  const a = route[first]!
  const b = route[first + 1]!
  const isVertical = a.x === b.x
  const getAlong = (point: Point) => (isVertical ? point.y : point.x)
  const getAcross = (point: Point) => (isVertical ? point.x : point.y)
  const line = getAcross(a)
  const createTurn = (point: Point, neighbour: Point | undefined): Turn => {
    return { at: getAlong(point), side: neighbour ? getAcross(neighbour) - line : 0 }
  }
  return {
    connection,
    first,
    isVertical,
    line,
    from: Math.min(getAlong(a), getAlong(b)),
    to: Math.max(getAlong(a), getAlong(b)),
    turns: [createTurn(a, route[first - 1]), createTurn(b, route[first + 2])],
  }
}

/** A bundle has all segments that are near each other, directly or by way of others. */
function findBundles(connections: Connection[]) {
  const movable: RouteSegment[] = []
  const fixed: RouteSegment[] = []
  for (const connection of connections) {
    const { route } = connection
    for (let first = 0; first + 1 < route.length; first++) {
      if (isSamePoint(route[first]!, route[first + 1]!)) continue
      const isAtPort = first === 0 || first + 2 === route.length
      const segments = isAtPort ? fixed : movable
      segments.push(createRouteSegment(connection, first))
    }
  }

  const waiting = new Set(movable)
  const bundles: Bundle[] = []
  for (const segment of movable) {
    if (!waiting.delete(segment)) continue
    const segments = new Set([segment])
    // Iterating a Set includes the items added on the way.
    for (const member of segments) {
      for (const other of waiting) {
        if (!areNear(member, other)) continue
        waiting.delete(other)
        segments.add(other)
      }
    }
    bundles.push({
      segments: movable.filter((other) => segments.has(other)),
      fixed: fixed.filter((other) => other.isVertical === segment.isVertical),
    })
  }
  return bundles
}

/** True for segments of different routes on almost the same line. */
function areNear(a: RouteSegment, b: RouteSegment) {
  return (
    a.isVertical === b.isVertical &&
    a.connection !== b.connection &&
    Math.abs(a.line - b.line) < ROUTE_GAP &&
    a.from < b.to + ROUTE_GAP &&
    b.from < a.to + ROUTE_GAP
  )
}

function spreadBundle(bundle: Bundle, obstacles: Obstacle[]) {
  const segments = orderSegments(bundle.segments)
  const ranges = segments.map((segment) => getFreeRange(segment, bundle.fixed, obstacles))
  const lines = segments.map(({ line }) => line)
  const middle = (Math.min(...lines) + Math.max(...lines)) / 2
  for (const gap of segments.length === 1 ? [0] : [ROUTE_GAP, MIN_ROUTE_GAP]) {
    // Where the first segment leaves room for all of them.
    const lowest = Math.max(...ranges.map(({ from }, index) => from - index * gap))
    const highest = Math.min(...ranges.map(({ to }, index) => to - index * gap))
    if (lowest > highest) continue
    const start = clamp(middle - ((segments.length - 1) * gap) / 2, lowest, highest)
    for (const [index, { connection, first, isVertical }] of segments.entries()) {
      connection.route = moveSegment(connection.route, first, isVertical, Math.round(start + index * gap))
    }
    return
  }
}

/** Sorts by line, then swaps neighbours where that makes fewer routes cross. */
function orderSegments(segments: RouteSegment[]) {
  const ordered = segments.toSorted((a, b) => a.line - b.line)
  // An insertion sort, because the comparison depends on the pair and sort() needs a consistent order.
  for (let i = 1; i < ordered.length; i++) {
    for (let j = i; j > 0; j--) {
      const before = ordered[j - 1]!
      const after = ordered[j]!
      if (countCrossings(after, before) >= countCrossings(before, after)) break
      ordered[j - 1] = after
      ordered[j] = before
    }
  }
  return ordered
}

/** `first` lies to the left of `second`, or above it. */
function countCrossings(first: RouteSegment, second: RouteSegment) {
  const isBeside = ({ at }: Turn, { from, to }: RouteSegment) => at > from && at < to
  const fromFirst = first.turns.filter((turn) => turn.side > 0 && isBeside(turn, second))
  const fromSecond = second.turns.filter((turn) => turn.side < 0 && isBeside(turn, first))
  return fromFirst.length + fromSecond.length
}

/** The lines at which the segment isn't too close to a shape, the frame of a group or a fixed segment. */
function getFreeRange(segment: RouteSegment, fixed: RouteSegment[], obstacles: Obstacle[]) {
  const { line, isVertical, connection } = segment
  const range = { from: -Infinity, to: Infinity }
  /** Narrows the range to the side on which the segment is now. */
  const keepFrom = (place: number, clearance: number) => {
    if (place < line) range.from = Math.max(range.from, place + clearance)
    if (place > line) range.to = Math.min(range.to, place - clearance)
  }

  for (const obstacle of obstacles) {
    const sideways = [obstacle.x, getRight(obstacle)] as const
    const upright = [obstacle.y, getBottom(obstacle)] as const
    const [from, to] = isVertical ? upright : sideways
    if (from >= segment.to || to <= segment.from) continue
    const clearance = leadsTo(segment, obstacle) ? END_SHAPE_CLEARANCE : SHAPE_CLEARANCE
    for (const place of isVertical ? sideways : upright) keepFrom(place, clearance)
  }
  for (const other of fixed) {
    const isBeside = other.from < segment.to && other.to > segment.from
    if (other.connection !== connection && isBeside) keepFrom(other.line, ROUTE_GAP)
  }
  return range.from > range.to ? { from: line, to: line } : range
}

/** True when the segment comes right before or after the one that ends at this node. */
function leadsTo({ connection, first }: RouteSegment, { member }: Obstacle) {
  if (member.type === 'group') return false
  const isSecond = first === 1
  const isLastButOne = first + 3 === connection.route.length
  return (isSecond && member === connection.from.member) || (isLastButOne && member === connection.to.member)
}
