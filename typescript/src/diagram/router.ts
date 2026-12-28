// Routes have horizontal and vertical segments. route-grid.ts has the search, and this file decides what a route keeps
// away from.

import { isSamePoint, type Point } from '../shapes/path.ts'
import { getBottom, getBoxAround, getRight, type Rect, widenBox } from './boxes.ts'
import type { Connection, ConnectionEnd, Obstacle } from './edge-lines.ts'
import { getEnclosingGroups, type Member } from './model.ts'
import { getOppositeSide, isTopOrBottom, PORT_GAP } from './ports.ts'
import { FRAME_MARGIN, RouteGrid } from './route-grid.ts'

const OBSTACLE_MARGIN = 12
const PORT_STUB = 20
/** Around the two ends, for the first search. */
const FIRST_SEARCH_MARGIN = 160

/** `from` is above or to the left of `to`. */
export interface Segment {
  from: Point
  to: Point
}

export function getSegments(route: Point[]): Segment[] {
  return route.slice(1).map((b, index) => {
    const a = route[index]!
    return {
      from: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) },
      to: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) },
    }
  })
}

/** Each route keeps away from those before it. */
export function routeConnections(connections: Connection[], obstacles: Obstacle[]) {
  const usedSegments: Segment[] = []
  for (const connection of connections) {
    const { from, to } = connection
    const route = findRoute(connection, obstacles, usedSegments)
    if (route) usedSegments.push(...getSegments(route))
    connection.route = simplifyRoute(route ? [from.port, ...route, to.port] : getRouteThroughShapes(connection))
  }
}

interface Surroundings {
  blocked: Rect[]
  /** The frames of the groups that one of the ends is in. */
  frames: Rect[]
  usedSegments: Segment[]
}

/**
 * Tries a small area first because it is fast, then the whole diagram, then ignores the frames of groups. Undefined
 * when there is no way at all.
 */
function findRoute(connection: Connection, obstacles: Obstacle[], usedSegments: Segment[]) {
  const surroundings = { ...getObstaclesFor(connection, obstacles), usedSegments }
  return (
    findRouteWithin(FIRST_SEARCH_MARGIN, connection, surroundings) ??
    findRouteWithin(Infinity, connection, surroundings) ??
    (surroundings.frames.length > 0 ? findRouteWithin(Infinity, connection, { ...surroundings, frames: [] }) : undefined)
  )
}

function getObstaclesFor({ from, to }: Connection, obstacles: Obstacle[]) {
  const groupsAround = new Set<Member>([...getEnclosingGroups(from.member), ...getEnclosingGroups(to.member)])
  const blocked: Rect[] = []
  const frames: Rect[] = []
  for (const obstacle of obstacles) {
    const isEnd = obstacle.member === from.member || obstacle.member === to.member
    // Slightly less beside the ends, so that their other lines still fit.
    if (isEnd) blocked.push(widenBox(obstacle, OBSTACLE_MARGIN - 1))
    else if (groupsAround.has(obstacle.member)) frames.push(obstacle)
    else blocked.push(widenBox(obstacle, OBSTACLE_MARGIN))
  }
  return { blocked, frames }
}

function findRouteWithin(margin: number, { from, to }: Connection, surroundings: Surroundings) {
  const ports = [from.port, to.port].map((port) => ({ ...port, width: 0, height: 0 }))
  const area = widenBox(getBoxAround(ports)!, margin)
  const blocked = surroundings.blocked.filter((box) => doTouch(box, area))
  const frames = surroundings.frames.filter((frame) => doTouch(widenBox(frame, FRAME_MARGIN), area))

  const start = getStubEnd(from, blocked)
  const goal = getStubEnd(to, blocked)
  const grid = RouteGrid.create(start, goal, blocked, frames)
  if (!grid) return undefined
  for (const box of blocked) grid.block(box)
  for (const frame of frames) grid.addFrame(frame)
  for (const segment of surroundings.usedSegments) grid.addUsedSegment(segment)
  return grid.findRoute({ start, startDirection: from.side, goal, goalDirection: getOppositeSide(to.side) })
}

function doTouch(a: Rect, b: Rect) {
  // An infinite area has no right side to compare with.
  const isInfinite = b.width === Infinity
  return isInfinite || (getRight(a) >= b.x && a.x <= getRight(b) && getBottom(a) >= b.y && a.y <= getBottom(b))
}

/** Up to PORT_STUB, or as far as the nearest shape allows. */
function getStubEnd({ port, side }: ConnectionEnd, blocked: Rect[]): Point {
  let length = PORT_STUB
  for (const box of blocked) {
    const isInFront = isTopOrBottom(side)
      ? port.x > box.x && port.x < getRight(box)
      : port.y > box.y && port.y < getBottom(box)
    const distance = {
      top: port.y - getBottom(box),
      bottom: box.y - port.y,
      left: port.x - getRight(box),
      right: box.x - port.x,
    }[side]
    if (isInFront && distance >= 0) length = Math.min(length, distance - 2)
  }
  length = Math.max(OBSTACLE_MARGIN - PORT_GAP, length)
  switch (side) {
    case 'top':
      return { x: port.x, y: port.y - length }
    case 'bottom':
      return { x: port.x, y: port.y + length }
    case 'left':
      return { x: port.x - length, y: port.y }
    case 'right':
      return { x: port.x + length, y: port.y }
  }
}

function getRouteThroughShapes({ from: { port: from, side }, to: { port: to } }: Connection) {
  if (isTopOrBottom(side)) {
    const halfway = Math.round((from.y + to.y) / 2)
    return [from, { x: from.x, y: halfway }, { x: to.x, y: halfway }, to]
  }
  const halfway = Math.round((from.x + to.x) / 2)
  return [from, { x: halfway, y: from.y }, { x: halfway, y: to.y }, to]
}

export function simplifyRoute(route: Point[]) {
  const points: Point[] = []
  for (const point of route) {
    const last = points.at(-1)
    const beforeLast = points.at(-2)
    if (last && isSamePoint(last, point)) continue
    const goesOnStraight = last && beforeLast && areInLine(beforeLast, last, point)
    if (goesOnStraight) points[points.length - 1] = point
    else points.push(point)
  }
  return points
}

function areInLine(a: Point, b: Point, c: Point) {
  return (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)
}
