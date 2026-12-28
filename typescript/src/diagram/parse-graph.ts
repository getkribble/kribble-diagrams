import { type SourceLine, trimSpaces } from '../source-lines.ts'
import { collapseSpaces, cutWord, DiagramParser, readLabel } from './diagram-parser.ts'
import { CLASS_MODIFIERS, type Edge, type GraphModel, type GraphNode, type Group, type Member } from './model.ts'
import { cutAtColon, readNames, splitAtOperators, type WrittenName, type WrittenOperator } from './names.ts'

/** Text that can't be read is reported as a problem. */
export function parseGraph(source: string, kind: GraphModel['kind']) {
  return new GraphParser(kind).parse(source)
}

type Block =
  | { type: 'group'; indent: number; group: Group }
  | { type: 'lane'; indent: number; lane: number }
  | { type: 'class'; indent: number; node: GraphNode }

/**
 * Decides on the group and lane of a node. The first place where it starts a line or stands alone counts more than the
 * first mention.
 */
interface NodeHome {
  startGroup?: Group
  mentionGroup?: Group
  startLane?: number
  mentionLane?: number
}

/** The ends are names, because only the end of the text shows whether a name is a node or a group. */
type NamedEdge = Omit<Edge, 'from' | 'to'> & { from: string; to: string }

class GraphParser extends DiagramParser<Block> {
  private readonly nodes = new Map<string, GraphNode>()
  private readonly groups = new Map<string, Group>()
  private readonly lanes: string[] = []
  private readonly homes = new Map<GraphNode, NodeHome>()
  private readonly namedEdges: NamedEdge[] = []
  private readonly edgeCounts = new Map<string, number>()

  constructor(private readonly kind: GraphModel['kind']) {
    super()
  }

  parse(source: string): GraphModel {
    this.readAll(source)

    // These steps need the whole text.
    this.removeNodesThatAreGroups()
    this.assignGroups()
    if (this.lanes.length > 0) this.removeGroups()
    const edges = this.connectEdges()
    if (this.lanes.length > 0) this.assignLanes(edges)

    const { kind, isHandDrawn, lanes, problems } = this
    // The lanes stand side by side.
    const direction = lanes.length > 0 ? 'down' : this.direction
    const nodes = [...this.nodes.values()]
    const groups = [...this.groups.values()]
    return { kind, direction, isHandDrawn, nodes, groups, lanes, edges, problems }
  }

  protected readLine(line: SourceLine) {
    while (this.openBlocks.length > 0 && this.openBlocks.at(-1)!.indent >= line.indent) this.closeBlock()
    if (this.readSetting(line.text)) return
    const outer = this.openBlocks.at(-1)
    if (outer?.type === 'class') outer.node.members.push(collapseSpaces(line.text))
    else this.readStatement(line)
  }

  private readStatement(line: SourceLine) {
    const { before, after } = cutAtColon(line.text)
    const { texts, operators } = splitAtOperators(before, 'graph')
    if (operators.length > 0) {
      this.readEdges(texts, operators, readLabel(after ?? ''))
      return
    }
    if (this.kind === 'class') {
      const packageName = cutWord(before, 'package')
      if (packageName === undefined) this.readClass(line)
      else this.readPackage(line, packageName)
      return
    }
    const lane = cutWord(line.text, 'lane')
    if (lane !== undefined) this.readLane(line, lane)
    else if (after !== undefined || line.opensBlock) this.readGroup(line)
    else this.readNodes(line.text)
  }

  private readNodes(text: string) {
    for (const name of readNames(text, this.report)) this.findOrAddNode(name, true)
  }

  // ---- edges ----

  /** Commas between names give an edge for each. The label is that of the last step. */
  private readEdges(texts: string[], operators: WrittenOperator[], label: string) {
    const steps = this.readSteps(texts, operators)
    if (!steps) return

    for (const [index, step] of steps.entries()) {
      const isLast = index === steps.length - 1
      for (const name of step) {
        if (this.groups.has(name.text)) this.findOrAddGroup(name)
        else this.findOrAddNode(name, !isLast)
      }
    }

    for (const [index, { operator }] of operators.entries()) {
      const isLast = index === operators.length - 1
      const stepLabel = (isLast && label) || operator.label
      for (const { text: from, startLabel } of steps[index]!) {
        for (const { text: to, endLabel } of steps[index + 1]!) {
          this.namedEdges.push({ key: this.createEdgeKey(from, to), from, to, operator, label: stepLabel, startLabel, endLabel })
        }
      }
    }

    if (this.kind !== 'class') return
    for (const { text } of steps.flat()) {
      if (this.groups.has(text)) this.report(`${text} is a package; relationships connect classes`)
    }
  }

  /** The names before, between and after the operators. Undefined when some are missing. */
  private readSteps(texts: string[], operators: WrittenOperator[]) {
    const steps: WrittenName[][] = []
    for (const [index, text] of texts.entries()) {
      const isLast = index === texts.length - 1
      const names = readNames(text, this.report, { isAfterOperator: index > 0, isBeforeOperator: !isLast })
      if (names.length === 0) {
        const isFirst = index === 0
        const operator = operators[isFirst ? 0 : index - 1]!
        this.report(`${operator.text} needs a name ${isFirst ? 'before' : 'after'} it`)
        return undefined
      }
      steps.push(names)
    }
    return steps
  }

  /** Tells edges between the same two names apart. */
  private createEdgeKey(from: string, to: string) {
    const key = `e:${from}→${to}`
    const count = this.edgeCounts.get(key) ?? 0
    this.edgeCounts.set(key, count + 1)
    return `${key}#${count}`
  }

  // ---- lanes, groups and classes ----

  /** `text` is what follows "lane" in "lane Name:". */
  private readLane({ indent }: SourceLine, text: string) {
    const { before, after } = cutAtColon(text)
    if (after === undefined) {
      this.report(`a lane needs a colon: lane ${collapseSpaces(text)}:`)
      return
    }
    const [name] = readNames(before, this.report)
    if (!name) {
      this.report('a lane needs a name')
      return
    }
    if (this.openBlocks.length > 0) {
      this.report("lanes can't be inside groups or other lanes")
      return
    }
    if (!this.lanes.includes(name.text)) this.lanes.push(name.text)
    this.openBlocks.push({ type: 'lane', indent, lane: this.lanes.indexOf(name.text) })
    if (trimSpaces(after)) this.readNodesOnLine(after)
  }

  /** `text` is what follows "package" in "package Name:". */
  private readPackage({ indent }: SourceLine, text: string) {
    const [name] = readNames(text, this.report)
    if (!name) {
      this.report('a package needs a name')
      return
    }
    const isKnown = this.groups.has(name.text)
    const group = this.findOrAddGroup(name)
    if (!isKnown) group.style.shape ??= 'package'
    this.openBlocks.push({ type: 'group', indent, group })
  }

  /** Reads "Name:", which holds the names after the colon or the indented lines after it. */
  private readGroup({ text, indent, opensBlock }: SourceLine) {
    const { before, after = '' } = cutAtColon(text)
    const [name] = readNames(before, this.report)
    if (!name) {
      this.report('a group needs a name')
      return
    }
    const group = this.findOrAddGroup(name)
    this.openBlocks.push({ type: 'group', indent, group })
    if (trimSpaces(after)) this.readNodesOnLine(after)
    else if (!opensBlock) this.report(`nothing is in ${group.name}: indent the lines that belong to it`)
  }

  /** The names belong to the innermost block, which ends with the line. */
  private readNodesOnLine(text: string) {
    this.readNodes(text)
    this.closeBlock()
  }

  /** Reads "Name (modifier)". The indented lines after it are its members. */
  private readClass({ text, indent, opensBlock }: SourceLine) {
    const { before, after = '' } = cutAtColon(text)
    if (trimSpaces(after)) this.report('members go on their own lines, indented under the class')

    const written = new RegExp(`\\((${CLASS_MODIFIERS.join('|')})\\)`).exec(before)
    const modifier = CLASS_MODIFIERS.find((known) => known === written?.[1])
    const names = readNames(written ? before.replace(written[0], ' ') : before, this.report)
    const nodes = names.map((name) => this.findOrAddNode(name, true))
    for (const node of nodes) node.modifier = modifier ?? node.modifier
    if (opensBlock && nodes.length === 1) this.openBlocks.push({ type: 'class', indent, node: nodes[0]! })
  }

  // ---- nodes and groups ----

  /** `startsLine` is true when the name starts a line or stands alone. */
  private findOrAddNode({ text: name, style }: WrittenName, startsLine: boolean) {
    let node = this.nodes.get(name)
    if (!node) {
      node = { type: 'node', name, style: {}, lane: 0, members: [], firstLine: this.lineNumber }
      this.nodes.set(name, node)
      this.homes.set(node, {})
    }
    node.style = { ...node.style, ...style }

    const home = this.homes.get(node)!
    const group = this.openBlocks.findLast((block) => block.type === 'group')?.group
    if (group && group.name !== name) {
      home.mentionGroup ??= group
      if (startsLine) home.startGroup ??= group
    }
    const lane = this.openBlocks.findLast((block) => block.type === 'lane')?.lane
    home.mentionLane ??= lane
    if (startsLine) home.startLane ??= lane
    return node
  }

  private findOrAddGroup({ text: name, style }: WrittenName) {
    let group = this.groups.get(name)
    if (!group) {
      const outer = this.openBlocks.findLast((block) => block.type === 'group')?.group
      group = { type: 'group', name, style: {}, group: outer, firstLine: this.lineNumber }
      this.groups.set(name, group)
    }
    group.style = { ...group.style, ...style }
    return group
  }

  // ---- the end of the text ----

  /** A name can be used before its group is written. */
  private removeNodesThatAreGroups() {
    for (const group of this.groups.values()) {
      const node = this.nodes.get(group.name)
      if (!node) continue
      group.style = { ...node.style, ...group.style }
      this.nodes.delete(group.name)
    }
  }

  private assignGroups() {
    for (const node of this.nodes.values()) {
      const home = this.homes.get(node)!
      node.group = home.startGroup ?? home.mentionGroup
    }
  }

  private removeGroups() {
    const [firstGroup] = this.groups.values()
    if (!firstGroup) return
    this.lineNumber = firstGroup.firstLine
    this.report("groups can't be used with lanes: the group is left out")
    this.groups.clear()
    for (const node of this.nodes.values()) node.group = undefined
  }

  /** Edges to a group that was left out are removed. */
  private connectEdges() {
    return this.namedEdges.flatMap((edge): Edge[] => {
      const from = this.findMember(edge.from)
      const to = this.findMember(edge.to)
      return from && to ? [{ ...edge, from, to }] : []
    })
  }

  private findMember(name: string): Member | undefined {
    return this.groups.get(name) ?? this.nodes.get(name)
  }

  /** The lane where the node was written, else that of a connected node, else the first. */
  private assignLanes(edges: Edge[]) {
    const lanes = new Map<Member, number>()
    for (const [node, { startLane, mentionLane }] of this.homes) {
      const lane = startLane ?? mentionLane
      if (lane !== undefined) lanes.set(node, lane)
    }
    let isChanged = true
    while (isChanged) {
      isChanged = false
      for (const { from, to } of edges) {
        const fromLane = lanes.get(from)
        const toLane = lanes.get(to)
        if (fromLane === undefined && toLane !== undefined) lanes.set(from, toLane)
        else if (toLane === undefined && fromLane !== undefined) lanes.set(to, fromLane)
        else continue
        isChanged = true
      }
    }
    for (const node of this.nodes.values()) node.lane = lanes.get(node) ?? 0
  }
}
