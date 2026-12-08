import type { Edge } from 'ng-diagram';
import type { ReroutedEdgeInfo } from './group-collapse.models';

export type EdgeEndpointUpdate = Pick<Edge, 'id'> & Partial<Edge>;

/** Patch visual de un extremo de edge hacia un nodo (y puerto opcional). */
export function endpointPatch(
  endpoint: 'source' | 'target',
  nodeId: string,
  portId?: string,
): Partial<Edge> {
  return endpoint === 'source'
    ? { source: nodeId, sourcePort: portId }
    : { target: nodeId, targetPort: portId };
}

/**
 * Edges con exactamente un extremo dentro del conjunto de hijos del grupo.
 * Soporta externos↔grupo, grupo↔grupo colapsados y múltiples edges paralelos.
 * Las relaciones internas no se re-rutean (se ocultan con los hijos).
 */
export function findBoundaryEdges(
  edges: readonly Edge[],
  childIdSet: ReadonlySet<string>,
  groupId: string,
): ReroutedEdgeInfo[] {
  const reroutedEdges: ReroutedEdgeInfo[] = [];

  for (const edge of edges) {
    const sourceIsChild = childIdSet.has(edge.source);
    const targetIsChild = childIdSet.has(edge.target);
    if (sourceIsChild === targetIsChild) continue;
    if (edge.source === groupId || edge.target === groupId) continue;

    reroutedEdges.push(
      sourceIsChild
        ? {
            edgeId: edge.id,
            endpoint: 'source',
            originalNodeId: edge.source,
            originalPortId: edge.sourcePort,
          }
        : {
            edgeId: edge.id,
            endpoint: 'target',
            originalNodeId: edge.target,
            originalPortId: edge.targetPort,
          },
    );
  }

  return reroutedEdges;
}

/**
 * Restaura endpoints solo si aún apuntan a este grupo
 * (permite expandir grupos en cualquier orden).
 */
export function buildRestoreUpdates(
  edgesById: ReadonlyMap<string, Edge> | ((edgeId: string) => Edge | null | undefined),
  reroutedEdges: readonly ReroutedEdgeInfo[],
  groupId: string,
): EdgeEndpointUpdate[] {
  const resolve =
    typeof edgesById === 'function'
      ? edgesById
      : (edgeId: string) => edgesById.get(edgeId);

  const updates: EdgeEndpointUpdate[] = [];

  for (const {
    edgeId,
    endpoint,
    originalNodeId,
    originalPortId,
  } of reroutedEdges) {
    const edge = resolve(edgeId);
    if (edge?.[endpoint] !== groupId) continue;

    updates.push({
      id: edgeId,
      ...endpointPatch(endpoint, originalNodeId, originalPortId),
    });
  }

  return updates;
}

/**
 * Calcula el endpoint visual de un edge de negocio según grupos colapsados.
 * Los endpoints originales (componentes) siguen siendo la fuente de verdad.
 */
export function resolveCollapsedVisualEndpoint(options: {
  componentVisualId: string;
  collapsedGroupVisualIds: ReadonlySet<string>;
  /** groupId visual del componente, si pertenece a un grupo. */
  ownerGroupVisualId: string | null;
}): string {
  const { componentVisualId, collapsedGroupVisualIds, ownerGroupVisualId } = options;
  if (ownerGroupVisualId && collapsedGroupVisualIds.has(ownerGroupVisualId)) {
    return ownerGroupVisualId;
  }
  return componentVisualId;
}

/** Indica si un edge de negocio cruza la frontera de un grupo colapsado. */
export function isBoundaryRelativeToGroup(
  sourceVisualId: string,
  targetVisualId: string,
  childIdSet: ReadonlySet<string>,
): 'source' | 'target' | null {
  const sourceIsChild = childIdSet.has(sourceVisualId);
  const targetIsChild = childIdSet.has(targetVisualId);
  if (sourceIsChild === targetIsChild) return null;
  return sourceIsChild ? 'source' : 'target';
}
