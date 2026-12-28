// Names in the text of a diagram, and the parts beside them. Signs inside quotes and brackets have no meaning.

import { collapseSpaces } from './diagram-parser.ts'
import { findOperators, type Operator, type OperatorSet } from './operators.ts'
import { readStyle, type Style } from './styles.ts'

export type Report = (message: string) => void

export interface WrittenName {
  text: string
  style: Style
  /** A quoted text between the name and an operator, such as the 1 in A "1" -> B. */
  startLabel: string
  /** The same after an operator, as in A -> "1" B. */
  endLabel: string
}

/** End labels are only allowed after an operator, and start labels before one. */
interface Surroundings {
  isAfterOperator: boolean
  isBeforeOperator: boolean
}

const ALONE: Surroundings = { isAfterOperator: false, isBeforeOperator: false }

export function readNames(text: string, report: Report, surroundings = ALONE) {
  const parts = splitAtCommas(text)
  const names: WrittenName[] = []
  for (const part of parts) {
    const name = readName(part, report, surroundings)
    if (name) names.push(name)
    else if (parts.length > 1) report('missing name')
  }
  return names
}

/** In any order. A colour starts after a space, and a # elsewhere is part of a name. */
const NAME_PARTS = [
  /"(?<quoted>[^"]*)(?<closingQuote>"?)/,
  /\[(?<style>[^\]]*)(?<closingBracket>\]?)/,
  /(?<![^ \t])(?<colour>#[a-zA-Z\d]+)/,
  /(?<words>[^ \t"[](?:(?!(?<=[ \t])#[a-zA-Z\d])[^"[])*)/,
]
const NAME_PART = new RegExp(NAME_PARTS.map(({ source }) => source).join('|'), 'g')

/** The name can be in quotes, with its [style], #colour and end labels. */
function readName(text: string, report: Report, { isAfterOperator, isBeforeOperator }: Surroundings) {
  let style: Style = {}
  const words: string[] = []
  const quotesBefore: string[] = []
  const quotesAfter: string[] = []
  for (const { groups: part = {} } of text.matchAll(NAME_PART)) {
    if (part.quoted !== undefined) {
      if (!part.closingQuote) report('missing closing quote')
      const quotes = words.length === 0 ? quotesBefore : quotesAfter
      quotes.push(part.quoted)
    } else if (part.style !== undefined) {
      if (!part.closingBracket) report('missing ]')
      style = { ...style, ...readStyle(part.style, report) }
    } else if (part.colour !== undefined) {
      style = { ...style, ...readStyle(part.colour, report) }
    } else {
      words.push(part.words!)
    }
  }

  const name: WrittenName = { text: collapseSpaces(words.join(' ')), style, startLabel: '', endLabel: '' }
  if (words.length > 0) {
    name.endLabel = readEndLabel(quotesBefore, isAfterOperator, 'end labels go right after an arrow: A -> "1" B', report)
    name.startLabel = readEndLabel(quotesAfter, isBeforeOperator, 'start labels go right before an arrow: A "1" -> B', report)
  } else {
    const [quoted = '', ...others] = quotesBefore
    name.text = collapseSpaces(quoted)
    for (const _ of others) report('unexpected quoted text')
  }
  return name.text ? name : undefined
}

/** Returns the only label. Others are a problem, and so are all without an operator beside them. */
function readEndLabel(quoted: string[], isNextToOperator: boolean, problem: string, report: Report) {
  let label = ''
  for (const text of quoted) {
    if (isNextToOperator && !label) label = text
    else report(problem)
  }
  return label
}

/** `after` is undefined without a colon. */
export function cutAtColon(text: string): { before: string; after?: string } {
  const colon = hideQuotesAndBrackets(text).indexOf(':')
  return colon < 0 ? { before: text } : { before: text.slice(0, colon), after: text.slice(colon + 1) }
}

function splitAtCommas(text: string) {
  const commas = [...hideQuotesAndBrackets(text).matchAll(/,/g)].map(({ index }) => index)
  const starts = [0, ...commas.map((comma) => comma + 1)]
  return starts.map((start, index) => text.slice(start, commas[index]))
}

export interface WrittenOperator {
  text: string
  operator: Operator
}

/** There is always one more text than operators. */
export function splitAtOperators(statement: string, set: OperatorSet) {
  const texts: string[] = []
  const operators: WrittenOperator[] = []
  let start = 0
  for (const { index, text, operator } of findOperators(hideQuotesAndBrackets(statement), set)) {
    texts.push(statement.slice(start, index))
    operators.push({ text, operator })
    start = index + text.length
  }
  return { texts: [...texts, statement.slice(start)], operators }
}

/** Overwrites the contents with quotes or brackets, so that every sign that is left counts. */
function hideQuotesAndBrackets(text: string) {
  return text.replace(/"[^"]*"?|\[[^\]]*\]?/g, (hidden) => hidden[0]!.repeat(hidden.length))
}
