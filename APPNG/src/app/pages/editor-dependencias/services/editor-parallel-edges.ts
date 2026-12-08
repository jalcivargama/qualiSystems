import type { NgDiagramModelService } from 'ng-diagram';
import { refreshParallelEdgeStyles as refreshSharedParallelEdgeStyles } from '../../../shared/diagram/edges/parallel-edge-index';

/** Recalcula parallelIndex/parallelCount y labelPosition de aristas entre los mismos nodos. */
export async function refreshParallelEdgeStyles(
  modelService: NgDiagramModelService,
  edgeIds?: string[],
): Promise<void> {
  await refreshSharedParallelEdgeStyles(modelService, edgeIds);
}
