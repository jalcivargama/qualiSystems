import { describe, expect, it } from 'vitest';
import type { Edge } from 'ng-diagram';
import {
  buildRestoreUpdates,
  findBoundaryEdges,
  resolveCollapsedVisualEndpoint,
} from './group-collapse.utils';

function edge(partial: Partial<Edge> & Pick<Edge, 'id' | 'source' | 'target'>): Edge {
  return {
    data: {},
    ...partial,
  } as Edge;
}

describe('group-collapse.utils', () => {
  it('detecta edges de frontera y omite internos', () => {
    const edges = [
      edge({ id: 'dep-1', source: 'comp-1', target: 'comp-2' }),
      edge({ id: 'dep-2', source: 'comp-1', target: 'comp-99' }),
      edge({ id: 'dep-3', source: 'comp-50', target: 'comp-2' }),
      edge({ id: 'dep-4', source: 'group-1', target: 'comp-99' }),
    ];
    const children = new Set(['comp-1', 'comp-2']);
    const result = findBoundaryEdges(edges, children, 'group-1');
    expect(result).toEqual([
      {
        edgeId: 'dep-2',
        endpoint: 'source',
        originalNodeId: 'comp-1',
        originalPortId: undefined,
      },
      {
        edgeId: 'dep-3',
        endpoint: 'target',
        originalNodeId: 'comp-2',
        originalPortId: undefined,
      },
    ]);
  });

  it('restaura solo extremos que aún apuntan al grupo', () => {
    const edges = new Map<string, Edge>([
      ['dep-1', edge({ id: 'dep-1', source: 'group-1', target: 'comp-99' })],
      ['dep-2', edge({ id: 'dep-2', source: 'group-2', target: 'comp-99' })],
    ]);
    const updates = buildRestoreUpdates(
      edges,
      [
        {
          edgeId: 'dep-1',
          endpoint: 'source',
          originalNodeId: 'comp-1',
          originalPortId: 'port-right',
        },
        {
          edgeId: 'dep-2',
          endpoint: 'source',
          originalNodeId: 'comp-2',
        },
      ],
      'group-1',
    );
    expect(updates).toEqual([
      {
        id: 'dep-1',
        source: 'comp-1',
        sourcePort: 'port-right',
      },
    ]);
  });

  it('resuelve endpoint visual hacia el grupo colapsado', () => {
    expect(
      resolveCollapsedVisualEndpoint({
        componentVisualId: 'comp-10',
        ownerGroupVisualId: 'group-2',
        collapsedGroupVisualIds: new Set(['group-2']),
      }),
    ).toBe('group-2');

    expect(
      resolveCollapsedVisualEndpoint({
        componentVisualId: 'comp-10',
        ownerGroupVisualId: 'group-2',
        collapsedGroupVisualIds: new Set(),
      }),
    ).toBe('comp-10');
  });
});
