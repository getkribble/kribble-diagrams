# Diagram and chart grammar

This page specifies how [diagrams](diagrams.md) and [charts](charts.md) are parsed. You only need it to implement a parser. The [test cases](https://github.com/getkribble/kribble-diagrams/tree/main/cases) cover these rules.

## Common rules

| Element | Rule |
| --- | --- |
| **Lines** | Separated by `\n`. A `\r` before it is ignored. They count from 1 |
| **Blank lines** | Ignored: only spaces, tabs and a comment |
| **Comments** | A `#` at the start of a line or after a space or tab, and before a space, a tab or the end of the line. Not in double quotes. Any other `#` is a colour or text |
| **Spaces** | Runs of spaces and tabs in names and labels become one space. Around names, operators and labels they don't count |
| **Unknown words in brackets** | Reported with the nearest known word, if its edit distance is at most `max(2, half the word's length)` |
| **Problems** | A line and a message. The rest of the text is still drawn |

## Diagrams

### Names and indentation

- A name goes up to an operator, a comma, a colon, a `[` or the end of the statement. Capitals matter.
- A name in double quotes can have anything except a double quote.
- An indented line belongs to the nearest line above that is indented less and opens a group, lane, class, package or fragment. A tab counts as one column.
- A setting can be on any line. With an unknown value it keeps its default, and that is a problem.

### Group membership

1. To the group or lane where it starts a line, or has a line of its own.
2. Otherwise to the first group that mentions it.
3. In a diagram with lanes, a box without one joins the lane of the first box that it connects to.

All lanes form one pool, side by side, and the flow goes down.

### Operators

The longest match counts. Those that are words need spaces around them.

| Operator | Start | End | Line |
| --- | --- | --- | --- |
| `->` | | `arrow`, in sequences `triangle` | Solid |
| `->>` | | `arrow` | Solid |
| `-->`, `-->>` | | `arrow` | Dashed |
| `--` | | | Solid |
| `..` | | | Dashed |
| `<->` | `arrow` | `arrow` | Solid |
| `<-` | `arrow` | | Solid |
| `<--` | `arrow` | | Dashed |
| `=>` | | `arrow` | Solid, 4 wide |
| `<=>` | `arrow` | `arrow` | Solid, 4 wide |
| `--\|>`, `extends` | | `triangle_outline` | Solid, B is above A |
| `<\|--` | `triangle_outline` | | Solid |
| `..\|>`, `implements` | | `triangle_outline` | Dashed, B is above A |
| `<\|..` | `triangle_outline` | | Dashed |
| `*--`, `--*` | `diamond` at the `*` | | Solid |
| `o--`, `--o` | `diamond_outline` at the `o` | | Solid |
| `..>`, `<..` | `arrow` at the `>` or `<` | | Dashed |
| `include`, `includes` | | `arrow` | Dashed, labelled «include», doesn't affect the order |
| `extend` | | `arrow` | Dashed, labelled «extend», doesn't affect the order |
| `create` | | `arrow` | Dashed, creates the participant in sequences |

- A label belongs to the last step of a chain, and to every line of a fan-out.
- Quoted text next to an operator labels that end of the line. Either end can have none.

### Styles

- A colour can also follow a name without brackets: `API #2a78d6`.
- A colour is for the border and the text, and gives a light fill.
- Other names: `ellipse` is `circle`, `actor` is `person`, `package` is `folder`.
- More shapes: `start`, `end`, `flow end`, `action`, `decision`, `fork`, `join`, `group`.
- A box with an unknown style is a plain box.

### Classes

- A member with a `(` is an operation, any other an attribute. Both are kept as written.
- `(abstract)` sets the name in italics, `(interface)` adds «interface», `(enum)` adds «enumeration».
- A class that is written again adds to its members.

### Sequences

- A return from a participant that was called gives it an activation bar, from the call to the return. Calls in between nest.
- An `end` line after a fragment is allowed and does nothing.

A statement of another kind of diagram, such as a lane in a class diagram, is a problem.

## Charts

### The first line

- Case doesn't matter, and options follow after spaces.
- `donut` is `doughnut`, plurals such as `bars` work, and the word `chart` after the kind is ignored.
- An unknown kind is a problem. The chart is then a bar chart, and its options still count.
- A first line with a colon that isn't a kind is a problem, and is read as a setting or a row.

### Settings

- A later setting replaces an earlier one with the same name.
- Double quotes around a value are removed: `title: "Q1 # final"`.
- `$`, `€`, `£`, `¥` and `₹` stand before a number, `%` right after it, and any other unit after a space.
- `min` and `max` are rounded out to the ticks of the axis.
- On a horizontal chart, the title `x` is above the labels, and `y` is under the chart.
- Pies and doughnuts ignore `x`, `y`, `min` and `max`.

### Rows

- The label goes up to the last colon of the line, so `10:00: 12` works.
- A label in double quotes can have commas, colons and brackets. It is needed for the name of a setting: `"title": 5`.
- A row without a label or a colon is a problem and is left out.
- A row can have no values: `Thu:`.
- The last colour in the brackets counts. `grey` is `gray`.

### Values

- A value is an optional sign, digits and an optional fraction: `12`, `.5`, `-3.25`.
- A currency sign before the digits or a `%` after them isn't part of the number. Without a `unit`, the first one becomes the unit.
- Anything else is a problem, and the value is missing. It leaves out a bar, and a gap in a line.

### Series

- With a `series` line, more values than names are a problem and aren't drawn.
- Without one, there are as many as the longest row has values, and they have no names.
- More than 8 series, a second series in a pie, and a negative slice are problems and aren't drawn.
- A colour on a row that can't have one is a problem.
