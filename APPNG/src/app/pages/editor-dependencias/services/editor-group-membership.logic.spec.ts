import { describe, expect, it } from 'vitest';
import type { GroupMembershipChangedEvent, Node } from 'ng-diagram';
import { EDITOR_NODE_TYPE, type EditorNodeData } from '../models/editor-node.models';

/**
 * Réplica de la deduplicación de intents para validar reasignación:
 * un gesto A→B debe producir un solo assign al destino, sin unassign previo.
 */
function collectIntents(
  event: GroupMembershipChangedEvent,
  persistedGroupByComponentId: Map<number, number | null>,
  parseGroupId: (nodeId: string) => number | null,
): Array<{
  componentId: number;
  fromGroupId: number | null;
  toGroupId: number | null;
  kind: 'assign' | 'unassign' | 'reassign' | 'noop';
}> {
  const intents: Array<{
    componentId: number;
    fromGroupId: number | null;
    toGroupId: number | null;
    kind: 'assign' | 'unassign' | 'reassign' | 'noop';
  }> = [];
  const seen = new Set<string>();

  const isComponentNode = (node: Node): node is Node<EditorNodeData> =>
    node.type === EDITOR_NODE_TYPE && typeof (node.data as EditorNodeData)?.componentId === 'number';

  for (const { targetGroup, nodes } of event.grouped) {
    const toGroupId = parseGroupId(targetGroup.id);
    if (toGroupId == null) continue;
    for (const node of nodes) {
      if (!isComponentNode(node)) continue;
      const componentId = node.data.componentId;
      const fromGroupId = persistedGroupByComponentId.get(componentId) ?? null;
      const kind =
        fromGroupId == null ? 'assign' : fromGroupId === toGroupId ? 'noop' : 'reassign';
      const key = `${componentId}->${toGroupId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      intents.push({ componentId, fromGroupId, toGroupId, kind });
    }
  }

  for (const node of event.ungrouped) {
    if (!isComponentNode(node)) continue;
    const componentId = node.data.componentId;
    if (intents.some((intent) => intent.componentId === componentId && intent.toGroupId != null)) {
      continue;
    }
    const fromGroupId = persistedGroupByComponentId.get(componentId) ?? null;
    if (fromGroupId == null) continue;
    intents.push({
      componentId,
      fromGroupId,
      toGroupId: null,
      kind: 'unassign',
    });
  }

  return intents;
}

function componentNode(id: string, componentId: number): Node<EditorNodeData> {
  return {
    id,
    type: EDITOR_NODE_TYPE,
    position: { x: 0, y: 0 },
    data: {
      label: `C${componentId}`,
      componentId,
      name: `C${componentId}`,
      typeLabel: 'API',
      componentType: 'API',
      acronym: null,
      icon: 'apis',
      external: false,
      hasMore: true,
      canRemove: true,
      interactivePorts: true,
    },
  } as Node<EditorNodeData>;
}

describe('editor group membership intents', () => {
  const parseGroupId = (nodeId: string) => {
    const match = /^group-(\d+)$/.exec(nodeId);
    return match ? Number(match[1]) : null;
  };

  it('reasignación emite un solo intent al destino aunque también venga ungrouped', () => {
    const node = componentNode('n-1', 10);
    const event: GroupMembershipChangedEvent = {
      grouped: [
        {
          targetGroup: {
            id: 'group-2',
            isGroup: true,
            highlighted: false,
            position: { x: 0, y: 0 },
            data: {},
          } as GroupMembershipChangedEvent['grouped'][number]['targetGroup'],
          nodes: [node],
        },
      ],
      ungrouped: [node],
    };

    const intents = collectIntents(event, new Map([[10, 1]]), parseGroupId);
    expect(intents).toHaveLength(1);
    expect(intents[0]).toMatchObject({
      componentId: 10,
      fromGroupId: 1,
      toGroupId: 2,
      kind: 'reassign',
    });
  });

  it('ignora movimientos dentro del mismo grupo', () => {
    const node = componentNode('n-1', 10);
    const event: GroupMembershipChangedEvent = {
      grouped: [
        {
          targetGroup: {
            id: 'group-1',
            isGroup: true,
            highlighted: false,
            position: { x: 0, y: 0 },
            data: {},
          } as GroupMembershipChangedEvent['grouped'][number]['targetGroup'],
          nodes: [node],
        },
      ],
      ungrouped: [],
    };

    const intents = collectIntents(event, new Map([[10, 1]]), parseGroupId);
    expect(intents[0]?.kind).toBe('noop');
  });

  it('desasignación pura genera unassign', () => {
    const node = componentNode('n-1', 10);
    const event: GroupMembershipChangedEvent = {
      grouped: [],
      ungrouped: [node],
    };

    const intents = collectIntents(event, new Map([[10, 4]]), parseGroupId);
    expect(intents).toEqual([
      {
        componentId: 10,
        fromGroupId: 4,
        toGroupId: null,
        kind: 'unassign',
      },
    ]);
  });
});
