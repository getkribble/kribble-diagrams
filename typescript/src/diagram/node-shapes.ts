import { CELL_PADDING } from '../shapes/shape-text.ts'
import { type ClassShape, NO_COLOUR, type Shape, type SimpleShape, type SimpleShapeKind } from '../shapes/shape.ts'
import { LINE_HEIGHT } from '../shapes/svg.ts'
import { measureLines } from '../shapes/text-width.ts'
import { createShapeLook } from './element-looks.ts'
import { type GraphModel, type GraphNode, isHorizontal } from './model.ts'
import { CLASS_FONT_SIZE, NAME_FONT_SIZE, wrapName } from './text-size.ts'

export interface NodeBox {
  shape: Shape
  /** Kept free by the layout. More than the width of the shape when the name under an actor is wider. */
  layoutWidth: number
}

interface Size {
  width: number
  height: number
}

interface NodeLook {
  kind: SimpleShapeKind
  getSize(text: Size): Size
  hasNoLabel?: boolean
  maxTextWidth?: number
}

const BOX: NodeLook = {
  kind: 'rounded-rect',
  getSize: (text) => ({ width: Math.max(120, text.width + 40), height: Math.max(56, text.height + 28) }),
}

const SQUARE: NodeLook = { ...BOX, kind: 'rect' }

const CIRCLE: NodeLook = {
  kind: 'ellipse',
  getSize: (text) => ({
    width: Math.max(120, (text.width + 12) * 1.42 + 8),
    height: Math.max(60, (text.height + 12) * 1.42),
  }),
  maxTextWidth: 140,
}

const DIAMOND: NodeLook = {
  kind: 'diamond',
  getSize: (text) => ({ width: Math.max(110, 2 * (text.width + 12) + 8), height: Math.max(64, 2 * (text.height + 12)) }),
  maxTextWidth: 140,
}

const DOT = { getSize: () => ({ width: 30, height: 30 }), hasNoLabel: true }

/** Lies across the direction of the arrows. */
const BAR: NodeLook = { kind: 'bar', getSize: () => ({ width: 140, height: 8 }), hasNoLabel: true }
const STANDING_BAR: NodeLook = { ...BAR, getSize: () => ({ width: 8, height: 140 }) }

/** By the word in brackets after a name. Other words give a box. */
const NODE_LOOKS: Record<string, NodeLook> = {
  square: SQUARE,
  object: SQUARE,
  circle: CIRCLE,
  usecase: CIRCLE,
  diamond: DIAMOND,
  decision: DIAMOND,
  start: { kind: 'start', ...DOT },
  end: { kind: 'end', ...DOT },
  'flow end': { kind: 'flow-end', ...DOT },
  fork: BAR,
  join: BAR,
  cylinder: {
    kind: 'cylinder',
    getSize: (text) => ({ width: Math.max(100, text.width + 40), height: Math.max(80, text.height + 56) }),
  },
  queue: {
    kind: 'queue',
    getSize: (text) => ({ width: Math.max(130, text.width + 64), height: Math.max(56, text.height + 28) }),
  },
  cloud: {
    kind: 'cloud',
    getSize: (text) => ({ width: Math.max(150, text.width / 0.62 + 24), height: Math.max(90, text.height / 0.55 + 24) }),
  },
  document: {
    kind: 'document',
    getSize: (text) => ({ width: Math.max(120, text.width + 40), height: Math.max(64, text.height + 40) }),
  },
  note: {
    kind: 'note',
    getSize: (text) => ({ width: Math.max(120, text.width + 44), height: Math.max(56, text.height + 28) }),
  },
  component: {
    kind: 'component',
    getSize: (text) => ({ width: Math.max(150, text.width + 80), height: Math.max(60, text.height + 28) }),
  },
  package: {
    kind: 'package',
    getSize(text) {
      const tabHeight = NAME_FONT_SIZE * LINE_HEIGHT + 8
      return { width: Math.max(130, text.width + 40), height: Math.max(70, text.height + 28 + tabHeight) }
    },
  },
  text: { kind: 'rect', getSize: (text) => ({ width: text.width + 24, height: text.height + 16 }) },
}

const MAX_TEXT_WIDTH = 180

export function createNodeBox(node: GraphNode, { kind, direction, isHandDrawn }: GraphModel): NodeBox {
  const word = findShapeWord(node, kind)
  if (word === 'class') return createClassBox(node, isHandDrawn)
  if (word === 'person') return createActorBox(node, isHandDrawn)

  const wordLook = NODE_LOOKS[word] ?? BOX
  const look = wordLook === BAR && isHorizontal(direction) ? STANDING_BAR : wordLook
  const lines = wrapName(node.name, look.maxTextWidth ?? MAX_TEXT_WIDTH)
  const width = measureLines(lines, NAME_FONT_SIZE, false)
  const size = look.getSize({ width, height: lines.length * (NAME_FONT_SIZE * LINE_HEIGHT) })
  const shape: SimpleShape = {
    ...createShapeLook(node.style, isHandDrawn),
    id: '',
    kind: look.kind,
    label: look.hasNoLabel ? '' : lines.join('\n'),
    x: 0,
    y: 0,
    width: Math.ceil(size.width),
    height: Math.ceil(size.height),
  }
  if (word === 'text') {
    shape.textColour = shape.stroke
    shape.stroke = 'transparent'
    shape.fill = NO_COLOUR
  }
  return { shape, layoutWidth: shape.width }
}

function findShapeWord({ name, style }: GraphNode, kind: GraphModel['kind']) {
  if (style.shape) return style.shape
  if (kind === 'class') return 'class'
  if (name === 'start' || name === 'end') return name
  if (/^(fork|join)( |$)/.test(name)) return 'fork'
  return name.endsWith('?') ? 'decision' : 'box'
}

/** How far the name of an actor can reach past the shape, on both sides together. */
const ACTOR_NAME_OVERHANG = 100

function createActorBox({ name, style }: GraphNode, isHandDrawn: boolean): NodeBox {
  const nameWidth = measureLines([name], NAME_FONT_SIZE, false) + 12
  const width = Math.max(50, nameWidth - ACTOR_NAME_OVERHANG)
  const look = createShapeLook(style, isHandDrawn)
  const shape: SimpleShape = { ...look, id: '', kind: 'actor', label: name, x: 0, y: 0, width, height: 100 }
  return { shape, layoutWidth: Math.max(width, nameWidth) }
}

function createClassBox({ name, style, modifier, members }: GraphNode, isHandDrawn: boolean): NodeBox {
  const header = [name]
  if (modifier === 'interface') header.unshift('«interface»')
  if (modifier === 'enum') header.unshift('«enumeration»')
  const isOperation = (member: string) => member.includes('(')
  const operations = members.filter(isOperation)
  const attributes = members.filter((member) => !isOperation(member))

  const headerWidth = measureLines(header, CLASS_FONT_SIZE, true) + 2 * CELL_PADDING + 24
  const membersWidth = measureLines(members, CLASS_FONT_SIZE, false) + 2 * CELL_PADDING + 16
  const width = Math.ceil(Math.max(140, headerWidth, membersWidth))
  const headerHeight = header.length * (CLASS_FONT_SIZE * LINE_HEIGHT) + 2 * CELL_PADDING
  const height = Math.ceil(headerHeight + getClassSectionHeight(attributes) + getClassSectionHeight(operations))
  const shape: ClassShape = {
    ...createShapeLook(style, isHandDrawn),
    id: '',
    kind: 'class',
    header: header.join('\n'),
    attributes: attributes.join('\n'),
    operations: operations.join('\n'),
    isAbstract: modifier === 'abstract',
    fontSize: CLASS_FONT_SIZE,
    x: 0,
    y: 0,
    width,
    height,
  }
  return { shape, layoutWidth: width }
}

function getClassSectionHeight(members: string[]) {
  if (members.length === 0) return 2 * CELL_PADDING + 4
  return members.length * (CLASS_FONT_SIZE * LINE_HEIGHT) + 2 * CELL_PADDING
}
