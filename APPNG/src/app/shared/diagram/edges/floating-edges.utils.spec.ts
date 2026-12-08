import { describe, expect, it } from 'vitest';
import {
  PARALLEL_EDGE_GAP,
  canonicalPairKey,
  inferSide,
  offsetAnchorOnSide,
  parallelEdgeStyle,
  parallelOrthogonalPoints,
  resolveParallelGap,
  snapAnchorToShape,
  type ParallelAnchorNode,
} from './floating-edges.utils';

function isOrthogonal(points: { x: number; y: number }[]): boolean {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const sameX = Math.abs(a.x - b.x) < 0.01;
    const sameY = Math.abs(a.y - b.y) < 0.01;
    if (!sameX && !sameY) return false;
  }
  return true;
}

describe('floating-edges.utils — paralelas', () => {
  const leftNode: ParallelAnchorNode = {
    position: { x: 0, y: 0 },
    size: { width: 160, height: 72 },
    componentType: 'SYSTEM',
  };
  const rightNode: ParallelAnchorNode = {
    position: { x: 300, y: 0 },
    size: { width: 160, height: 72 },
    componentType: 'SYSTEM',
  };

  it('canonicalPairKey es independiente del sentido', () => {
    expect(canonicalPairKey('a', 'b')).toBe(canonicalPairKey('b', 'a'));
    expect(canonicalPairKey('a', 'b')).not.toBe(canonicalPairKey('a', 'c'));
  });

  it('parallelEdgeStyle escala etiquetas por índice', () => {
    const a = parallelEdgeStyle(0);
    const b = parallelEdgeStyle(1);
    expect(a.parallelIndex).toBe(0);
    expect(b.parallelIndex).toBe(1);
    expect(a.labelPosition).not.toBe(b.labelPosition);
  });

  it('resolveParallelGap reduce la separación si el lado es estrecho', () => {
    expect(resolveParallelGap(2, 200)).toBe(PARALLEL_EDGE_GAP);
    expect(resolveParallelGap(5, 40, 20, 8)).toBeLessThan(PARALLEL_EDGE_GAP);
    expect(resolveParallelGap(1, 72)).toBe(PARALLEL_EDGE_GAP);
  });

  it('inferSide usa el AABB del nodo cuando hay tamaño', () => {
    expect(inferSide({ x: 160, y: 36 }, { x: 300, y: 36 }, leftNode)).toBe('right');
    expect(inferSide({ x: 300, y: 36 }, { x: 160, y: 36 }, rightNode)).toBe('left');
    expect(inferSide({ x: 80, y: 0 }, { x: 80, y: -100 }, leftNode)).toBe('top');
  });

  it('con count=1 no desplaza anclajes ni inventa path especial', () => {
    const source = { x: 160, y: 36 };
    const target = { x: 300, y: 36 };
    expect(parallelOrthogonalPoints(source, target, 0, 1)).toEqual([source, target]);
  });

  it('dos paralelas tienen anclajes distintos y path ortogonal', () => {
    const source = { x: 160, y: 36 };
    const target = { x: 300, y: 36 };
    const opts = { sourceNode: leftNode, targetNode: rightNode };

    const a = parallelOrthogonalPoints(source, target, 0, 2, opts);
    const b = parallelOrthogonalPoints(source, target, 1, 2, opts);

    expect(a[0].y).not.toBe(b[0].y);
    expect(a[a.length - 1].y).not.toBe(b[b.length - 1].y);
    expect(Math.abs(a[0].y - b[0].y)).toBeCloseTo(PARALLEL_EDGE_GAP, 5);
    expect(isOrthogonal(a)).toBe(true);
    expect(isOrthogonal(b)).toBe(true);
  });

  it('distribución simétrica respecto al centro del lado', () => {
    const source = { x: 160, y: 36 };
    const target = { x: 300, y: 36 };
    const opts = { sourceNode: leftNode, targetNode: rightNode };
    const mid = parallelOrthogonalPoints(source, target, 1, 3, opts);
    const low = parallelOrthogonalPoints(source, target, 0, 3, opts);
    const high = parallelOrthogonalPoints(source, target, 2, 3, opts);

    expect(mid[0].y).toBeCloseTo(36, 5);
    expect(high[0].y - mid[0].y).toBeCloseTo(mid[0].y - low[0].y, 5);
  });

  it('sentidos opuestos con mismo índice canónico no comparten anclaje si el índice difiere', () => {
    const source = { x: 160, y: 36 };
    const target = { x: 300, y: 36 };
    const opts = { sourceNode: leftNode, targetNode: rightNode };
    const forward = parallelOrthogonalPoints(source, target, 0, 2, opts);
    const reverse = parallelOrthogonalPoints(target, source, 1, 2, {
      sourceNode: rightNode,
      targetNode: leftNode,
    });
    expect(forward[0].y).not.toBeCloseTo(reverse[reverse.length - 1].y, 5);
  });

  it('adapta el lado cuando el destino está arriba', () => {
    const source = { x: 80, y: 0 };
    const target = { x: 80, y: -120 };
    const above: ParallelAnchorNode = {
      position: { x: 0, y: -192 },
      size: { width: 160, height: 72 },
      componentType: 'SYSTEM',
    };
    const points = parallelOrthogonalPoints(source, target, 0, 2, {
      sourceNode: leftNode,
      targetNode: above,
    });
    expect(inferSide(source, target, leftNode)).toBe('top');
    expect(isOrthogonal(points)).toBe(true);
    expect(points[0].x).not.toBe(source.x); // offset horizontal en lado top
  });

  it('snap API mueve el anclaje izquierdo sobre el hexágono', () => {
    const apiNode: ParallelAnchorNode = {
      position: { x: 0, y: 0 },
      size: { width: 160, height: 72 },
      componentType: 'API',
    };
    const snapped = snapAnchorToShape({ x: 0, y: 36 }, 'left', apiNode);
    expect(snapped.x).toBeGreaterThan(0);
    expect(snapped.x).toBeLessThan(30);
    expect(snapped.y).toBeCloseTo(36, 5);
  });

  it('snap DATABASE inseta laterales al cuerpo del cilindro', () => {
    const dbNode: ParallelAnchorNode = {
      position: { x: 0, y: 0 },
      size: { width: 172, height: 92 },
      componentType: 'DATABASE',
    };
    const snapped = snapAnchorToShape({ x: 0, y: 46 }, 'left', dbNode);
    expect(snapped.x).toBeCloseTo(14, 5);
  });

  it('offsetAnchorOnSide clampea dentro del lado usable', () => {
    const tiny: ParallelAnchorNode = {
      position: { x: 0, y: 0 },
      size: { width: 160, height: 40 },
      componentType: 'SYSTEM',
    };
    const a = offsetAnchorOnSide({ x: 160, y: 20 }, 'right', 0, 8, tiny, 20, 8);
    const b = offsetAnchorOnSide({ x: 160, y: 20 }, 'right', 7, 8, tiny, 20, 8);
    expect(a.y).toBeGreaterThanOrEqual(8);
    expect(b.y).toBeLessThanOrEqual(32);
  });

  it('nodos desalineados: los tramos medios de paralelas no comparten la misma vía', () => {
    const source = { x: 80, y: 72 };
    const target = { x: 200, y: 200 };
    const above: ParallelAnchorNode = {
      position: { x: 0, y: 0 },
      size: { width: 160, height: 72 },
      componentType: 'SYSTEM',
    };
    const below: ParallelAnchorNode = {
      position: { x: 120, y: 200 },
      size: { width: 160, height: 72 },
      componentType: 'API',
    };
    const opts = { sourceNode: above, targetNode: below };
    const a = parallelOrthogonalPoints(source, target, 0, 2, opts);
    const b = parallelOrthogonalPoints(source, target, 1, 2, opts);
    const midYa = a.find((p, i) => i > 0 && i < a.length - 1 && nearlySameY(p, a[i + 1]))?.y;
    const midYb = b.find((p, i) => i > 0 && i < b.length - 1 && nearlySameY(p, b[i + 1]))?.y;
    expect(midYa).toBeDefined();
    expect(midYb).toBeDefined();
    expect(midYa).not.toBeCloseTo(midYb!, 5);
  });
});

function nearlySameY(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  return Math.abs(a.y - b.y) < 0.01 && Math.abs(a.x - b.x) > 1;
}
