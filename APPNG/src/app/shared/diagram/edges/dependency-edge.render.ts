import type { Edge, Point } from 'ng-diagram';
import type { DiagramEdgeData } from '../models/diagram.models';
import {
  PARALLEL_EDGE_GAP,
  PARALLEL_STUB_LENGTH,
  parallelOrthogonalPoints,
  type ParallelAnchorNode,
  type ParallelOrthogonalOptions,
} from './floating-edges.utils';

export interface ResolveRenderedDependencyEdgeOptions {
  sourceNode?: ParallelAnchorNode;
  targetNode?: ParallelAnchorNode;
  gap?: number;
  stubLength?: number;
}

/**
 * Decide el edge que debe dibujar la plantilla.
 * - count <= 1 / sin posiciones: devolver el edge nativo intacto (conserva points auto).
 * - count > 1: path manual con anclajes separados.
 */
export function resolveRenderedDependencyEdge(
  edge: Edge<DiagramEdgeData>,
  options: ResolveRenderedDependencyEdgeOptions = {},
): Edge<DiagramEdgeData> {
  const index = edge.data?.parallelIndex ?? 0;
  const count = edge.data?.parallelCount ?? 1;
  const source = edge.sourcePosition;
  const target = edge.targetPosition;

  if (count <= 1 || !source || !target) {
    // No tocar points/routingMode: el motor ya calculó el path floating auto.
    return edge;
  }

  const routeOptions: ParallelOrthogonalOptions = {
    sourceNode: options.sourceNode,
    targetNode: options.targetNode,
    gap: options.gap ?? PARALLEL_EDGE_GAP,
    stubLength: options.stubLength ?? PARALLEL_STUB_LENGTH,
  };

  return {
    ...edge,
    routing: 'orthogonal',
    routingMode: 'manual',
    points: parallelOrthogonalPoints(source, target, index, count, routeOptions),
  };
}

/** True si el edge renderizado tiene un path dibujable (puntos suficientes). */
export function hasDrawableEdgePath(edge: Edge, minPoints = 2): boolean {
  return (edge.points?.length ?? 0) >= minPoints;
}

/** Helpers de prueba: construye un edge floating auto con points nativos. */
export function stubAutoEdge(
  partial: Partial<Edge<DiagramEdgeData>> & Pick<Edge, 'id' | 'source' | 'target'>,
  points: Point[],
  data: Partial<DiagramEdgeData> = {},
): Edge<DiagramEdgeData> {
  return {
    sourcePort: undefined,
    targetPort: undefined,
    routing: 'orthogonal',
    routingMode: 'auto',
    sourcePosition: points[0],
    targetPosition: points[points.length - 1],
    points,
    data: {
      label: data.label ?? 'DEP',
      flowTipe: data.flowTipe ?? 'O',
      labelPosition: data.labelPosition ?? 0.5,
      parallelIndex: data.parallelIndex ?? 0,
      parallelCount: data.parallelCount ?? 1,
      ...data,
    },
    ...partial,
  };
}
