// Paths and boxes are measured from the top left corner of the shape.

import {
  CIRCLE_CONTROL,
  closePath,
  curveTo,
  ellipsePath,
  lineTo,
  moveTo,
  type Path,
  type Rect,
  rectPath,
  roundedRectPath,
} from './path.ts'
import { CELL_PADDING, type TextCell } from './shape-text.ts'
import type { ClassShape, FragmentShape, LanesShape, LifelineShape, Shape, SimpleShape } from './shape.ts'
import { LINE_HEIGHT } from './svg.ts'
import { measureLines } from './text-width.ts'

export interface ShapeLook<S extends Shape = Shape> {
  getOutline(shape: S): Path
  /** Undefined for shapes that have their text in cells, or none. */
  getLabelBox?(shape: S): Rect
  getCells?(shape: S): TextCell[]
  /** What a fill covers, when it isn't the first subpath of the outline. */
  getSilhouette?(shape: S): Path
  getDashedDetails?(shape: S): Path
  /** Filled with the colour of the outline. */
  getInkedParts?(shape: S): Path
  /** Hides what is behind the shape, even without a fill. */
  isOpaque?: boolean
}

type ShapeOfKind<K extends Shape['kind']> = K extends SimpleShape['kind'] ? SimpleShape : Extract<Shape, { kind: K }>

export function getLook(shape: Shape) {
  return LOOKS[shape.kind] as ShapeLook
}

const LOOKS: { [K in Shape['kind']]: ShapeLook<ShapeOfKind<K>> } = {
  rect: { getOutline: getWholeRect, getLabelBox: getWholeBox },
  'rounded-rect': {
    getOutline: (shape) => roundedRectPath(shape.width, shape.height, getCornerRadius(shape)),
    getLabelBox: getWholeBox,
  },
  ellipse: {
    getOutline: getWholeEllipse,
    getLabelBox({ width, height }) {
      // The largest box that fits in the ellipse.
      const boxWidth = width / Math.SQRT2
      const boxHeight = height / Math.SQRT2
      return { x: (width - boxWidth) / 2, y: (height - boxHeight) / 2, width: boxWidth, height: boxHeight }
    },
  },
  diamond: {
    getOutline: ({ width, height }) => [
      moveTo(width / 2, 0),
      lineTo(width, height / 2),
      lineTo(width / 2, height),
      lineTo(0, height / 2),
      closePath,
    ],
    getLabelBox: ({ width, height }) => ({ x: width / 4, y: height / 4, width: width / 2, height: height / 2 }),
  },
  cylinder: {
    getOutline: getCylinderOutline,
    getSilhouette: getCylinderSilhouette,
    getLabelBox(shape) {
      const cap = getCylinderCap(shape)
      return { x: 0, y: 2 * cap, width: shape.width, height: Math.max(1, shape.height - 3 * cap) }
    },
  },
  queue: {
    getOutline: getQueueOutline,
    getSilhouette: getQueueSilhouette,
    getLabelBox(shape) {
      const cap = getQueueCap(shape)
      return { x: cap, y: 0, width: Math.max(1, shape.width - 3 * cap), height: shape.height }
    },
  },
  cloud: {
    getOutline: getCloudOutline,
    getLabelBox({ width, height }) {
      return { x: width * 0.17, y: height * 0.24, width: width * 0.66, height: height * 0.54 }
    },
  },
  document: {
    getOutline: getDocumentOutline,
    getLabelBox(shape) {
      return { x: 0, y: 0, width: shape.width, height: Math.max(1, shape.height - getDocumentWave(shape)) }
    },
  },
  group: {
    getOutline: ({ width, height }) => roundedRectPath(width, height, Math.min(12, width / 4, height / 4)),
    getLabelBox({ width, fontSize }) {
      return { x: 6, y: 2, width: Math.max(1, width - 12), height: fontSize * LINE_HEIGHT + 12 }
    },
  },
  package: {
    getOutline: getPackageOutline,
    getLabelBox(shape) {
      const tabHeight = getPackageTabHeight(shape)
      return { x: 0, y: tabHeight, width: shape.width, height: Math.max(1, shape.height - tabHeight) }
    },
  },
  boundary: { getOutline: getWholeRect, getLabelBox: getWholeBox },
  component: { getOutline: getComponentOutline, getSilhouette: getWholeRect, getLabelBox: getWholeBox },
  note: { getOutline: getNoteOutline, getLabelBox: getWholeBox },
  actor: {
    getOutline: (shape) => getStickFigure(shape.width / 2, Math.max(10, shape.height - getActorNameHeight(shape))),
    getSilhouette: getWholeRect,
    getLabelBox: (shape) => getActorNameBox(shape, shape.height),
  },
  class: { getOutline: getClassOutline, getCells: getClassCells },

  start: { getOutline: getWholeEllipse, getInkedParts: getWholeEllipse },
  end: {
    getOutline: getWholeEllipse,
    getInkedParts({ width, height }) {
      const ring = Math.min(width, height) * 0.22
      return ellipsePath(width / 2, height / 2, width / 2 - ring, height / 2 - ring)
    },
  },
  'flow-end': { getOutline: getCrossedCircle },
  bar: { getOutline: getWholeRect, getInkedParts: getWholeRect },
  lanes: { getOutline: getLanesOutline, getCells: getLaneCells },

  lifeline: {
    getOutline(shape) {
      if (!shape.isActor) return getLifelineHead(shape)
      return getStickFigure(shape.width / 2, getLifelineHeadHeight(shape.isActor) - getActorNameHeight(shape))
    },
    getSilhouette: getLifelineHead,
    getDashedDetails: getLifelineDashes,
    getLabelBox(shape) {
      const headHeight = getLifelineHeadHeight(shape.isActor)
      return shape.isActor ? getActorNameBox(shape, headHeight) : { x: 0, y: 0, width: shape.width, height: headHeight }
    },
  },
  activation: { getOutline: getWholeRect, isOpaque: true },
  fragment: { getOutline: getFragmentOutline, getDashedDetails: getFragmentDividers, getCells: getFragmentCells },
}

function getWholeBox({ width, height }: Shape): Rect {
  return { x: 0, y: 0, width, height }
}

function getWholeRect({ width, height }: Shape) {
  return rectPath(0, 0, width, height)
}

function getWholeEllipse({ width, height }: Shape) {
  return ellipsePath(width / 2, height / 2, width / 2, height / 2)
}

export function getCornerRadius({ kind, width, height }: Shape) {
  return kind === 'rounded-rect' ? Math.min(12, Math.min(width, height) / 4) : 0
}

// ---- cylinder, queue, cloud and document ----

function getCylinderCap({ width, height }: Shape) {
  return Math.min(14, height * 0.12, width * 0.2)
}

function getCylinderSilhouette(shape: Shape): Path {
  const { width, height } = shape
  const rx = width / 2
  const ry = getCylinderCap(shape)
  const ox = rx * CIRCLE_CONTROL
  const oy = ry * CIRCLE_CONTROL
  return [
    moveTo(0, ry),
    curveTo(0, ry - oy, rx - ox, 0, rx, 0),
    curveTo(rx + ox, 0, width, ry - oy, width, ry),
    lineTo(width, height - ry),
    curveTo(width, height - ry + oy, rx + ox, height, rx, height),
    curveTo(rx - ox, height, 0, height - ry + oy, 0, height - ry),
    closePath,
  ]
}

function getCylinderOutline(shape: Shape): Path {
  const { width } = shape
  const rx = width / 2
  const ry = getCylinderCap(shape)
  const ox = rx * CIRCLE_CONTROL
  const oy = ry * CIRCLE_CONTROL
  return [
    ...getCylinderSilhouette(shape),
    moveTo(0, ry),
    curveTo(0, ry + oy, rx - ox, 2 * ry, rx, 2 * ry),
    curveTo(rx + ox, 2 * ry, width, ry + oy, width, ry),
  ]
}

function getQueueCap({ width, height }: Shape) {
  return Math.min(14, width * 0.12, height * 0.2)
}

function getQueueSilhouette(shape: Shape): Path {
  const { width, height } = shape
  const rx = getQueueCap(shape)
  const ry = height / 2
  const ox = rx * CIRCLE_CONTROL
  const oy = ry * CIRCLE_CONTROL
  return [
    moveTo(rx, 0),
    lineTo(width - rx, 0),
    curveTo(width - rx + ox, 0, width, ry - oy, width, ry),
    curveTo(width, ry + oy, width - rx + ox, height, width - rx, height),
    lineTo(rx, height),
    curveTo(rx - ox, height, 0, ry + oy, 0, ry),
    curveTo(0, ry - oy, rx - ox, 0, rx, 0),
    closePath,
  ]
}

function getQueueOutline(shape: Shape): Path {
  const { width, height } = shape
  const rx = getQueueCap(shape)
  const ry = height / 2
  const ox = rx * CIRCLE_CONTROL
  const oy = ry * CIRCLE_CONTROL
  return [
    ...getQueueSilhouette(shape),
    moveTo(width - rx, 0),
    curveTo(width - rx - ox, 0, width - 2 * rx, ry - oy, width - 2 * rx, ry),
    curveTo(width - 2 * rx, ry + oy, width - rx - ox, height, width - rx, height),
  ]
}

function getCloudOutline({ width, height }: Shape): Path {
  /** All values are parts of the width and height. */
  const bump = (x1: number, y1: number, x2: number, y2: number, x: number, y: number) => {
    return curveTo(x1 * width, y1 * height, x2 * width, y2 * height, x * width, y * height)
  }
  return [
    moveTo(0.15 * width, 0.78 * height),
    bump(0, 0.78, 0, 0.42, 0.16, 0.42),
    bump(0.12, 0.12, 0.42, 0.06, 0.46, 0.22),
    bump(0.54, 0, 0.84, 0.04, 0.8, 0.3),
    bump(1.02, 0.3, 1.04, 0.7, 0.84, 0.74),
    bump(0.88, 1, 0.52, 1.04, 0.5, 0.86),
    bump(0.42, 1.04, 0.1, 1, 0.15, 0.78),
    closePath,
  ]
}

function getDocumentWave({ height }: Shape) {
  return Math.min(10, height * 0.15)
}

function getDocumentOutline(shape: Shape): Path {
  const { width, height } = shape
  const wave = getDocumentWave(shape)
  return [
    moveTo(0, 0),
    lineTo(width, 0),
    lineTo(width, height - wave),
    curveTo(width * 0.75, height - 2.2 * wave, width * 0.75, height + 0.6 * wave, width * 0.5, height - wave),
    curveTo(width * 0.25, height - 2.6 * wave, width * 0.25, height + 0.2 * wave, 0, height - wave),
    closePath,
  ]
}

// ---- package, component, note and actor ----

function getPackageTabHeight({ fontSize }: Shape) {
  return fontSize * LINE_HEIGHT + 8
}

function getPackageOutline(shape: Shape): Path {
  const { width, height } = shape
  const tabWidth = Math.max(width * 0.4, Math.min(40, width))
  const tabHeight = getPackageTabHeight(shape)
  return [
    moveTo(0, 0),
    lineTo(tabWidth, 0),
    lineTo(tabWidth, tabHeight),
    lineTo(width, tabHeight),
    lineTo(width, height),
    lineTo(0, height),
    closePath,
    moveTo(0, tabHeight),
    lineTo(tabWidth, tabHeight),
  ]
}

function getComponentOutline(shape: Shape): Path {
  const signX = shape.width - 30
  const signY = 8
  return [
    ...getWholeRect(shape),
    ...rectPath(signX + 6, signY, 18, 22),
    ...rectPath(signX, signY + 4, 12, 5),
    ...rectPath(signX, signY + 13, 12, 5),
  ]
}

function getNoteOutline({ width, height }: Shape): Path {
  const fold = Math.min(16, width / 4, height / 4)
  return [
    moveTo(0, 0),
    lineTo(width - fold, 0),
    lineTo(width, fold),
    lineTo(width, height),
    lineTo(0, height),
    closePath,
    moveTo(width - fold, 0),
    lineTo(width - fold, fold),
    lineTo(width, fold),
  ]
}

function getStickFigure(centreX: number, height: number): Path {
  const headRadius = height * 0.12
  const neck = 2 * headRadius
  const arms = height * 0.36
  const hip = height * 0.62
  const armLength = height * 0.26
  const stride = height * 0.22
  return [
    ...ellipsePath(centreX, headRadius, headRadius, headRadius),
    moveTo(centreX, neck),
    lineTo(centreX, hip),
    moveTo(centreX - armLength, arms),
    lineTo(centreX + armLength, arms),
    moveTo(centreX - stride, height),
    lineTo(centreX, hip),
    lineTo(centreX + stride, height),
  ]
}

function getActorNameHeight({ fontSize }: Shape) {
  return fontSize * LINE_HEIGHT + 12
}

/** Wider than the stick figure. `bottom` is where the box ends. */
function getActorNameBox(shape: Shape, bottom: number): Rect {
  const height = getActorNameHeight(shape)
  return { x: -50, y: bottom - height, width: shape.width + 100, height }
}

/** Approximate, on each side. 0 for shapes other than actors. */
export function getActorNameOverflow(shape: Shape) {
  const isActor = shape.kind === 'actor' || (shape.kind === 'lifeline' && shape.isActor)
  if (!isActor) return 0
  const nameWidth = measureLines(shape.label.split('\n'), shape.fontSize, false)
  return Math.max(0, (nameWidth - shape.width) / 2)
}

// ---- class ----

/** The last section takes the room that is left. */
function getClassSections({ fontSize, height, header, attributes, operations }: ClassShape) {
  const getTextHeight = (text: string) => text.split('\n').length * (fontSize * LINE_HEIGHT) + 2 * CELL_PADDING
  const getMembersHeight = (members: string) => (members ? getTextHeight(members) : 2 * CELL_PADDING + 4)
  const headerHeight = getTextHeight(header)
  const attributesHeight = getMembersHeight(attributes)
  const operationsHeight = getMembersHeight(operations)
  const rest = height - (headerHeight + attributesHeight + operationsHeight)
  return { headerHeight, attributesHeight, operationsHeight: operationsHeight + Math.max(0, rest) }
}

function getClassOutline(shape: ClassShape): Path {
  const { headerHeight, attributesHeight } = getClassSections(shape)
  const operationsTop = headerHeight + attributesHeight
  return [
    ...getWholeRect(shape),
    moveTo(0, headerHeight),
    lineTo(shape.width, headerHeight),
    moveTo(0, operationsTop),
    lineTo(shape.width, operationsTop),
  ]
}

function getClassCells(shape: ClassShape): TextCell[] {
  const { width, header, attributes, operations } = shape
  const { headerHeight, attributesHeight, operationsHeight } = getClassSections(shape)
  const isAbstract = shape.isAbstract || /«abstract»|<<abstract>>/.test(header)
  return [
    {
      box: { x: 0, y: 0, width, height: headerHeight },
      text: header,
      isCentred: true,
      isBold: true,
      isItalic: isAbstract,
    },
    { box: { x: 0, y: headerHeight, width, height: attributesHeight }, text: attributes, isAtTop: true },
    { box: { x: 0, y: headerHeight + attributesHeight, width, height: operationsHeight }, text: operations, isAtTop: true },
  ]
}

// ---- activity diagrams ----

function getCrossedCircle(shape: Shape): Path {
  const cx = shape.width / 2
  const cy = shape.height / 2
  const dx = ((shape.width / 2) * Math.SQRT2) / 2
  const dy = ((shape.height / 2) * Math.SQRT2) / 2
  return [
    ...getWholeEllipse(shape),
    moveTo(cx - dx, cy - dy),
    lineTo(cx + dx, cy + dy),
    moveTo(cx + dx, cy - dy),
    lineTo(cx - dx, cy + dy),
  ]
}

function getLaneHeaderHeight({ fontSize }: Shape) {
  return fontSize * LINE_HEIGHT + 14
}

/** The widths of the lanes were rounded one by one, so this makes them fit together. */
function getLaneHeaders(shape: LanesShape): Rect[] {
  const total = shape.lanes.reduce((sum, lane) => sum + lane.width, 0)
  const scale = shape.width / total
  const height = getLaneHeaderHeight(shape)
  let x = 0
  return shape.lanes.map((lane) => {
    const header = { x, y: 0, width: lane.width * scale, height }
    x += header.width
    return header
  })
}

function getLanesOutline(shape: LanesShape): Path {
  const headerHeight = getLaneHeaderHeight(shape)
  const borders = getLaneHeaders(shape).slice(1).flatMap(({ x }) => [moveTo(x, 0), lineTo(x, shape.height)])
  return [...getWholeRect(shape), moveTo(0, headerHeight), lineTo(shape.width, headerHeight), ...borders]
}

function getLaneCells(shape: LanesShape): TextCell[] {
  return getLaneHeaders(shape).map((box, index) => ({ box, text: shape.lanes[index]!.name, isCentred: true, isBold: true }))
}

// ---- sequence diagrams ----

export function getLifelineHeadHeight(isActor: boolean) {
  return isActor ? 80 : 40
}

function getLifelineHead(shape: LifelineShape) {
  return rectPath(0, 0, shape.width, getLifelineHeadHeight(shape.isActor))
}

function getLifelineDashes(shape: LifelineShape): Path {
  const x = shape.width / 2
  let y = getLifelineHeadHeight(shape.isActor)
  const end = Math.max(shape.height, y)
  const dashes: Path = []
  for (const gap of shape.gaps) {
    const from = Math.max(y, gap.from)
    const to = Math.min(end, gap.to)
    if (to <= from) continue
    if (from > y) dashes.push(moveTo(x, y), lineTo(x, from))
    y = to
  }
  if (end > y || dashes.length === 0) dashes.push(moveTo(x, y), lineTo(x, end))
  return dashes
}

export function getFragmentTabSize(operator: string, fontSize: number) {
  const operatorWidth = measureLines([operator], fontSize, true)
  return { tabWidth: Math.max(44, operatorWidth + 22), tabHeight: fontSize * LINE_HEIGHT + 10 }
}

function getFragmentOutline(shape: FragmentShape): Path {
  const { tabWidth, tabHeight } = getFragmentTabSize(shape.operator, shape.fontSize)
  return [
    ...getWholeRect(shape),
    moveTo(0, tabHeight),
    lineTo(tabWidth - 8, tabHeight),
    lineTo(tabWidth, tabHeight - 8),
    lineTo(tabWidth, 0),
  ]
}

function getFragmentDividers({ width, dividers }: FragmentShape): Path {
  return dividers.flatMap((y) => [moveTo(0, y), lineTo(width, y)])
}

function getFragmentCells(shape: FragmentShape): TextCell[] {
  const { width, operator, conditions, dividers } = shape
  const { tabWidth, tabHeight } = getFragmentTabSize(shape.operator, shape.fontSize)
  const conditionCells = conditions.map((text, index) => {
    const besideTab = { x: tabWidth + 4, y: 0, width: Math.max(10, width - tabWidth - 8), height: tabHeight }
    const box = index === 0 ? besideTab : { x: 0, y: dividers[index - 1]!, width, height: tabHeight }
    return { box, text }
  })
  return [{ box: { x: 0, y: 0, width: tabWidth - 6, height: tabHeight }, text: operator, isBold: true }, ...conditionCells]
}
