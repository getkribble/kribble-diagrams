import { describe, expect, test } from 'vitest'
import { getTextWidth, readDiagram, renderDiagram } from '../src/index.ts'

test('a folder is a shape', () => {
  const { elements, problems } = readDiagram('Engine -> Content [folder]', 'flow')
  expect(problems).toEqual([])
  expect(elements).toContainEqual(expect.objectContaining({ label: 'Content', kind: 'package' }))
})

test('a picture has room for a label that is wider than all shapes', () => {
  const label = 'a label that is much wider than the two boxes'
  const picture = renderDiagram(readDiagram(`A -> B: ${label}`, 'flow'), 'light')
  expect(picture.width).toBeGreaterThanOrEqual(getTextWidth(label, 14, false))
  expect(picture.svg).toContain(`width="${picture.width}" height="${picture.height}"`)
})

test('an empty diagram has no picture', () => {
  expect(renderDiagram(readDiagram('', 'flow'), 'light')).toEqual({ svg: '', width: 0, height: 0 })
})

test('a dark diagram only has other colours', () => {
  const diagram = readDiagram('A -> B [red]', 'flow')
  const light = renderDiagram(diagram, 'light')
  const dark = renderDiagram(diagram, 'dark')
  expect(dark.svg).not.toBe(light.svg)
  expect({ ...dark, svg: '' }).toEqual({ ...light, svg: '' })
})

describe('problems', () => {
  test('come in the order of the lines', () => {
    const { problems } = readDiagram('A [bleu]\nlane X:\n  A\ngroup:\n  B ->', 'flow')
    expect(problems.map(({ line }) => line)).toEqual([1, 4, 5])
  })

  test('an empty diagram has none', () => {
    expect(readDiagram('', 'flow').problems).toEqual([])
    expect(readDiagram('', 'sequence').problems).toEqual([])
  })

  test('a diagram that is too wide to read is one', () => {
    const names = Array.from({ length: 30 }, (_, index) => `Name ${index}`)
    expect(readDiagram(`direction: right\n${names.join(' -> ')}`, 'flow').problems).toEqual([
      { line: 1, message: expect.stringContaining('very wide') as string },
    ])
  })
})

test('a participant can be called like the start of a keyword', () => {
  const { elements, problems } = readDiagram('note2 -> A: hi\nnotebook -> A', 'sequence')
  expect(problems).toEqual([])
  const names = elements.flatMap((element) => (element.kind === 'lifeline' ? [element.label] : []))
  expect(names).toEqual(['note2', 'A', 'notebook'])
})

test('an "end" that closes nothing', () => {
  expect(readDiagram('A -> B\nend', 'sequence').problems).toMatchObject([{ line: 2 }])
  expect(readDiagram('alt x\nA -> B\nend', 'sequence').problems).toEqual([])
})

test('a text without a box can have a colour', () => {
  const { svg } = renderDiagram(readDiagram('Hello [text, red]', 'flow'), 'light')
  expect(svg).toMatch(/<text[^>]*fill="#e03131"/)
  expect(svg).not.toContain('#ffe3e3')
})

describe('labels of arrows', () => {
  const LABELS = ['reads', 'text and cursor', 'the finished page', 'ok', 'file and line to open']

  /** Slightly smaller than the space of each label. */
  function getLabelBoxes(source: string) {
    const lines = readDiagram(source, 'flow').elements.filter((element) => element.kind === 'line')
    return lines.map(({ label, labelAt }) => {
      const width = getTextWidth(label, 14, true)
      return { left: labelAt.x - width / 2, right: labelAt.x + width / 2, top: labelAt.y - 8, bottom: labelAt.y + 8 }
    })
  }

  function countOverlaps(source: string) {
    const boxes = getLabelBoxes(source)
    const pairs = boxes.flatMap((a, index) => boxes.slice(index + 1).map((b) => [a, b] as const))
    const overlapping = pairs.filter(([a, b]) => {
      return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    })
    return overlapping.length
  }

  const directions = ['down', 'right', 'up', 'left']
  const cases = directions.flatMap((direction) => [2, 3, 4, 5].map((count) => ({ direction, count })))

  test.each(cases)('$count between the same two boxes don\'t overlap, $direction', ({ direction, count }) => {
    const lines = [`direction: ${direction}`]
    for (let index = 0; index < count; index++) {
      const isBack = index % 2 === 1
      lines.push(isBack ? `B -> A: ${LABELS[index]}` : `A -> B: ${LABELS[index]}`)
    }
    expect(getLabelBoxes(lines.join('\n'))).toHaveLength(count)
    expect(countOverlaps(lines.join('\n'))).toBe(0)
  })

  test('arrows both ways along a chain', () => {
    const lines = ['A', 'B', 'C', 'D'].flatMap((name, index, names) => {
      const next = names[index + 1]
      return next ? [`${name} -> ${next}: ${LABELS[index]}`, `${next} -> ${name}: ${LABELS[index + 1]}`] : []
    })
    for (const direction of directions) {
      expect(countOverlaps([`direction: ${direction}`, ...lines].join('\n'))).toBe(0)
    }
  })

  test('a line without a label has no clip path, and one that passes a label has', () => {
    expect(renderDiagram(readDiagram('A -> B', 'flow'), 'light').svg).not.toMatch(/clip|false|undefined/)
    // The label in the middle is wider than the space between the lines, so all three stop at it.
    const three = 'A -> B: one\nA -> B: a long label in the middle\nA -> B: three'
    expect(renderDiagram(readDiagram(three, 'flow'), 'light').svg.match(/<clipPath/g)).toHaveLength(3)
  })
})
