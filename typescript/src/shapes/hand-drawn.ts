// Draws each stroke twice, slightly off.

import {
  type CurveCommand,
  curveTo,
  flattenSubpath,
  getDistance,
  getLength,
  getSubpaths,
  isSamePoint,
  moveTo,
  type Path,
  type Point,
} from './path.ts'
import { hash } from './svg.ts'

/** In pixels. */
const MAX_OFFSET = 2

export function drawByHand(id: string, outline: Path) {
  const pencil = new Pencil(hash(id))
  for (const subpath of getSubpaths(outline)) {
    if (isRound(subpath)) pencil.drawRound(subpath)
    else pencil.drawStrokes(subpath)
  }
  return pencil.drawn
}

/** True for a subpath of curves alone, such as a circle. */
function isRound(subpath: Path) {
  return subpath.some(({ letter }) => letter === 'C') && !subpath.some(({ letter }) => letter === 'L')
}

class Pencil {
  readonly drawn: Path = []
  private readonly random: () => number

  constructor(seed: number) {
    this.random = createRandom(seed)
  }

  /** For a subpath with straight edges. Each edge or corner is one stroke. */
  drawStrokes(subpath: Path) {
    let start: Point = { x: 0, y: 0 }
    let at = start
    for (const command of subpath) {
      if (command.letter === 'M') start = command.to
      if (command.letter === 'L') this.drawLine(at, command.to)
      if (command.letter === 'C') this.drawCurve(at, command)
      if (command.letter === 'Z' && !isSamePoint(at, start)) this.drawLine(at, start)
      at = command.letter === 'Z' ? start : command.to
    }
  }

  private drawLine(from: Point, to: Point) {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const squaredLength = dx * dx + dy * dy
    const length = Math.sqrt(squaredLength)
    const firstLimit = MAX_OFFSET * MAX_OFFSET * 100 > squaredLength ? length / 10 : MAX_OFFSET
    const steadiness = getSteadiness(length)
    const offset = (limit: number) => steadiness * this.offset(limit)

    // Both control points lie on the same side, a little before the middle.
    const along = 0.2 + this.random() * 0.2
    const bendX = offset((MAX_OFFSET * dy) / 200)
    const bendY = offset((MAX_OFFSET * (from.x - to.x)) / 200)
    for (const limit of [firstLimit, firstLimit / 2]) {
      const x1 = bendX + from.x + dx * along + offset(limit)
      const y1 = bendY + from.y + dy * along + offset(limit)
      const x2 = bendX + from.x + 2 * dx * along + offset(limit)
      const y2 = bendY + from.y + 2 * dy * along + offset(limit)
      this.drawn.push(moveTo(from.x, from.y), curveTo(x1, y1, x2, y2, to.x, to.y))
    }
  }

  private drawCurve(from: Point, { control1, control2, to }: CurveCommand) {
    for (const limit of [MAX_OFFSET, MAX_OFFSET + 0.3]) {
      const x1 = control1.x + this.offset(limit)
      const y1 = control1.y + this.offset(limit)
      const x2 = control2.x + this.offset(limit)
      const y2 = control2.y + this.offset(limit)
      this.drawn.push(moveTo(from.x, from.y), curveTo(x1, y1, x2, y2, to.x, to.y))
    }
  }

  /** Smooth curves through points that lie slightly beside the subpath. */
  drawRound(subpath: Path) {
    const isClosed = subpath.at(-1)!.letter === 'Z'
    const base = getEvenlySpacedPoints(flattenSubpath(subpath))
    for (const limit of [1, 0.6]) {
      const points = base.map(({ x, y }) => ({ x: x + this.offset(limit), y: y + this.offset(limit) }))
      if (isClosed) {
        // The stroke goes one or two points past where it started.
        points[points.length - 1] = points[0]!
        const extra = 1 + Math.floor(this.random() * 2)
        points.push(...points.slice(1, 1 + extra))
      }
      this.drawn.push(...curveThrough(points))
    }
  }

  /** Between -limit and limit. */
  private offset(limit: number) {
    return this.random() * 2 * limit - limit
  }
}

/** Random numbers from 0 up to 1 (mulberry32), always the same ones for a seed. */
function createRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = seed
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

/** Long lines stray less, because it is more visible there. */
function getSteadiness(length: number) {
  if (length < 200) return 1
  return length > 500 ? 0.4 : -0.0016668 * length + 1.233334
}

/** About 14 pixels apart, at least 4 and at most 64 of them, and the last one. */
function getEvenlySpacedPoints(points: Point[]) {
  const total = getLength(points)
  const count = Math.max(4, Math.min(64, Math.round(total / 14)))
  const spaced = [points[0]!]
  let segment = 1
  let passed = 0
  for (let i = 1; i < count; i++) {
    const target = (total * i) / count
    let length = getDistance(points[segment - 1]!, points[segment]!)
    while (segment < points.length - 1 && passed + length < target) {
      passed += length
      segment++
      length = getDistance(points[segment - 1]!, points[segment]!)
    }
    const a = points[segment - 1]!
    const b = points[segment]!
    const t = Math.min(1, Math.max(0, (target - passed) / (length || 1)))
    spaced.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  }
  return [...spaced, points.at(-1)!]
}

/** A Catmull-Rom spline. */
function curveThrough(points: Point[]) {
  const last = points.length - 1
  const curve: Path = [moveTo(points[0]!.x, points[0]!.y)]
  for (let i = 0; i < last; i++) {
    const from = points[i]!
    const to = points[i + 1]!
    const before = points[Math.max(0, i - 1)]!
    const after = points[Math.min(last, i + 2)]!
    curve.push(
      curveTo(
        from.x + (to.x - before.x) / 6,
        from.y + (to.y - before.y) / 6,
        to.x - (after.x - from.x) / 6,
        to.y - (after.y - from.y) / 6,
        to.x,
        to.y,
      ),
    )
  }
  return curve
}
