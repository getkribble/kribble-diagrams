import { escapeHtml } from '../escape-html.ts'
import type { Rect } from './path.ts'
import { getLook } from './shape-looks.ts'
import { AUTO_COLOUR, NO_COLOUR, type Shape } from './shape.ts'
import {
  formatNumber,
  getTextAttributes,
  LINE_HEIGHT,
  renderTextLines,
  type TextLook,
  THEME_COLOURS,
  type ThemeColours,
} from './svg.ts'

/** A text in a part of a shape: a section of a class, the name of a lane, or a condition of a fragment. */
export interface TextCell {
  box: Rect
  text: string
  /** The default is left-aligned. */
  isCentred?: boolean
  /** The default is vertically centred. */
  isAtTop?: boolean
  isBold?: boolean
  isItalic?: boolean
}

export const CELL_PADDING = 6
const LABEL_MARGIN = 6

/**
 * Text has the colour of the outline. A filled shape without a colour of its own is a pale note, which needs dark ink
 * on a dark page too.
 */
export function getTextColour({ stroke, fill, textColour = stroke }: Shape, { ink }: ThemeColours) {
  if (textColour !== AUTO_COLOUR) return textColour
  return fill === NO_COLOUR ? ink : THEME_COLOURS.light.ink
}

export function renderShapeLabel(shape: Shape, colour: string) {
  const { label, labelPlace, fontSize } = shape
  const labelBox = getLook(shape).getLabelBox?.(shape)
  if (!label || !labelBox) return ''

  const boxTop = labelBox.y + LABEL_MARGIN
  const boxHeight = Math.max(1, labelBox.height - 2 * LABEL_MARGIN)
  const lines = label.split('\n')
  const textHeight = lines.length * (fontSize * LINE_HEIGHT)

  const isCentred = labelPlace === 'centred'
  const isAtLeft = labelPlace === 'top-left'
  const top = isCentred ? boxTop + boxHeight / 2 - textHeight / 2 : boxTop
  const x = isAtLeft ? shape.x + labelBox.x + LABEL_MARGIN : shape.x + shape.width / 2
  const look: TextLook = { colour, fontSize, weight: isCentred ? 500 : 600, anchor: isAtLeft ? 'start' : 'middle' }
  return renderTextLines(lines, x, shape.y + top, look)
}

export function renderCells(shape: Shape, cells: TextCell[], colour: string) {
  return cells.filter((cell) => cell.text !== '').map((cell) => renderCell(shape, cell, colour)).join('')
}

function renderCell(shape: Shape, { box, text, isCentred, isAtTop, isBold, isItalic }: TextCell, colour: string) {
  const { fontSize } = shape
  const lines = text.split('\n')
  const lineSpacing = fontSize * LINE_HEIGHT
  const x = isCentred ? box.x + box.width / 2 : box.x + CELL_PADDING
  const top = isAtTop ? box.y + CELL_PADDING : box.y + box.height / 2 - (lines.length * lineSpacing) / 2

  const texts = lines.map((line, index) => {
    const isPlain = isStereotype(line)
    const attributes = getTextAttributes({
      colour,
      fontSize,
      weight: isBold && !isPlain ? 600 : 400,
      anchor: isCentred ? 'middle' : 'start',
      isItalic: isItalic && !isPlain,
    })
    const middle = top + lineSpacing * (index + 0.5)
    const at = `x="${formatNumber(shape.x + x)}" y="${formatNumber(shape.y + middle)}"`
    return `<text ${attributes} ${at}>${escapeHtml(line)}</text>`
  })
  return texts.join('')
}

/** True for a line such as «interface» or <<interface>>. */
function isStereotype(line: string) {
  return /^\s*(«.*»|<<.*>>)\s*$/s.test(line)
}
