import { closePath, formatPath, type Path, pathThrough, type Point } from './path.ts'
import { formatNumber } from './svg.ts'

/** An arrow is two strokes, as in ->. */
export type ArrowheadKind = 'none' | 'arrow' | 'triangle' | 'open-triangle' | 'diamond' | 'open-diamond'

export interface Arrowhead {
  outline: Path
  isFilled: boolean
  lineInset: number
}

const ARROW_ANGLE = (25 * Math.PI) / 180
const TRIANGLE_ANGLE = (28 * Math.PI) / 180

interface LineEnd {
  tip: Point
  /** In which direction the line arrives at the tip, with a length of 1. */
  direction: Point
  strokeWidth: number
  lineLength: number
}

export function createArrowhead(kind: ArrowheadKind, { tip, direction, strokeWidth, lineLength }: LineEnd): Arrowhead {
  const size = Math.min(strokeWidth * 3 + 10, Math.max(4, lineLength * 0.4))
  const behind = (back: number, side: number): Point => ({
    x: tip.x - direction.x * back - direction.y * side,
    y: tip.y - direction.y * back + direction.x * side,
  })

  switch (kind) {
    case 'none':
      return { outline: [], isFilled: false, lineInset: 0 }
    case 'arrow': {
      const spread = Math.tan(ARROW_ANGLE) * size
      return { outline: pathThrough([behind(size, spread), tip, behind(size, -spread)]), isFilled: false, lineInset: 0 }
    }
    case 'triangle':
    case 'open-triangle': {
      const angle = Math.atan2(direction.y, direction.x)
      const corner = (angle: number) => ({ x: tip.x - Math.cos(angle) * size, y: tip.y - Math.sin(angle) * size })
      const corners = [tip, corner(angle - TRIANGLE_ANGLE), corner(angle + TRIANGLE_ANGLE)]
      const isFilled = kind === 'triangle'
      const lineInset = isFilled ? 0 : size * Math.cos(TRIANGLE_ANGLE)
      return { outline: [...pathThrough(corners), closePath], isFilled, lineInset }
    }
    case 'diamond':
    case 'open-diamond': {
      const length = size * 1.3
      const halfWidth = size * 0.35
      const corners = [tip, behind(length / 2, halfWidth), behind(length, 0), behind(length / 2, -halfWidth)]
      const isFilled = kind === 'diamond'
      return { outline: [...pathThrough(corners), closePath], isFilled, lineInset: isFilled ? 0 : length }
    }
  }
}

export function renderArrowhead({ outline, isFilled }: Arrowhead, strokeWidth: number, colour: string) {
  if (outline.length === 0) return ''
  const stroke = isFilled
    ? `fill="${colour}" stroke="${colour}" stroke-width="${formatNumber(Math.max(1, strokeWidth / 2))}"`
    : `fill="none" stroke="${colour}" stroke-width="${formatNumber(strokeWidth)}" stroke-linecap="round"`
  return `<path opacity="1" d="${formatPath(outline)}" ${stroke} stroke-linejoin="round"/>`
}
