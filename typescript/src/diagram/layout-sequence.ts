// createColumns places the participants from left to right, and then RowPlacer the events from top to bottom.

import type { DrawingElement } from '../shapes/drawing.ts'
import { getFragmentTabSize, getLifelineHeadHeight } from '../shapes/shape-looks.ts'
import { measureLines } from '../shapes/text-width.ts'
import type { MessageEvent, NoteEvent, Participant, SequenceEvent, SequenceModel } from './model.ts'
import { CREATE, isReturn } from './operators.ts'
import { createSequenceElements } from './sequence-shapes.ts'
import { LABEL_FONT_SIZE, measureLabel, NAME_FONT_SIZE } from './text-size.ts'

export const LOOP_WIDTH = 36
export const LOOP_HEIGHT = 26

export const ACTIVATION_WIDTH = 12
export const ACTIVATION_SHIFT = 6

/** How far the name of an actor can reach past the shape, on both sides together. */
const ACTOR_NAME_OVERHANG = 100
const COLUMN_GAP = 32

export interface SequenceLayout {
  model: SequenceModel
  columns: Column[]
  messages: PlacedMessage[]
  notes: PlacedNote[]
  fragments: Fragment[]
  activations: Activation[]
  bottom: number
}

export interface Column {
  width: number
  /** Includes a name that reaches past the shape. */
  layoutWidth: number
  headHeight: number
  centre: number
  /** 0 unless a message creates the participant. */
  top: number
}

export interface PlacedMessage {
  event: MessageEvent
  y: number
}

export interface PlacedNote {
  event: NoteEvent
  y: number
  height: number
}

/** A frame around messages, such as "alt". */
export interface Fragment {
  operator: string
  conditions: string[]
  top: number
  bottom: number
  /** From the top, one above every condition but the first. */
  dividers: number[]
  /** The columns that its messages and notes touch. */
  columns: number[]
  loopsEnd: number
  /** The levels of fragments nested in it. */
  depth: number
}

/** A bar on a lifeline from a call to its return. */
export interface Activation {
  column: number
  start: number
  end: number
  /** How many other bars it stands on. */
  depth: number
}

export function layOutSequence(model: SequenceModel): DrawingElement[] {
  const columns = createColumns(model)
  const rows = new RowPlacer(columns)
  for (const event of model.events) rows.place(event)
  const { messages, notes, fragments } = rows
  const activations = findActivations(messages)
  return createSequenceElements({ model, columns, messages, notes, fragments, activations, bottom: rows.getBottom() })
}

export function isLoop({ from, to }: MessageEvent) {
  return from === to
}

// ---- from left to right ----

/** Moves participants apart where the labels between them need more room. */
function createColumns({ participants, events }: SequenceModel) {
  const columns: Column[] = []
  for (const participant of participants) {
    const size = measureColumn(participant)
    const previous = columns.at(-1)
    const centre = previous
      ? previous.centre + (previous.layoutWidth + size.layoutWidth) / 2 + COLUMN_GAP
      : size.layoutWidth / 2
    columns.push({ ...size, centre, top: 0 })
  }

  // Close columns come first, because moving them apart also helps the wider pairs.
  const distances = getNeededDistances(events, columns.length - 1)
  distances.sort((a, b) => a.to - a.from - (b.to - b.from))
  for (const { from, to, distance } of distances) {
    const missing = distance - (columns[to]!.centre - columns[from]!.centre)
    if (missing > 0) for (const column of columns.slice(to)) column.centre += missing
  }
  for (const column of columns) column.centre = Math.round(column.centre)
  return columns
}

function measureColumn({ name, isActor }: Participant) {
  const nameWidth = measureLines([name], NAME_FONT_SIZE, false)
  const headHeight = getLifelineHeadHeight(isActor)
  if (isActor) {
    const width = Math.max(60, nameWidth + 12 - ACTOR_NAME_OVERHANG)
    return { headHeight, width, layoutWidth: Math.max(width, nameWidth + 12) }
  }
  const width = Math.max(100, nameWidth + 32)
  return { headHeight, width, layoutWidth: width }
}

/** The minimum between the centres of two columns. */
interface ColumnDistance {
  from: number
  to: number
  distance: number
}

function getNeededDistances(events: SequenceEvent[], lastColumn: number) {
  const distances: ColumnDistance[] = []
  for (const event of events) {
    if (event.type === 'message') {
      const from = event.from.column
      const to = event.to.column
      const { width } = measureLabel(event.label)
      if (from !== to) distances.push({ from: Math.min(from, to), to: Math.max(from, to), distance: width + 48 })
      else if (from < lastColumn) distances.push({ from, to: from + 1, distance: LOOP_WIDTH + 16 + width + 24 })
    } else if (event.type === 'note' && event.participants.length === 1) {
      const { column } = event.participants[0]!
      const distance = getNoteWidth(event) + 36
      if (event.side === 'left of' && column > 0) distances.push({ from: column - 1, to: column, distance })
      if (event.side === 'right of' && column < lastColumn) distances.push({ from: column, to: column + 1, distance })
    }
  }
  return distances
}

export function getNoteWidth({ text }: NoteEvent) {
  return Math.max(100, measureLabel(text).width + 24)
}

// ---- from top to bottom ----

const { tabHeight: FRAGMENT_TAB_HEIGHT } = getFragmentTabSize('', LABEL_FONT_SIZE)

class RowPlacer {
  readonly messages: PlacedMessage[] = []
  readonly notes: PlacedNote[] = []
  readonly fragments: Fragment[] = []
  /** The innermost is the last. */
  private readonly openFragments: Fragment[] = []
  private y: number

  constructor(private readonly columns: Column[]) {
    this.y = Math.max(40, ...columns.map((column) => column.headHeight)) + 28
  }

  getBottom() {
    return Math.round(this.y + 20)
  }

  place(event: SequenceEvent) {
    switch (event.type) {
      case 'message':
        this.addToFragments([event.from, event.to])
        if (isLoop(event)) this.placeLoop(event)
        else this.placeMessage(event)
        break
      case 'note':
        this.addToFragments(event.participants)
        this.placeNote(event)
        break
      case 'fragment-start':
        this.startFragment(event.operator, event.condition)
        break
      case 'fragment-else':
        this.divideFragment(event.condition)
        break
      case 'fragment-end':
        this.endFragment()
        break
    }
  }

  private addToFragments(participants: Participant[]) {
    for (const fragment of this.openFragments) fragment.columns.push(...participants.map(({ column }) => column))
  }

  private placeLoop(event: MessageEvent) {
    const label = measureLabel(event.label)
    const y = Math.round(this.y + 6)
    this.messages.push({ event, y })
    this.y = y + Math.max(LOOP_HEIGHT, label.height) + 22
    const end = this.columns[event.from.column]!.centre + ACTIVATION_WIDTH + LOOP_WIDTH + 8 + label.width
    for (const fragment of this.openFragments) fragment.loopsEnd = Math.max(fragment.loopsEnd, end)
  }

  private placeMessage(event: MessageEvent) {
    const y = Math.round(this.y + measureLabel(event.label).height + 8)
    this.messages.push({ event, y })
    this.y = y + 22

    // The head of a participant moves down to the message that creates it.
    const receiver = this.columns[event.to.column]!
    if (event.operator.sign === CREATE.sign && receiver.top === 0) {
      receiver.top = Math.round(y - receiver.headHeight / 2)
      this.y = Math.max(this.y, receiver.top + receiver.headHeight + 18)
    }
  }

  private placeNote(event: NoteEvent) {
    const y = Math.round(this.y + 4)
    const height = Math.round(measureLabel(event.text).height + 16)
    this.notes.push({ event, y, height })
    this.y = y + height + 16
  }

  private startFragment(operator: string, condition: string) {
    const top = Math.round(this.y + 10)
    const fragment: Fragment = {
      operator,
      conditions: [condition],
      top,
      bottom: top,
      dividers: [],
      columns: [],
      loopsEnd: -Infinity,
      depth: 0,
    }
    this.fragments.push(fragment)
    this.openFragments.push(fragment)
    this.y = top + FRAGMENT_TAB_HEIGHT + 12
  }

  private divideFragment(condition: string) {
    const fragment = this.openFragments.at(-1)!
    this.y += 6
    fragment.dividers.push(Math.round(this.y - fragment.top))
    fragment.conditions.push(condition)
    this.y += FRAGMENT_TAB_HEIGHT + 6
  }

  private endFragment() {
    const fragment = this.openFragments.pop()!
    const outer = this.openFragments.at(-1)
    if (outer) outer.depth = Math.max(outer.depth, fragment.depth + 1)
    fragment.bottom = Math.round(this.y + 10)
    this.y = fragment.bottom + 16
  }
}

/** Matches each return with the last open call to the participant that it comes from. */
function findActivations(messages: PlacedMessage[]) {
  const activations: Activation[] = []
  const openCalls = new Map<Participant, number[]>()
  for (const { event, y } of messages) {
    if (isLoop(event)) continue
    const { from, to, operator } = event
    if (operator.sign === '->') {
      openCalls.set(to, [...(openCalls.get(to) ?? []), y])
    } else if (isReturn(operator)) {
      const calls = openCalls.get(from) ?? []
      const start = calls.pop()
      if (start !== undefined) activations.push({ column: from.column, start, end: y, depth: calls.length })
    }
  }
  return activations.sort((a, b) => a.column - b.column || a.start - b.start)
}
