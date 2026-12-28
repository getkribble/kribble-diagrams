import { type DrawingElement, renderDrawing } from '../shapes/drawing.ts'
import type { Theme } from '../shapes/svg.ts'
import { layOutGraph } from './layout-graph.ts'
import { layOutSequence } from './layout-sequence.ts'
import type { DiagramProblem } from './model.ts'
import { parseGraph } from './parse-graph.ts'
import { parseSequence } from './parse-sequence.ts'

export const DIAGRAM_KINDS = ['flow', 'sequence', 'class'] as const

export type DiagramKind = (typeof DIAGRAM_KINDS)[number]

export interface Diagram {
  source: string
  /** In drawing order. */
  elements: DrawingElement[]
  /** In the order of the lines. */
  problems: DiagramProblem[]
}

/** Text that can't be read is reported in `problems`. */
export function readDiagram(source: string, kind: DiagramKind): Diagram {
  const { elements, problems } = kind === 'sequence' ? readSequence(source) : readGraph(source, kind)
  const allProblems = [...problems, ...findSizeProblems(elements)]
  return { source, elements, problems: allProblems.toSorted((a, b) => a.line - b.line) }
}

function readSequence(source: string) {
  const model = parseSequence(source)
  return { elements: layOutSequence(model), problems: model.problems }
}

function readGraph(source: string, kind: 'flow' | 'class') {
  const model = parseGraph(source, kind)
  return { elements: layOutGraph(model), problems: model.problems }
}

/** Wider diagrams are shrunk to fit the page, and their text gets too small to read. */
const MAX_READABLE_WIDTH = 2400

function findSizeProblems(elements: DrawingElement[]): DiagramProblem[] {
  const xs = elements.flatMap((element) => {
    return element.kind === 'line' ? element.points.map(({ x }) => x) : [element.x, element.x + element.width]
  })
  const width = Math.max(...xs) - Math.min(...xs)
  if (width <= MAX_READABLE_WIDTH) return []
  const message = 'the diagram is very wide and will be shrunk to fit the page: try direction: down, or split it'
  return [{ line: 1, message }]
}

export function renderDiagram({ source, elements }: Diagram, theme: Theme) {
  return renderDrawing(source, elements, theme)
}
