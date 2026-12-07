import type { Edge, NgDiagramModelService } from 'ng-diagram';
import type { EditorEdgeData } from '../models/editor-edge.models';
import { parallelEdgeStyle } from '../models/editor-edge.models';

function pairKey(source: string, target: string): string {
  return source < target ? `${source}::${target}` : `${target}::${source}`;
}

/** Recalcula parallelIndex/parallelCount y labelPosition de aristas entre los mismos nodos. */
export async function refreshParallelEdgeStyles(
  modelService: NgDiagramModelService,
  edgeIds?: string[],
): Promise<void> {
  const edges = modelService.getModel().getEdges() as Edge<EditorEdgeData>[];
  const relevant = edgeIds
    ? edges.filter((edge) => edgeIds.includes(edge.id))
    : edges;

  const groups = new Map<string, Edge<EditorEdgeData>[]>();
  for (const edge of relevant) {
    if (!edge.source || !edge.target) continue;
    const key = pairKey(edge.source, edge.target);
    const list = groups.get(key) ?? [];
    list.push(edge);
    groups.set(key, list);
  }

  // Incluir hermanas del mismo par aunque no estuvieran en edgeIds.
  if (edgeIds) {
    for (const edge of edges) {
      if (!edge.source || !edge.target) continue;
      const key = pairKey(edge.source, edge.target);
      if (!groups.has(key)) continue;
      const list = groups.get(key)!;
      if (!list.some((item) => item.id === edge.id)) {
        list.push(edge);
      }
    }
  }

  const updates: Array<{ id: string; data: EditorEdgeData }> = [];
  for (const list of groups.values()) {
    const count = list.length;
    list.forEach((edge, index) => {
      const style = parallelEdgeStyle(index);
      const next: EditorEdgeData = {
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

  if (updates.length === 0) return;
  await modelService.updateEdges(updates);
}
