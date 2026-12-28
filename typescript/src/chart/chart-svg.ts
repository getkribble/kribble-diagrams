import { escapeHtml } from '../escape-html.ts'
import { formatNumber } from '../shapes/svg.ts'
import { getTextWidth } from '../shapes/text-width.ts'

export interface Font {
  size: number
  isSemibold: boolean
}

export const NORMAL_FONT: Font = { size: 12, isSemibold: false }
export const TITLE_FONT: Font = { size: 15, isSemibold: true }

export interface Label {
  text: string
  x: number
  /** The baseline. */
  y: number
  colour: string
  /** Which part of the text is at x. The default is the start. */
  anchor?: 'middle' | 'end'
  font?: Font
}

export function renderLabel({ text, x, y, colour, anchor, font }: Label) {
  const anchorAttribute = anchor ? ` text-anchor="${anchor}"` : ''
  const fontAttributes = font ? ` font-size="${font.size}" font-weight="${font.isSemibold ? 600 : 400}"` : ''
  const attributes = `fill="${colour}"${anchorAttribute}${fontAttributes}`
  return `<text x="${formatNumber(x)}" y="${formatNumber(y)}" ${attributes}>${escapeHtml(text)}</text>`
}

export function renderLine(line: { x1: number; x2: number; y1: number; y2: number }, colour: string) {
  const x = `x1="${formatNumber(line.x1)}" x2="${formatNumber(line.x2)}"`
  const y = `y1="${formatNumber(line.y1)}" y2="${formatNumber(line.y2)}"`
  return `<line ${x} ${y} stroke="${colour}"/>`
}

export function renderLegendSquare(x: number, y: number, colour: string) {
  return `<rect x="${formatNumber(x)}" y="${formatNumber(y)}" width="10" height="10" rx="2" fill="${colour}"/>`
}

export function formatPoint(x: number, y: number) {
  return `${formatNumber(x)} ${formatNumber(y)}`
}

export function measureText(text: string, { size, isSemibold } = NORMAL_FONT) {
  return getTextWidth(text, size, isSemibold)
}

export function measureWidest(texts: string[]) {
  return Math.max(0, ...texts.map((text) => measureText(text)))
}

/** Cuts the text off with "…" where it gets too wide. Empty when not even one character fits. */
export function shortenText(text: string, maxWidth: number, font = NORMAL_FONT) {
  if (measureText(text, font) <= maxWidth) return text
  const characters = [...text]
  for (let length = characters.length - 1; length > 0; length--) {
    const short = `${characters.slice(0, length).join('').replace(/[ \t]+$/, '')}…`
    if (measureText(short, font) <= maxWidth) return short
  }
  return ''
}
