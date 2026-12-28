import { escapeHtml } from '../escape-html.ts'
import { formatNumber, type Picture, type Theme } from '../shapes/svg.ts'
import { type ChartColours, getChartColours, getHexColour } from './chart-colours.ts'
import { measureText, NORMAL_FONT, renderLabel, renderLegendSquare, shortenText, TITLE_FONT } from './chart-svg.ts'
import { type Chart, isRound, MAX_SERIES } from './chart.ts'
import { drawHorizontalBars } from './horizontal-chart.ts'
import { drawPie } from './pie-chart.ts'
import { drawVerticalChart } from './vertical-chart.ts'

/** In pixels, the width of the text on a page. The height depends on the chart. */
export const CHART_WIDTH = 720

export interface VisibleSeries {
  name: string
  colour: string
  /** One for each row, undefined where it is missing. */
  values: (number | undefined)[]
}

export interface ChartDrawing {
  chart: Chart
  colours: ChartColours
  series: VisibleSeries[]
  svg: string[]
  top: number
}

export function renderChart(chart: Chart, theme: Theme): Picture {
  const colours = getChartColours(theme)
  const drawing: ChartDrawing = { chart, colours, series: getVisibleSeries(chart, colours), svg: [], top: 0 }
  drawTitle(drawing)
  const height = formatNumber(drawPlot(drawing))

  const size = `viewBox="0 0 ${CHART_WIDTH} ${height}" width="${CHART_WIDTH}" height="${height}"`
  const font = `font-family="Inter, system-ui, sans-serif" font-size="${NORMAL_FONT.size}"`
  // For screen readers.
  const label = chart.title || `${chart.kind[0]!.toUpperCase()}${chart.kind.slice(1)} chart`
  const attributes = `${size} ${font} role="img" aria-label="${escapeHtml(label)}"`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${drawing.svg.join('')}</svg>`
  return { svg, width: CHART_WIDTH, height: Number(height) }
}

function drawPlot(drawing: ChartDrawing) {
  const { chart, series } = drawing
  if (isRound(chart)) return drawPie(drawing)
  const hasValues = series.some(({ values }) => values.some((value) => value !== undefined))
  if (!hasValues) return drawNoData(drawing)
  return chart.isHorizontal ? drawHorizontalBars(drawing) : drawVerticalChart(drawing)
}

function getVisibleSeries({ series, rows }: Chart, colours: ChartColours): VisibleSeries[] {
  const shown = series.slice(0, MAX_SERIES)
  return shown.map(({ name, colour }, index) => ({
    name: name || (shown.length > 1 ? `Series ${index + 1}` : ''),
    colour: getHexColour(colours, colour, index),
    values: rows.map((row) => row.values[index]),
  }))
}

function drawTitle(drawing: ChartDrawing) {
  const { title } = drawing.chart
  if (!title) return
  const text = shortenText(title, CHART_WIDTH, TITLE_FONT)
  drawing.svg.push(renderLabel({ text, x: 0, y: 17, colour: drawing.colours.strongText, font: TITLE_FONT }))
  drawing.top = 30
}

export function drawNoData({ svg, colours, top }: ChartDrawing) {
  const label = { text: 'No data', x: CHART_WIDTH / 2, y: top + 44, colour: colours.mutedText }
  svg.push(renderLabel({ ...label, anchor: 'middle' }))
  return top + 72
}

const LEGEND_TEXT_START = 16
const LEGEND_GAP = 16
const LEGEND_LINE_SPACING = 18

export function drawLegend(drawing: ChartDrawing) {
  const { colours, series, svg } = drawing
  if (series.length < 2) return
  let x = 0
  let y = drawing.top
  for (const { name, colour } of series) {
    const text = shortenText(name, CHART_WIDTH - LEGEND_TEXT_START)
    const width = LEGEND_TEXT_START + measureText(text)
    if (x > 0 && x + width > CHART_WIDTH) {
      x = 0
      y += LEGEND_LINE_SPACING
    }
    svg.push(renderLegendSquare(x, y + 2, colour))
    svg.push(renderLabel({ text, x: x + LEGEND_TEXT_START, y: y + 11, colour: colours.normalText }))
    x += width + LEGEND_GAP
  }
  drawing.top = y + LEGEND_LINE_SPACING + 6
}

/** The title of the left axis stands above it. */
export function drawTopAxisTitle(drawing: ChartDrawing, title: string) {
  if (!title) return
  const text = shortenText(title, CHART_WIDTH)
  drawing.svg.push(renderLabel({ text, x: 0, y: drawing.top + 11, colour: drawing.colours.mutedText }))
  drawing.top += 20
}

/** Returns the height of the whole chart. */
export function drawBottomAxisTitle({ svg, colours }: ChartDrawing, title: string, middle: number, plotBottom: number) {
  if (!title) return plotBottom + 26
  const text = shortenText(title, CHART_WIDTH)
  svg.push(renderLabel({ text, x: middle, y: plotBottom + 42, colour: colours.mutedText, anchor: 'middle' }))
  return plotBottom + 50
}
