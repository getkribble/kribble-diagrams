import { LINE_HEIGHT } from '../shapes/svg.ts'
import { measureLines } from '../shapes/text-width.ts'

export const NAME_FONT_SIZE = 16
export const LABEL_FONT_SIZE = 14
export const CLASS_FONT_SIZE = 14

/** The label has one or more lines. The size of an empty one is 0. */
export function measureLabel(label: string) {
  if (!label) return { width: 0, height: 0 }
  const lines = label.split('\n')
  return { width: measureLines(lines, LABEL_FONT_SIZE, true), height: lines.length * LABEL_FONT_SIZE * LINE_HEIGHT }
}

/** Breaks at spaces. A line is only wider than maxWidth when a single word is. */
export function wrapName(name: string, maxWidth: number) {
  const [firstWord = '', ...words] = name.split(' ')
  const lines = [firstWord]
  for (const word of words) {
    const longer = `${lines.at(-1)} ${word}`
    if (measureLines([longer], NAME_FONT_SIZE, false) > maxWidth) lines.push(word)
    else lines[lines.length - 1] = longer
  }
  return lines
}
