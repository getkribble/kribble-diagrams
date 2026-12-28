import { clamp } from './boxes.ts'
import type { Layers, Vertex } from './layer-order.ts'
import type { LaneSpan, LayerItem, LayerOptions, LayerPlacement, MergedEdge } from './layers.ts'

interface OrderedLayers {
  layers: Layers
  layerOf: Map<LayerItem, number>
  edges: MergedEdge[]
  connected: LayerItem[]
  unconnected: LayerItem[]
  options: LayerOptions
}

export function placeLayers(ordered: OrderedLayers): LayerPlacement {
  const { layers, unconnected, options } = ordered
  placeAcross(layers, options)
  const lanes = options.lanes ? placeInLanes(layers, options, options.lanes) : []
  const placement: LayerPlacement = { corners: new Map(), length: 0, lanes }
  placeAlong(ordered, placement)
  if (unconnected.length > 0) placeUnconnected(ordered, placement)
  return placement
}

// ---- across the arrows ----

const PLACEMENT_ROUNDS = 12

/** Starts with all vertices packed to the left, then moves each layer closer to its neighbours, down and up in turn. */
function placeAcross(layers: Layers, options: LayerOptions) {
  for (const layer of layers) {
    for (const [index, offset] of getPackedOffsets(layer, options).entries()) layer[index]!.centre = offset
  }
  for (let round = 0; round < PLACEMENT_ROUNDS; round++) {
    for (const layer of layers.slice(1)) moveToNeighbours(layer, ['above'], options)
    for (const layer of layers.slice(0, -1).toReversed()) moveToNeighbours(layer, ['below'], options)
  }
  for (const layer of layers) moveToNeighbours(layer, ['above', 'below'], options)
}

/** Between the centres. */
function getDistanceBetween(a: Vertex, b: Vertex, { gapAcross }: LayerOptions) {
  // A gap between items is wider than one beside a bend.
  const bendCount = [a, b].filter(({ item }) => !item).length
  const gap = gapAcross / (bendCount + 1)
  return (a.across + b.across) / 2 + Math.max(gap, a.labelRoom + b.labelRoom)
}

/** The centres of tightly packed vertices, from the centre of the first. */
function getPackedOffsets(vertices: Vertex[], options: LayerOptions) {
  const offsets = [0]
  for (let i = 1; i < vertices.length; i++) {
    offsets.push(offsets[i - 1]! + getDistanceBetween(vertices[i - 1]!, vertices[i]!, options))
  }
  return offsets
}

/**
 * As close as possible to the weighted average of the vertices linked on the given sides. Order and distances are kept.
 */
function moveToNeighbours(layer: Vertex[], sides: ('above' | 'below')[], options: LayerOptions) {
  const offsets = getPackedOffsets(layer, options)
  const wanted = layer.map((vertex, index) => {
    let sum = 0
    let weight = 0
    for (const side of sides) {
      for (const { vertex: neighbour, offset, farOffset } of vertex[side]) {
        const straight = neighbour.centre + farOffset * neighbour.across - offset * vertex.across
        const linkWeight = getStraightness(vertex, neighbour)
        sum += straight * linkWeight
        weight += linkWeight
      }
    }
    const place = weight > 0 ? { value: sum / weight, weight } : { value: vertex.centre, weight: 0.5 }
    // Without the offsets, keeping the distances means never decreasing.
    return { value: place.value - offsets[index]!, weight: place.weight }
  })
  for (const [index, value] of getClosestNonDecreasing(wanted).entries()) layer[index]!.centre = value + offsets[index]!
}

/** The weight of a straight line between two vertices. A long edge with many bends looks worst. */
function getStraightness(a: Vertex, b: Vertex) {
  if (a.item && b.item) return 1
  return a.item || b.item ? 2 : 8
}

/**
 * Returns the values closest to the wanted ones (by weighted least squares) that never decrease. This is isotonic
 * regression with the pool-adjacent-violators algorithm: a value that would decrease is pooled with the ones before it
 * into their average.
 */
function getClosestNonDecreasing(wanted: { value: number; weight: number }[]) {
  const pools: { sum: number; weight: number; count: number }[] = []
  for (const { value, weight } of wanted) {
    const last = { sum: weight * value, weight, count: 1 }
    let before = pools.at(-1)
    while (before && before.sum / before.weight > last.sum / last.weight) {
      last.sum = before.sum + last.sum
      last.weight = before.weight + last.weight
      last.count += before.count
      pools.pop()
      before = pools.at(-1)
    }
    pools.push(last)
  }
  return pools.flatMap(({ sum, weight, count }) => Array<number>(count).fill(sum / weight))
}

// ---- lanes ----

const MIN_LANE_WIDTH = 160
const LANE_ROUNDS = 3

type LaneOptions = NonNullable<LayerOptions['lanes']>

/** Moves the vertices first to the middle of their lane, then towards their neighbours as far as it allows. */
function placeInLanes(layers: Layers, options: LayerOptions, laneOptions: LaneOptions) {
  const lanes = measureLanes(layers, options, laneOptions)
  for (let round = 0; round < LANE_ROUNDS; round++) {
    for (const layer of layers) {
      for (const [laneIndex, vertices] of splitByLane(layer)) {
        const lane = lanes[laneIndex]!
        const offsets = getPackedOffsets(vertices, options)
        const wanted = round === 0 ? lane.start + lane.width / 2 : getStartNearNeighbours(vertices, offsets)
        placeInLane(vertices, offsets, lane, laneOptions.padding, wanted)
      }
    }
  }
  return lanes.map(({ start, width }) => ({ start: Math.round(start), width: Math.round(width) }))
}

function measureLanes(layers: Layers, options: LayerOptions, { count, padding }: LaneOptions) {
  const needed = Array<number>(count).fill(0)
  for (const layer of layers) {
    for (const [lane, vertices] of splitByLane(layer)) {
      const width = getPackedOffsets(vertices, options).at(-1)! + (vertices[0]!.across + vertices.at(-1)!.across) / 2
      needed[lane] = Math.max(needed[lane]!, width)
    }
  }
  const lanes: LaneSpan[] = []
  for (const width of needed) {
    const previous = lanes.at(-1)
    const start = previous ? previous.start + previous.width : 0
    lanes.push({ start, width: Math.max(MIN_LANE_WIDTH, width + 2 * padding) })
  }
  return lanes
}

function splitByLane(layer: Vertex[]) {
  return Map.groupBy(layer, ({ lane }) => lane)
}

/** The first vertex comes as close to the wanted centre as the lane allows. */
function placeInLane(vertices: Vertex[], offsets: number[], lane: LaneSpan, padding: number, wanted: number) {
  const first = vertices[0]!
  const last = vertices.at(-1)!
  const width = offsets.at(-1)! + (first.across + last.across) / 2
  const lowest = lane.start + padding + first.across / 2
  const highest = lane.start + lane.width - padding - width + first.across / 2
  const start = clamp(wanted, lowest, highest)
  for (const [index, vertex] of vertices.entries()) vertex.centre = start + offsets[index]!
}

/** The centre of the first vertex that brings all of them, on average, closest to their neighbours. */
function getStartNearNeighbours(vertices: Vertex[], offsets: number[]) {
  const wanted = vertices.map((vertex, index) => {
    const centres = [...vertex.above, ...vertex.below].map((link) => link.vertex.centre)
    return (centres.length > 0 ? getAverage(centres) : vertex.centre) - offsets[index]!
  })
  return getAverage(wanted)
}

function getAverage(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

// ---- along the arrows ----

function placeAlong({ layers, layerOf, edges, options }: OrderedLayers, placement: LayerPlacement) {
  const gaps = getGapsBetweenLayers(layers.length, layerOf, edges, options)
  const left = options.lanes ? 0 : (getExtent(layers)?.left ?? 0)
  let start = 0
  for (const [index, layer] of layers.entries()) {
    const thickness = Math.max(...layer.map(({ along }) => along))
    for (const { item, centre } of layer) {
      if (!item) continue
      const across = Math.round(centre - item.across / 2 - left)
      placement.corners.set(item, { across, along: Math.round(start + (thickness - item.along) / 2) })
    }
    placement.length = start + thickness
    start = placement.length + gaps[index]!
  }
  placement.length = Math.round(placement.length)
}

function getExtent(layers: Layers) {
  const vertices = layers.flat()
  if (vertices.length === 0) return undefined
  const left = Math.min(...vertices.map(({ centre, across }) => centre - across / 2))
  const right = Math.max(...vertices.map(({ centre, across }) => centre + across / 2))
  return { left, right }
}

const ROOM_AROUND_LABEL = 48
const ROOM_FOR_END_LABELS = 40
/** The part of the label room that the normal gap already has. */
const LABEL_ROOM_IN_NORMAL_GAP = 24
const ROOM_PER_EDGE = 12
const EDGES_IN_NORMAL_GAP = 2
const MAX_ROOM_FOR_EDGES = 96

/** Labels and many edges side by side need more than the normal gap. */
function getGapsBetweenLayers(
  layerCount: number,
  layerOf: Map<LayerItem, number>,
  edges: MergedEdge[],
  { gapAlong }: LayerOptions,
) {
  const gaps = Array<number>(layerCount).fill(gapAlong)
  const edgeCounts = Array<number>(layerCount).fill(0)
  for (const { from, to, labelAlong, hasEndLabels, count } of edges) {
    const first = layerOf.get(from)!
    const last = layerOf.get(to)!
    const forLabel = labelAlong > 0 ? labelAlong + ROOM_AROUND_LABEL : 0
    const forLabels = forLabel + (hasEndLabels ? ROOM_FOR_END_LABELS : 0)
    if (forLabels > 0) gaps[first] = Math.max(gaps[first]!, gapAlong + forLabels - LABEL_ROOM_IN_NORMAL_GAP)
    for (let layer = first; layer < last; layer++) edgeCounts[layer]! += count
  }
  return gaps.map((gap, layer) => {
    const forEdges = ROOM_PER_EDGE * Math.max(0, edgeCounts[layer]! - EDGES_IN_NORMAL_GAP)
    return Math.max(gap, gapAlong + Math.min(MAX_ROOM_FOR_EDGES, forEdges))
  })
}

// ---- items without edges ----

const MIN_ROW_WIDTH = 560
const PAIR_GAP = 110

function placeUnconnected({ layers, connected, unconnected, options }: OrderedLayers, placement: LayerPlacement) {
  const { gapAcross, gapAlong, pairs = [] } = options
  const partners = getPartners(pairs)
  const extent = getExtent(layers)
  const rowWidth = Math.max(MIN_ROW_WIDTH, extent ? extent.right - extent.left : 0)

  const gapBelowLayers = pairs.length > 0 ? Math.max(gapAlong, PAIR_GAP) : gapAlong
  let along = connected.length > 0 ? placement.length + gapBelowLayers : 0
  let across = 0
  let rowHeight = 0
  let previous: LayerItem | undefined
  for (const item of orderPairsTogether(unconnected, partners)) {
    if (previous) {
      const isPair = partners.get(previous)?.includes(item)
      across += isPair ? Math.max(gapAcross, PAIR_GAP) : gapAcross
      if (across + item.across > rowWidth) {
        across = 0
        along += rowHeight + gapAlong
        rowHeight = 0
      }
    }
    placement.corners.set(item, { across: Math.round(across), along: Math.round(along) })
    across += item.across
    rowHeight = Math.max(rowHeight, item.along)
    previous = item
  }
}

function getPartners(pairs: [LayerItem, LayerItem][]) {
  const partners = new Map<LayerItem, LayerItem[]>()
  for (const [a, b] of pairs) {
    partners.set(a, [...(partners.get(a) ?? []), b])
    partners.set(b, [...(partners.get(b) ?? []), a])
  }
  return partners
}

/** Breadth first from pair to pair, so that partners follow each other. */
function orderPairsTogether(items: LayerItem[], partners: Map<LayerItem, LayerItem[]>) {
  const order = new Set<LayerItem>()
  for (const start of items) {
    if (order.has(start)) continue
    const group = new Set([start])
    // Iterating a Set includes the items added on the way.
    for (const item of group) {
      for (const partner of partners.get(item) ?? []) {
        if (items.includes(partner)) group.add(partner)
      }
    }
    for (const item of group) order.add(item)
  }
  return order
}
