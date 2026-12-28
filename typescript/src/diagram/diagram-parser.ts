import { readLines, type SourceLine, trimSpaces } from '../source-lines.ts'
import { type DiagramProblem, type Direction, DIRECTIONS } from './model.ts'

/** A block is a line that holds the indented lines after it. */
export abstract class DiagramParser<Block extends { indent: number }> {
  protected readonly problems: DiagramProblem[] = []
  protected isHandDrawn = true
  protected direction: Direction = 'down'
  /** The innermost block is the last. */
  protected readonly openBlocks: Block[] = []
  protected lineNumber = 0

  protected abstract readLine(line: SourceLine): void

  protected readAll(source: string) {
    for (const line of readLines(source)) {
      this.lineNumber = line.number
      this.readLine(line)
    }
    while (this.openBlocks.length > 0) this.closeBlock()
  }

  protected closeBlock() {
    this.openBlocks.pop()
  }

  protected readonly report = (message: string) => {
    this.problems.push({ line: this.lineNumber, message })
  }

  /** Reads "direction: ..." or "look: ...". Returns false for any other line. */
  protected readSetting(text: string) {
    const match = /^(direction|look)[ \t]*:(.*)$/s.exec(text)
    if (!match) return false
    const value = trimSpaces(match[2]!)
    if (match[1] === 'look') {
      if (value === 'hand-drawn' || value === 'clean') this.isHandDrawn = value === 'hand-drawn'
      else this.report('look is hand-drawn or clean')
    } else {
      const direction = DIRECTIONS.find((known) => known === value)
      if (direction) this.direction = direction
      else this.report('direction is down, right, up or left')
    }
    return true
  }
}

export function collapseSpaces(text: string) {
  return trimSpaces(text).replace(/[ \t]+/g, ' ')
}

/** Cuts a word and the spaces after it off the start. Undefined when the text doesn't start with it. */
export function cutWord(text: string, word: string) {
  const rest = text.startsWith(word) ? text.slice(word.length) : ''
  return /^[ \t]/.test(rest) ? rest.replace(/^[ \t]+/, '') : undefined
}

/** A \n in the text after a colon starts a new line. */
export function readLabel(text: string) {
  return trimSpaces(text).replaceAll('\\n', '\n')
}
