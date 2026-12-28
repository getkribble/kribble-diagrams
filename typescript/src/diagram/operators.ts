import type { ArrowheadKind } from '../shapes/arrowheads.ts'
import type { StrokeStyle } from '../shapes/svg.ts'

export interface Operator {
  sign: string
  startHead: ArrowheadKind
  endHead: ArrowheadKind
  strokeStyle: StrokeStyle
  isThick: boolean
  /** The layout then puts the end before the start. */
  pointsBack: boolean
  /** Drawn on a line without a label of its own. Such a line doesn't decide which box comes first. */
  label: string
}

function createOperator(sign: string, look: Partial<Operator>): Operator {
  const plain = { startHead: 'none', endHead: 'none', strokeStyle: 'solid', isThick: false, pointsBack: false, label: '' } as const
  return { sign, ...plain, ...look }
}

const INHERITS = createOperator('--|>', { endHead: 'open-triangle', pointsBack: true })
const IMPLEMENTS = createOperator('..|>', { endHead: 'open-triangle', strokeStyle: 'dashed', pointsBack: true })

/** Tried in this order, so a longer sign comes before a shorter one that it starts with. */
const SIGN_OPERATORS = [
  createOperator('-->>', { endHead: 'arrow', strokeStyle: 'dashed' }),
  createOperator('<|--', { startHead: 'open-triangle' }),
  createOperator('<|..', { startHead: 'open-triangle', strokeStyle: 'dashed' }),
  INHERITS,
  IMPLEMENTS,
  createOperator('<->', { startHead: 'arrow', endHead: 'arrow' }),
  createOperator('<=>', { startHead: 'arrow', endHead: 'arrow', isThick: true }),
  createOperator('-->', { endHead: 'arrow', strokeStyle: 'dashed' }),
  createOperator('->>', { endHead: 'arrow' }),
  createOperator('<--', { startHead: 'arrow', strokeStyle: 'dashed' }),
  createOperator('*--', { startHead: 'diamond' }),
  createOperator('--*', { endHead: 'diamond', pointsBack: true }),
  createOperator('o--', { startHead: 'open-diamond' }),
  createOperator('--o', { endHead: 'open-diamond', pointsBack: true }),
  createOperator('..>', { endHead: 'arrow', strokeStyle: 'dashed' }),
  createOperator('<..', { startHead: 'arrow', strokeStyle: 'dashed', pointsBack: true }),
  createOperator('->', { endHead: 'arrow' }),
  createOperator('<-', { startHead: 'arrow' }),
  createOperator('--', {}),
  createOperator('..', { strokeStyle: 'dashed' }),
  createOperator('=>', { endHead: 'arrow', isThick: true }),
]

const INCLUDE = createOperator('include', { endHead: 'arrow', strokeStyle: 'dashed', label: '«include»' })
const EXTEND = createOperator('extend', { endHead: 'arrow', strokeStyle: 'dashed', label: '«extend»' })

export const WORD_OPERATORS: Record<string, Operator> = {
  extends: INHERITS,
  implements: IMPLEMENTS,
  include: INCLUDE,
  includes: INCLUDE,
  extend: EXTEND,
}

export const CREATE = createOperator('create', { endHead: 'arrow', strokeStyle: 'dashed' })

/** An o or two dots can also be part of a name, so these need a space beside them. */
const PATTERNS: Record<string, string> = {
  'o--': '(?<![^ \\t])o--',
  '--o': '--o(?![^ \\t"])',
  '..': '(?<![^ \\t])\\.\\.(?![^ \\t])',
}

export type OperatorSet = 'graph' | 'sequence'

const OPERATORS: Record<OperatorSet, Map<string, Operator>> = {
  graph: createOperatorMap(WORD_OPERATORS),
  sequence: createOperatorMap({ ...WORD_OPERATORS, create: CREATE }),
}

const OPERATOR_PATTERNS: Record<OperatorSet, RegExp> = {
  graph: createPattern(Object.keys(WORD_OPERATORS)),
  sequence: createPattern([...Object.keys(WORD_OPERATORS), 'create']),
}

function createOperatorMap(words: Record<string, Operator>) {
  return new Map([...SIGN_OPERATORS.map((operator) => [operator.sign, operator] as const), ...Object.entries(words)])
}

function createPattern(words: string[]) {
  const signs = SIGN_OPERATORS.map(({ sign }) => PATTERNS[sign] ?? sign.replace(/[.*|]/g, '\\$&'))
  return new RegExp(`${signs.join('|')}|(?<![^ \\t])(?:${words.join('|')})(?![^ \\t])`, 'g')
}

export function findOperators(statement: string, set: OperatorSet) {
  return [...statement.matchAll(OPERATOR_PATTERNS[set])].map(({ index, 0: text }) => {
    return { index, text, operator: OPERATORS[set].get(text)! }
  })
}

/** Undefined when sequence diagrams don't have the operator. */
export function getMessageOperator(operator: Operator): Operator | undefined {
  if (operator.sign === '->') return { ...operator, endHead: 'triangle' }
  return ['->>', '-->', '-->>', CREATE.sign].includes(operator.sign) ? operator : undefined
}

export function isReturn({ sign }: Operator) {
  return sign === '-->' || sign === '-->>'
}
