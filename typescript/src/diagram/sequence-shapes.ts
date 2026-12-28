import type { Line } from '../shapes/line.ts'
import { getFragmentTabSize } from '../shapes/shape-looks.ts'
import { CELL_PADDING } from '../shapes/shape-text.ts'
import { AUTO_COLOUR, type FragmentShape, type LifelineShape, type SimpleShape } from '../shapes/shape.ts'
import { getBottom, getRight, type Rect, roundBox } from './boxes.ts'
import { createLineLook, createShapeLook, ElementIds } from './element-looks.ts'
import {
  type Activation,
  ACTIVATION_SHIFT,
  ACTIVATION_WIDTH,
  type Column,
  type Fragment,
  getNoteWidth,
  isLoop,
  LOOP_HEIGHT,
  LOOP_WIDTH,
  type PlacedMessage,
  type PlacedNote,
  type SequenceLayout,
} from './layout-sequence.ts'
import type { Participant } from './model.ts'
import { CREATE } from './operators.ts'
import { LABEL_FONT_SIZE, measureLabel } from './text-size.ts'

const NOTE_FILL = '#fff9db'

/** In drawing order. */
export function createSequenceElements(layout: SequenceLayout) {
  return new SequenceShapes(layout).createAll()
}

class SequenceShapes {
  private readonly ids = new ElementIds()
  private readonly isHandDrawn: boolean

  constructor(private readonly layout: SequenceLayout) {
    this.isHandDrawn = layout.model.isHandDrawn
  }

  createAll() {
    const { model, fragments, activations, notes, messages } = this.layout
    const placedFragments = fragments.map((fragment) => ({ fragment, ...this.getFragmentSides(fragment) }))
    const fragmentShapes = placedFragments.map(({ fragment, left, right }, index) => {
      return this.createFragment(index + 1, fragment, left, right)
    })
    // A lifeline must not cross these.
    const texts = placedFragments.flatMap(({ fragment, left }) => getFragmentTexts(fragment, left))
    return [
      ...fragmentShapes,
      ...model.participants.map((participant) => this.createLifeline(participant, texts)),
      ...activations.map((activation) => this.createActivation(activation)),
      ...notes.map((note, index) => this.createNote(index, note)),
      ...messages.map((message, index) => this.createMessage(index, message)),
    ]
  }

  private createLook() {
    return createShapeLook({}, this.isHandDrawn)
  }

  private getCentre({ column }: Participant) {
    return this.layout.columns[column]!.centre
  }

  // ---- fragments ----

  /** A fragment reaches further out the more fragments are in it. */
  private getFragmentSides({ operator, conditions, columns: touched, depth, loopsEnd }: Fragment) {
    const { columns } = this.layout
    const centres = touched.length > 0 ? touched.map((column) => columns[column]!.centre) : [columns[0]?.centre ?? 0]
    const margin = 28 + 14 * depth
    const left = Math.min(...centres) - margin
    let right = Math.max(Math.max(...centres) + margin, loopsEnd + 12)

    // Room for the conditions, the first of which stands beside the tab.
    const { tabWidth } = getFragmentTabSize(operator, LABEL_FONT_SIZE)
    for (const [index, condition] of conditions.entries()) {
      const { width } = measureLabel(condition)
      right = Math.max(right, index === 0 ? left + tabWidth + width + 28 : left + width + 24)
    }
    return { left, right }
  }

  private createFragment(number: number, fragment: Fragment, left: number, right: number): FragmentShape {
    const { operator, conditions, dividers, top, bottom } = fragment
    return {
      ...this.createLook(),
      ...roundBox({ x: left, y: top, width: right - left, height: bottom - top }),
      id: this.ids.create(`f:${number}`),
      kind: 'fragment',
      fontSize: LABEL_FONT_SIZE,
      operator,
      conditions: conditions.map(formatCondition),
      dividers,
    }
  }

  // ---- participants ----

  /** The line leaves out the texts it would cross. */
  private createLifeline(participant: Participant, texts: Rect[]): LifelineShape {
    const { name, isActor, style, column } = participant
    const { centre, top, width } = this.layout.columns[column]!
    const margin = 4
    const gaps = texts
      .filter((text) => centre > text.x - margin && centre < getRight(text) + margin)
      .map((text) => ({ from: Math.round(text.y - top), to: Math.round(getBottom(text) - top) }))
      .sort((a, b) => a.from - b.from)
    return {
      ...createShapeLook(style, this.isHandDrawn),
      ...roundBox({ x: centre - width / 2, y: top, width, height: this.layout.bottom - top }),
      id: this.ids.create(`p:${name}`),
      kind: 'lifeline',
      label: name,
      isActor,
      gaps,
    }
  }

  private createActivation(activation: Activation): SimpleShape {
    const { column, start, end, depth } = activation
    const { model, columns, activations } = this.layout
    const numberInColumn = activations.filter((other) => other.column === column).indexOf(activation)
    const left = columns[column]!.centre - ACTIVATION_WIDTH / 2 + depth * ACTIVATION_SHIFT
    return {
      ...this.createLook(),
      ...roundBox({ x: left, y: start, width: ACTIVATION_WIDTH, height: Math.max(12, end - start) }),
      id: this.ids.create(`a:${model.participants[column]!.name}#${numberInColumn}`),
      kind: 'activation',
    }
  }

  /** At height y, on the lifeline or the bar on it. */
  private getLifelineEdge(participant: Participant, y: number, side: 'left' | 'right') {
    const centre = this.getCentre(participant)
    const depths = this.layout.activations
      .filter(({ column, start, end }) => column === participant.column && y >= start && y <= end)
      .map(({ depth }) => depth)
    if (depths.length === 0) return centre
    const barCentre = centre + Math.max(...depths) * ACTIVATION_SHIFT
    return side === 'right' ? barCentre + ACTIVATION_WIDTH / 2 : barCentre - ACTIVATION_WIDTH / 2
  }

  // ---- notes and messages ----

  private createNote(number: number, { event, y, height }: PlacedNote): SimpleShape {
    return {
      ...this.createLook(),
      ...roundBox({ ...this.getNoteSides(event), y, height }),
      id: this.ids.create(`note:${number}`),
      kind: 'note',
      stroke: AUTO_COLOUR,
      fill: NOTE_FILL,
      fontSize: LABEL_FONT_SIZE,
      label: event.text,
    }
  }

  private getNoteSides(event: PlacedNote['event']) {
    const fromLifeline = 16
    const noteWidth = getNoteWidth(event)
    const centres = event.participants.map((participant) => this.getCentre(participant))
    if (event.side === 'left of') return { x: centres[0]! - fromLifeline - noteWidth, width: noteWidth }
    if (event.side === 'right of') return { x: centres[0]! + fromLifeline, width: noteWidth }
    const first = Math.min(...centres)
    const last = Math.max(...centres)
    const width = centres.length > 1 ? Math.max(noteWidth, last - first + 100) : noteWidth
    return { x: (first + last) / 2 - width / 2, width }
  }

  private createMessage(number: number, { event, y }: PlacedMessage): Line {
    const { from, to, operator, label } = event
    const line = { ...createLineLook(operator, this.isHandDrawn), id: this.ids.create(`m:${number}`), label }
    const labelSize = measureLabel(label)

    if (isLoop(event)) {
      const left = this.getLifelineEdge(from, y, 'right')
      const right = left + LOOP_WIDTH
      const bottom = y + LOOP_HEIGHT
      const points = [{ x: left, y }, { x: right, y }, { x: right, y: bottom }, { x: left, y: bottom }]
      const labelAt = { x: Math.round(right + 8 + labelSize.width / 2), y: Math.round((y + bottom) / 2) }
      return { ...line, points, labelAt }
    }

    const goesRight = to.column > from.column
    const start = this.getLifelineEdge(from, y, goesRight ? 'right' : 'left')
    const receiver = this.layout.columns[to.column]!
    const headSide = receiver.centre + (goesRight ? -receiver.width / 2 : receiver.width / 2)
    const createsReceiver = operator.sign === CREATE.sign && isAtHead(receiver, y)
    const end = createsReceiver ? headSide : this.getLifelineEdge(to, y, goesRight ? 'left' : 'right')
    return {
      ...line,
      points: [{ x: Math.round(start), y }, { x: Math.round(end), y }],
      labelAt: { x: Math.round((start + end) / 2), y: Math.round(y - labelSize.height / 2 - 4) },
    }
  }
}

function formatCondition(condition: string) {
  return condition && `[${condition}]`
}

function getFragmentTexts({ operator, conditions, dividers, top }: Fragment, left: number) {
  const { tabWidth, tabHeight } = getFragmentTabSize(operator, LABEL_FONT_SIZE)
  const texts: Rect[] = [{ x: left, y: top, width: tabWidth, height: tabHeight }]
  for (const [index, condition] of conditions.entries()) {
    if (!condition) continue
    const { width } = measureLabel(formatCondition(condition))
    const isFirst = index === 0
    const x = isFirst ? left + tabWidth + 4 + CELL_PADDING : left + CELL_PADDING
    const y = isFirst ? top : top + dividers[index - 1]!
    texts.push({ x, y, width, height: tabHeight })
  }
  return texts
}

/** True for the message that creates the participant, because it points at the middle of the head. */
function isAtHead({ top, headHeight }: Column, y: number) {
  return top > 0 && Math.abs(top + headHeight / 2 - y) < 1
}
