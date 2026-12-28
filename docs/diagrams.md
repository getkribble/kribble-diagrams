# Diagrams

Diagrams are written as text. You describe the elements and their connections, and the layout is calculated automatically.

````markdown
```diagram
direction: right
Visitor [person] -> Web app
Web app -> API: asks
API -> Database [cylinder]: reads
```
````

![A visitor, a web app, an API and a database](_assets/architecture.svg)

| Type | Use |
| --- | --- |
| ```` ```diagram ```` | [Architecture diagrams](#elements-and-connections), [flowcharts](#flowcharts), [use case diagrams](#use-case-diagrams) |
| ```` ```diagram sequence ```` | [Sequence diagrams](#sequence-diagrams) |
| ```` ```diagram class ```` | [Class diagrams](#class-diagrams) |

## Elements and connections

Write one statement per line. Every name creates an element. If you use the same name again, it refers to the same element. Names are case-sensitive.

| Syntax | Result |
| --- | --- |
| `A` | Element |
| `A -> B` | Arrow from A to B |
| `A -> B: label` | Arrow with a label |
| `A -> B -> C` | Several connections in a row |
| `A -> B, C` | Arrows from A to B and C |
| `A, B -> C` | Arrows from A and B to C |
| `"Sales, EMEA" -> B` | Name with special characters |
| `# note` | Comment, not displayed |

### Connection types

| Syntax | Result |
| --- | --- |
| `->` | Arrow |
| `<->` | Arrow in both directions |
| `<-` | Arrow in the opposite direction |
| `-->` | Dashed arrow |
| `=>` | Thick arrow |
| `--` | Line |
| `..` | Dashed line |

### Shapes and colours

Add shapes, colours and border styles in square brackets after a name, separated by commas:

````markdown
```diagram
direction: right
Orders [queue] -> Worker [green] -> Reports [document, blue]
Worker -> Archive [cloud, dashed]
```
````

![Boxes with shapes and colours](_assets/shapes.svg)

| Property | Values |
| --- | --- |
| Shape | `box`, `square`, `circle`, `diamond`, `cylinder`, `queue`, `cloud`, `document`, `folder`, `person`, `component`, `object`, `note`, `text` |
| Colour | `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `pink`, `gray`, or a hex colour such as `#2a78d6` |
| Border | `dashed`, `dotted`, `thick` |

### Groups

Write the name of the group followed by a colon, and indent its content. Groups can be nested.

````markdown
```diagram
direction: right
Browser -> API
Cloud:
  API -> Database [cylinder]
  API -> Cache [cylinder]
```
````

![A group with three boxes](_assets/groups.svg)

You can write small groups on a single line: `Cloud: API, Database`

## Settings

Write settings on separate lines, as in `direction: right`.

| Setting | Values | Default |
| --- | --- | --- |
| `direction` | `down`, `right`, `up`, `left` | `down` |
| `look` | `hand-drawn`, `clean` | `hand-drawn` |

## Flowcharts

Some names have a special meaning in flowcharts:

| Name | Result |
| --- | --- |
| `start`, `end` | Start and end point |
| Name that ends with `?` | Decision |
| `fork`, `join` | Bar that splits or joins parallel paths. Add a number if you need several, such as `fork 2` |

````markdown
```diagram
start -> Write a page -> Finished?
Finished? -> Publish: yes
Finished? -> Write a page: no
Publish -> end
```
````

![A flowchart with a decision](_assets/flowchart.svg)

### Swimlanes

Use swimlanes to show who is responsible for each step. Start a lane with `lane` and indent its elements. Swimlanes and groups can't be combined in one diagram.

````markdown
```diagram
lane Customer:
  Order -> Pay
lane Shop:
  Pay -> Pack -> Ship
```
````

![Two swimlanes](_assets/swimlanes.svg)

## Use case diagrams

Use the shapes `actor`, `usecase` and `boundary`, and the words `include` and `extend`:

````markdown
```diagram
direction: right
Customer [actor] -- Place order [usecase]
Shop [boundary]:
  Place order include Check stock [usecase]
  Give discount [usecase] extend Place order
```
````

![Use cases of a shop](_assets/use-cases.svg)

## Sequence diagrams

Messages are displayed in the order in which they are written. Participants are arranged in the order in which they first appear.

````markdown
```diagram sequence
actor User
User -> Web: open page
Web -> API: get page
alt signed in
  API --> Web: page
else signed out
  API --> Web: 401
note over Web: shows the result
```
````

![A sequence with two alternatives](_assets/sequence.svg)

| Syntax | Result |
| --- | --- |
| `A -> B: text` | Synchronous message |
| `A ->> B: text` | Asynchronous message |
| `A --> B: text` | Return message |
| `A -> A: text` | Message to itself |
| `A create B: text` | Creates participant B at this point |
| `participant A`, `actor A` | Declares a participant, for example to change the order. An actor is displayed as a person |
| `note over A: text` | Note. Also available as `note over A, B`, `note left of A` and `note right of A` |

### Conditions and loops

Indent the messages that belong to a condition or loop:

| Syntax | Meaning |
| --- | --- |
| `alt …` and `else …` | Alternatives |
| `opt …` | Optional messages |
| `loop …` | Repeated messages |
| `par` and `and` | Parallel messages |
| `break …` | Ends the sequence |
| `critical` | Can't be interrupted |

## Class diagrams

Indent the members of a class below its name. Members with parentheses are displayed as operations, all others as attributes.

````markdown
```diagram class
Shape (abstract)
  name: string
  area(): number
Circle extends Shape
Drawing "1" *-- "0..*" Shape
```
````

![Three classes](_assets/classes.svg)

| Syntax | Result |
| --- | --- |
| `A extends B` or `A --\|> B` | Inheritance |
| `A implements B` or `A ..\|> B` | Implementation of an interface |
| `A *-- B` | Composition: B is a part of A |
| `A o-- B` | Aggregation: A has B |
| `A ..> B` | Dependency: A uses B |
| `A "1" -- "0..*" B` | Association with multiplicities |
| `A (abstract)`, `(interface)`, `(enum)` | Type of the class |
| `package Name:` followed by indented lines | Package |

## Errors

If a line contains an error, it is reported and skipped. The rest of the diagram is still displayed.

For the exact syntax rules, see [Diagram and chart grammar](parsing-rules.md).
