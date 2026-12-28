import { formatNumber } from './svg.ts'

/** x grows to the right and y down. */
export interface Point {
  x: number
  y: number
}

export interface Rect extends Point {
  width: number
  height: number
}

/** One or more subpaths, each starting with a move. */
export type Path = PathCommand[]

/** As in SVG: M moves, L draws a straight line, C a Bézier curve, and Z goes back to the start. */
export type PathCommand = { letter: 'M' | 'L'; to: Point } | CurveCommand | { letter: 'Z' }

export interface CurveCommand {
  letter: 'C'
  control1: Point
  control2: Point
  to: Point
}

export function moveTo(x: number, y: number): PathCommand {
  return { letter: 'M', to: { x, y } }
}

export function lineTo(x: number, y: number): PathCommand {
  return { letter: 'L', to: { x, y } }
}

export function curveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): CurveCommand {
  return { letter: 'C', control1: { x: x1, y: y1 }, control2: { x: x2, y: y2 }, to: { x, y } }
}

export const closePath: PathCommand = { letter: 'Z' }

export function pathThrough(points: Point[]): Path {
  return points.map(({ x, y }, index) => (index === 0 ? moveTo(x, y) : lineTo(x, y)))
}

export function formatPath(path: Path, offset: Point = { x: 0, y: 0 }) {
  const format = ({ x, y }: Point) => `${formatNumber(x + offset.x)} ${formatNumber(y + offset.y)}`
  const commands = path.map((command) => {
    switch (command.letter) {
      case 'M':
      case 'L':
        return `${command.letter} ${format(command.to)}`
      case 'C':
        return `C ${format(command.control1)} ${format(command.control2)} ${format(command.to)}`
      case 'Z':
        return 'Z'
    }
  })
  return commands.join(' ')
}

export function getSubpaths(path: Path) {
  const subpaths: Path[] = []
  for (const command of path) {
    if (command.letter === 'M') subpaths.push([])
    subpaths.at(-1)!.push(command)
  }
  return subpaths
}

const PIECES_PER_CURVE = 10

export function flattenSubpath(subpath: Path) {
  const points: Point[] = []
  for (const command of subpath) {
    const at = points.at(-1)!
    if (command.letter === 'C') {
      for (let i = 1; i <= PIECES_PER_CURVE; i++) points.push(getPointOnCurve(at, command, i / PIECES_PER_CURVE))
    } else if (command.letter === 'Z') {
      if (!isSamePoint(at, points[0]!)) points.push(points[0]!)
    } else {
      points.push(command.to)
    }
  }
  return points
}

/** `t` is from 0 to 1, and `from` is the start of the curve. */
function getPointOnCurve(from: Point, { control1, control2, to }: CurveCommand, t: number): Point {
  const u = 1 - t
  const mix = (axis: 'x' | 'y') => {
    return u * u * u * from[axis] + 3 * u * u * t * control1[axis] + 3 * u * t * t * control2[axis] + t * t * t * to[axis]
  }
  return { x: mix('x'), y: mix('y') }
}

export function getDistance(a: Point, b: Point) {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

export function isSamePoint(a: Point, b: Point) {
  return a.x === b.x && a.y === b.y
}

export function getLength(points: Point[]) {
  let length = 0
  for (let i = 1; i < points.length; i++) length += getDistance(points[i - 1]!, points[i]!)
  return length
}

export function getBoundsOfPoints(points: Point[]): Rect {
  const x = Math.min(...points.map((point) => point.x))
  const y = Math.min(...points.map((point) => point.y))
  const right = Math.max(...points.map((point) => point.x))
  const bottom = Math.max(...points.map((point) => point.y))
  return { x, y, width: right - x, height: bottom - y }
}

/** From the ends of a curve to its control points, as a part of the radius, to draw a quarter of a circle. */
export const CIRCLE_CONTROL = 0.5522847498

export function rectPath(x: number, y: number, width: number, height: number): Path {
  return [moveTo(x, y), lineTo(x + width, y), lineTo(x + width, y + height), lineTo(x, y + height), closePath]
}

export function roundedRectPath(width: number, height: number, radius: number): Path {
  const c = radius * (1 - CIRCLE_CONTROL)
  return [
    moveTo(radius, 0),
    lineTo(width - radius, 0),
    curveTo(width - c, 0, width, c, width, radius),
    lineTo(width, height - radius),
    curveTo(width, height - c, width - c, height, width - radius, height),
    lineTo(radius, height),
    curveTo(c, height, 0, height - c, 0, height - radius),
    lineTo(0, radius),
    curveTo(0, c, c, 0, radius, 0),
    closePath,
  ]
}

export function ellipsePath(cx: number, cy: number, rx: number, ry: number): Path {
  const ox = rx * CIRCLE_CONTROL
  const oy = ry * CIRCLE_CONTROL
  return [
    moveTo(cx + rx, cy),
    curveTo(cx + rx, cy + oy, cx + ox, cy + ry, cx, cy + ry),
    curveTo(cx - ox, cy + ry, cx - rx, cy + oy, cx - rx, cy),
    curveTo(cx - rx, cy - oy, cx - ox, cy - ry, cx, cy - ry),
    curveTo(cx + ox, cy - ry, cx + rx, cy - oy, cx + rx, cy),
    closePath,
  ]
}
