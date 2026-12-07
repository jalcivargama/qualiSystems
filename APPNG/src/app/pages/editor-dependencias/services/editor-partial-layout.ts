import type { Edge, Node, Point } from 'ng-diagram';
import { resolveElkOptions } from '../../../shared/diagram/layout/diagram-layout.config';
import { layoutWithElk } from '../../../shared/diagram/layout/diagram-layout.service';
import { EDITOR_NODE_SIZE } from '../models/editor-node.models';

const NODE_GAP = 28;

/**
 * Distribuye solo nodos nuevos alrededor del ancla, sin mover nodos ya acomodados.
 * Usa ELK sobre el subgrafo ancla+nuevos y traslada el resultado para fijar el ancla.
 */
export async function layoutNewNodesAroundAnchor(options: {
  anchorId: string;
  anchorPosition: Point;
  newNodes: Node[];
  edges: Edge[];
  occupied: Array<{ id: string; position: Point; width: number; height: number }>;
}): Promise<Array<{ id: string; position: Point }>> {
  const { anchorId, anchorPosition, newNodes, edges, occupied } = options;
  if (newNodes.length === 0) return [];

  const anchorNode: Node = {
    id: anchorId,
    position: { ...anchorPosition },
    size: { width: EDITOR_NODE_SIZE.width, height: EDITOR_NODE_SIZE.height },
    data: {},
  };

  const subgraphNodes = [anchorNode, ...newNodes];
  const subgraphIds = new Set(subgraphNodes.map((node) => node.id));
  const subgraphEdges = edges.filter(
    (edge) => subgraphIds.has(edge.source) && subgraphIds.has(edge.target),
  );

  const result = await layoutWithElk(subgraphNodes, subgraphEdges, {
    elkOptions: resolveElkOptions({
      direction: 'RIGHT',
      elkOverrides: {
        'elk.spacing.nodeNode': '48',
        'elk.layered.spacing.nodeNodeBetweenLayers': '72',
      },
    }),
    rootNodeId: anchorId,
  });

  const elkAnchor = result.nodes.find((node) => node.id === anchorId)?.position ?? {
    x: 0,
    y: 0,
  };
  const dx = anchorPosition.x - elkAnchor.x;
  const dy = anchorPosition.y - elkAnchor.y;

  const placed: Array<{ id: string; position: Point }> = [];
  for (const node of result.nodes) {
    if (node.id === anchorId) continue;
    let position = { x: node.position.x + dx, y: node.position.y + dy };
    position = resolveCollision(position, node.id, occupied, placed);
    placed.push({ id: node.id, position });
  }

  return placed;
}

function resolveCollision(
  position: Point,
  nodeId: string,
  occupied: Array<{ id: string; position: Point; width: number; height: number }>,
  placed: Array<{ id: string; position: Point }>,
): Point {
  const width = EDITOR_NODE_SIZE.width;
  const height = EDITOR_NODE_SIZE.height;
  let next = { ...position };

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const collides = [...occupied, ...placed.map((entry) => ({
      id: entry.id,
      position: entry.position,
      width,
      height,
    }))].some((other) => {
      if (other.id === nodeId) return false;
      return boxesOverlap(
        next.x,
        next.y,
        width,
        height,
        other.position.x,
        other.position.y,
        other.width,
        other.height,
      );
    });

    if (!collides) return next;
    next = {
      x: next.x + (attempt % 2 === 0 ? width + NODE_GAP : 0),
      y: next.y + (attempt % 2 === 1 ? height + NODE_GAP : NODE_GAP / 2),
    };
  }

  return next;
}

function boxesOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw + NODE_GAP
    && ax + aw + NODE_GAP > bx
    && ay < by + bh + NODE_GAP
    && ay + ah + NODE_GAP > by;
}
