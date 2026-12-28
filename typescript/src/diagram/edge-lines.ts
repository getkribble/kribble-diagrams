import type { Line } from '../shapes/line.ts'
import type { Shape } from '../shapes/shape.ts'
import { getCentre, getRight, type Point, type Rect } from './boxes.ts'
import { placeLabel, placeLoopLabel } from './edge-labels.ts'
import { createLineLook, type ElementIds } from './element-looks.ts'
import type { Edge, GraphModel, Member } from './model.ts'
import { choosePorts, PORT_GAP, type Side } from './ports.ts'
import { routeConnections } from './router.ts'
import { separateRoutes } from './separate-routes.ts'

export interface Connection {
  edge: Edge
  from: ConnectionEnd
  to: ConnectionEnd
  /** Empty when the edge connects a shape to itself. */
  route: Point[]
}

export interface ConnectionEnd {
  member: Member
  shape: Shape
  otherShape: Shape
  side: Side
  /** Where the line starts or ends, slightly outside the shape. */
  port: Point
}

export interface Obstacle extends Rect {
  member: Member
}

export function createEdgeLines(model: GraphModel, shapes: Map<Member, Shape>, ids: ElementIds) {
  const connections = model.edges.map((edge): Connection => {
    const from = shapes.get(edge.from)!
    const to = shapes.get(edge.to)!
    return { edge, from: createEnd(edge.from, from, to), to: createEnd(edge.to, to, from), route: [] }
  })
  const obstacles = [...model.nodes, ...model.groups].map((member): Obstacle => {
    const { x, y, width, height } = shapes.get(member)!
    return { member, x, y, width, height }
  })

  const betweenShapes = connections.filter(({ edge }) => !isLoop(edge))
  choosePorts(betweenShapes, model.direction)
  routeConnections(betweenShapes, obstacles)
  separateRoutes(betweenShapes, obstacles)

  const lines: Line[] = []
  const placedLabels: Rect[] = []
  for (const connection of connections) {
    const { edge, from, route } = connection
    const id = ids.create(edge.key)
    const points = isLoop(edge) ? getLoopRoute(from.shape) : route
    if (points.length < 2) continue // the shapes overlap, and both ends are in one place
    const look = createLineLook(edge.operator, model.isHandDrawn)
    const line: Line = { ...look, id, points, startLabel: edge.startLabel, endLabel: edge.endLabel }
    if (edge.label) {
      line.label = edge.label
      line.labelAt = isLoop(edge)
        ? placeLoopLabel(edge.label, from.shape, LOOP_REACH, placedLabels)
        : placeLabel(connection, { connections, obstacles, placedLabels })
    }
    lines.push(line)
  }
  return lines
}

function isLoop({ from, to }: Edge) {
  return from === to
}

function createEnd(member: Member, shape: Shape, otherShape: Shape): ConnectionEnd {
  return { member, shape, otherShape, side: 'bottom', port: { x: 0, y: 0 } }
}

const LOOP_REACH = 30

function getLoopRoute(shape: Shape): Point[] {
  const halfHeight = Math.min(12, Math.floor(shape.height / 4))
  const middle = getCentre(shape).y
  const top = Math.round(middle - halfHeight)
  const bottom = Math.round(middle + halfHeight)
  const near = getRight(shape) + PORT_GAP
  const far = getRight(shape) + LOOP_REACH
  return [{ x: near, y: top }, { x: far, y: top }, { x: far, y: bottom }, { x: near, y: bottom }]
}
