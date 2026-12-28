import type { Theme } from '../shapes/svg.ts'

export interface ChartColours {
  /** The background, which also separates slices and dots from what is behind them. */
  paper: string
  strongText: string
  normalText: string
  mutedText: string
  gridLine: string
  zeroLine: string
  named: Record<ColourName, string>
}

/** For series and slices without a colour, in this order. */
const AUTOMATIC_COLOURS = ['blue', 'orange', 'teal', 'yellow', 'pink', 'green', 'purple', 'red'] as const

type ColourName = (typeof AUTOMATIC_COLOURS)[number] | 'gray'

const COLOURS: Record<Theme, ChartColours> = {
  light: {
    paper: '#ffffff',
    strongText: '#1c1917',
    normalText: '#57534e',
    mutedText: '#78716c',
    gridLine: '#e7e5e4',
    zeroLine: '#d6d3d1',
    named: {
      blue: '#2a78d6',
      orange: '#eb6834',
      teal: '#1baf7a',
      yellow: '#eda100',
      pink: '#e87ba4',
      green: '#008300',
      purple: '#6250d6',
      red: '#e34948',
      gray: '#a8a29e',
    },
  },
  dark: {
    paper: '#151515',
    strongText: '#f5f5f4',
    normalText: '#d6d3d1',
    mutedText: '#a8a29e',
    gridLine: '#292524',
    zeroLine: '#57534e',
    named: {
      blue: '#3987e5',
      orange: '#d95926',
      teal: '#199e70',
      yellow: '#c98500',
      pink: '#d55181',
      green: '#008300',
      purple: '#9085e9',
      red: '#e66767',
      gray: '#78716c',
    },
  },
}

export function getChartColours(theme: Theme) {
  return COLOURS[theme]
}

export const COLOUR_NAMES = [...AUTOMATIC_COLOURS, 'gray', 'grey']

/** Reads the name of a colour, or # and 3 or 6 hex digits, which it returns as 6. */
export function findColour(word: string) {
  if (word === 'grey') return 'gray'
  if (COLOUR_NAMES.includes(word)) return word
  if (/^#[\da-f]{6}$/.test(word)) return word
  if (/^#[\da-f]{3}$/.test(word)) return word.replace(/[\da-f]/g, '$&$&')
  return undefined
}

/** `colour` is the result of findColour. When it is undefined, `index` selects the automatic colour. */
export function getHexColour({ named }: ChartColours, colour: string | undefined, index: number) {
  if (colour?.startsWith('#')) return colour
  const name = colour ?? AUTOMATIC_COLOURS[index % AUTOMATIC_COLOURS.length]!
  return named[name as ColourName]
}
