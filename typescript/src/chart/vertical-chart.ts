import { escapeHtml } from '../escape-html.ts'
import { formatNumber } from '../shapes/svg.ts'
import { BAR_GAP, drawBar, getBarBox, getBarsOfRow, getBarsPerRow, getVerticalBarPath, hasOneBarPerRow } from './bars.ts'
import {
  formatPoint,
  measureText,
  measureWidest,
  renderLabel,
  renderLine,
  shortenText,
} from './chart-svg.ts'
import { formatTicks, formatValue } from './format-values.ts'
import { CHART_WIDTH, type ChartDrawing, drawBottomAxisTitle, drawLegend, drawTopAxisTitle } from './render-chart.ts'
import { createChartScale, getPartOfScale } from './scale.ts'

const PLOT_HEIGHT = 220

/** Up to this many rows, the values stand above the bars, and every point of a line has a dot. */
const MAX_ROWS_WITH_DETAILS = 12

const THICKEST_BAR = 24

interface VerticalPlot {
  left: number
  right: number
  top: number
  bottom: number
  rowWidth: number
  getRowCentre(row: number): number
  getY(value: number): number
}

export function drawVerticalChart(drawing: ChartDrawing) {
  const { chart, colours, series, svg } = drawing
  drawLegend(drawing)
  drawTopAxisTitle(drawing, chart.valueTitle)

  const scale = createChartScale(chart, series)
  const tickLabels = formatTicks(scale.ticks, chart.unit)
  const left = Math.ceil(measureWidest(tickLabels)) + 10
  const right = CHART_WIDTH - 4
  const top = drawing.top + 6
  const bottom = top + PLOT_HEIGHT
  const rowWidth = (right - left) / chart.rows.length
  const plot: VerticalPlot = {
    left,
    right,
    top,
    bottom,
    rowWidth,
    getRowCentre: (row) => left + rowWidth * (row + 0.5),
    getY: (value) => bottom - getPartOfScale(scale, value) * PLOT_HEIGHT,
  }

  for (const [index, tick] of scale.ticks.entries()) {
    const y = plot.getY(tick)
    svg.push(renderLine({ x1: left, x2: right, y1: y, y2: y }, tick === 0 ? colours.zeroLine : colours.gridLine))
    svg.push(renderLabel({ text: tickLabels[index]!, x: left - 10, y: y + 4, colour: colours.mutedText, anchor: 'end' }))
  }
  if (chart.kind === 'bar') drawBars(drawing, plot)
  else drawLines(drawing, plot)
  drawRowLabels(drawing, plot)
  const height = drawBottomAxisTitle(drawing, chart.rowTitle, left + (right - left) / 2, bottom)
  if (chart.kind !== 'bar') drawRowTooltips(drawing, plot)
  return height
}

/**
 * When labels are too wide to stand next to each other, only every second one, every third and so on is drawn. Below
 * bars they are shortened instead, as long as there is some room.
 */
function drawRowLabels({ chart, colours, svg }: ChartDrawing, { rowWidth, bottom, getRowCentre }: VerticalPlot) {
  const labels = chart.rows.map((row) => row.label)
  const widest = measureWidest(labels)
  let step = 1
  let room = rowWidth - 6
  const canShorten = chart.kind === 'bar' && room >= 30
  if (widest > room && !canShorten) {
    step = Math.min(labels.length, Math.ceil((widest + 8) / rowWidth))
    room = rowWidth * step - 8
  }
  for (let row = 0; row < labels.length; row += step) {
    const text = shortenText(labels[row]!, room)
    if (!text) continue
    svg.push(renderLabel({ text, x: getRowCentre(row), y: bottom + 18, colour: colours.mutedText, anchor: 'middle' }))
  }
}

function drawBars(drawing: ChartDrawing, plot: VerticalPlot) {
  const { chart } = drawing
  const count = getBarsPerRow(drawing)
  const gaps = (count - 1) * BAR_GAP
  const usedWidth = plot.rowWidth * (chart.isStacked ? 0.6 : 0.75)
  const thickness = Math.max(1, Math.min(THICKEST_BAR, (usedWidth - gaps) / count))
  const groupWidth = count * thickness + gaps
  const showsValues = hasOneBarPerRow(drawing) && chart.rows.length <= MAX_ROWS_WITH_DETAILS

  for (const row of chart.rows.keys()) {
    const groupStart = plot.getRowCentre(row) - groupWidth / 2
    for (const bar of getBarsOfRow(drawing, row)) {
      const side = groupStart + bar.position * (thickness + BAR_GAP)
      const box = getBarBox(bar, side, thickness, plot.getY)
      drawBar(drawing, row, bar, getVerticalBarPath(box))
      if (showsValues) drawValueOverBar(drawing, plot, row, bar.value, box.end)
    }
  }
}

function drawValueOverBar(drawing: ChartDrawing, plot: VerticalPlot, row: number, value: number, end: number) {
  const { chart, colours, svg } = drawing
  const text = formatValue(value, chart.unit)
  if (measureText(text) > plot.rowWidth - 2) return
  const y = value < 0 ? end + 15 : end - 6
  svg.push(renderLabel({ text, x: plot.getRowCentre(row), y, colour: colours.normalText, anchor: 'middle' }))
}

// ---- lines and areas ----

/** Areas are behind all lines, and lines behind all dots. */
interface LineLayers {
  areas: string[]
  lines: string[]
  dots: string[]
}

function drawLines(drawing: ChartDrawing, plot: VerticalPlot) {
  const { chart, series, svg } = drawing
  const layers: LineLayers = { areas: [], lines: [], dots: [] }
  // The values that a series is stacked on.
  let below = chart.rows.map(() => 0)
  for (const { colour, values } of series) {
    // In a stack, a missing value adds nothing.
    const tops = chart.isStacked ? values.map((value, row) => below[row]! + (value ?? 0)) : values
    for (const points of splitAtGaps(tops)) drawLine(drawing, layers, plot, { colour, points, below })
    if (chart.isStacked) below = tops.map((top) => top ?? 0)
  }
  svg.push(...layers.areas, ...layers.lines, ...layers.dots)
}

interface LinePoint {
  row: number
  value: number
}

interface LinePart {
  colour: string
  points: LinePoint[]
  /** For every row of the chart, the bottom of the area in a stack. */
  below: number[]
}

/** A line stops at a missing value and starts again after it. */
function splitAtGaps(values: (number | undefined)[]) {
  const parts: LinePoint[][] = []
  for (const [row, value] of values.entries()) {
    if (value === undefined) continue
    const isAfterGap = values[row - 1] === undefined
    if (isAfterGap) parts.push([])
    parts.at(-1)!.push({ row, value })
  }
  return parts
}

function drawLine(drawing: ChartDrawing, layers: LineLayers, plot: VerticalPlot, { colour, points, below }: LinePart) {
  const { chart, colours } = drawing
  const format = ({ row, value }: LinePoint) => formatPoint(plot.getRowCentre(row), plot.getY(value))
  const line = points.map(format)

  if (chart.kind === 'area') {
    // The outline goes back along 0, or along the top of the series below it in a stack.
    const ends = [points.at(-1)!, points[0]!]
    const bottom = chart.isStacked
      ? points.toReversed().map(({ row }) => ({ row, value: below[row]! }))
      : ends.map(({ row }) => ({ row, value: 0 }))
    const outline = [...line, ...bottom.map(format)].join('L')
    const opacity = chart.isStacked ? 0.3 : 0.12
    layers.areas.push(`<path d="M${outline}Z" fill="${colour}" fill-opacity="${opacity}"/>`)
  }

  if (line.length > 1) {
    const stroke = `stroke="${colour}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`
    layers.lines.push(`<path d="M${line.join('L')}" fill="none" ${stroke}/>`)
  }

  const hasAllDots = chart.rows.length <= MAX_ROWS_WITH_DETAILS
  for (const { row, value } of hasAllDots ? points : points.slice(-1)) {
    const centre = `cx="${formatNumber(plot.getRowCentre(row))}" cy="${formatNumber(plot.getY(value))}"`
    const outline = `stroke="${colours.paper}" stroke-width="2"`
    layers.dots.push(`<circle ${centre} r="4" fill="${colour}" ${outline}/>`)
  }
}

function drawRowTooltips({ chart, series, svg }: ChartDrawing, { top, rowWidth, getRowCentre }: VerticalPlot) {
  for (const [row, { label }] of chart.rows.entries()) {
    const values = series
      .filter((s) => s.values[row] !== undefined)
      .map((s) => [s.name, formatValue(s.values[row]!, chart.unit)].filter(Boolean).join(': '))
    if (values.length === 0) continue
    const box = `x="${formatNumber(getRowCentre(row) - rowWidth / 2)}" y="${formatNumber(top)}"`
    const size = `width="${formatNumber(rowWidth)}" height="${PLOT_HEIGHT}"`
    const tooltip = escapeHtml([label, ...values].join('\n'))
    svg.push(`<rect ${box} ${size} fill="transparent"><title>${tooltip}</title></rect>`)
  }
}
