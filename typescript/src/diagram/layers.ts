// The layered layout places boxes in layers, so that the edges between them go from one layer to a later one. This is
// known as Sugiyama's method. Its steps are the calls in layOutLayers.
//
// All of it works for arrows that go down: "across" is along a layer, from left to right, and "along" follows the
// arrows. The caller turns the result for other directions.

import { addBends, orderLayers } from './layer-order.ts'
import { placeLayers } from './layer-positions.ts'
import { assignLayers, reverseCycles } from './layer-ranks.ts'

export interface LayerItem {
  across: number
  along: number
  /** Undefined without lanes. */
  lane?: number
}

export interface LayerEdge {
  from: LayerItem
  to: LayerItem
  /** Where along the sides of the items it arrives, from 0 to 1. */
  fromAt: number
  toAt: number
  labelAcross: number
  labelAlong: number
  hasEndLabels: boolean
}

/** All edges between the same two items, as one. */
export interface MergedEdge extends LayerEdge {
  count: number
}

export interface LayerOptions {
  gapAcross: number
  gapAlong: number
  lanes?: { count: number; padding: number }
  /** Kept in a layer of their own before and after all others. */
  firstItem?: LayerItem
  lastItem?: LayerItem
  /** Put next to each other when nothing else connects them. */
  pairs?: [LayerItem, LayerItem][]
}

export interface LayerPlacement {
  corners: Map<LayerItem, { across: number; along: number }>
  length: number
  lanes: LaneSpan[]
}

export interface LaneSpan {
  start: number
  width: number
}

/** For places along a side, from 0 to 1. */
export const MIDDLE_OF_SIDE = 0.5

export function layOutLayers(items: LayerItem[], edges: LayerEdge[], options: LayerOptions): LayerPlacement {
  const mergedEdges = mergeEdges(edges)
  const withEdge = new Set(mergedEdges.flatMap(({ from, to }) => [from, to]))
  const connected = options.lanes ? items : items.filter((item) => withEdge.has(item))
  const unconnected = items.filter((item) => !connected.includes(item))

  reverseCycles(connected, mergedEdges)
  const layerOf = assignLayers(connected, mergedEdges, options)
  const layers = orderLayers(addBends(connected, mergedEdges, layerOf), options)
  return placeLayers({ layers, layerOf, edges: mergedEdges, connected, unconnected, options })
}

/** Merges edges in either direction. The result goes the way of the first. */
function mergeEdges(edges: LayerEdge[]) {
  const merged: MergedEdge[] = []
  const known = new Map<LayerItem, Map<LayerItem, MergedEdge>>()
  for (const edge of edges) {
    const first = known.get(edge.from)?.get(edge.to) ?? known.get(edge.to)?.get(edge.from)
    if (first) {
      first.labelAcross = Math.max(first.labelAcross, edge.labelAcross)
      first.labelAlong = Math.max(first.labelAlong, edge.labelAlong)
      first.hasEndLabels ||= edge.hasEndLabels
      first.count++
      continue
    }
    const copy = { ...edge, count: 1 }
    merged.push(copy)
    if (!known.has(edge.from)) known.set(edge.from, new Map())
    known.get(edge.from)!.set(edge.to, copy)
  }
  return merged
}
