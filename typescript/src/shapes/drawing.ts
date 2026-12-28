import { getLabelBox, getLineBounds, type Line, renderClip, renderLine } from './line.ts'
import { getBoundsOfPoints, type Rect } from './path.ts'
import { getShapeBounds, renderShape, type Shape } from './shape.ts'
import { formatNumber, hash, type Picture, type Theme, THEME_COLOURS } from './svg.ts'

export type DrawingElement = Shape | Line

const MARGIN = 16

/**
 * Later elements are drawn over earlier ones. `name` keeps the ids inside the SVG apart from those of other drawings on
 * the page.
 */
export function renderDrawing(name: string, elements: DrawingElement[], theme: Theme): Picture {
  const content = getDrawingBounds(elements)
  if (!content) return { svg: '', width: 0, height: 0 }

  const x = formatNumber(content.x - MARGIN)
  const y = formatNumber(content.y - MARGIN)
  const width = formatNumber(content.width + 2 * MARGIN)
  const height = formatNumber(content.height + 2 * MARGIN)
  const size = `width="${width}" height="${height}"`

  const colours = THEME_COLOURS[theme]
  const idPrefix = `drawing-${hash(name).toString(16)}${theme[0]}`
  const labelBoxes = elements.flatMap((element) => (element.kind === 'line' ? (getLabelBox(element) ?? []) : []))
  const drawn = elements.map((element) => {
    if (element.kind === 'line') return renderLine(element, labelBoxes, idPrefix, colours)
    const shape = renderShape(element, colours)
    // Arrows go from lane to lane, and the borders of the lanes would go through their labels.
    if (element.kind !== 'lanes' || labelBoxes.length === 0) return shape
    const clipId = `${idPrefix}-${element.id}`
    return `${renderClip(labelBoxes, clipId)}<g clip-path="url(#${clipId})">${shape}</g>`
  })
  const background = `<rect x="${x}" y="${y}" ${size} fill="transparent"/>`
  const attributes = `xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" ${size}`
  const svg = `<svg ${attributes}>${background}${drawn.join('')}</svg>`
  return { svg, width: Number(width), height: Number(height) }
}

/** Undefined when there is nothing to draw. */
function getDrawingBounds(elements: DrawingElement[]): Rect | undefined {
  const boxes = elements
    .map((element) => (element.kind === 'line' ? getLineBounds(element) : getShapeBounds(element)))
    .filter(({ width, height }) => width !== 0 || height !== 0)
  if (boxes.length === 0) return undefined
  return getBoundsOfPoints(boxes.flatMap(({ x, y, width, height }) => [{ x, y }, { x: x + width, y: y + height }]))
}
