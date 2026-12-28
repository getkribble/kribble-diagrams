// The examples in docs/ and their pictures. `pnpm vitest run -u` updates the pictures.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { type DiagramKind, readChart, readDiagram, renderChart, renderDiagram } from '../src/index.ts'

const DOCS = join(import.meta.dirname, '../../docs')
const EXAMPLE = /^````markdown\n```(diagram|chart) ?(\w*)\n(.*?)^```\n````\n\n!\[.*?\]\((.*?)\)/gms

const examples = ['diagrams.md', 'charts.md'].flatMap((page) => {
  const text = readFileSync(join(DOCS, page), 'utf8')
  return [...text.matchAll(EXAMPLE)].map(([, language, kind, source, picture]) => ({ language, kind, source, picture }))
})

test.each(examples)('$picture', async ({ language, kind, source, picture }) => {
  const { problems, svg } = language === 'chart' ? drawChart(source!) : drawDiagram(source!, (kind || 'flow') as DiagramKind)
  expect(problems).toEqual([])
  await expect(addBackground(svg)).toMatchFileSnapshot(join(DOCS, picture!))
})

function drawDiagram(source: string, kind: DiagramKind) {
  const diagram = readDiagram(source, kind)
  return { problems: diagram.problems, svg: renderDiagram(diagram, 'light').svg }
}

function drawChart(source: string) {
  const chart = readChart(source)
  return { problems: chart.problems, svg: renderChart(chart, 'light').svg }
}

/** The dark text can't be read on a dark page without it. */
function addBackground(svg: string) {
  return svg.replace('<svg', '<svg style="background: #ffffff"') + '\n'
}
