// The brackets after a name, such as [cylinder, blue].

import { findClosestWord } from '../closest-word.ts'
import { AUTO_COLOUR, NO_COLOUR } from '../shapes/shape.ts'
import type { StrokeStyle } from '../shapes/svg.ts'
import type { Report } from './names.ts'

export interface Style {
  shape?: string
  /** A name from NAMED_COLOURS, or # and 6 hex digits. */
  colour?: string
  stroke?: StrokeStyle
  isThick?: boolean
}

const SHAPE_WORDS = [
  'box', 'square', 'circle', 'ellipse', 'diamond', 'cylinder', 'queue', 'cloud', 'document', 'person', 'actor', 'note',
  'component', 'package', 'folder', 'text', 'usecase', 'start', 'end', 'flow end', 'action', 'decision', 'fork', 'join',
  'object', 'boundary', 'group',
]

const SHAPE_SYNONYMS: Record<string, string> = { actor: 'person', ellipse: 'circle', folder: 'package' }

const NAMED_COLOURS: Record<string, { stroke: string; fill: string }> = {
  red: { stroke: '#e03131', fill: '#ffe3e3' },
  orange: { stroke: '#e8590c', fill: '#ffe8cc' },
  yellow: { stroke: '#f08c00', fill: '#fff3bf' },
  green: { stroke: '#2f9e44', fill: '#d3f9d8' },
  teal: { stroke: '#0c8599', fill: '#c5f6fa' },
  blue: { stroke: '#1971c2', fill: '#d0ebff' },
  purple: { stroke: '#7048e8', fill: '#e5dbff' },
  pink: { stroke: '#c2255c', fill: '#ffdeeb' },
  gray: { stroke: '#495057', fill: '#e9ecef' },
}

const COLOUR_WORDS = Object.keys(NAMED_COLOURS)

export function readStyle(text: string, report: Report) {
  let style: Style = {}
  for (const part of text.toLowerCase().split(',')) {
    const words = part.split(/[ \t]+/).filter(Boolean)
    // "flow end" is a single style word.
    const phrase = words.join(' ')
    for (const word of SHAPE_WORDS.includes(phrase) ? [phrase] : words) {
      style = { ...style, ...readStyleWord(word, report) }
    }
  }
  return style
}

function readStyleWord(word: string, report: Report): Style {
  if (word.startsWith('#')) return readColour(word.slice(1), report)
  if (SHAPE_WORDS.includes(word)) return { shape: SHAPE_SYNONYMS[word] ?? word }
  if (COLOUR_WORDS.includes(word)) return { colour: word }
  if (word === 'dashed' || word === 'dotted') return { stroke: word }
  if (word === 'thick') return { isThick: true }
  const known = [...SHAPE_WORDS, ...COLOUR_WORDS, 'dashed', 'dotted', 'thick']
  report(`unknown shape or style "${word}"${suggest(word, known)}`)
  return {}
}

/** Reads the hex digits or the name after a #. */
function readColour(written: string, report: Report): Style {
  const isHex = /^[\da-f]+$/.test(written)
  if (isHex && written.length === 6) return { colour: `#${written}` }
  if (isHex && written.length === 3) return { colour: `#${written.replace(/./g, '$&$&')}` }
  if (COLOUR_WORDS.includes(written)) return { colour: written }
  report(isHex ? 'a hex colour has 3 or 6 digits' : `unknown colour ${written}${suggest(written, COLOUR_WORDS)}`)
  return {}
}

function suggest(word: string, knownWords: string[]) {
  const closest = findClosestWord(word, knownWords)
  return closest ? `: did you mean ${closest}?` : ''
}

export function getStyleColours({ colour }: Style) {
  if (!colour) return { stroke: AUTO_COLOUR, fill: NO_COLOUR }
  return NAMED_COLOURS[colour] ?? { stroke: colour, fill: getPaleTint(colour) }
}

/** With 85% white. */
function getPaleTint(colour: string) {
  return colour.replace(/[\da-f]{2}/g, (digits) => {
    const part = Number.parseInt(digits, 16)
    const paler = part + Math.floor(((255 - part) * 85 + 50) / 100)
    return paler.toString(16).padStart(2, '0')
  })
}
