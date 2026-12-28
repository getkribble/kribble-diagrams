import { escapeHtml } from '../escape-html.ts'
import { type ChartColours, getHexColour } from './chart-colours.ts'
import {
  type Font,
  formatPoint,
  measureText,
  measureWidest,
  renderLabel,
  renderLegendSquare,
  shortenText,
} from './chart-svg.ts'
import { type ChartRow, MAX_SERIES } from './chart.ts'
import { formatPercent, formatValue } from './format-values.ts'
import { CHART_WIDTH, type ChartDrawing, drawNoData } from './render-chart.ts'

const PIE_RADIUS = 100
const HOLE_RADIUS = 60

interface Slice {
  label: string
  value: number
  colour: string
}

interface Pie {
  x: number
  y: number
  hasHole: boolean
  slices: Slice[]
  total: number
}

export function drawPie(drawing: ChartDrawing) {
  const { chart, colours, top } = drawing
  const slices = getSlices(chart.rows, colours)
  if (slices.length === 0) return drawNoData(drawing)

  const total = slices.reduce((sum, { value }) => sum + value, 0)
  const pie: Pie = { x: PIE_RADIUS + 4, y: top + PIE_RADIUS + 6, hasHole: chart.kind === 'doughnut', slices, total }
  drawSlices(drawing, pie)
  // The total of percentages is always 100.
  if (pie.hasHole && chart.unit !== '%') drawTotal(drawing, pie)
  drawPieLegend(drawing, pie)
  return pie.y + PIE_RADIUS + 6
}

/** Uses the first value of each row, if it is above 0. When there are too many, the smallest become one last slice. */
function getSlices(rows: ChartRow[], colours: ChartColours) {
  const slices = rows
    .map(({ label, values, colour }, index): Slice => {
      return { label, value: values[0] ?? 0, colour: getHexColour(colours, colour, index) }
    })
    .filter(({ value }) => value > 0)
  if (slices.length <= MAX_SERIES) return slices

  const smallest = new Set(slices.toSorted((a, b) => b.value - a.value).slice(MAX_SERIES - 1))
  const others = slices.filter((slice) => smallest.has(slice)).reduce((sum, { value }) => sum + value, 0)
  const kept = slices.filter((slice) => !smallest.has(slice))
  return [...kept, { label: 'Other', value: others, colour: colours.named.gray }]
}

function drawSlices({ chart, colours, svg }: ChartDrawing, pie: Pie) {
  const { slices, total } = pie
  // Starts at the top and goes clockwise.
  const getAngle = (sum: number) => -Math.PI / 2 + (2 * Math.PI * sum) / total
  let sumBefore = 0
  for (const { label, value, colour } of slices) {
    const path = slices.length === 1 ? getWholePath(pie) : getSlicePath(pie, getAngle(sumBefore), getAngle(sumBefore + value))
    sumBefore += value
    const tooltip = escapeHtml(`${label}: ${formatValue(value, chart.unit)} (${formatPercent(value, total)})`)
    const outline = `fill-rule="evenodd" stroke="${colours.paper}" stroke-width="2" stroke-linejoin="round"`
    svg.push(`<path d="${path}" fill="${colour}" ${outline}><title>${tooltip}</title></path>`)
  }
}

function drawTotal({ chart, colours, svg }: ChartDrawing, { x, y, total }: Pie) {
  const text = formatValue(total, chart.unit)
  const large: Font = { size: 22, isSemibold: true }
  const isTooWide = measureText(text, large) > 2 * HOLE_RADIUS - 16
  const font = isTooWide ? { ...large, size: 16 } : large
  svg.push(renderLabel({ text, x, y: y + 4, colour: colours.strongText, anchor: 'middle', font }))
  svg.push(renderLabel({ text: 'Total', x, y: y + 22, colour: colours.mutedText, anchor: 'middle' }))
}

const LEGEND_ROW_HEIGHT = 24
const LEGEND_COLUMN_GAP = 20

/** The values are left out when they are percentages too. */
function drawPieLegend({ chart, colours, svg }: ChartDrawing, { x, y, slices, total }: Pie) {
  const showsValues = chart.unit !== '%'
  const values = slices.map(({ value }) => formatValue(value, chart.unit))
  const percents = slices.map(({ value }) => formatPercent(value, total))
  const valueColumn = showsValues ? LEGEND_COLUMN_GAP + Math.ceil(measureWidest(values)) : 0
  const percentColumn = LEGEND_COLUMN_GAP + Math.ceil(measureWidest(percents))

  const left = x + PIE_RADIUS + 40
  const nameStart = left + 18
  const room = CHART_WIDTH - nameStart - valueColumn - percentColumn
  const nameWidth = Math.min(Math.ceil(measureWidest(slices.map(({ label }) => label))), room)
  const valueEnd = nameStart + nameWidth + valueColumn
  const percentEnd = valueEnd + percentColumn

  const top = y - (slices.length * LEGEND_ROW_HEIGHT) / 2
  for (const [index, { label, colour }] of slices.entries()) {
    const rowTop = top + index * LEGEND_ROW_HEIGHT
    const baseline = rowTop + 16
    svg.push(renderLegendSquare(left, rowTop + 7, colour))
    svg.push(renderLabel({ text: shortenText(label, nameWidth), x: nameStart, y: baseline, colour: colours.normalText }))
    if (showsValues) {
      svg.push(renderLabel({ text: values[index]!, x: valueEnd, y: baseline, colour: colours.mutedText, anchor: 'end' }))
    }
    svg.push(renderLabel({ text: percents[index]!, x: percentEnd, y: baseline, colour: colours.normalText, anchor: 'end' }))
  }
}

// ---- outlines ----

type Direction = 'clockwise' | 'counterclockwise'

/** The angles are in radians. */
function getSlicePath({ x, y, hasHole }: Pie, start: number, end: number) {
  const isLarge = end - start > Math.PI
  const pointAt = (radius: number, angle: number) => {
    return formatPoint(x + radius * Math.cos(angle), y + radius * Math.sin(angle))
  }
  const outerStart = pointAt(PIE_RADIUS, start)
  const outerArc = arcTo(pointAt(PIE_RADIUS, end), PIE_RADIUS, isLarge, 'clockwise')
  if (!hasHole) return `M${formatPoint(x, y)}L${outerStart}${outerArc}Z`
  const innerArc = arcTo(pointAt(HOLE_RADIUS, start), HOLE_RADIUS, isLarge, 'counterclockwise')
  return `M${outerStart}${outerArc}L${pointAt(HOLE_RADIUS, end)}${innerArc}Z`
}

function getWholePath(pie: Pie) {
  const hole = pie.hasHole ? getCirclePath(pie, HOLE_RADIUS, 'counterclockwise') : ''
  return getCirclePath(pie, PIE_RADIUS, 'clockwise') + hole
}

/** Two halves, because an arc can't end where it starts. */
function getCirclePath({ x, y }: Pie, radius: number, direction: Direction) {
  const left = formatPoint(x - radius, y)
  const right = formatPoint(x + radius, y)
  return `M${left}${arcTo(right, radius, true, direction)}${arcTo(left, radius, true, direction)}Z`
}

/** `isLarge` takes the longer of the two ways to the point. */
function arcTo(point: string, radius: number, isLarge: boolean, direction: Direction) {
  return `A${radius} ${radius} 0 ${isLarge ? 1 : 0} ${direction === 'clockwise' ? 1 : 0} ${point}`
}
