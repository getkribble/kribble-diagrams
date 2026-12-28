import type { LanesShape } from '../shapes/shape.ts'
import { LINE_HEIGHT } from '../shapes/svg.ts'
import { roundBox } from './boxes.ts'
import { createShapeLook } from './element-looks.ts'
import type { LayerItem } from './layers.ts'
import { layOutLayers } from './layers.ts'
import { createLayerEdge, type NodePlaces } from './layout-groups.ts'
import type { GraphModel, GraphNode, Member } from './model.ts'
import type { NodeBox } from './node-shapes.ts'
import { NAME_FONT_SIZE } from './text-size.ts'

export function layOutLanes(model: GraphModel, nodeBoxes: Map<GraphNode, NodeBox>, id: string) {
  const items = new Map<Member, LayerItem>()
  for (const node of model.nodes) {
    const { shape, layoutWidth } = nodeBoxes.get(node)!
    items.set(node, { across: layoutWidth, along: shape.height, lane: node.lane })
  }
  const edges = model.edges
    .filter((edge) => edge.from !== edge.to)
    .map((edge) => createLayerEdge(edge, items.get(edge.from)!, items.get(edge.to)!, model))
  const options = { gapAcross: 48, gapAlong: 56, lanes: { count: model.lanes.length, padding: 24 } }
  const placed = layOutLayers([...items.values()], edges, options)

  const top = Math.ceil(NAME_FONT_SIZE * LINE_HEIGHT + 14) + 28 // under the names of the lanes
  const places: NodePlaces = new Map()
  for (const node of model.nodes) {
    const item = items.get(node)!
    const { across, along } = placed.corners.get(item)!
    places.set(node, { x: across, y: along + top, width: item.across, height: item.along })
  }

  const lastLane = placed.lanes.at(-1)!
  const shape: LanesShape = {
    ...createShapeLook({}, model.isHandDrawn),
    ...roundBox({ x: 0, y: 0, width: lastLane.start + lastLane.width, height: placed.length + top + 32 }),
    id,
    kind: 'lanes',
    lanes: model.lanes.map((name, index) => ({ name, width: placed.lanes[index]!.width })),
  }
  return { places, shape }
}
