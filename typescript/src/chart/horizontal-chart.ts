import {
  BAR_GAP,
  type BarBox,
  drawBar,
  getBarBox,
  getBarsOfRow,
  getBarsPerRow,
  getHorizontalBarPath,
  hasOneBarPerRow,
} from './bars.ts'
import { measureText, measureWidest, renderLabel, renderLine, shortenText } from './chart-svg.ts'
import { formatTicks, formatValue } from './format-values.ts'
import { CHART_WIDTH, type ChartDrawing, drawBottomAxisTitle, drawLegend, drawTopAxisTitle } from './render-chart.ts'
import { createChartScale, getPartOfScale, type Scale } from './scale.ts'

const MAX_ROW_LABEL_WIDTH = 200

const ROW_MARGIN = 7

interface HorizontalPlot {
  scale: Scale
  top: number
  bottom: number
  getX(value: number): number
}

export function drawHorizontalBars(drawing: ChartDrawing) {
  const { chart, colours, series, svg } = drawing
  drawLegend(drawing)
  drawTopAxisTitle(drawing, chart.rowTitle)

  const scale = createChartScale(chart, series)
  const tickLabels = formatTicks(scale.ticks, chart.unit)
  const barCount = getBarsPerRow(drawing)
  const thickness = barCount === 1 ? 20 : 14
  const rowHeight = barCount * thickness + (barCount - 1) * BAR_GAP + 2 * ROW_MARGIN
  const widestLabel = measureWidest(chart.rows.map((row) => row.label))
  const left = Math.ceil(Math.min(MAX_ROW_LABEL_WIDTH, widestLabel)) + 12
  const right = getPlotEnd(drawing, tickLabels)
  const top = drawing.top + 4
  const plot: HorizontalPlot = {
    scale,
    top,
    bottom: top + chart.rows.length * rowHeight,
    getX: (value) => left + getPartOfScale(scale, value) * (right - left),
  }

  drawGrid(drawing, plot, tickLabels)
  for (const [row, { label }] of chart.rows.entries()) {
    const rowTop = top + row * rowHeight
    const text = shortenText(label, MAX_ROW_LABEL_WIDTH)
    const y = rowTop + rowHeight / 2 + 4
    svg.push(renderLabel({ text, x: left - 12, y, colour: colours.mutedText, anchor: 'end' }))
    for (const bar of getBarsOfRow(drawing, row)) {
      const side = rowTop + ROW_MARGIN + bar.position * (thickness + BAR_GAP)
      const box = getBarBox(bar, side, thickness, plot.getX)
      drawBar(drawing, row, bar, getHorizontalBarPath(box))
      if (hasOneBarPerRow(drawing)) drawValueBesideBar(drawing, bar.value, box)
    }
  }
  return drawBottomAxisTitle(drawing, chart.valueTitle, left + (right - left) / 2, plot.bottom)
}

/** Leaves room at the right for half of the last tick's label, and for the values beside the bars. */
function getPlotEnd(drawing: ChartDrawing, tickLabels: string[]) {
  const { chart, series } = drawing
  const end = CHART_WIDTH - Math.ceil(measureText(tickLabels.at(-1)!) / 2) - 2
  if (!hasOneBarPerRow(drawing)) return end
  const values = series[0]!.values.filter((value) => value !== undefined).map((value) => formatValue(value, chart.unit))
  return Math.min(end, CHART_WIDTH - Math.ceil(measureWidest(values)) - 8)
}

/** Labels that don't fit next to each other are left out. */
function drawGrid({ colours, svg }: ChartDrawing, { scale, top, bottom, getX }: HorizontalPlot, tickLabels: string[]) {
  const { ticks } = scale
  const spacing = getX(ticks[1]!) - getX(ticks[0]!)
  const step = Math.max(1, Math.ceil((measureWidest(tickLabels) + 8) / spacing))
  for (const [index, tick] of ticks.entries()) {
    const x = getX(tick)
    svg.push(renderLine({ x1: x, x2: x, y1: top, y2: bottom }, tick === 0 ? colours.zeroLine : colours.gridLine))
    if (index % step === 0) {
      const text = tickLabels[index]!
      svg.push(renderLabel({ text, x, y: bottom + 18, colour: colours.mutedText, anchor: 'middle' }))
    }
  }
}

function drawValueBesideBar(drawing: ChartDrawing, value: number, { side, thickness, end }: BarBox) {
  const { chart, colours, svg } = drawing
  const isNegative = value < 0
  const x = isNegative ? end - 6 : end + 6
  const y = side + thickness / 2 + 4
  const text = formatValue(value, chart.unit)
  svg.push(renderLabel({ text, x, y, colour: colours.normalText, anchor: isNegative ? 'end' : undefined }))
}
