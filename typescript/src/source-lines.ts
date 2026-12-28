/** Cuts off a comment: a # with a space, or nothing, on both sides, unless it is in double quotes. */
export function removeComment(line: string) {
  let isInQuotes = false
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') isInQuotes = !isInQuotes
    if (line[i] === '#' && !isInQuotes && isSpaceOrEnd(line[i - 1]) && isSpaceOrEnd(line[i + 1])) return line.slice(0, i)
  }
  return line
}

function isSpaceOrEnd(character: string | undefined) {
  return character === undefined || character === ' ' || character === '\t'
}

/** Not empty, and without its comment and indentation. */
export interface SourceLine {
  /** The first is 1. */
  number: number
  indent: number
  text: string
  opensBlock: boolean
}

export function readLines(source: string) {
  const lines: SourceLine[] = []
  for (const [index, written] of source.split('\n').entries()) {
    const line = removeComment(written.replace(/\r$/, ''))
    const text = trimSpaces(line)
    if (!text) continue
    const indent = line.search(/[^ \t]/)
    const previous = lines.at(-1)
    if (previous) previous.opensBlock = indent > previous.indent
    lines.push({ number: index + 1, indent, text, opensBlock: false })
  }
  return lines
}

export function trimSpaces(text: string) {
  return text.replace(/^[ \t\r]+|[ \t\r]+$/g, '')
}
