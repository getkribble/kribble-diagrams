import type { Chart } from './chart.ts'
import type { VisibleSeries } from './render-chart.ts'

export interface Scale {
  min: number
  max: number
  ticks: number[]
}

/** For divisions that come out slightly beside a whole number. */
const ROUNDING = 1e-9

/** Has about five steps of 1, 2, 2.5 or 5 times a power of ten. */
export function createScale(lowest: number, highest: number): Scale {
  // In a smaller range, the ticks can't be told apart.
  const smallestRange = Math.max(Math.abs(lowest), Math.abs(highest)) * 1e-9
  if (highest - lowest <= smallestRange) highest = lowest + Math.max(1, 2 * smallestRange)

  const step = findRoundStep((highest - lowest) / 5)
  const first = Math.floor(lowest / step + ROUNDING)
  const last = Math.ceil(highest / step - ROUNDING)
  const ticks: number[] = []
  for (let i = first; i <= last; i++) ticks.push(i * step)
  return { min: first * step, max: last * step, ticks }
}

function findRoundStep(wanted: number) {
  let power = 1
  while (power * 10 <= wanted) power *= 10
  while (power > wanted) power /= 10
  const multiple = [1, 2, 2.5, 5].find((multiple) => wanted / power <= multiple) ?? 10
  return multiple * power
}

/** From 0 to 1. Values outside the scale are at its ends. */
export function getPartOfScale({ min, max }: Scale, value: number) {
  return (Math.min(Math.max(value, min), max) - min) / (max - min)
}

/** Includes 0, unless the limits in the text exclude it. */
export function createChartScale(chart: Chart, series: VisibleSeries[]) {
  const values = chart.isStacked
    ? chart.rows.flatMap((_, row) => getStackEnds(series.map((s) => s.values[row] ?? 0)))
    : series.flatMap((s) => s.values.filter((value) => value !== undefined))
  let lowest = chart.min ?? Math.min(0, ...values)
  let highest = chart.max ?? Math.max(0, ...values)
  if (chart.kind !== 'line') {
    // Bars and areas begin at 0.
    lowest = Math.min(lowest, 0)
    highest = Math.max(highest, 0)
  }
  return createScale(lowest, highest)
}

function getStackEnds(values: number[]) {
  let negative = 0
  let positive = 0
  for (const value of values) {
    if (value < 0) negative += value
    else positive += value
  }
  return [negative, positive]
}
