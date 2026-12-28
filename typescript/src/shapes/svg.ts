import { escapeHtml } from '../escape-html.ts'

export type Theme = 'light' | 'dark'

/** The size is in CSS pixels. */
export interface Picture {
  /** Empty when there is nothing to draw. */
  svg: string
  width: number
  height: number
}

export interface ThemeColours {
  ink: string
  paper: string
}

export const THEME_COLOURS: Record<Theme, ThemeColours> = {
  light: { ink: '#1f2937', paper: '#ffffff' },
  dark: { ink: '#e5e7eb', paper: '#1a1a1a' },
}

export type StrokeStyle = 'solid' | 'dashed' | 'dotted'

/** As a part of the font size. */
export const LINE_HEIGHT = 1.2

const FONT_FAMILY = escapeHtml('"Inter Variable", Inter, system-ui, sans-serif')

export interface TextLook {
  colour: string
  fontSize: number
  weight: number
  anchor: 'start' | 'middle'
  isItalic?: boolean
}

export function getTextAttributes({ colour, fontSize, weight, anchor, isItalic }: TextLook) {
  const font = `font-family='${FONT_FAMILY}' font-size="${formatNumber(fontSize)}" font-weight="${weight}"`
  const style = isItalic ? ' font-style="italic"' : ''
  return `opacity="1" fill="${colour}" ${font}${style} text-anchor="${anchor}" dominant-baseline="middle"`
}

/** `top` is where the first line begins. */
export function renderTextLines(lines: string[], x: number, top: number, look: TextLook) {
  const spans = lines.map((line, index) => {
    const middle = top + look.fontSize * LINE_HEIGHT * (index + 0.5)
    return `<tspan x="${formatNumber(x)}" y="${formatNumber(middle)}">${escapeHtml(line)}</tspan>`
  })
  return `<text ${getTextAttributes(look)}>${spans.join('')}</text>`
}

/** Empty for a solid stroke. */
export function getDashAttribute(style: StrokeStyle, strokeWidth: number) {
  switch (style) {
    case 'dashed':
      return ` stroke-dasharray="${formatNumber(strokeWidth * 4)} ${formatNumber(strokeWidth * 3)}"`
    case 'dotted':
      return ` stroke-dasharray="${formatNumber(strokeWidth * 0.5)} ${formatNumber(strokeWidth * 2)}"`
    case 'solid':
      return ''
  }
}

/** Rounded to hundredths to keep the SVG small. */
export function formatNumber(value: number) {
  const hundredths = Math.sign(value) * Math.round(Math.abs(value) * 100)
  return String(hundredths / 100 || 0) // not "-0"
}

/** FNV-1a. */
export function hash(text: string) {
  let value = 0x811c9dc5
  for (const byte of new TextEncoder().encode(text)) value = Math.imul(value ^ byte, 0x01000193)
  return value >>> 0
}
