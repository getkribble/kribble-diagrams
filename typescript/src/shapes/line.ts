import { escapeHtml } from '../escape-html.ts'
import { type ArrowheadKind, createArrowhead, renderArrowhead } from './arrowheads.ts'
import { drawByHand } from './hand-drawn.ts'
import {
  formatPath,
  getBoundsOfPoints,
  getDistance,
  getLength,
  isSamePoint,
  pathThrough,
  type Point,
  type Rect,
} from './path.ts'
import {
  formatNumber,
  getDashAttribute,
  getTextAttributes,
  LINE_HEIGHT,
  renderTextLines,
  type StrokeStyle,
  type ThemeColours,
} from './svg.ts'
import { getTextWidth, measureLines } from './text-width.ts'

export interface Line {
  kind: 'line'
  /** Unique in the drawing. */
  id: string
  points: Point[]
  strokeWidth: number
  strokeStyle: StrokeStyle
  isHandDrawn: boolean
  startHead: ArrowheadKind
  endHead: ArrowheadKind
  label: string
  labelAt: Point
  startLabel: string
  endLabel: string
}

const LABEL_SIZE = 14
/** Smaller than the label in the middle. Without that one, they are larger. */
const END_LABEL_SIZE = 11.2
const END_LABEL_SIZE_ALONE = 14.4
const END_LABEL_DISTANCE = 18

/** The labels can be wider than all the shapes. */
export function getLineBounds(line: Line) {
  const endSize = getEndLabelSize(line)
  return getBoundsOfPoints([
    ...line.points,
    ...getLabelCorners(line.label, line.labelAt, LABEL_SIZE),
    ...getLabelCorners(line.startLabel, getEndLabelPosition(line.points, endSize), endSize),
    ...getLabelCorners(line.endLabel, getEndLabelPosition(line.points.toReversed(), endSize), endSize),
  ])
}

/** Has a little space around the label. Undefined without one. */
export function getLabelBox({ label, labelAt }: Line): Rect | undefined {
  if (!label) return undefined
  const lines = label.split('\n')
  const width = measureLines(lines, LABEL_SIZE, true) + 8
  const height = lines.length * LABEL_SIZE * LINE_HEIGHT + 4
  return { x: labelAt.x - width / 2, y: labelAt.y - height / 2, width, height }
}

function getLabelCorners(label: string, middle: Point, fontSize: number): Point[] {
  if (!label) return []
  const lines = label.split('\n')
  const halfHeight = (lines.length * fontSize * LINE_HEIGHT) / 2
  const halfWidth = Math.max(...lines.map((line) => getTextWidth(line, fontSize, true) / 2))
  return [
    { x: middle.x - halfWidth, y: middle.y - halfHeight },
    { x: middle.x + halfWidth, y: middle.y + halfHeight },
  ]
}

function getEndLabelSize({ label }: Line) {
  return label ? END_LABEL_SIZE : END_LABEL_SIZE_ALONE
}

/** The line is interrupted at its own label, and at those of other lines that it passes. */
export function renderLine(line: Line, labelBoxes: Rect[], idPrefix: string, { ink }: ThemeColours) {
  const { points, strokeWidth, strokeStyle, label, startLabel, endLabel } = line
  const backwards = points.toReversed()
  const ends = { strokeWidth, lineLength: getLength(points) }
  const start = createArrowhead(line.startHead, { tip: points[0]!, direction: getEndDirection(backwards), ...ends })
  const end = createArrowhead(line.endHead, { tip: backwards[0]!, direction: getEndDirection(points), ...ends })

  // The line stops where an open arrowhead begins.
  const cleanOutline = pathThrough(shorten(points, start.lineInset, end.lineInset))
  const outline = line.isHandDrawn ? drawByHand(line.id, cleanOutline) : cleanOutline

  const clipId = `${idPrefix}-${line.id}`
  const stroke = `fill="none" stroke="${ink}" stroke-width="${formatNumber(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"`
  const gaps = labelBoxes.filter((box) => doesPass(points, box))
  const hasGaps = gaps.length > 0
  const clip = hasGaps ? ` clip-path="url(#${clipId})"` : ''
  return [
    hasGaps ? renderClip(gaps, clipId) : '',
    `<path opacity="1" d="${formatPath(outline)}" ${stroke}${getDashAttribute(strokeStyle, strokeWidth)}${clip}/>`,
    renderArrowhead(start, strokeWidth, ink),
    renderArrowhead(end, strokeWidth, ink),
    label && renderLabel(line, ink),
    startLabel && renderEndLabel(line, startLabel, points, ink),
    endLabel && renderEndLabel(line, endLabel, backwards, ink),
  ].join('')
}

/** With a length of 1. */
function getEndDirection(points: Point[]): Point {
  const to = points.at(-1)!
  const beforeLast = points.at(-2)!
  const from = isSamePoint(beforeLast, to) ? points[0]! : beforeLast
  const length = getDistance(from, to)
  return length === 0 ? { x: 0, y: 0 } : { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

function shorten(points: Point[], startInset: number, endInset: number) {
  const shorter = points.with(0, moveTowards(points[0]!, points[1]!, startInset))
  shorter[shorter.length - 1] = moveTowards(shorter.at(-1)!, shorter.at(-2)!, endInset)
  return shorter
}

/** Leaves at least a tenth of the distance. */
function moveTowards(from: Point, to: Point, by: number): Point {
  const length = getDistance(from, to)
  if (by === 0 || length === 0) return from
  const t = Math.min(by, length * 0.9) / length
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
}

function doesPass(points: Point[], box: Rect) {
  return points.slice(1).some((to, index) => {
    const segment = getBoundsOfPoints([points[index]!, to])
    const isBeside = segment.x > box.x + box.width || segment.x + segment.width < box.x
    const isAboveOrBelow = segment.y > box.y + box.height || segment.y + segment.height < box.y
    return !isBeside && !isAboveOrBelow
  })
}

/** Excludes the boxes from what is drawn with this clip path. */
export function renderClip(boxes: Rect[], id: string) {
  const everything = 'M -1000000 -1000000 H 1000000 V 1000000 H -1000000 Z'
  const holes = boxes.map(({ x, y, width, height }) => {
    const [w, h] = [formatNumber(width), formatNumber(height)]
    return `M ${formatNumber(x)} ${formatNumber(y)} h ${w} v ${h} h ${formatNumber(-width)} Z`
  })
  return `<clipPath id="${id}"><path clip-rule="evenodd" d="${[everything, ...holes].join(' ')}"/></clipPath>`
}

function renderLabel({ label, labelAt }: Line, colour: string) {
  const lines = label.split('\n')
  const textHeight = lines.length * (LABEL_SIZE * LINE_HEIGHT)
  const look = { colour, fontSize: LABEL_SIZE, weight: 500, anchor: 'middle' as const }
  return renderTextLines(lines, labelAt.x, labelAt.y - textHeight / 2, look)
}

function renderEndLabel(line: Line, label: string, points: Point[], colour: string) {
  const fontSize = getEndLabelSize(line)
  const at = getEndLabelPosition(points, fontSize)
  const lines = label.split('\n')
  const lineSpacing = fontSize * LINE_HEIGHT
  const attributes = getTextAttributes({ colour, fontSize, weight: 400, anchor: 'middle' })
  const texts = lines.map((text, index) => {
    const middle = at.y - (lines.length * lineSpacing) / 2 + lineSpacing * (index + 0.5)
    return `<text ${attributes} x="${formatNumber(at.x)}" y="${formatNumber(middle)}">${escapeHtml(text)}</text>`
  })
  return texts.join('')
}

/** Beside the line, near its first point: above a horizontal segment and to the right of a vertical one. */
function getEndLabelPosition(points: Point[], fontSize: number): Point {
  let at = points[0]!
  let direction: Point = { x: 1, y: 0 }
  let remaining = END_LABEL_DISTANCE
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1]!
    const to = points[i]!
    const length = getDistance(from, to)
    if (length === 0) continue
    direction = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
    if (length >= remaining) {
      at = { x: from.x + direction.x * remaining, y: from.y + direction.y * remaining }
      break
    }
    remaining -= length
    at = to
  }
  const beside = fontSize * 0.9
  return direction.x === 0 ? { x: at.x + beside, y: at.y } : { x: at.x, y: at.y - beside }
}
