// TextMate grammars for the text of diagrams and charts. They only cover what stands out, and the parsers in diagram/
// and chart/ decide what the text means.

import { WORD_OPERATORS } from './diagram/operators.ts'
import { FRAGMENT_WORDS } from './diagram/parse-sequence.ts'

const COMMENT = { match: '(?:^|(?<=[ \\t]))#(?=[ \\t]|$).*$', name: 'comment.line' }
const QUOTED = { match: '"[^"]*"', name: 'string.quoted' }

/** The words that a line can start with. "note over" and others only count with something after them. */
const LINE_WORDS = ['lane', 'start', 'end', 'else', 'and', ...FRAGMENT_WORDS]
const WORDS_BEFORE_A_NAME = ['package', 'participant', 'actor', 'note (?:over|left of|right of)']
const ARROW_WORDS = [...Object.keys(WORD_OPERATORS), 'create']

const diagram = {
  name: 'diagram',
  scopeName: 'source.diagram',
  repository: {},
  patterns: [
    COMMENT,
    QUOTED,
    { match: '\\[[^\\]]*\\]', name: 'constant.numeric.style' },
    { match: `^\\s*(?:${LINE_WORDS.join('|')})(?=[ \\t:]|$)`, name: 'keyword' },
    { match: `^\\s*(?:${WORDS_BEFORE_A_NAME.join('|')})(?=[ \\t]+[^ \\t:<>=.*|-])`, name: 'keyword' },
    { match: `(?<=[ \\t])(?:${ARROW_WORDS.join('|')})(?=[ \\t])`, name: 'keyword' },
    { match: '(?<=[ \\t])\\((?:abstract|interface|enum)\\)', name: 'keyword' },
    // The label of an arrow, or the value of a setting.
    { begin: '(?<=:)[ \\t]', end: '$', contentName: 'string.unquoted', patterns: [QUOTED, COMMENT] },
  ],
}

const chart = {
  name: 'chart',
  scopeName: 'source.chart',
  repository: {},
  patterns: [
    COMMENT,
    { match: '(?i)^\\s*(?:bars?|lines?|areas?|pies?|doughnuts?|donuts?)(?:\\s+(?:chart|stacked|horizontal))*\\s*(?=$|#)', name: 'keyword' },
    {
      begin: '^\\s*(title|x|y|unit|min|max|series):',
      beginCaptures: { 1: { name: 'keyword' } },
      end: '$',
      contentName: 'string.unquoted',
      patterns: [QUOTED, COMMENT],
    },
    { match: '-?\\b\\d+(?:\\.\\d+)?\\b', name: 'constant.numeric' },
  ],
}

export const GRAMMARS = { diagram, chart }
