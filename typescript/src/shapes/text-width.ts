// Text is measured without fonts, so that a drawing is the same on every computer.

/** The widths of the characters 32 to 126 in the font Inter, at 100 pixels. */
const REGULAR_WIDTHS = [
  25, 22, 40, 60, 61, 84, 61, 25, 30, 30, 47, 63, 22, 43, 22, 33, 61, 36, 56, 60, 62, 58, 58, 52, 58, 58, 22, 22, 63,
  63, 63, 52, 97, 65, 64, 72, 69, 58, 55, 73, 71, 23, 53, 63, 54, 86, 71, 75, 61, 75, 63, 61, 61, 70, 65, 95, 65, 64,
  61, 30, 33, 30, 44, 45, 24, 52, 57, 52, 57, 54, 31, 57, 55, 21, 21, 51, 21, 84, 55, 55, 57, 57, 32, 47, 31, 55, 51,
  75, 51, 51, 48, 38, 30, 38, 63,
]

const SEMIBOLD_WIDTHS = [
  23, 24, 45, 62, 64, 91, 63, 27, 32, 32, 51, 65, 24, 44, 24, 35, 64, 38, 59, 61, 64, 59, 61, 54, 60, 61, 24, 24, 65,
  65, 65, 55, 100, 69, 64, 72, 70, 60, 57, 73, 71, 25, 55, 67, 55, 88, 72, 75, 63, 75, 64, 64, 63, 70, 69, 98, 68, 67,
  63, 32, 35, 32, 45, 47, 28, 54, 59, 54, 59, 55, 35, 59, 57, 23, 23, 54, 23, 87, 57, 57, 59, 59, 36, 50, 35, 57, 54,
  80, 53, 54, 51, 42, 33, 42, 65,
]

const FIRST_CHARACTER = 32
/** Scripts with square characters, such as Chinese, begin at this code. */
const FIRST_SQUARE_CHARACTER = 0x2e80
const SQUARE_WIDTH = 100
/** Letters that aren't in the lists, such as ű. */
const OTHER_WIDTH = 58
const OTHER_SEMIBOLD_WIDTH = 62

/** In pixels, close to the width in a browser. */
export function getTextWidth(line: string, fontSize: number, isSemibold: boolean) {
  let width = 0
  for (const character of line) width += getCharacterWidth(character.codePointAt(0)!, isSemibold)
  return (width * fontSize) / 100
}

function getCharacterWidth(code: number, isSemibold: boolean) {
  if (code >= FIRST_SQUARE_CHARACTER) return SQUARE_WIDTH
  const listed = (isSemibold ? SEMIBOLD_WIDTHS : REGULAR_WIDTHS)[code - FIRST_CHARACTER]
  return listed ?? (isSemibold ? OTHER_SEMIBOLD_WIDTH : OTHER_WIDTH)
}

export function measureLines(lines: string[], fontSize: number, isSemibold: boolean) {
  return Math.max(0, ...lines.map((line) => Math.ceil(getTextWidth(line, fontSize, isSemibold))))
}
