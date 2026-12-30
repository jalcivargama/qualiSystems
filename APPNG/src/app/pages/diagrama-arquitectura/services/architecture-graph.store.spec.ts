import { describe, expect, it } from 'vitest';
import { ArchitectureGraphStore } from './architecture-graph.store';
import type {
  ArchitectureGraphExpandResponse,
  ArchitectureGraphInitialResponse,
} from '../models/architecture-diagram.models';

function initialResponse(
  overrides: Partial<ArchitectureGraphInitialResponse> = {},
): ArchitectureGraphInitialResponse {
  return {
    rootType: 'GROUP',
    rootId: 1,
    primaryGroupId: 1,
    selectedComponentId: null,
    groups: [
      { id: 1, name: 'Principal', componentCount: 1, hasMore: false },
      { id: 2, name: 'Secundario', componentCount: 1, hasMore: true },
    ],
    nodes: [
      {
        componentId: 10,
        componentType: 'API',
        componentTypeLabel: 'API',
        name: 'API A',
        acronym: null,
        isActive: 'Y',
        resourceType: null,
        groupId: 1,
        hasMore: false,
      },
      {
        componentId: 20,
        componentType: 'API',
        componentTypeLabel: 'API',
        name: 'API B',
        acronym: null,
        isActive: 'Y',
        resourceType: null,
        groupId: 2,
        hasMore: true,
      },
    ],
    edges: [
      {
        dependencyId: 100,
        originComponentId: 10,
        targetComponentId: 20,
        dependencyType: {
          dependencyTypeId: 1,
          typeCode: 'JNDI',
          typeName: 'JNDI',
        },
        flowType: 'O',
      },
    ],
    hasMore: true,
    frontierComponentIds: [20],
    ...overrides,
  };
}

describe('ArchitectureGraphStore', () => {
  it('colapsa secundarios y deja expandido el primaryGroupId', () => {
    const store = new ArchitectureGraphStore();
    const snapshot = store.replaceFromInitial(initialResponse());
    expect(snapshot.collapsedGroupIds.has(1)).toBe(false);
    expect(snapshot.collapsedGroupIds.has(2)).toBe(true);
  });

  it('mergea expansiones sin duplicar y actualiza hasMore/frontera', () => {
    const store = new ArchitectureGraphStore();
    store.replaceFromInitial(initialResponse());

    const expand: ArchitectureGraphExpandResponse = {
      primaryGroupId: 1,
      addedGroups: [],
      addedNodes: [],
      addedEdges: [
        {
          dependencyId: 201,
          originComponentId: 20,
          targetComponentId: 10,
          dependencyType: {
            dependencyTypeId: 1,
            typeCode: 'JNDI',
            typeName: 'JNDI',
          },
          flowType: 'O',
        },
        {
          dependencyId: 100,
          originComponentId: 10,
          targetComponentId: 20,
          dependencyType: {
            dependencyTypeId: 1,
            typeCode: 'JNDI',
            typeName: 'JNDI',
          },
          flowType: 'O',
        },
      ],
      updatedGroups: [{ id: 2, hasMore: false }],
      updatedNodes: [{ componentId: 20, hasMore: false }],
      hasMore: false,
      frontierComponentIds: [],
    };

    const next = store.applyExpand(expand);
    expect(next.edges.size).toBe(2);
    expect(next.edges.has(201)).toBe(true);
    expect(next.groups.get(2)?.hasMore).toBe(false);
    expect(next.nodes.get(20)?.hasMore).toBe(false);
    expect(next.hasMore).toBe(false);
    expect(next.frontierComponentIds).toEqual([]);
    expect(next.rootType).toBe('GROUP');
    expect(next.rootId).toBe(1);
    expect(next.primaryGroupId).toBe(1);
  });

  it('construye payload de expansión con IDs de negocio ordenados', () => {
    const store = new ArchitectureGraphStore();
    store.replaceFromInitial(initialResponse());
    const body = store.buildExpandRequest('GROUP', 2);
    expect(body).toEqual({
      rootType: 'GROUP',
      rootId: 1,
      scope: 'GROUP',
      targetId: 2,
      loadedGroupIds: [1, 2],
      loadedComponentIds: [10, 20],
      loadedDependencyIds: [100],
      frontierComponentIds: [20],
    });
  });

  it('invalida generaciones al cambiar de consulta', () => {
    const store = new ArchitectureGraphStore();
    const first = store.beginQuery();
    store.replaceFromInitial(initialResponse());
    const second = store.beginQuery();
    expect(store.isCurrent(first)).toBe(false);
    expect(store.isCurrent(second)).toBe(true);
    expect(store.current).toBeNull();
  });
});
