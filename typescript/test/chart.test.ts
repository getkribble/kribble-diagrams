import { expect, test } from 'vitest'
import { formatTicks } from '../src/chart/format-values.ts'
import { createScale } from '../src/chart/scale.ts'
import { readChart, renderChart } from '../src/index.ts'

test.each([
  [0, 0],
  [5, 5],
  [5, 1],
  [1e15, 1e15],
  [1e9, 1e9 + 1e-7],
  [-1e15, 1e15],
])('a scale from %d to %d', (lowest, highest) => {
  const { min, max, ticks } = createScale(lowest, highest)
  expect(min).toBeLessThanOrEqual(lowest)
  expect(max).toBeGreaterThanOrEqual(highest)
  expect(ticks.length).toBeGreaterThanOrEqual(2)
  expect(ticks.length).toBeLessThanOrEqual(12)
})

test('a number that is too large', () => {
  const { min, problems } = readChart('line\nmin: 10000000000000000\nA: 1')
  expect(min).toBeUndefined()
  expect(problems).toHaveLength(1)
})

test('a dark chart only has other colours', () => {
  const chart = readChart('bar\nA: 1\nB: 2')
  const removeColours = (svg: string) => svg.replaceAll(/#[\da-f]{6}/g, '')
  const light = renderChart(chart, 'light').svg
  const dark = renderChart(chart, 'dark').svg
  expect(dark).not.toBe(light)
  expect(removeColours(dark)).toBe(removeColours(light))
})

test.each([
  ['0.001', '0.001'],
  ['0.0456', '0.046'],
  ['0.5', '0.5'],
  ['12.345', '12.35'],
  ['12345', '12.3K'],
])('the value %s is written as %s', (written, shown) => {
  expect(renderChart(readChart(`pie\nA: ${written}`), 'light').svg).toContain(shown)
})

test('values on an axis that are close together are told apart', () => {
  const labels = formatTicks(createScale(10_100, 10_150).ticks, '')
  expect(new Set(labels).size).toBe(labels.length)
  expect(formatTicks([0, 0.001, 0.002], '%')).toEqual(['0%', '0.001%', '0.002%'])
  expect(formatTicks([0, 20_000, 40_000], '$')).toEqual(['$0', '$20K', '$40K'])
})
