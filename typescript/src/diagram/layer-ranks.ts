import type { LayerItem, LayerOptions, MergedEdge } from './layers.ts'

/** Follows the edges depth first. An edge to an item that is still being visited closes a cycle and is reversed. */
export function reverseCycles(items: LayerItem[], edges: MergedEdge[]) {
  const edgesFrom = Map.groupBy(edges, (edge) => edge.from)
  const states = new Map<LayerItem, 'visiting' | 'visited'>()
  const closingEdges: MergedEdge[] = []
  const visit = (item: LayerItem) => {
    states.set(item, 'visiting')
    for (const edge of edgesFrom.get(item) ?? []) {
      const state = states.get(edge.to)
      if (state === 'visiting') closingEdges.push(edge)
      if (state === undefined) visit(edge.to)
    }
    states.set(item, 'visited')
  }
  for (const item of items) {
    if (!states.has(item)) visit(item)
  }

  for (const edge of closingEdges) {
    const { from, to, fromAt, toAt } = edge
    Object.assign(edge, { from: to, to: from, fromAt: toAt, toAt: fromAt })
  }
}

/**
 * Every item goes in the first layer after all items with an edge to it (longest path layering). Items without such an
 * edge go right before the first item they lead to.
 */
export function assignLayers(items: LayerItem[], edges: MergedEdge[], options: LayerOptions) {
  const edgesFrom = Map.groupBy(edges, (edge) => edge.from)
  const edgesTo = Map.groupBy(edges, (edge) => edge.to)
  const layerOf = new Map<LayerItem, number>()
  const findFirstLayer = (item: LayerItem): number => {
    const known = layerOf.get(item)
    if (known !== undefined) return known
    const layer = Math.max(-1, ...(edgesTo.get(item) ?? []).map((edge) => findFirstLayer(edge.from))) + 1
    layerOf.set(item, layer)
    return layer
  }
  for (const item of items) findFirstLayer(item)

  for (const item of items) {
    const next = edgesFrom.get(item)
    if (next && !edgesTo.has(item)) layerOf.set(item, Math.min(...next.map((edge) => layerOf.get(edge.to)!)) - 1)
  }

  moveOuterItems(layerOf, options)
  numberFromZero(layerOf)
  return layerOf
}

function moveOuterItems(layerOf: Map<LayerItem, number>, { firstItem, lastItem }: LayerOptions) {
  const others = [...layerOf].filter(([item]) => item !== firstItem && item !== lastItem).map(([, layer]) => layer)
  if (firstItem && layerOf.has(firstItem)) layerOf.set(firstItem, Math.min(...others) - 1)
  if (lastItem && layerOf.has(lastItem)) layerOf.set(lastItem, Math.max(...others) + 1)
}

function numberFromZero(layerOf: Map<LayerItem, number>) {
  const lowest = Math.min(...layerOf.values())
  for (const [item, layer] of layerOf) layerOf.set(item, layer - lowest)
}
