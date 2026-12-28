import type { Operator } from './operators.ts'
import type { Style } from './styles.ts'

export interface DiagramModel {
  isHandDrawn: boolean
  problems: DiagramProblem[]
}

/** The rest of the diagram is still drawn. */
export interface DiagramProblem {
  /** The first line is 1. */
  line: number
  message: string
}

// ---- flow and class diagrams ----

export interface GraphModel extends DiagramModel {
  kind: 'flow' | 'class'
  direction: Direction
  nodes: GraphNode[]
  groups: Group[]
  lanes: string[]
  edges: Edge[]
}

export const DIRECTIONS = ['down', 'right', 'up', 'left'] as const

export type Direction = (typeof DIRECTIONS)[number]

export function isHorizontal(direction: Direction) {
  return direction === 'right' || direction === 'left'
}

/** What a group holds and an edge connects. */
export type Member = GraphNode | Group

export interface GraphNode {
  type: 'node'
  name: string
  style: Style
  group?: Group
  /** An index in the lanes of the model. */
  lane: number
  modifier?: ClassModifier
  members: string[]
  firstLine: number
}

export const CLASS_MODIFIERS = ['abstract', 'interface', 'enum'] as const

export type ClassModifier = (typeof CLASS_MODIFIERS)[number]

/** A package in class diagrams. */
export interface Group {
  type: 'group'
  name: string
  style: Style
  group?: Group
  firstLine: number
}

export interface Edge {
  /** Unique in the diagram. */
  key: string
  from: Member
  to: Member
  operator: Operator
  label: string
  startLabel: string
  endLabel: string
}

export function connectsSameMembers(a: Edge, b: Edge) {
  return (a.from === b.from && a.to === b.to) || (a.from === b.to && a.to === b.from)
}

/** The innermost first. */
export function getEnclosingGroups(member: Member) {
  const groups: Group[] = []
  for (let group = member.group; group; group = group.group) groups.push(group)
  return groups
}

// ---- sequence diagrams ----

export interface SequenceModel extends DiagramModel {
  participants: Participant[]
  events: SequenceEvent[]
}

export interface Participant {
  name: string
  isActor: boolean
  style: Style
  /** From the left. The first is 0. */
  column: number
}

export type SequenceEvent =
  | MessageEvent
  | NoteEvent
  | { type: 'fragment-start'; operator: string; condition: string }
  | { type: 'fragment-else'; condition: string }
  | { type: 'fragment-end' }

export interface MessageEvent {
  type: 'message'
  from: Participant
  to: Participant
  operator: Operator
  label: string
}

export const NOTE_SIDES = ['over', 'left of', 'right of'] as const

export interface NoteEvent {
  type: 'note'
  participants: Participant[]
  side: (typeof NOTE_SIDES)[number]
  text: string
}
