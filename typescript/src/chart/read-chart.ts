import { findClosestWord } from '../closest-word.ts'
import { readLines, trimSpaces } from '../source-lines.ts'
import { COLOUR_NAMES, findColour } from './chart-colours.ts'
import {
  type Chart,
  CHART_KINDS,
  type ChartKind,
  type ChartRow,
  type ChartSeries,
  isRound,
  MAX_SERIES,
} from './chart.ts'
import { readNumber } from './read-number.ts'

/** Text that can't be read is reported as a problem. */
export function readChart(source: string) {
  return new ChartParser().parse(source)
}

/** Above this, calculations lose whole numbers. */
const LARGEST_NUMBER = 1e15

const TOO_MANY_SERIES = `a chart draws at most ${MAX_SERIES} series`

class ChartParser {
  private readonly chart: Chart = {
    kind: 'bar',
    isStacked: false,
    isHorizontal: false,
    title: '',
    rowTitle: '',
    valueTitle: '',
    unit: '',
    series: [],
    rows: [],
    problems: [],
  }

  /** The first line is 1. */
  private line = 0
  private seriesLine?: number
  private writtenUnit = ''
  private readonly rowLines: number[] = []

  parse(source: string) {
    for (const [index, { number, text }] of readLines(source).entries()) {
      this.line = number
      const isRead = (index === 0 && this.readKind(text)) || this.readSetting(text)
      if (!isRead) this.readRow(text)
    }

    const { chart } = this
    chart.unit ||= this.writtenUnit
    if (this.seriesLine === undefined) {
      const longestRow = Math.max(0, ...chart.rows.map((row) => row.values.length))
      chart.series = Array.from({ length: longestRow }, () => ({ name: '' }))
    }
    this.checkRows()
    this.checkSeriesList()
    chart.problems.sort((a, b) => a.line - b.line)
    return chart
  }

  private report(message: string, line = this.line) {
    this.chart.problems.push({ line, message })
  }

  // ---- the kind ----

  /** Returns false when the line is something else. */
  private readKind(line: string) {
    const [word, ...options] = line.split(/[ \t]+/) as [string, ...string[]]
    const kind = findKind(word.toLowerCase())
    if (kind) {
      this.chart.kind = kind
    } else if (line.includes(':')) {
      this.report('a chart starts with its kind: bar, line, area, pie or doughnut')
      return false
    } else {
      const hint = suggest(word, CHART_KINDS) || ': bar, line, area, pie or doughnut'
      this.report(`unknown chart kind "${word}"${hint}`)
    }
    for (const option of options) this.readOption(option)
    return true
  }

  private readOption(option: string) {
    const { chart } = this
    switch (option.toLowerCase()) {
      case 'chart': // as in "pie chart"
        break
      case 'stacked':
        if (chart.kind === 'bar' || chart.kind === 'area') chart.isStacked = true
        else this.report('"stacked" is for bar and area charts')
        break
      case 'horizontal':
        if (chart.kind === 'bar') chart.isHorizontal = true
        else this.report('"horizontal" is for bar charts')
        break
      default:
        this.report(`unknown option "${option}"${suggest(option, ['stacked', 'horizontal'])}`)
    }
  }

  // ---- settings ----

  /** Reads a line such as "title: Sales". Returns false for any other line. */
  private readSetting(line: string) {
    const colon = line.indexOf(':')
    if (colon < 0) return false
    const { chart } = this
    const value = trimSpaces(line.slice(colon + 1))
    switch (trimSpaces(line.slice(0, colon))) {
      case 'title':
        chart.title = removeQuotes(value)
        return true
      case 'x':
        chart.rowTitle = removeQuotes(value)
        return true
      case 'y':
        chart.valueTitle = removeQuotes(value)
        return true
      case 'unit':
        chart.unit = removeQuotes(value)
        return true
      case 'min':
        chart.min = this.readValue(value)
        return true
      case 'max':
        chart.max = this.readValue(value)
        return true
      case 'series':
        this.readSeries(value)
        return true
      default:
        return false
    }
  }

  private readSeries(list: string) {
    this.seriesLine = this.line
    const quotes = list.split('"').length - 1
    if (quotes % 2 === 1) this.report("a quote isn't closed")
    this.chart.series = splitAtCommasOutsideQuotes(list)
      .filter((written) => written !== '')
      .map((written) => this.readNameAndColour(written))
  }

  // ---- rows ----

  /** Reads a line such as "Q1 [red]: 120, 135". */
  private readRow(line: string) {
    const colon = this.findRowColon(line)
    if (colon === undefined) return

    const { name: label, colour } = this.readRowLabel(trimSpaces(line.slice(0, colon)))
    if (!label) {
      this.report('a row needs a label')
      return
    }
    const list = trimSpaces(line.slice(colon + 1))
    const written = list ? list.split(',').map(trimSpaces) : []
    const values = written.map((value) => this.readValue(value))
    this.writtenUnit ||= written.map((value) => readNumber(value)?.unit).find(Boolean) ?? ''
    this.chart.rows.push({ label, colour, values })
    this.rowLines.push(this.line)
  }

  /** The last colon in the line, or the first one after a label in quotes. */
  private findRowColon(line: string) {
    let colon = line.lastIndexOf(':')
    if (line.startsWith('"')) {
      const closingQuote = line.indexOf('"', 1)
      if (closingQuote < 0) {
        this.report("a quote isn't closed")
        return undefined
      }
      colon = line.indexOf(':', closingQuote)
    }
    if (colon < 0) {
      this.report('a row is a label, a colon and its values, like "Q1: 120"')
      return undefined
    }
    return colon
  }

  private readRowLabel(written: string): ChartSeries {
    const closingQuote = written.startsWith('"') ? written.indexOf('"', 1) : -1
    if (closingQuote < 0) return this.readNameAndColour(written)
    const colour = trimSpaces(written.slice(closingQuote + 1))
    return { name: written.slice(1, closingQuote), colour: colour ? this.readColour(colour) : undefined }
  }

  /** Undefined when there is no number. */
  private readValue(written: string) {
    if (!written) return undefined
    const number = readNumber(written)
    if (!number) {
      this.report(`"${written}" isn't a number`)
      return undefined
    }
    if (Math.abs(number.value) > LARGEST_NUMBER) {
      this.report(`"${written}" is too large for a chart`)
      return undefined
    }
    return number.value
  }

  // ---- names and colours ----

  private readNameAndColour(written: string): ChartSeries {
    const bracket = written.indexOf('[')
    const name = bracket < 0 ? written : trimSpaces(written.slice(0, bracket))
    const words = removeQuotes(name).split(/[ \t]+/).filter(Boolean)
    return { name: words.join(' '), colour: bracket < 0 ? undefined : this.readColour(written.slice(bracket)) }
  }

  /** Reads "[red]" or "[#2a78d6]". The last of several colours counts. */
  private readColour(written: string) {
    if (!/^\[.*\]$/s.test(written)) {
      this.report(`a "[" isn't closed`)
      return undefined
    }
    let colour: string | undefined
    for (const word of written.slice(1, -1).split(/[ \t,]+/).filter(Boolean)) {
      const known = findColour(word.toLowerCase())
      if (known) colour = known
      else this.report(`unknown colour "${word}"${suggest(word, COLOUR_NAMES)}`)
    }
    return colour
  }

  // ---- checks ----

  /** A chart without a list of series reports too many values only once. */
  private checkRows() {
    const { rows } = this.chart
    const firstWithTooMany = rows.find((row) => row.values.length > MAX_SERIES)
    const firstWithSeveral = rows.find((row) => row.values.length > 1)
    for (const [index, row] of rows.entries()) {
      const line = this.rowLines[index]
      if (this.seriesLine !== undefined) {
        this.checkValueCount(row, line)
      } else {
        if (row === firstWithTooMany) this.report(TOO_MANY_SERIES, line)
        if (row === firstWithSeveral && isRound(this.chart)) this.report(this.describeOneSeries(), line)
      }
      this.checkSlice(row, line)
    }
  }

  private checkValueCount({ label, values }: ChartRow, line?: number) {
    const seriesCount = this.chart.series.length
    if (values.length > seriesCount) this.report(`"${label}" has ${values.length} values for ${seriesCount} series`, line)
  }

  private checkSlice({ values, colour }: ChartRow, line?: number) {
    const { chart } = this
    if (isRound(chart) && (values[0] ?? 0) < 0) this.report("a slice can't be negative", line)

    const allowsColours = isRound(chart) || (chart.kind === 'bar' && chart.series.length <= 1)
    if (colour && !allowsColours) {
      this.report('row colours are for pies, doughnuts and bar charts with one series', line)
    }
  }

  private checkSeriesList() {
    if (this.seriesLine === undefined) return
    const { chart } = this
    if (chart.series.length > MAX_SERIES) this.report(TOO_MANY_SERIES, this.seriesLine)
    if (chart.series.length > 1 && isRound(chart)) this.report(this.describeOneSeries(), this.seriesLine)
  }

  private describeOneSeries() {
    return `a ${this.chart.kind} draws one series, the first`
  }
}

function splitAtCommasOutsideQuotes(text: string) {
  const pieces: string[] = []
  let start = 0
  let isInQuotes = false
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') isInQuotes = !isInQuotes
    if (text[i] === ',' && !isInQuotes) {
      pieces.push(text.slice(start, i))
      start = i + 1
    }
  }
  return [...pieces, text.slice(start)].map(trimSpaces)
}

/** Also knows "donut" and the plurals. */
function findKind(word: string): ChartKind | undefined {
  if (word === 'donut' || word === 'donuts') return 'doughnut'
  const singular = word.replace(/s$/, '')
  return CHART_KINDS.find((kind) => kind === singular)
}

function suggest(word: string, knownWords: readonly string[]) {
  const closest = findClosestWord(word.toLowerCase(), knownWords)
  return closest ? ` (did you mean "${closest}"?)` : ''
}

function removeQuotes(text: string) {
  return /^".*"$/s.test(text) ? text.slice(1, -1) : text
}
