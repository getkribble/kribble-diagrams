# @kribble/diagrams

Draws diagrams and charts from text, as SVG. For browsers and Node, without dependencies.

```sh
npm install @kribble/diagrams
```

```ts
import { readChart, readDiagram, renderChart, renderDiagram } from '@kribble/diagrams'

const diagram = readDiagram('Visitor -> Web app: opens', 'flow') // or 'sequence', 'class'
const { svg, width, height } = renderDiagram(diagram, 'light') // or 'dark'

const chart = readChart('bar\nQ1: 120\nQ2: 135')
renderChart(chart, 'light').svg
```

For the syntax, see [Diagrams](https://github.com/getkribble/kribble-diagrams/blob/main/docs/diagrams.md) and [Charts](https://github.com/getkribble/kribble-diagrams/blob/main/docs/charts.md).

## Errors

Errors in the text are returned in `problems`. The rest of the text is still drawn:

```ts
readDiagram('API [cylindr]', 'flow').problems
// [{ line: 1, message: 'unknown shape or style "cylindr": did you mean cylinder?' }]
```

## Font

The images use the font Inter if it is installed. `getTextWidth` returns the width of a text in this font.

## Development

| Command | Description |
| --- | --- |
| `pnpm install` | Installs the dependencies |
| `pnpm test` | Checks the types and runs the tests |
| `pnpm build` | Builds into `dist/` |

| File | Purpose |
| --- | --- |
| `src/diagram/diagram.ts` | Converts the text of a diagram to positioned shapes and lines |
| `src/chart/chart.ts` | Converts the text of a chart to an image |
| `src/shapes/drawing.ts` | Draws shapes and lines, in the clean or hand-drawn style |
