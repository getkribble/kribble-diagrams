import type { Line } from '../shapes/line.ts'
import type { ShapeBase } from '../shapes/shape.ts'
import { hash } from '../shapes/svg.ts'
import type { Rect } from './boxes.ts'
import type { Operator } from './operators.ts'
import { getStyleColours, type Style } from './styles.ts'
import { NAME_FONT_SIZE } from './text-size.ts'

export function createShapeLook(style: Style, isHandDrawn: boolean): Omit<ShapeBase, 'id' | keyof Rect> {
  return {
    ...getStyleColours(style),
    strokeWidth: getStrokeWidth(style.isThick),
    strokeStyle: style.stroke ?? 'solid',
    isHandDrawn,
    label: '',
    labelPlace: 'centred',
    fontSize: NAME_FONT_SIZE,
  }
}

export function createLineLook(operator: Operator, isHandDrawn: boolean): Omit<Line, 'id' | 'points'> {
  return {
    kind: 'line',
    strokeWidth: getStrokeWidth(operator.isThick),
    strokeStyle: operator.strokeStyle,
    isHandDrawn,
    startHead: operator.startHead,
    endHead: operator.endHead,
    label: '',
    labelAt: { x: 0, y: 0 },
    startLabel: '',
    endLabel: '',
  }
}

function getStrokeWidth(isThick = false) {
  return isThick ? 4 : 2
}

/** Ids stay the same when other parts of the text change. Otherwise the hand-drawn lines would move. */
export class ElementIds {
  private readonly used = new Set<string>()

  create(key: string) {
    let id = `d${hash(key).toString(16).padStart(8, '0')}`
    while (this.used.has(id)) id += 'x'
    this.used.add(id)
    return id
  }
}
