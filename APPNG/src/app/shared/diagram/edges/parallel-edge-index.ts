import type { Edge, NgDiagramModelService } from 'ng-diagram';
import { canonicalPairKey, parallelEdgeStyle } from './floating-edges.utils';

/** Campos mínimos de indexación paralela en data de arista. */
export interface ParallelEdgeFields {
  parallelIndex?: number;
  parallelCount?: number;
  labelPosition?: number;
}

function isVisuallyActive(edge: Edge): boolean {
  return edge.hidden !== true && edge.computedHidden !== true;
}

/**
 * Recalcula parallelIndex/parallelCount y labelPosition por par canónico de nodos.
 * Orden determinista por id. Excluye aristas ocultas del conteo.
 */
export async function refreshParallelEdgeStyles(
  modelService: NgDiagramModelService,
  edgeIds?: string[],
): Promise<void> {
  const edges = modelService.getModel().getEdges() as Edge<ParallelEdgeFields & Record<string, unknown>>[];
  const relevant = edgeIds
    ? edges.filter((edge) => edgeIds.includes(edge.id))
    : edges;

  const groups = new Map<string, Edge<ParallelEdgeFields & Record<string, unknown>>[]>();
  for (const edge of relevant) {
    if (!edge.source || !edge.target) continue;
    if (!isVisuallyActive(edge)) continue;
    const key = canonicalPairKey(edge.source, edge.target);
    const list = groups.get(key) ?? [];
    list.push(edge);
    groups.set(key, list);
  }

  if (edgeIds) {
    for (const edge of edges) {
      if (!edge.source || !edge.target) continue;
      if (!isVisuallyActive(edge)) continue;
      const key = canonicalPairKey(edge.source, edge.target);
      if (!groups.has(key)) continue;
      const list = groups.get(key)!;
      if (!list.some((item) => item.id === edge.id)) {
        list.push(edge);
      }
    }
  }

  const updates: Array<{ id: string; data: ParallelEdgeFields & Record<string, unknown> }> = [];

  for (const list of groups.values()) {
    list.sort((a, b) => a.id.localeCompare(b.id));
    const count = list.length;
    list.forEach((edge, index) => {
      const style = parallelEdgeStyle(index);
      const next = {
        ...edge.data,
        parallelIndex: style.parallelIndex,
        parallelCount: count,
        labelPosition: style.labelPosition,
      };
      const prev = edge.data;
      if (
        prev.parallelIndex === next.parallelIndex &&
        prev.parallelCount === next.parallelCount &&
        prev.labelPosition === next.labelPosition
      ) {
        return;
      }
      updates.push({ id: edge.id, data: next });
    });
  }

  for (const edge of edges) {
    if (isVisuallyActive(edge)) continue;
    if ((edge.data.parallelCount ?? 1) <= 1 && (edge.data.parallelIndex ?? 0) === 0) {
      continue;
    }
    const style = parallelEdgeStyle(0);
    updates.push({
      id: edge.id,
      data: {
        ...edge.data,
        parallelIndex: 0,
        parallelCount: 1,
        labelPosition: style.labelPosition,
      },
    });
  }

  if (updates.length === 0) return;
  await modelService.updateEdges(updates);
}
