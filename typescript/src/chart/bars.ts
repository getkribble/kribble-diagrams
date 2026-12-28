import { escapeHtml } from '../escape-html.ts'
import { formatNumber } from '../shapes/svg.ts'
import { getHexColour } from './chart-colours.ts'
import { formatValue } from './format-values.ts'
import type { ChartDrawing, VisibleSeries } from './render-chart.ts'

export interface Bar {
  series: VisibleSeries
  colour: string
  value: number
  /** The index among the bars side by side. All bars of a stack have 0. */
  position: number
  /** Values, not pixels. */
  from: number
  to: number
  /** In a stack, true only for the last bar. */
  isRounded: boolean
}

/** In pixels, both side by side and stacked. */
export const BAR_GAP = 2

const MAX_RADIUS = 4

export function getBarsPerRow({ chart, series }: ChartDrawing) {
  return chart.isStacked ? 1 : series.length
}

/** Only such a row can have a colour, and its value beside the bar. */
export function hasOneBarPerRow({ chart, series }: ChartDrawing) {
  return series.length === 1 && !chart.isStacked
}

export function getBarsOfRow(drawing: ChartDrawing, row: number) {
  const { chart, colours, series } = drawing
  if (chart.isStacked) return getStackedBars(series, row)
  const rowColour = hasOneBarPerRow(drawing) ? chart.rows[row]!.colour : undefined
  return series.flatMap((s, position): Bar[] => {
    const value = s.values[row]
    if (value === undefined) return []
    const colour = rowColour ? getHexColour(colours, rowColour, 0) : s.colour
    return [{ series: s, colour, value, position, from: 0, to: value, isRounded: true }]
  })
}

/** Stacks the positive values in one direction from 0 and the negative ones in the other. */
function getStackedBars(allSeries: VisibleSeries[], row: number) {
  const bars: Bar[] = []
  let lastPositive: Bar | undefined
  let lastNegative: Bar | undefined
  for (const series of allSeries) {
    const value = series.values[row]
    if (!value) continue
    const from = (value > 0 ? lastPositive : lastNegative)?.to ?? 0
    const bar: Bar = { series, colour: series.colour, value, position: 0, from, to: from + value, isRounded: false }
    if (value > 0) lastPositive = bar
    else lastNegative = bar
    bars.push(bar)
  }
  if (lastPositive) lastPositive.isRounded = true
  if (lastNegative) lastNegative.isRounded = true
  return bars
}

/** In pixels. For a negative value, the end is before the base. */
export interface BarBox {
  side: number
  thickness: number
  base: number
  end: number
  radius: number
}

/** `side` is the pixel where the bar begins. */
export function getBarBox(bar: Bar, side: number, thickness: number, getPixel: (value: number) => number): BarBox {
  const start = getPixel(bar.from)
  const end = getPixel(bar.to)
  const isOnOtherBar = bar.from !== 0 && Math.abs(end - start) > BAR_GAP
  const base = isOnOtherBar ? start + Math.sign(end - start) * BAR_GAP : start
  const radius = bar.isRounded ? Math.min(MAX_RADIUS, Math.abs(end - base), thickness / 2) : 0
  return { side, thickness, base, end, radius }
}

export function drawBar({ svg, chart }: ChartDrawing, row: number, bar: Bar, path: string) {
  if (bar.value === 0) return
  const name = [chart.rows[row]!.label, bar.series.name].filter(Boolean).join(' · ')
  const tooltip = escapeHtml(`${name}: ${formatValue(bar.value, chart.unit)}`)
  svg.push(`<path d="${path}" fill="${bar.colour}"><title>${tooltip}</title></path>`)
}

export function getVerticalBarPath(box: BarBox) {
  const { side1, side2, inner1, inner2, base, end, beforeEnd } = getCorners(box)
  if (box.radius === 0) return `M${side1} ${base}V${end}H${side2}V${base}Z`
  const firstCorner = `V${beforeEnd}Q${side1} ${end} ${inner1} ${end}`
  const secondCorner = `H${inner2}Q${side2} ${end} ${side2} ${beforeEnd}`
  return `M${side1} ${base}${firstCorner}${secondCorner}V${base}Z`
}

export function getHorizontalBarPath(box: BarBox) {
  const { side1, side2, inner1, inner2, base, end, beforeEnd } = getCorners(box)
  if (box.radius === 0) return `M${base} ${side1}H${end}V${side2}H${base}Z`
  const firstCorner = `H${beforeEnd}Q${end} ${side1} ${end} ${inner1}`
  const secondCorner = `V${inner2}Q${end} ${side2} ${beforeEnd} ${side2}`
  return `M${base} ${side1}${firstCorner}${secondCorner}H${base}Z`
}

/** The rounded corners begin at the inner coordinates. */
function getCorners({ side, thickness, base, end, radius }: BarBox) {
  return {
    side1: formatNumber(side),
    side2: formatNumber(side + thickness),
    inner1: formatNumber(side + radius),
    inner2: formatNumber(side + thickness - radius),
    base: formatNumber(base),
    end: formatNumber(end),
    beforeEnd: formatNumber(end < base ? end + radius : end - radius),
  }
}
