/** In the order in which messages name them. */
export const CHART_KINDS = ['bar', 'line', 'area', 'pie', 'doughnut'] as const

export type ChartKind = (typeof CHART_KINDS)[number]

export interface Chart {
  kind: ChartKind
  isStacked: boolean
  isHorizontal: boolean
  title: string
  rowTitle: string
  valueTitle: string
  unit: string
  /** The limits of the axis with the values. Undefined for automatic ones. */
  min?: number
  max?: number
  series: ChartSeries[]
  rows: ChartRow[]
  problems: ChartProblem[]
}

export interface ChartSeries {
  name: string
  /** A name or hex colour, or undefined for the automatic one. */
  colour?: string
}

export interface ChartRow {
  label: string
  colour?: string
  /** Undefined where a value is missing. */
  values: (number | undefined)[]
}

/** The rest of the chart is still drawn. */
export interface ChartProblem {
  /** The first line is 1. */
  line: number
  message: string
}

/** Also the limit for the slices of a pie. */
export const MAX_SERIES = 8

export function isRound({ kind }: Chart) {
  return kind === 'pie' || kind === 'doughnut'
}
