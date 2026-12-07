import type { Edge, NgDiagramModelService, Point } from 'ng-diagram';

/** Patch para edges floating ortogonales en auto. */
export const FLOATING_AUTO_EDGE = {
  routing: 'orthogonal' as const,
  routingMode: 'auto' as const,
  sourcePort: undefined,
  targetPort: undefined,
  points: undefined,
};

export function isFloatingAutoEdge(edge: Edge): boolean {
  return (
    edge.sourcePort == null &&
    edge.targetPort == null &&
    edge.routingMode !== 'manual' &&
    (edge.points?.length ?? 0) === 0 &&
    (edge.routing == null || edge.routing === 'orthogonal')
  );
}

/**
 * Normaliza aristas a floating + orthogonal auto.
 * Reemplaza con delete+add porque updateEdges con undefined no siempre
 * elimina sourcePort/targetPort.
 */
export async function ensureEdgesFloatingAuto(
  modelService: NgDiagramModelService,
  edgeIds: string[],
): Promise<void> {
  if (edgeIds.length === 0) return;
  const dirtyIds: string[] = [];
  const replacements: Edge[] = [];
  for (const id of edgeIds) {
    const edge = modelService.getEdgeById(id);
    if (!edge || isFloatingAutoEdge(edge)) continue;
    dirtyIds.push(id);
    const { points: _points, sourcePort: _sp, targetPort: _tp, ...rest } = edge;
    replacements.push({ ...rest, ...FLOATING_AUTO_EDGE });
  }
  if (replacements.length === 0) return;
  await modelService.deleteEdges(dirtyIds);
  await modelService.addEdges(replacements);
}

/** Separación lateral entre aristas paralelas (mismo origen/destino). */
export const PARALLEL_EDGE_GAP = 18;

/**
 * Estilo visual para aristas paralelas: etiqueta escalonada + índice para offset de trazo.
 * Sin ports fijos: el path se separa en la plantilla de arista.
 */
export function parallelEdgeStyle(parallelIndex: number): {
  labelPosition: number;
  parallelIndex: number;
} {
  return {
    parallelIndex,
    labelPosition: 0.32 + (parallelIndex % 5) * 0.09,
  };
}

/**
 * Path ortogonal con desplazamiento perpendicular para aristas paralelas.
 * Usa sourcePosition/targetPosition ya calculados por ng-diagram (floating).
 */
export function parallelOrthogonalPoints(
  source: Point,
  target: Point,
  parallelIndex: number,
  parallelCount: number,
): Point[] {
  if (parallelCount <= 1) {
    return [source, target];
  }

  const centered = parallelIndex - (parallelCount - 1) / 2;
  const offset = centered * PARALLEL_EDGE_GAP;
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const horizontalDominant = Math.abs(dx) >= Math.abs(dy);

  if (horizontalDominant) {
    const midX = source.x + dx / 2;
    return [
      source,
      { x: midX, y: source.y + offset },
      { x: midX, y: target.y + offset },
      target,
    ];
  }

  const midY = source.y + dy / 2;
  return [
    source,
    { x: source.x + offset, y: midY },
    { x: target.x + offset, y: midY },
    target,
  ];
}
