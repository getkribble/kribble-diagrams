// The second step of the layered layout orders each layer so that few edges cross.

import { type LayerItem, type LayerOptions, type MergedEdge, MIDDLE_OF_SIDE } from './layers.ts'

/** An item, or a bend for every layer that an edge passes through. */
export interface Vertex {
  /** Undefined for a bend. */
  item?: LayerItem
  layer: number
  lane: number
  across: number
  along: number
  /** Kept free on both sides for a label. */
  labelRoom: number
  /** To vertices in the layers before and after. */
  above: Link[]
  below: Link[]
  index: number
  /** The middle, across the arrows. */
  centre: number
}

/** The offsets say where the line arrives at both vertices, as a part of their size from their middle. */
export interface Link {
  vertex: Vertex
  offset: number
  farOffset: number
}

export type Layers = Vertex[][]

/** Splits the edges that pass through layers into links from bend to bend. */
export function addBends(items: LayerItem[], edges: MergedEdge[], layerOf: Map<LayerItem, number>) {
  const vertices = items.map((item) => createVertex({ ...item, item, layer: layerOf.get(item)! }))
  const vertexOf = new Map(vertices.map((vertex) => [vertex.item!, vertex]))
  for (const edge of edges) {
    const from = vertexOf.get(edge.from)!
    const to = vertexOf.get(edge.to)!
    const labelRoom = edge.labelAcross / 2
    if (to.layer === from.layer + 1) from.labelRoom = Math.max(from.labelRoom, labelRoom)

    let previous = from
    let offset = edge.fromAt - MIDDLE_OF_SIDE
    for (let layer = from.layer + 1; layer < to.layer; layer++) {
      const isInFirstHalf = layer - from.layer <= to.layer - layer
      const bend = createVertex({ layer, lane: isInFirstHalf ? from.lane : to.lane })
      if (previous === from) bend.labelRoom = labelRoom
      vertices.push(bend)
      connect(previous, bend, offset, 0)
      previous = bend
      offset = 0
    }
    connect(previous, to, offset, edge.toAt - MIDDLE_OF_SIDE)
  }
  return vertices
}

function createVertex(values: Partial<Vertex> & { layer: number }): Vertex {
  const { item, layer, lane = 0, across = 0, along = 0 } = values
  return { item, layer, lane, across, along, labelRoom: 0, above: [], below: [], index: 0, centre: 0 }
}

function connect(from: Vertex, to: Vertex, fromOffset: number, toOffset: number) {
  from.below.push({ vertex: to, offset: fromOffset, farOffset: toOffset })
  to.above.push({ vertex: from, offset: toOffset, farOffset: fromOffset })
}

const MAX_SWEEPS = 24
const MAX_SWAP_ROUNDS = 8

/**
 * Sweeps down and up, sorting each layer by the average place of the neighbours (the barycenter method), and keeps the
 * best order. Then swaps neighbours for as long as that removes crossings.
 */
export function orderLayers(vertices: Vertex[], { lanes }: LayerOptions) {
  const layers = orderDepthFirst(vertices)
  for (const layer of layers) finishOrder(layer)

  let fewest = countAllCrossings(layers)
  let best = layers.map((layer) => [...layer])
  for (let sweep = 0; sweep < MAX_SWEEPS && fewest > 0; sweep++) {
    const goesDown = sweep % 2 === 0
    if (goesDown) for (const layer of layers.slice(1)) sortByNeighbours(layer, 'above')
    else for (const layer of layers.slice(0, -1).toReversed()) sortByNeighbours(layer, 'below')
    const count = countAllCrossings(layers)
    if (count < fewest) {
      fewest = count
      best = layers.map((layer) => [...layer])
    }
  }
  for (const layer of best) updateIndexes(layer)

  for (let round = 0; round < MAX_SWAP_ROUNDS && fewest > 0; round++) {
    const removed = swapNeighbours(best, lanes !== undefined)
    if (removed === 0) break
    fewest -= removed
  }
  return best
}

/** The initial order, in which the vertices are met when following the links from the first layer. */
function orderDepthFirst(vertices: Vertex[]) {
  const layerCount = Math.max(-1, ...vertices.map(({ layer }) => layer)) + 1
  const layers: Layers = Array.from({ length: layerCount }, () => [])
  const placed = new Set<Vertex>()
  const place = (vertex: Vertex) => {
    if (placed.has(vertex)) return
    placed.add(vertex)
    layers[vertex.layer]!.push(vertex)
    for (const link of vertex.below) place(link.vertex)
  }
  for (const vertex of vertices) if (vertex.layer === 0) place(vertex)
  for (const vertex of vertices) place(vertex)
  return layers
}

/** Keeps the vertices of a lane together. Without lanes, all are in the same one. */
function finishOrder(layer: Vertex[]) {
  layer.sort((a, b) => a.lane - b.lane)
  updateIndexes(layer)
}

function updateIndexes(layer: Vertex[]) {
  for (const [index, vertex] of layer.entries()) vertex.index = index
}

/**
 * How much the offset of a link counts next to the index of a vertex. Below 1, it only decides between lines to the
 * same vertex.
 */
const OFFSET_WEIGHT = 0.9

function sortByNeighbours(layer: Vertex[], side: 'above' | 'below') {
  const averages = new Map<Vertex, number>()
  for (const vertex of layer) {
    const links = vertex[side]
    let sum = 0
    for (const link of links) sum += link.vertex.index + (link.farOffset - link.offset) * OFFSET_WEIGHT
    averages.set(vertex, links.length === 0 ? vertex.index : sum / links.length)
  }
  layer.sort((a, b) => averages.get(a)! - averages.get(b)!)
  finishOrder(layer)
}

/** Returns how many crossings it removed. */
function swapNeighbours(layers: Layers, hasLanes: boolean) {
  let removed = 0
  for (const [layerIndex, layer] of layers.entries()) {
    const countAround = () => countCrossingsBelow(layer) + countCrossingsBelow(layers[layerIndex - 1] ?? [])
    for (let left = 0; left + 1 < layer.length; left++) {
      const isAcrossLanes = hasLanes && layer[left]!.lane !== layer[left + 1]!.lane
      if (isAcrossLanes) continue
      const before = countAround()
      swapWithNext(layer, left)
      const after = countAround()
      if (after < before) removed += before - after
      else swapWithNext(layer, left)
    }
  }
  return removed
}

function swapWithNext(layer: Vertex[], left: number) {
  const a = layer[left]!
  const b = layer[left + 1]!
  layer[left] = b
  layer[left + 1] = a
  b.index = left
  a.index = left + 1
}

function countAllCrossings(layers: Layers) {
  return layers.reduce((count, layer) => count + countCrossingsBelow(layer), 0)
}

function countCrossingsBelow(layer: Vertex[]) {
  const links = layer.flatMap((vertex) => vertex.below.map((link) => ({
    from: vertex.index + link.offset * OFFSET_WEIGHT,
    to: link.vertex.index + link.farOffset * OFFSET_WEIGHT,
  })))
  let count = 0
  for (let i = 0; i < links.length; i++) {
    for (let j = i + 1; j < links.length; j++) {
      const a = links[i]!
      const b = links[j]!
      if ((a.from < b.from && a.to > b.to) || (a.from > b.from && a.to < b.to)) count++
    }
  }
  return count
}
