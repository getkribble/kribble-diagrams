// Boxes are measured from their top left corner.

import { getBoundsOfPoints, type Point, type Rect } from '../shapes/path.ts'

export type { Point, Rect } from '../shapes/path.ts'

export function getRight({ x, width }: Rect) {
  return x + width
}

export function getBottom({ y, height }: Rect) {
  return y + height
}

export function getCentre({ x, y, width, height }: Rect): Point {
  return { x: x + width / 2, y: y + height / 2 }
}

export function moveBox({ x, y, width, height }: Rect, dx: number, dy: number): Rect {
  return { x: x + dx, y: y + dy, width, height }
}

export function widenBox({ x, y, width, height }: Rect, margin: number): Rect {
  return { x: x - margin, y: y - margin, width: width + 2 * margin, height: height + 2 * margin }
}

export function doOverlap(a: Rect, b: Rect) {
  return a.x < getRight(b) && getRight(a) > b.x && a.y < getBottom(b) && getBottom(a) > b.y
}

/** 0 when they are apart. */
export function getSharedArea(a: Rect, b: Rect) {
  const width = Math.min(getRight(a), getRight(b)) - Math.max(a.x, b.x)
  const height = Math.min(getBottom(a), getBottom(b)) - Math.max(a.y, b.y)
  return Math.max(0, width) * Math.max(0, height)
}

/** Undefined without any boxes. */
export function getBoxAround(boxes: Rect[]) {
  if (boxes.length === 0) return undefined
  return getBoundsOfPoints(boxes.flatMap((box) => [box, { x: getRight(box), y: getBottom(box) }]))
}

export function roundBox({ x, y, width, height }: Rect): Rect {
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }
}

export function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value))
}
