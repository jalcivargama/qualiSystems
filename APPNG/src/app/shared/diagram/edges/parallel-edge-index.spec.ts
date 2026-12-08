import { describe, expect, it, vi } from 'vitest';
import { parallelEdgeStyle } from './floating-edges.utils';
import { refreshParallelEdgeStyles } from './parallel-edge-index';

type EdgeLike = {
  id: string;
  source: string;
  target: string;
  hidden?: boolean;
  computedHidden?: boolean;
  data: {
    label?: string;
    parallelIndex?: number;
    parallelCount?: number;
    labelPosition?: number;
  };
};

function createModelService(edges: EdgeLike[]) {
  return {
    getModel: () => ({
      getEdges: () => edges,
    }),
    updateEdges: vi.fn(async (updates: Array<{ id: string; data: EdgeLike['data'] }>) => {
      for (const update of updates) {
        const edge = edges.find((item) => item.id === update.id);
        if (edge) edge.data = update.data;
      }
    }),
  };
}

describe('refreshParallelEdgeStyles', () => {
  it('indexa paralelas por par canónico no dirigido y ordena por id', async () => {
    const edges: EdgeLike[] = [
      { id: 'dep-b', source: 'n1', target: 'n2', data: { label: 'B' } },
      { id: 'dep-a', source: 'n2', target: 'n1', data: { label: 'A' } },
      { id: 'dep-c', source: 'n3', target: 'n4', data: { label: 'C' } },
    ];
    const modelService = createModelService(edges);

    await refreshParallelEdgeStyles(modelService as never);

    expect(edges.find((e) => e.id === 'dep-a')!.data.parallelIndex).toBe(0);
    expect(edges.find((e) => e.id === 'dep-b')!.data.parallelIndex).toBe(1);
    expect(edges.find((e) => e.id === 'dep-a')!.data.parallelCount).toBe(2);
    expect(edges.find((e) => e.id === 'dep-b')!.data.parallelCount).toBe(2);
    expect(edges.find((e) => e.id === 'dep-c')!.data.parallelCount).toBe(1);
    expect(edges.find((e) => e.id === 'dep-c')!.data.parallelIndex).toBe(0);
    expect(edges.find((e) => e.id === 'dep-a')!.data.labelPosition).toBe(
      parallelEdgeStyle(0).labelPosition,
    );
    expect(edges.find((e) => e.id === 'dep-b')!.data.labelPosition).toBe(
      parallelEdgeStyle(1).labelPosition,
    );
  });

  it('excluye aristas ocultas del conteo paralelo', async () => {
    const edges: EdgeLike[] = [
      { id: 'vis-1', source: 'a', target: 'b', data: {} },
      { id: 'hid-1', source: 'a', target: 'b', hidden: true, data: { parallelCount: 2, parallelIndex: 1 } },
      { id: 'vis-2', source: 'a', target: 'b', data: {} },
    ];
    const modelService = createModelService(edges);

    await refreshParallelEdgeStyles(modelService as never);

    expect(edges.find((e) => e.id === 'vis-1')!.data.parallelCount).toBe(2);
    expect(edges.find((e) => e.id === 'vis-2')!.data.parallelCount).toBe(2);
    expect(edges.find((e) => e.id === 'hid-1')!.data.parallelCount).toBe(1);
    expect(edges.find((e) => e.id === 'hid-1')!.data.parallelIndex).toBe(0);
  });

  it('con edgeIds incluye el resto del mismo par canónico', async () => {
    const edges: EdgeLike[] = [
      { id: 'p-1', source: 'x', target: 'y', data: {} },
      { id: 'p-2', source: 'y', target: 'x', data: {} },
      { id: 'other', source: 'z', target: 'w', data: {} },
    ];
    const modelService = createModelService(edges);

    await refreshParallelEdgeStyles(modelService as never, ['p-1']);

    expect(edges.find((e) => e.id === 'p-1')!.data.parallelCount).toBe(2);
    expect(edges.find((e) => e.id === 'p-2')!.data.parallelCount).toBe(2);
    expect(modelService.updateEdges).toHaveBeenCalled();
    const updatedIds = (modelService.updateEdges.mock.calls[0][0] as Array<{ id: string }>).map(
      (u) => u.id,
    );
    expect(updatedIds).toContain('p-1');
    expect(updatedIds).toContain('p-2');
    expect(updatedIds).not.toContain('other');
  });

  it('no llama updateEdges si los valores ya coinciden', async () => {
    const style0 = parallelEdgeStyle(0);
    const style1 = parallelEdgeStyle(1);
    const edges: EdgeLike[] = [
      {
        id: 'p-1',
        source: 'a',
        target: 'b',
        data: { parallelIndex: 0, parallelCount: 2, labelPosition: style0.labelPosition },
      },
      {
        id: 'p-2',
        source: 'a',
        target: 'b',
        data: { parallelIndex: 1, parallelCount: 2, labelPosition: style1.labelPosition },
      },
    ];
    const modelService = createModelService(edges);

    await refreshParallelEdgeStyles(modelService as never);

    expect(modelService.updateEdges).not.toHaveBeenCalled();
  });
});
