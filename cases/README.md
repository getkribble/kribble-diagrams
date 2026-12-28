# Cases

Test cases for diagrams and charts. Every implementation has to produce the same results. Each case consists of three files:

| File | Content |
| --- | --- |
| `<name>.txt` | The text. The name of a diagram ends in its kind: `.flow`, `.sequence` or `.class` |
| `<name>.json` | The parsed diagram or chart, and its errors |
| `<name>.svg` | The picture for a light background |

An implementation passes when both the JSON and the SVG are the same:

- Coordinates in the SVG are rounded to hundredths. Those in the JSON may differ by less than that.
- Missing values are left out of the JSON. Only in the values of a chart's row, they are `null`.

## Update the cases

Run `pnpm vitest run -u` in `typescript/`. This overwrites the JSON and SVG files. Review the changes before you commit them.
