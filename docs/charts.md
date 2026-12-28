# Charts

Charts are written as text, with the type of chart on the first line and the data below it.

````markdown
```chart
bar
title: Signups by plan
series: Free, Team, Business
Jan: 820, 240, 60
Feb: 910, 265, 72
Mar: 1040, 301, 75
```
````

![Bars for three plans in three months](_assets/bars.svg)

## Chart types

| Type | Description |
| --- | --- |
| `bar` | Vertical bars, grouped by row |
| `bar stacked` | Stacked bars |
| `bar horizontal` | Horizontal bars, suitable for rankings and long labels |
| `line` | One line for each series |
| `area`, `area stacked` | Lines with a filled area |
| `pie` | One slice for each row |
| `doughnut` | Pie chart with the total in the centre |

## Data

Each row consists of a label, a colon and one or more values. If the chart has several series, separate their values with commas.

| Syntax | Result |
| --- | --- |
| `Jan: 820` | Single value |
| `Jan: 820, 240` | Values for two series |
| `Jan: 820, , 60` | Missing value for the second series |
| `Jan [orange]: 820` | Custom colour for this bar or slice |
| `"Sales, EMEA": 40` | Label with special characters |
| `# note` | Comment, not displayed |

Enter numbers without thousands separators or abbreviations, for example `1200` instead of `1,200` or `1.2k`. Currency symbols and percent signs are allowed, as in `$5` or `12%`.

## Settings

All settings are optional. They can appear anywhere below the first line.

| Setting | Description | Example |
| --- | --- | --- |
| `title` | Title above the chart | `title: Signups by plan` |
| `series` | Names of the series, with optional colours | `series: 2026, 2027 [orange]` |
| `unit` | Unit of all values | `unit: $` or `unit: min` |
| `x`, `y` | Axis titles. `x` is the axis of the rows, `y` the axis of the values | `y: Response time` |
| `min`, `max` | Range of the value axis | `max: 100` |

The available colours are `blue`, `orange`, `teal`, `yellow`, `pink`, `green`, `purple`, `red`, `gray` and hexadecimal values such as `#2a78d6`.

## Examples

### Line chart
````markdown
```chart
line
unit: ms
series: Old, New
Mon: 120, 80
Tue: 135, 78
Wed: 128, 74
```
````

![Two lines](_assets/lines.svg)

### Horizontal bar chart
````markdown
```chart
bar horizontal
title: Visits by page
Getting started [orange]: 940
Installation: 610
Configuration: 320
```
````

![Horizontal bars, one of them orange](_assets/ranking.svg)

### Doughnut chart
````markdown
```chart
doughnut
Windows: 61
macOS: 27
Linux: 12
```
````

![A doughnut with three slices](_assets/doughnut.svg)

## Limitations

- A chart can have up to 8 series.
- The value axis of bar and area charts always includes zero.
- Pie and doughnut charts support a single series without negative values.
- Colours for individual rows are only supported in pie charts, doughnut charts and bar charts with a single series.

## Errors

If a line contains an error, it is reported and skipped. The rest of the chart is still displayed.
