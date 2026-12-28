import type { Point } from '../shapes/path.ts'
import { getBottom, getBoxAround, getRight, type Rect, widenBox } from './boxes.ts'
import { getOppositeSide, type Side } from './ports.ts'
import { PriorityQueue } from './priority-queue.ts'
import type { Segment } from './router.ts'

/** On both sides of a frame, where no route runs along it. */
export const FRAME_MARGIN = 16
/** Inside the top of a frame, where its title is. */
const TITLE_MARGIN = 32

// The costs of a route, on top of its length in pixels.
const BEND_COST = 40
const CROSSED_ROUTE_COST = 30
const CROSSED_FRAME_COST = 120

/** Limits the time of a search. */
const MAX_GRID_POINTS = 200_000

/** A step is named after the side of a shape that it would leave. */
const DIRECTIONS: Side[] = ['right', 'bottom', 'left', 'top']

interface SearchEnds {
  start: Point
  /** The route begins and ends as if it went on straight in these directions. */
  startDirection: Side
  goal: Point
  goalDirection: Side
}

interface Steps {
  isBlocked: Uint8Array
  usedRoutes: Uint16Array
  crossedRoutes: Uint16Array
  crossedFrames: Uint16Array
}

/**
 * The grid of an A* search, with lines only at the ports and beside the shapes, where a route could turn. A step goes
 * right or down, and its values are at the index of the point where it begins.
 */
export class RouteGrid {
  private readonly isPointBlocked: Uint8Array
  private readonly stepsRight: Steps
  private readonly stepsDown: Steps

  private constructor(
    private readonly xs: number[],
    private readonly ys: number[],
  ) {
    const count = xs.length * ys.length
    this.isPointBlocked = new Uint8Array(count)
    this.stepsRight = createSteps(count)
    this.stepsDown = createSteps(count)
  }

  /** Undefined when the grid would get too large. */
  static create(start: Point, goal: Point, blocked: Rect[], frames: Rect[]) {
    const boxes = [start, goal].map((point): Rect => ({ x: point.x, y: point.y, width: 0, height: 0 }))
    boxes.push(...blocked)
    boxes.push(widenBox(getBoxAround(boxes)!, 20))
    const xs = boxes.flatMap((box) => [box.x, getRight(box)])
    const ys = boxes.flatMap((box) => [box.y, getBottom(box)])
    for (const frame of frames) {
      const right = getRight(frame)
      const bottom = getBottom(frame)
      xs.push(frame.x - FRAME_MARGIN, frame.x + FRAME_MARGIN, right - FRAME_MARGIN, right + FRAME_MARGIN)
      ys.push(frame.y - FRAME_MARGIN, frame.y + TITLE_MARGIN, bottom - FRAME_MARGIN, bottom + FRAME_MARGIN)
    }
    const columns = sortWithMiddles(xs)
    const rows = sortWithMiddles(ys)
    return columns.length * rows.length > MAX_GRID_POINTS ? undefined : new RouteGrid(columns, rows)
  }

  /** Routes may run along the edges of the box. */
  block(box: Rect) {
    const { xs, ys } = this
    const right = getRight(box)
    const bottom = getBottom(box)
    for (let row = findFirstFrom(ys, box.y); row < ys.length && ys[row]! <= bottom; row++) {
      const isRowInside = ys[row]! > box.y && ys[row]! < bottom
      const isStepDownInside = row + 1 < ys.length && ys[row + 1]! <= bottom
      for (let column = findFirstFrom(xs, box.x); column < xs.length && xs[column]! <= right; column++) {
        const isColumnInside = xs[column]! > box.x && xs[column]! < right
        const isStepRightInside = column + 1 < xs.length && xs[column + 1]! <= right
        const index = this.getIndex(column, row)
        if (isRowInside && isColumnInside) this.isPointBlocked[index] = 1
        if (isRowInside && isStepRightInside) this.stepsRight.isBlocked[index] = 1
        if (isStepDownInside && isColumnInside) this.stepsDown.isBlocked[index] = 1
      }
    }
  }

  /** Routes can't run along the frame of a group, and crossing it has a cost. */
  addFrame(frame: Rect) {
    const { xs, ys } = this
    const outer = widenBox(frame, FRAME_MARGIN)
    const right = getRight(frame)
    const bottom = getBottom(frame)

    for (const [y, marginBelow] of [[frame.y, TITLE_MARGIN], [bottom, FRAME_MARGIN]] as const) {
      for (let row = findFirstFrom(ys, y - FRAME_MARGIN) + 1; row < ys.length && ys[row]! < y + marginBelow; row++) {
        for (let column = findFirstFrom(xs, outer.x); column + 1 < xs.length && xs[column]! < getRight(outer); column++) {
          this.stepsRight.isBlocked[this.getIndex(column, row)] = 1
        }
      }
      const row = findStepOver(ys, y)
      if (row === undefined) continue
      for (const [column, x] of xs.entries()) {
        if (x > frame.x && x < right) this.stepsDown.crossedFrames[this.getIndex(column, row)]!++
      }
    }

    for (const x of [frame.x, right]) {
      const end = x + FRAME_MARGIN
      for (let column = findFirstFrom(xs, x - FRAME_MARGIN) + 1; column < xs.length && xs[column]! < end; column++) {
        for (let row = findFirstFrom(ys, outer.y); row + 1 < ys.length && ys[row]! < getBottom(outer); row++) {
          this.stepsDown.isBlocked[this.getIndex(column, row)] = 1
        }
      }
      const column = findStepOver(xs, x)
      if (column === undefined) continue
      for (const [row, y] of ys.entries()) {
        if (y > frame.y && y < bottom) this.stepsRight.crossedFrames[this.getIndex(column, row)]!++
      }
    }
  }

  addUsedSegment({ from, to }: Segment) {
    const { xs, ys, stepsRight, stepsDown } = this
    if (from.y === to.y) {
      const row = findFirstFrom(ys, from.y)
      if (ys[row] === from.y) {
        for (let column = findFirstFrom(xs, from.x); column + 1 < xs.length && xs[column + 1]! <= to.x; column++) {
          stepsRight.usedRoutes[this.getIndex(column, row)]!++
        }
      }
      const crossedRow = findStepOver(ys, from.y)
      if (crossedRow === undefined) return
      for (let column = findFirstAfter(xs, from.x); column < xs.length && xs[column]! < to.x; column++) {
        stepsDown.crossedRoutes[this.getIndex(column, crossedRow)]!++
      }
      return
    }
    const column = findFirstFrom(xs, from.x)
    if (xs[column] === from.x) {
      for (let row = findFirstFrom(ys, from.y); row + 1 < ys.length && ys[row + 1]! <= to.y; row++) {
        stepsDown.usedRoutes[this.getIndex(column, row)]!++
      }
    }
    const crossedColumn = findStepOver(xs, from.x)
    if (crossedColumn === undefined) return
    for (let row = findFirstAfter(ys, from.y); row < ys.length && ys[row]! < to.y; row++) {
      stepsRight.crossedRoutes[this.getIndex(crossedColumn, row)]!++
    }
  }

  /**
   * The cheapest way from the start to the goal, or undefined. A state of the A* search is a point with the direction
   * of arrival, because bends have a cost.
   */
  findRoute({ start, startDirection, goal, goalDirection }: SearchEnds) {
    const goalPoint = this.getIndexOf(goal)
    const firstState = getState(this.getIndexOf(start), startDirection)
    const lastState = getState(goalPoint, goalDirection)

    const stateCount = this.isPointBlocked.length * DIRECTIONS.length
    const costs = new Float64Array(stateCount).fill(Infinity)
    const previousStates = new Int32Array(stateCount).fill(NO_STATE)
    const isDone = new Uint8Array(stateCount)
    const queue = new PriorityQueue<number>()
    const reach = (state: number, previous: number, cost: number) => {
      if (cost >= costs[state]!) return
      costs[state] = cost
      previousStates[state] = previous
      const { x, y } = this.getPoint(getPointIndex(state))
      queue.push(state, cost + Math.abs(x - goal.x) + Math.abs(y - goal.y))
    }

    reach(firstState, NO_STATE, 0)
    for (let state = queue.pop(); state !== undefined; state = queue.pop()) {
      if (state === lastState) return this.traceBack(lastState, previousStates)
      if (isDone[state]) continue
      isDone[state] = 1
      const point = getPointIndex(state)
      const cost = costs[state]!
      if (point === goalPoint) {
        reach(lastState, state, cost + BEND_COST)
        continue
      }
      const arrivedIn = getDirection(state)
      for (const direction of DIRECTIONS) {
        if (direction === getOppositeSide(arrivedIn)) continue
        const next = this.findNeighbour(point, direction)
        if (next === undefined || (this.isPointBlocked[next] && next !== goalPoint)) continue
        const stepCost = this.getStepCost(point, next, direction)
        if (stepCost === undefined) continue
        const bendCost = direction === arrivedIn ? 0 : BEND_COST
        reach(getState(next, direction), state, cost + stepCost + bendCost)
      }
    }
    return undefined
  }

  private findNeighbour(index: number, direction: Side) {
    const column = index % this.xs.length
    const isInTheWay = {
      right: column + 1 === this.xs.length,
      bottom: index + this.xs.length >= this.isPointBlocked.length,
      left: column === 0,
      top: index < this.xs.length,
    }[direction]
    if (isInTheWay) return undefined
    return index + { right: 1, bottom: this.xs.length, left: -1, top: -this.xs.length }[direction]
  }

  /** The points are next to each other. Undefined when the step is blocked. */
  private getStepCost(from: number, to: number, direction: Side) {
    const steps = direction === 'right' || direction === 'left' ? this.stepsRight : this.stepsDown
    const index = Math.min(from, to)
    if (steps.isBlocked[index]) return undefined
    const a = this.getPoint(from)
    const b = this.getPoint(to)
    const length = Math.abs(b.x - a.x) + Math.abs(b.y - a.y)
    const crossingCost = steps.crossedRoutes[index]! * CROSSED_ROUTE_COST + steps.crossedFrames[index]! * CROSSED_FRAME_COST
    return length * (1 + steps.usedRoutes[index]!) + crossingCost
  }

  private traceBack(lastState: number, previousStates: Int32Array) {
    const indexes: number[] = []
    for (let state = lastState; state !== NO_STATE; state = previousStates[state]!) {
      const index = getPointIndex(state)
      if (indexes.at(-1) !== index) indexes.push(index)
    }
    return indexes.reverse().map((index) => this.getPoint(index))
  }

  private getIndex(column: number, row: number) {
    return column + row * this.xs.length
  }

  private getIndexOf({ x, y }: Point) {
    return this.getIndex(findFirstFrom(this.xs, x), findFirstFrom(this.ys, y))
  }

  private getPoint(index: number): Point {
    return { x: this.xs[index % this.xs.length]!, y: this.ys[Math.floor(index / this.xs.length)]! }
  }
}

function createSteps(count: number): Steps {
  return {
    isBlocked: new Uint8Array(count),
    usedRoutes: new Uint16Array(count),
    crossedRoutes: new Uint16Array(count),
    crossedFrames: new Uint16Array(count),
  }
}

// ---- states ----

const NO_STATE = -1

function getState(pointIndex: number, direction: Side) {
  return pointIndex * DIRECTIONS.length + DIRECTIONS.indexOf(direction)
}

function getPointIndex(state: number) {
  return Math.floor(state / DIRECTIONS.length)
}

function getDirection(state: number) {
  return DIRECTIONS[state % DIRECTIONS.length]!
}

// ---- the lines of the grid ----

const MAX_GAP_WITHOUT_MIDDLE = 8

function sortWithMiddles(places: number[]) {
  const sorted = [...new Set(places)].sort((a, b) => a - b)
  return sorted.flatMap((place, index) => {
    const previous = sorted[index - 1]
    const hasMiddle = previous !== undefined && place - previous > MAX_GAP_WITHOUT_MIDDLE
    return hasMiddle ? [(previous + place) / 2, place] : [place]
  })
}

/** The index of the first line at or after the place. */
function findFirstFrom(lines: number[], place: number) {
  let low = 0
  let high = lines.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (lines[middle]! < place) low = middle + 1
    else high = middle
  }
  return low
}

function findFirstAfter(lines: number[], place: number) {
  const index = findFirstFrom(lines, place)
  return lines[index] === place ? index + 1 : index
}

/** The step between two lines that crosses the place, or ends at it. */
function findStepOver(lines: number[], place: number) {
  const step = findFirstFrom(lines, place) - 1
  return step >= 0 && step + 1 < lines.length ? step : undefined
}
