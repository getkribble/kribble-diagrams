# Kribble diagrams

Diagrams and charts from text, as SVG.

````markdown
```diagram
direction: right
Visitor [person] -> Web app
Web app -> API: asks
API -> Database [cylinder]: reads
```
````

![A visitor, a web app, an API and a database](docs/_assets/architecture.svg)

- Automatic layout
- Light and dark pictures, clean or hand-drawn
- The same SVG for the same text, on every computer
- Runs in browsers and in Node, without dependencies

## Documentation

| Page | Description |
| --- | --- |
| [Diagrams](docs/diagrams.md) | Architecture, flowcharts, sequences, classes |
| [Charts](docs/charts.md) | Bars, lines, areas, pies |
| [Package](typescript/README.md) | Usage of `@kribble/diagrams` in an application |

## Contributing

| Folder | Content |
| --- | --- |
| `docs/` | The definition of both languages, including the exact [grammar](docs/parsing-rules.md) |
| [`cases/`](cases/README.md) | Test cases for all implementations |
| [`typescript/`](typescript/README.md) | The implementation, published as `@kribble/diagrams` |

To change a language: change `docs/`, add or change a case, then change the implementation.

| Change | Version |
| --- | --- |
| A picture looks different | Minor |
| An existing text no longer works | Major |

### Source code

| Folder in `typescript/src/` | Content |
| --- | --- |
| `chart/` | Parses charts (`read-chart.ts`) and renders them (`render-chart.ts`) |
| `diagram/` | Parses diagrams (`parse-graph.ts`, `parse-sequence.ts`) and calculates their layout |
| `shapes/` | Renders the layout of a diagram as SVG, clean or hand-drawn |

The layout of flow and class diagrams has three steps:

1. `node-shapes.ts` calculates the size of each shape.
2. `layout-groups.ts` or `layout-lanes.ts` positions the shapes, one group at a time, with the layered layout in `layers.ts`.
3. `edge-lines.ts` calculates the lines. `ports.ts` selects where they start and end, `router.ts` finds their route, `separate-routes.ts` separates overlapping lines, and `edge-labels.ts` positions the labels.

### Other implementations

An implementation in another programming language gets a folder next to `typescript/` and has to pass the cases.

## Licence

[MIT](LICENSE)
