import type { Edge, NgDiagramModelService, Point, Size } from 'ng-diagram';

/** Patch para edges floating ortogonales en auto. */
export const FLOATING_AUTO_EDGE = {
  routing: 'orthogonal' as const,
  routingMode: 'auto' as const,
  sourcePort: undefined,
  targetPort: undefined,
  points: undefined,
};

/** Separación lateral objetivo entre aristas paralelas (coordenadas de diagrama). */
export const PARALLEL_EDGE_GAP = 20;

/** Margen mínimo desde las esquinas del lado al clampear anclajes. */
export const PARALLEL_SIDE_MARGIN = 8;

/** Longitud del primer/último segmento, alineada con diagram-viewer.config. */
export const PARALLEL_STUB_LENGTH = 28;

export type DiagramSide = 'top' | 'right' | 'bottom' | 'left';

/** Nodo mínimo para clampear/snapping de anclajes paralelos. */
export interface ParallelAnchorNode {
  position: Point;
  size?: Size;
  /** Tipo de figura; si se omite, se trata como rectángulo AABB. */
  componentType?: string;
}

export interface ParallelOrthogonalOptions {
  sourceNode?: ParallelAnchorNode;
  targetNode?: ParallelAnchorNode;
  gap?: number;
  stubLength?: number;
  sideMargin?: number;
}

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

/** Clave canónica no dirigida: A↔B y B↔A comparten carril. */
export function canonicalPairKey(source: string, target: string): string {
  return source < target ? `${source}::${target}` : `${target}::${source}`;
}

/** Infere el lado floating a partir del anclaje y el centro del nodo (o del otro extremo). */
export function inferSide(
  anchor: Point,
  opposite: Point,
  node?: ParallelAnchorNode,
): DiagramSide {
  if (node?.size && node.size.width > 0 && node.size.height > 0) {
    const cx = node.position.x + node.size.width / 2;
    const cy = node.position.y + node.size.height / 2;
    const dx = anchor.x - cx;
    const dy = anchor.y - cy;
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx >= 0 ? 'right' : 'left';
    }
    return dy >= 0 ? 'bottom' : 'top';
  }

  const dx = opposite.x - anchor.x;
  const dy = opposite.y - anchor.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy >= 0 ? 'bottom' : 'top';
}

/** Separación efectiva: respeta el gap objetivo o lo reduce si el lado no alcanza. */
export function resolveParallelGap(
  parallelCount: number,
  sideLength: number,
  gap: number = PARALLEL_EDGE_GAP,
  sideMargin: number = PARALLEL_SIDE_MARGIN,
): number {
  if (parallelCount <= 1) return gap;
  const usable = Math.max(0, sideLength - sideMargin * 2);
  if (usable <= 0) return 0;
  return Math.min(gap, usable / (parallelCount - 1));
}

/**
 * Desplaza un anclaje floating a lo largo del lado y lo ajusta al contorno visible
 * cuando la figura no es un rectángulo AABB (API / BD).
 */
export function offsetAnchorOnSide(
  anchor: Point,
  side: DiagramSide,
  parallelIndex: number,
  parallelCount: number,
  node?: ParallelAnchorNode,
  gap: number = PARALLEL_EDGE_GAP,
  sideMargin: number = PARALLEL_SIDE_MARGIN,
): Point {
  if (parallelCount <= 1) {
    return snapAnchorToShape(anchor, side, node);
  }

  const sideLength =
    side === 'left' || side === 'right'
      ? (node?.size?.height ?? estimateSideLength(anchor, side))
      : (node?.size?.width ?? estimateSideLength(anchor, side));

  const effectiveGap = resolveParallelGap(parallelCount, sideLength, gap, sideMargin);
  const centered = parallelIndex - (parallelCount - 1) / 2;
  let offset = centered * effectiveGap;

  const half = Math.max(0, sideLength / 2 - sideMargin);
  offset = clamp(offset, -half, half);

  const shifted: Point =
    side === 'left' || side === 'right'
      ? { x: anchor.x, y: anchor.y + offset }
      : { x: anchor.x + offset, y: anchor.y };

  return snapAnchorToShape(shifted, side, node);
}

/**
 * Path ortogonal con anclajes separados sobre el borde.
 * Con parallelCount <= 1 no debe usarse: la plantilla deja routing nativo auto.
 */
export function parallelOrthogonalPoints(
  source: Point,
  target: Point,
  parallelIndex: number,
  parallelCount: number,
  options: ParallelOrthogonalOptions = {},
): Point[] {
  if (parallelCount <= 1) {
    return [source, target];
  }

  const gap = options.gap ?? PARALLEL_EDGE_GAP;
  const stub = options.stubLength ?? PARALLEL_STUB_LENGTH;
  const margin = options.sideMargin ?? PARALLEL_SIDE_MARGIN;

  const sourceSide = inferSide(source, target, options.sourceNode);
  const targetSide = inferSide(target, source, options.targetNode);

  const sourceLen =
    sourceSide === 'left' || sourceSide === 'right'
      ? (options.sourceNode?.size?.height ?? estimateSideLength(source, sourceSide))
      : (options.sourceNode?.size?.width ?? estimateSideLength(source, sourceSide));
  const targetLen =
    targetSide === 'left' || targetSide === 'right'
      ? (options.targetNode?.size?.height ?? estimateSideLength(target, targetSide))
      : (options.targetNode?.size?.width ?? estimateSideLength(target, targetSide));
  const laneGap = Math.min(
    resolveParallelGap(parallelCount, sourceLen, gap, margin),
    resolveParallelGap(parallelCount, targetLen, gap, margin),
  );
  const laneShift = (parallelIndex - (parallelCount - 1) / 2) * laneGap;

  const s = offsetAnchorOnSide(
    source,
    sourceSide,
    parallelIndex,
    parallelCount,
    options.sourceNode,
    gap,
    margin,
  );
  const t = offsetAnchorOnSide(
    target,
    targetSide,
    parallelIndex,
    parallelCount,
    options.targetNode,
    gap,
    margin,
  );

  return buildOrthogonalRoute(s, t, sourceSide, targetSide, stub, laneShift);
}

function buildOrthogonalRoute(
  source: Point,
  target: Point,
  sourceSide: DiagramSide,
  targetSide: DiagramSide,
  stub: number,
  laneShift = 0,
): Point[] {
  const sExit = moveOutward(source, sourceSide, stub);
  const tExit = moveOutward(target, targetSide, stub);

  const points: Point[] = [source, sExit];

  if (isHorizontal(sourceSide) && isHorizontal(targetSide)) {
    if (!nearlyEqual(sExit.y, tExit.y)) {
      // Escalonar el conector vertical evita solapar hit-areas entre paralelas.
      const midX = midpoint(sExit.x, tExit.x) + laneShift;
      points.push({ x: midX, y: sExit.y }, { x: midX, y: tExit.y });
    }
  } else if (isVertical(sourceSide) && isVertical(targetSide)) {
    if (!nearlyEqual(sExit.x, tExit.x)) {
      const midY = midpoint(sExit.y, tExit.y) + laneShift;
      points.push({ x: sExit.x, y: midY }, { x: tExit.x, y: midY });
    }
  } else if (isHorizontal(sourceSide) && isVertical(targetSide)) {
    points.push({ x: tExit.x, y: sExit.y });
  } else {
    points.push({ x: sExit.x, y: tExit.y });
  }

  points.push(tExit, target);
  return dedupeCollinear(points);
}

/**
 * Ajuste mínimo al contorno visible.
 * Floating nativo usa AABB; API/BD se insetan en laterales para evitar flechas flotantes.
 */
export function snapAnchorToShape(
  anchor: Point,
  side: DiagramSide,
  node?: ParallelAnchorNode,
): Point {
  if (!node?.size || node.size.width <= 0 || node.size.height <= 0) {
    return anchor;
  }

  const type = node.componentType;
  if (type !== 'API' && type !== 'DATABASE') {
    return clampToNodeSide(anchor, side, node);
  }

  const { position, size } = node;
  const localX = anchor.x - position.x;
  const localY = anchor.y - position.y;

  if (type === 'API') {
    return snapApiAnchor(position, size, side, localX, localY);
  }

  return snapDatabaseAnchor(position, size, side, localX, localY);
}

function snapApiAnchor(
  position: Point,
  size: Size,
  side: DiagramSide,
  localX: number,
  localY: number,
): Point {
  // viewBox de referencia 160×72 (ComponentShapeNode).
  const sx = size.width / 160;
  const sy = size.height / 72;
  const y = clamp(localY / sy, 2, 70);

  if (side === 'left') {
    const xView = y <= 36 ? lerp(24, 2, 2, 36, y) : lerp(2, 36, 24, 70, y);
    return { x: position.x + xView * sx, y: position.y + y * sy };
  }
  if (side === 'right') {
    const xView = y <= 36 ? lerp(136, 2, 158, 36, y) : lerp(158, 36, 136, 70, y);
    return { x: position.x + xView * sx, y: position.y + y * sy };
  }
  if (side === 'top') {
    const x = clamp(localX / sx, 24, 136);
    return { x: position.x + x * sx, y: position.y + 2 * sy };
  }
  const x = clamp(localX / sx, 24, 136);
  return { x: position.x + x * sx, y: position.y + 70 * sy };
}

function snapDatabaseAnchor(
  position: Point,
  size: Size,
  side: DiagramSide,
  localX: number,
  localY: number,
): Point {
  // viewBox de referencia 172×92.
  const sx = size.width / 172;
  const sy = size.height / 92;

  if (side === 'left') {
    const y = clamp(localY / sy, 18, 66);
    return { x: position.x + 14 * sx, y: position.y + y * sy };
  }
  if (side === 'right') {
    const y = clamp(localY / sy, 18, 66);
    return { x: position.x + 158 * sx, y: position.y + y * sy };
  }
  if (side === 'top') {
    const x = clamp(localX / sx, 14, 158);
    // Elipse superior: y ≈ 18 - 14*sqrt(1-((x-86)/72)^2) en viewBox.
    const nx = (x - 86) / 72;
    const yView = 18 - 14 * Math.sqrt(Math.max(0, 1 - nx * nx));
    return { x: position.x + x * sx, y: position.y + yView * sy };
  }
  const x = clamp(localX / sx, 14, 158);
  const nx = (x - 86) / 72;
  const yView = 66 + 14 * Math.sqrt(Math.max(0, 1 - nx * nx));
  return { x: position.x + x * sx, y: position.y + yView * sy };
}

function clampToNodeSide(anchor: Point, side: DiagramSide, node: ParallelAnchorNode): Point {
  const { position, size } = node;
  if (!size) return anchor;
  if (side === 'left') {
    return {
      x: position.x,
      y: clamp(anchor.y, position.y + PARALLEL_SIDE_MARGIN, position.y + size.height - PARALLEL_SIDE_MARGIN),
    };
  }
  if (side === 'right') {
    return {
      x: position.x + size.width,
      y: clamp(anchor.y, position.y + PARALLEL_SIDE_MARGIN, position.y + size.height - PARALLEL_SIDE_MARGIN),
    };
  }
  if (side === 'top') {
    return {
      x: clamp(anchor.x, position.x + PARALLEL_SIDE_MARGIN, position.x + size.width - PARALLEL_SIDE_MARGIN),
      y: position.y,
    };
  }
  return {
    x: clamp(anchor.x, position.x + PARALLEL_SIDE_MARGIN, position.x + size.width - PARALLEL_SIDE_MARGIN),
    y: position.y + size.height,
  };
}

function moveOutward(point: Point, side: DiagramSide, distance: number): Point {
  switch (side) {
    case 'left':
      return { x: point.x - distance, y: point.y };
    case 'right':
      return { x: point.x + distance, y: point.y };
    case 'top':
      return { x: point.x, y: point.y - distance };
    case 'bottom':
      return { x: point.x, y: point.y + distance };
  }
}

function isHorizontal(side: DiagramSide): boolean {
  return side === 'left' || side === 'right';
}

function isVertical(side: DiagramSide): boolean {
  return side === 'top' || side === 'bottom';
}

function estimateSideLength(anchor: Point, _side: DiagramSide): number {
  // Sin tamaño de nodo: asumir componente estándar para no colapsar el gap.
  void anchor;
  return 72;
}

function dedupeCollinear(points: Point[]): Point[] {
  if (points.length <= 2) return points;
  const result: Point[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = result[result.length - 1];
    const curr = points[i];
    if (nearlyEqual(prev.x, curr.x) && nearlyEqual(prev.y, curr.y)) {
      continue;
    }
    result.push(curr);
  }

  // Elimina el punto medio de tres colineales.
  const cleaned: Point[] = [result[0]];
  for (let i = 1; i < result.length - 1; i++) {
    const a = cleaned[cleaned.length - 1];
    const b = result[i];
    const c = result[i + 1];
    const colinear =
      (nearlyEqual(a.x, b.x) && nearlyEqual(b.x, c.x)) ||
      (nearlyEqual(a.y, b.y) && nearlyEqual(b.y, c.y));
    if (!colinear) {
      cleaned.push(b);
    }
  }
  cleaned.push(result[result.length - 1]);
  return cleaned;
}

function midpoint(a: number, b: number): number {
  return (a + b) / 2;
}

function nearlyEqual(a: number, b: number, epsilon = 0.5): boolean {
  return Math.abs(a - b) <= epsilon;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return (min + max) / 2;
  return Math.min(max, Math.max(min, value));
}

/** Interpolación lineal en un segmento (x1,y1)-(x2,y2) resolviendo x para y. */
function lerp(x1: number, y1: number, x2: number, y2: number, y: number): number {
  if (nearlyEqual(y1, y2, 1e-6)) return x1;
  const t = (y - y1) / (y2 - y1);
  return x1 + (x2 - x1) * t;
}
