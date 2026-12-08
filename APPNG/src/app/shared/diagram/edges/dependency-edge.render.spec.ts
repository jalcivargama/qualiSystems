import { describe, expect, it } from 'vitest';
import {
  hasDrawableEdgePath,
  resolveRenderedDependencyEdge,
  stubAutoEdge,
} from './dependency-edge.render';

describe('resolveRenderedDependencyEdge — regresión simples vs paralelas', () => {
  const sourceNode = {
    position: { x: 0, y: 0 },
    size: { width: 160, height: 72 },
    componentType: 'SYSTEM',
  };
  const targetNode = {
    position: { x: 300, y: 0 },
    size: { width: 160, height: 72 },
    componentType: 'API',
  };

  const autoPoints = [
    { x: 160, y: 36 },
    { x: 188, y: 36 },
    { x: 272, y: 36 },
    { x: 300, y: 36 },
  ];

  it('relación simple (count=1) conserva points nativos y sigue siendo dibujable', () => {
    const edge = stubAutoEdge(
      { id: 'simple', source: 'a', target: 'b' },
      autoPoints,
      { label: 'REST', parallelCount: 1, parallelIndex: 0 },
    );

    const rendered = resolveRenderedDependencyEdge(edge, { sourceNode, targetNode });

    expect(rendered).toBe(edge);
    expect(rendered.routingMode).toBe('auto');
    expect(rendered.points).toEqual(autoPoints);
    expect(hasDrawableEdgePath(rendered)).toBe(true);
  });

  it('relación simple con parallelCount undefined conserva points nativos', () => {
    const edge = stubAutoEdge(
      { id: 'simple-undef', source: 'a', target: 'b' },
      autoPoints,
      { label: 'JNDI' },
    );
    delete edge.data.parallelCount;
    delete edge.data.parallelIndex;

    const rendered = resolveRenderedDependencyEdge(edge);

    expect(rendered.points?.length).toBeGreaterThanOrEqual(2);
    expect(hasDrawableEdgePath(rendered)).toBe(true);
    expect(rendered.routingMode).not.toBe('manual');
  });

  it('no debe borrar points al “normalizar” una relación simple', () => {
    const edge = stubAutoEdge(
      { id: 'keep-points', source: 'a', target: 'b' },
      autoPoints,
      { parallelCount: 1 },
    );
    const rendered = resolveRenderedDependencyEdge(edge);
    expect(rendered.points).toBeDefined();
    expect(rendered.points).not.toBeUndefined();
    expect((rendered.points?.length ?? 0) > 0).toBe(true);
  });

  it('relaciones paralelas generan path manual dibujable y distinto al nativo', () => {
    const edge = stubAutoEdge(
      { id: 'p0', source: 'a', target: 'b' },
      autoPoints,
      { label: 'DBLINK', parallelCount: 2, parallelIndex: 0 },
    );

    const rendered = resolveRenderedDependencyEdge(edge, { sourceNode, targetNode });

    expect(rendered.routingMode).toBe('manual');
    expect(hasDrawableEdgePath(rendered)).toBe(true);
    expect(rendered.points).not.toEqual(autoPoints);
    expect(rendered.points![0].y).not.toBe(autoPoints[0].y);
  });

  it('simples y paralelas coexisten: ambas resultan dibujables en el mismo lienzo', () => {
    const simple = stubAutoEdge(
      { id: 's1', source: 'sys', target: 'api' },
      [
        { x: 80, y: 72 },
        { x: 80, y: 100 },
        { x: 80, y: 140 },
        { x: 80, y: 168 },
      ],
      { label: 'REST', parallelCount: 1 },
    );
    const parallelA = stubAutoEdge(
      { id: 'p1', source: 'db1', target: 'db2' },
      [
        { x: 160, y: 36 },
        { x: 300, y: 36 },
      ],
      { label: 'DBLINK-A', parallelCount: 2, parallelIndex: 0 },
    );
    const parallelB = stubAutoEdge(
      { id: 'p2', source: 'db1', target: 'db2' },
      [
        { x: 160, y: 36 },
        { x: 300, y: 36 },
      ],
      { label: 'DBLINK-B', parallelCount: 2, parallelIndex: 1 },
    );

    const rendered = [simple, parallelA, parallelB].map((edge) =>
      resolveRenderedDependencyEdge(edge, {
        sourceNode:
          edge.source === 'db1'
            ? {
                position: { x: 0, y: 0 },
                size: { width: 172, height: 92 },
                componentType: 'DATABASE',
              }
            : sourceNode,
        targetNode:
          edge.target === 'db2'
            ? {
                position: { x: 300, y: 0 },
                size: { width: 172, height: 92 },
                componentType: 'DATABASE',
              }
            : targetNode,
      }),
    );

    expect(rendered.every(hasDrawableEdgePath)).toBe(true);
    expect(rendered[0].routingMode).toBe('auto');
    expect(rendered[1].routingMode).toBe('manual');
    expect(rendered[2].routingMode).toBe('manual');
    expect(rendered[1].points![0].y).not.toBe(rendered[2].points![0].y);
  });
});
