import { drawByHand } from './hand-drawn.ts'
import { formatPath, getSubpaths, type Path, type Rect } from './path.ts'
import { getActorNameOverflow, getCornerRadius, getLook } from './shape-looks.ts'
import { getTextColour, renderCells, renderShapeLabel } from './shape-text.ts'
import { formatNumber, getDashAttribute, type StrokeStyle, type ThemeColours } from './svg.ts'

export type Shape = SimpleShape | ClassShape | LanesShape | LifelineShape | FragmentShape

export interface ShapeBase extends Rect {
  /** Unique in the drawing. */
  id: string
  /** A hex colour, or auto for the theme's ink. */
  stroke: string
  strokeWidth: number
  strokeStyle: StrokeStyle
  /** A hex colour or none. */
  fill: string
  /** Like stroke. The default is the colour of the outline. */
  textColour?: string
  isHandDrawn: boolean
  label: string
  labelPlace: LabelPlace
  fontSize: number
}

export type LabelPlace = 'centred' | 'top-left' | 'top-centred'

export type SimpleShapeKind =
  | 'rect'
  | 'rounded-rect'
  | 'ellipse'
  | 'diamond'
  | 'cylinder'
  | 'queue'
  | 'cloud'
  | 'document'
  | 'group'
  | 'package'
  | 'boundary'
  | 'component'
  | 'note'
  | 'actor'
  // In activity diagrams. A bar is a fork or a join.
  | 'start'
  | 'end'
  | 'flow-end'
  | 'bar'
  // In sequence diagrams.
  | 'activation'

export interface SimpleShape extends ShapeBase {
  kind: SimpleShapeKind
}

/** The lines of a text are separated by line breaks. */
export interface ClassShape extends ShapeBase {
  kind: 'class'
  header: string
  attributes: string
  operations: string
  isAbstract: boolean
}

export interface LanesShape extends ShapeBase {
  kind: 'lanes'
  lanes: { name: string; width: number }[]
}

/** The head of a participant, with a dashed line down from it. */
export interface LifelineShape extends ShapeBase {
  kind: 'lifeline'
  isActor: boolean
  /** Where the line is left out, measured from the top of the shape. */
  gaps: { from: number; to: number }[]
}

/** A frame around messages, such as "alt". */
export interface FragmentShape extends ShapeBase {
  kind: 'fragment'
  operator: string
  conditions: string[]
  /** One above every condition but the first, measured from the top of the shape. */
  dividers: number[]
}

export const NO_COLOUR = 'none'
/** The theme's ink. */
export const AUTO_COLOUR = 'auto'

export function getShapeBounds(shape: Shape): Rect {
  const overflow = getActorNameOverflow(shape)
  return { x: shape.x - overflow, y: shape.y, width: shape.width + 2 * overflow, height: shape.height }
}

export function renderShape(shape: Shape, colours: ThemeColours) {
  const cells = getLook(shape).getCells?.(shape)
  const textColour = getTextColour(shape, colours)
  const text = cells ? renderCells(shape, cells, textColour) : renderShapeLabel(shape, textColour)
  return paint(shape, colours) + text
}

function paint(shape: Shape, colours: ThemeColours) {
  return (shape.isHandDrawn ? undefined : paintAsElement(shape, colours)) ?? paintAsPaths(shape, colours)
}

function getStrokeColour({ stroke }: Shape, { ink }: ThemeColours) {
  return stroke === AUTO_COLOUR ? ink : stroke
}

function paintAsElement(shape: Shape, colours: ThemeColours) {
  const { x, y, width, height, fill, strokeWidth, strokeStyle } = shape
  const style = `fill="${fill}" stroke="${getStrokeColour(shape, colours)}" stroke-width="${formatNumber(strokeWidth)}"`
  const dash = getDashAttribute(strokeStyle, strokeWidth)
  switch (shape.kind) {
    case 'ellipse': {
      const middle = `cx="${formatNumber(x + width / 2)}" cy="${formatNumber(y + height / 2)}"`
      const radii = `rx="${formatNumber(width / 2)}" ry="${formatNumber(height / 2)}"`
      return `<ellipse opacity="1" ${middle} ${radii} ${style}${dash}/>`
    }
    case 'diamond': {
      const outline = formatPath(getLook(shape).getOutline(shape), shape)
      return `<path opacity="1" d="${outline}" ${style} stroke-linejoin="round"${dash}/>`
    }
    case 'rect':
    case 'rounded-rect': {
      const radius = formatNumber(getCornerRadius(shape))
      const box = `x="${formatNumber(x)}" y="${formatNumber(y)}" width="${formatNumber(width)}" height="${formatNumber(height)}"`
      return `<rect opacity="1" ${box} rx="${radius}" ry="${radius}" ${style} stroke-linejoin="round"${dash}/>`
    }
  }
  return undefined
}

function paintAsPaths(shape: Shape, colours: ThemeColours) {
  const { strokeWidth, strokeStyle } = shape
  const look = getLook(shape)
  const stroke = getStrokeColour(shape, colours)
  const outline = look.getOutline(shape)
  const parts: string[] = []

  const background = look.isOpaque ? colours.paper : NO_COLOUR
  const fill = shape.fill === NO_COLOUR ? background : shape.fill
  const silhouette = look.getSilhouette?.(shape) ?? getSubpaths(outline)[0]!
  if (fill !== NO_COLOUR) parts.push(paintFill(shape, silhouette, fill))
  if (look.getInkedParts) parts.push(paintFill(shape, look.getInkedParts(shape), stroke))

  const drawnOutline = shape.isHandDrawn ? drawByHand(shape.id, outline) : outline
  const line = `stroke-width="${formatNumber(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"`
  const dash = getDashAttribute(strokeStyle, strokeWidth)
  parts.push(`<path d="${formatPath(drawnOutline, shape)}" fill="none" stroke="${stroke}" ${line}${dash}/>`)

  const dashedDetails = look.getDashedDetails?.(shape) ?? []
  if (dashedDetails.length > 0) {
    const scale = Math.max(1, strokeWidth / 2)
    const dashes = `stroke-linecap="round" stroke-dasharray="${formatNumber(6 * scale)} ${formatNumber(4 * scale)}"`
    const width = formatNumber(Math.max(1, strokeWidth * 0.75))
    parts.push(`<path d="${formatPath(dashedDetails, shape)}" fill="none" stroke="${stroke}" stroke-width="${width}" ${dashes}/>`)
  }
  return `<g opacity="1">${parts.join('')}</g>`
}

function paintFill(shape: Shape, path: Path, fill: string) {
  return `<path d="${formatPath(path, shape)}" fill="${fill}" stroke="none"/>`
}
