// The cases that every implementation has to pass (cases/README.md). `pnpm vitest run -u` updates them.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { DIAGRAM_KINDS, readChart, readDiagram, renderChart, renderDiagram } from '../src/index.ts'

const CASES = join(import.meta.dirname, '../../cases')

function getCaseNames(folder: string) {
  const files = readdirSync(join(CASES, folder)).filter((file) => file.endsWith('.txt'))
  return files.map((file) => file.slice(0, -'.txt'.length))
}

function formatJson(value: unknown) {
  return `${JSON.stringify(value, null, 2)}\n`
}

describe('diagrams', () => {
  test.each(getCaseNames('diagrams'))('%s', async (name) => {
    const file = join(CASES, 'diagrams', name)
    const kind = DIAGRAM_KINDS.find((known) => name.endsWith(`.${known}`))!
    const diagram = readDiagram(readFileSync(`${file}.txt`, 'utf8'), kind)
    const { elements, problems } = diagram
    await expect(formatJson({ elements, problems })).toMatchFileSnapshot(`${file}.json`)
    await expect(`${renderDiagram(diagram, 'light').svg}\n`).toMatchFileSnapshot(`${file}.svg`)
  })
})

describe('charts', () => {
  test.each(getCaseNames('charts'))('%s', async (name) => {
    const file = join(CASES, 'charts', name)
    const chart = readChart(readFileSync(`${file}.txt`, 'utf8'))
    await expect(formatJson(chart)).toMatchFileSnapshot(`${file}.json`)
    await expect(`${renderChart(chart, 'light').svg}\n`).toMatchFileSnapshot(`${file}.svg`)
  })
})
