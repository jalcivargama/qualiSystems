import type { Edge, Node } from 'ng-diagram';
import {
  DIAGRAM_ARROW,
  DIAGRAM_EDGE_TYPE,
  DIAGRAM_NODE_TYPE,
  type DiagramEdgeData,
  type DiagramEdgeInput,
  type DiagramFlowTipe,
  type DiagramGraphInput,
  type DiagramNodeData,
  type DiagramNodeInput,
} from '../models/diagram.models';

/** Arrowheads según flowTipe; independiente de la topología source→target. */
export function arrowheadsForFlowTipe(
  flowTipe: DiagramFlowTipe
): Pick<Edge, 'sourceArrowhead' | 'targetArrowhead'> {
  switch (flowTipe) {
    case 'O':
      return { targetArrowhead: DIAGRAM_ARROW };
    case 'I':
      return { sourceArrowhead: DIAGRAM_ARROW };
    case 'B':
      return { sourceArrowhead: DIAGRAM_ARROW, targetArrowhead: DIAGRAM_ARROW };
    default:
      return {};
  }
}

/** Id visual del nodo: explícito o, por defecto, el componentId de negocio. */
export function resolveVisualNodeId(input: DiagramNodeInput): string {
  const visualId = input.id?.trim() || input.componentId.trim();
  if (!visualId) {
    throw new Error('DiagramNodeInput requiere id visual o componentId no vacío.');
  }
  return visualId;
}

function mapNode(
  input: DiagramNodeInput,
  nodeType: string
): Node<DiagramNodeData> {
  return {
    id: resolveVisualNodeId(input),
    type: nodeType,
    position: { x: 0, y: 0 },
    data: {
      componentId: input.componentId.trim(),
      label: input.label,
      typeLabel: input.typeLabel,
      componentType: input.componentType,
      external: input.external === true,
      ...(input.isRoot ? { isRoot: true } : {}),
      ...(input.tooltipLines?.length ? { tooltipLines: [...input.tooltipLines] } : {}),
      ...(input.hasMore ? { hasMore: true } : {}),
    },
  };
}

function mapEdge(
  input: DiagramEdgeInput,
  edgeType: string,
  knownNodeIds: Set<string>,
  defaultPorts: { sourcePort: string; targetPort: string }
): Edge<DiagramEdgeData> {
  if (!knownNodeIds.has(input.sourceId) || !knownNodeIds.has(input.targetId)) {
    throw new Error(
      `Arista ${input.id}: sourceId/targetId deben referir ids visuales existentes.`
    );
  }
  const flowTipe = input.flowTipe ?? null;
  const labelPosition =
    typeof input.labelPosition === 'number' &&
    input.labelPosition > 0 &&
    input.labelPosition < 1
      ? input.labelPosition
      : 0.5;

  return {
    id: input.id,
    type: edgeType,
    source: input.sourceId,
    target: input.targetId,
    sourcePort: defaultPorts.sourcePort,
    targetPort: defaultPorts.targetPort,
    routing: 'orthogonal',
    routingMode: 'auto',
    data: {
      label: input.label,
      flowTipe,
      labelPosition,
      ...(input.description != null && input.description !== ''
        ? { description: input.description }
        : {}),
    },
    ...arrowheadsForFlowTipe(flowTipe),
  };
}

/**
 * Construye el modelo ng-diagram a partir de nodos/aristas de dominio.
 * - `Node.id` = id visual (único en canvas).
 * - `data.componentId` = id de negocio (puede repetirse entre nodos).
 */
export function buildDiagramModel(input: DiagramGraphInput): {
  nodes: Node<DiagramNodeData>[];
  edges: Edge<DiagramEdgeData>[];
} {
  const nodeType = input.nodeType ?? DIAGRAM_NODE_TYPE;
  const edgeType = input.edgeType ?? DIAGRAM_EDGE_TYPE;
  const defaultPorts = input.defaultPorts ?? {
    sourcePort: 'port-bottom',
    targetPort: 'port-top',
  };
  const nodes = input.nodes.map((node) => mapNode(node, nodeType));
  const knownNodeIds = new Set(nodes.map((node) => node.id));

  if (knownNodeIds.size !== nodes.length) {
    throw new Error('Los ids visuales de nodo deben ser únicos en el diagrama.');
  }

  const edges = input.edges.map((edge) =>
    mapEdge(edge, edgeType, knownNodeIds, defaultPorts)
  );
  return { nodes, edges };
}
