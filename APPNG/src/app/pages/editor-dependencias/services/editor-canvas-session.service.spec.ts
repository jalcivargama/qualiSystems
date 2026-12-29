import { describe, expect, it } from 'vitest';
import { EditorCanvasSession } from './editor-canvas-session.service';

describe('EditorCanvasSession', () => {
  it('registra nodos y aristas y cuenta solo persistidas', () => {
    const session = new EditorCanvasSession();
    session.registerNode(1, 'node-1');
    session.registerNode(2, 'node-2');
    session.registerEdge({
      edgeId: 'dep-10',
      dependencyId: 10,
      originComponentId: 1,
      targetComponentId: 2,
      dependencyTypeId: 3,
    });
    session.setDraftEdgeId('draft-1');

    expect(session.nodeCount()).toBe(2);
    expect(session.edgeCount()).toBe(1);
    expect(session.hasDraft()).toBe(true);
    expect(session.allEdgeIdsIncludingDraft()).toEqual(['dep-10', 'draft-1']);
  });

  it('registra grupos y limpia pertenencia persistida', () => {
    const session = new EditorCanvasSession();
    session.registerGroup(5, 'group-5');
    session.registerNode(1, 'comp-1');
    session.setPersistedGroupId(1, 5);

    expect(session.hasGroup(5)).toBe(true);
    expect(session.getGroupNodeId(5)).toBe('group-5');
    expect(session.getPersistedGroupId(1)).toBe(5);
    expect(session.hasNodes()).toBe(true);

    session.clear();
    expect(session.hasGroup(5)).toBe(false);
    expect(session.getPersistedGroupId(1)).toBeNull();
    expect(session.hasNodes()).toBe(false);
  });

  it('marca presencia independiente y la limpia al retirar el nodo', () => {
    const session = new EditorCanvasSession();
    session.registerGroup(5, 'group-5');
    session.registerNode(1, 'comp-1');
    session.markCanvasIndependent(1);

    expect(session.isCanvasIndependent(1)).toBe(true);
    expect(session.groupIds()).toEqual([5]);

    session.unregisterNode(1);
    expect(session.isCanvasIndependent(1)).toBe(false);

    session.registerNode(2, 'comp-2');
    session.markCanvasIndependent(2);
    session.clear();
    expect(session.isCanvasIndependent(2)).toBe(false);
  });

  it('detecta tripletas conocidas en lienzo y en caché', () => {
    const session = new EditorCanvasSession();
    session.registerEdge({
      edgeId: 'dep-1',
      dependencyId: 1,
      originComponentId: 10,
      targetComponentId: 20,
      dependencyTypeId: 5,
    });
    session.setCachedNeighborhood(10, [
      {
        dependencyId: 2,
        originComponentId: 10,
        targetComponentId: 30,
        dependencyTypeId: 7,
        dependencyScope: 'INTERNAL',
        flowTipe: 'O',
      },
    ]);

    expect(session.hasKnownTriple(10, 20, 5)).toBe(true);
    expect(session.hasKnownTriple(10, 30, 7)).toBe(true);
    expect(session.hasKnownTriple(10, 20, 5, 1)).toBe(false);
    expect(session.hasKnownTriple(10, 20, 9)).toBe(false);
  });

  it('invalida la caché de vecindad y deja el estado en idle', () => {
    const session = new EditorCanvasSession();
    session.registerNode(4, 'node-4');
    session.setCachedNeighborhood(4, []);
    session.setNeighborhoodStatus(4, 'loaded');

    session.invalidateNeighborhood(4);

    expect(session.getCachedNeighborhood(4)).toBeUndefined();
    expect(session.getNeighborhoodStatus(4)).toBe('idle');
  });

  it('marca dependencias eliminadas y las purga de la caché', () => {
    const session = new EditorCanvasSession();
    session.registerEdge({
      edgeId: 'dep-9',
      dependencyId: 9,
      originComponentId: 1,
      targetComponentId: 2,
      dependencyTypeId: 3,
    });
    session.setCachedNeighborhood(1, [
      {
        dependencyId: 9,
        originComponentId: 1,
        targetComponentId: 2,
        dependencyTypeId: 3,
        dependencyScope: 'INTERNAL',
        flowTipe: 'O',
      },
      {
        dependencyId: 10,
        originComponentId: 1,
        targetComponentId: 3,
        dependencyTypeId: 3,
        dependencyScope: 'INTERNAL',
        flowTipe: 'O',
      },
    ]);

    session.unregisterEdge(9);
    session.markDependencyDeleted(9);

    expect(session.isDependencyDeleted(9)).toBe(true);
    expect(session.hasEdge(9)).toBe(false);
    expect(session.getCachedNeighborhood(1)?.map((row) => row.dependencyId)).toEqual([10]);
    expect(session.hasKnownTriple(1, 2, 3)).toBe(false);
  });
});
