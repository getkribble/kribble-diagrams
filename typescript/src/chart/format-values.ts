import { CURRENCY_SIGNS } from './read-number.ts'

/** Large numbers are shortened, as in "12.5K". */
const MAGNITUDES = [
  { size: 1e3, suffix: 'K' },
  { size: 1e6, suffix: 'M' },
  { size: 1e9, suffix: 'B' },
] as const

const WHOLE = { size: 1, suffix: '' }

type Magnitude = (typeof MAGNITUDES)[number]

const FIRST_SHORTENED = 1e4

/** The precision of a number allows hardly more. */
const MAX_DECIMALS = 12

/** Writes a value with its unit: "1,284", "$12.5K" or "3.2M kg". */
export function formatValue(value: number, unit: string) {
  const size = Math.abs(value)
  if (size < FIRST_SHORTENED) return addUnit(value, formatSmall(size), unit)

  let magnitude = findMagnitude(size)
  const next = MAGNITUDES[MAGNITUDES.indexOf(magnitude) + 1]
  // 999.96K would round to 1,000K. This writes 1M.
  if (next && getTenths(size, magnitude) >= 10_000) magnitude = next
  return addUnit(value, shorten(size, magnitude), unit)
}

/** All ticks have the same magnitude, and as many decimals as tell them apart. */
export function formatTicks(ticks: number[], unit: string) {
  const largest = Math.max(...ticks.map(Math.abs))
  const magnitude = largest < FIRST_SHORTENED ? WHOLE : findMagnitude(largest)
  const fewestDecimals = magnitude === WHOLE ? 2 : 1
  let texts: string[] = []
  for (let decimals = fewestDecimals; decimals <= MAX_DECIMALS; decimals++) {
    texts = ticks.map((tick) => {
      const digits = addThousandsCommas(round(Math.abs(tick) / magnitude.size, decimals))
      return addUnit(tick, tick === 0 ? '0' : digits + magnitude.suffix, unit)
    })
    if (new Set(texts).size === ticks.length) break
  }
  return texts
}

/** Rounded to tenths. */
export function formatPercent(value: number, total: number) {
  return `${Math.round((value / total) * 1000) / 10}%`
}

function findMagnitude(size: number): Magnitude {
  return MAGNITUDES.findLast((magnitude) => size >= magnitude.size) ?? MAGNITUDES[0]
}

function getTenths(size: number, magnitude: Magnitude) {
  return Math.round((size / magnitude.size) * 10)
}

function shorten(size: number, magnitude: Magnitude) {
  return addThousandsCommas(getTenths(size, magnitude) / 10) + magnitude.suffix
}

/** Two decimals, or two digits of a number below 1, because 0.001 isn't 0. */
function formatSmall(size: number) {
  return addThousandsCommas(size < 1 ? Number(size.toPrecision(2)) : round(size, 2))
}

function round(size: number, decimals: number) {
  return Number(size.toFixed(decimals))
}

function addThousandsCommas(size: number) {
  return String(size).replace(/^\d+/, (whole) => whole.replace(/\B(?=(\d{3})+$)/g, ','))
}

function addUnit(value: number, digits: string, unit: string) {
  const sign = value < 0 && digits !== '0' ? '-' : ''
  if (CURRENCY_SIGNS.includes(unit)) return sign + unit + digits
  if (unit === '' || unit === '%') return sign + digits + unit
  return `${sign}${digits} ${unit}`
}
