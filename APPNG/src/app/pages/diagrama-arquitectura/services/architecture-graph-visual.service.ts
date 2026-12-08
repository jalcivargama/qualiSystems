import { Injectable, inject } from '@angular/core';
import {
  NgDiagramModelService,
  NgDiagramService,
  type Edge,
  type GroupNode,
  type Node,
  type Point,
} from 'ng-diagram';
import {
  DIAGRAM_GROUP_COLLAPSED_SIZE,
} from '../../../shared/diagram/groups/group-collapse.models';
import {
  buildRestoreUpdates,
  endpointPatch,
  findBoundaryEdges,
  resolveCollapsedVisualEndpoint,
} from '../../../shared/diagram/groups/group-collapse.utils';
import type { DiagramLayoutDirection } from '../../../shared/diagram/layout/diagram-layout.config';
import { arrowheadsForFlowTipe } from '../../../shared/diagram/mapping/diagram-mapper';
import {
  DIAGRAM_EDGE_TYPE,
  DIAGRAM_NODE_TYPE,
  type DiagramEdgeData,
} from '../../../shared/diagram/models/diagram.models';
import {
  architectureEdgeLabel,
  architectureNodeDisplayLabel,
  buildArchitectureTooltipLines,
  mapArchitectureComponentType,
  resolveArchitectureTypeLabel,
  toDiagramFlowTipe,
} from '../architecture-graph.mapper';
import {
  architectureComponentVisualId,
  architectureDependencyVisualId,
  architectureGroupVisualId,
  parseArchitectureDependencyVisualId,
  type ArchitectureGraphExpandResponse,
  type ArchitectureGraphSnapshot,
  type ArchitectureLoadedEdge,
  type ArchitectureLoadedGroup,
  type ArchitectureLoadedNode,
} from '../models/architecture-diagram.models';
import {
  ARCHITECTURE_GROUP_TYPE,
  type ArchitectureComponentNodeData,
  type ArchitectureGroupNodeData,
} from '../models/architecture-diagram-view.models';
import { ArchitectureDiagramLayoutService } from './architecture-diagram-layout.service';
import {
  architectureCollapsedGroupSize,
  architectureComponentSize,
  architectureEmptyGroupSize,
  resolveBoxCollision,
} from './architecture-graph-layout';
import { ArchitectureGraphStore } from './architecture-graph.store';

export interface ArchitectureVisualBuildResult {
  nodes: Node[];
  edges: Edge<DiagramEdgeData>[];
}

/**
 * Sincroniza el estado de negocio del store con la representación ng-diagram.
 * El store conserva los endpoints originales de cada dependencia.
 */
@Injectable()
export class ArchitectureGraphVisualService {
  private readonly modelService = inject(NgDiagramModelService);
  private readonly diagramService = inject(NgDiagramService);
  private readonly store = inject(ArchitectureGraphStore);
  private readonly layout = inject(ArchitectureDiagramLayoutService);

  /**
   * Modelo inicial provisional. El layout ELK definitivo corre en diagramInit.
   * Endpoints visuales ya respetan colapso (componente vs grupo).
   */
  buildInitialModel(
    snapshot: ArchitectureGraphSnapshot,
    _direction: DiagramLayoutDirection,
  ): ArchitectureVisualBuildResult {
    const selectedId = snapshot.selectedComponentId;
    const collapsed = snapshot.collapsedGroupIds;

    const memberIdsByGroup = new Map<number, number[]>();
    for (const node of snapshot.nodes.values()) {
      if (node.groupId == null) continue;
      const list = memberIdsByGroup.get(node.groupId) ?? [];
      list.push(node.componentId);
      memberIdsByGroup.set(node.groupId, list);
    }

    const groupNodes: GroupNode<ArchitectureGroupNodeData>[] = [];
    const componentNodes: Node<ArchitectureComponentNodeData>[] = [];

    let cursorX = 80;
    const cursorY = 80;

    for (const group of snapshot.groups.values()) {
      const isCollapsed = collapsed.has(group.id);
      const size = isCollapsed
        ? architectureCollapsedGroupSize()
        : architectureEmptyGroupSize();
      const position = { x: cursorX, y: cursorY };
      const groupNode = this.buildGroupNode(group, {
        position,
        size,
        collapsed: isCollapsed,
        isPrimary: snapshot.primaryGroupId === group.id,
      });
      groupNodes.push(groupNode);

      const members = memberIdsByGroup.get(group.id) ?? [];
      members.forEach((componentId, index) => {
        const loaded = snapshot.nodes.get(componentId);
        if (!loaded) return;
        componentNodes.push(
          this.buildComponentNode(loaded, {
            position: {
              x: position.x + 28 + (index % 3) * 180,
              y: position.y + 56 + Math.floor(index / 3) * 100,
            },
            selectedId,
            groupVisualId: groupNode.id,
            hidden: isCollapsed,
          }),
        );
      });

      cursorX += size.width + 96;
    }

    for (const node of snapshot.nodes.values()) {
      if (node.groupId != null) continue;
      componentNodes.push(
        this.buildComponentNode(node, {
          position: { x: cursorX, y: cursorY },
          selectedId,
          groupVisualId: null,
          hidden: false,
        }),
      );
      cursorX += 200;
    }

    const edges = this.buildEdges(snapshot, collapsed);
    this.attachInitialReroutes(groupNodes, edges, snapshot, collapsed);

    return {
      nodes: [...groupNodes, ...componentNodes],
      edges,
    };
  }

  async applyExpandDelta(
    snapshot: ArchitectureGraphSnapshot,
    delta: ArchitectureGraphExpandResponse,
    direction: DiagramLayoutDirection,
  ): Promise<void> {
    const selectedId = snapshot.selectedComponentId;
    const occupied = this.collectOccupiedBoxes();
    const nodesToAdd: Node[] = [];
    const affectedGroupIds = new Set<number>();

    for (const groupDto of delta.addedGroups ?? []) {
      const group = snapshot.groups.get(groupDto.id);
      if (!group) continue;
      const visualId = architectureGroupVisualId(group.id);
      if (this.modelService.getNodeById(visualId)) continue;

      const size = architectureCollapsedGroupSize();
      let position = { x: 120, y: 120 };
      position = resolveBoxCollision(position, size, occupied);
      occupied.push({ position, width: size.width, height: size.height });
      nodesToAdd.push(
        this.buildGroupNode(group, {
          position,
          size,
          collapsed: true,
          isPrimary: false,
        }),
      );
      affectedGroupIds.add(group.id);
    }

    const newMembersByGroup = new Map<number, ArchitectureLoadedNode[]>();
    for (const nodeDto of delta.addedNodes ?? []) {
      const node = snapshot.nodes.get(nodeDto.componentId);
      if (!node) continue;
      const visualId = architectureComponentVisualId(node.componentId);
      if (this.modelService.getNodeById(visualId)) continue;

      if (node.groupId != null) {
        const list = newMembersByGroup.get(node.groupId) ?? [];
        list.push(node);
        newMembersByGroup.set(node.groupId, list);
        affectedGroupIds.add(node.groupId);
        continue;
      }

      const size = architectureComponentSize({
        componentType: node.componentType,
        isRoot: selectedId === node.componentId,
      });
      let position = this.anchorNearRelated(snapshot, node.componentId) ?? {
        x: 160,
        y: 160,
      };
      position = resolveBoxCollision(position, size, occupied);
      occupied.push({ position, width: size.width, height: size.height });
      nodesToAdd.push(
        this.buildComponentNode(node, {
          position,
          selectedId,
          groupVisualId: null,
          hidden: false,
        }),
      );
    }

    for (const [groupId, members] of newMembersByGroup) {
      const groupVisualId = architectureGroupVisualId(groupId);
      const groupNode = this.modelService.getNodeById(groupVisualId);
      const origin = groupNode?.position ?? { x: 120, y: 120 };
      const existingChildren = this.modelService.getChildren(groupVisualId).length;
      members.forEach((member, index) => {
        const slotIndex = existingChildren + index;
        nodesToAdd.push(
          this.buildComponentNode(member, {
            position: {
              x: origin.x + 28 + (slotIndex % 3) * 180,
              y: origin.y + 56 + Math.floor(slotIndex / 3) * 100,
            },
            selectedId,
            groupVisualId,
            hidden: snapshot.collapsedGroupIds.has(groupId),
          }),
        );
      });
    }

    if (nodesToAdd.length > 0) {
      await this.modelService.addNodes(nodesToAdd, { waitForMeasurements: true });
    }

    const edgesToAdd: Edge<DiagramEdgeData>[] = [];
    for (const edgeDto of delta.addedEdges ?? []) {
      const edge = snapshot.edges.get(edgeDto.dependencyId);
      if (!edge) continue;
      const visualId = architectureDependencyVisualId(edge.dependencyId);
      if (this.modelService.getEdgeById(visualId)) continue;
      edgesToAdd.push(this.buildEdge(edge, snapshot));
      const originGroup = snapshot.nodes.get(edge.originComponentId)?.groupId;
      const targetGroup = snapshot.nodes.get(edge.targetComponentId)?.groupId;
      if (originGroup != null) affectedGroupIds.add(originGroup);
      if (targetGroup != null) affectedGroupIds.add(targetGroup);
    }

    if (edgesToAdd.length > 0) {
      await this.modelService.addEdges(edgesToAdd);
      await this.appendReroutesForNewEdges(edgesToAdd, snapshot);
    }

    for (const update of delta.updatedGroups ?? []) {
      const visualId = architectureGroupVisualId(update.id);
      const node = this.modelService.getNodeById<ArchitectureGroupNodeData>(visualId);
      if (!node) continue;
      await this.modelService.updateNodeData(visualId, {
        ...node.data,
        hasMore: update.hasMore === true,
        loadMoreLoading: false,
      });
    }

    for (const update of delta.updatedNodes ?? []) {
      const visualId = architectureComponentVisualId(update.componentId);
      const node = this.modelService.getNodeById<ArchitectureComponentNodeData>(visualId);
      if (!node) continue;
      await this.modelService.updateNodeData(visualId, {
        ...node.data,
        hasMore: update.hasMore === true,
        expandLoading: false,
      });
    }

    for (const groupDto of delta.addedGroups ?? []) {
      const group = snapshot.groups.get(groupDto.id);
      const visualId = architectureGroupVisualId(groupDto.id);
      const node = this.modelService.getNodeById<ArchitectureGroupNodeData>(visualId);
      if (!group || !node) continue;
      await this.modelService.updateNodeData(visualId, {
        ...node.data,
        hasMore: group.hasMore,
        componentCount: group.componentCount,
      });
    }

    await this.layout.layoutAfterExpand(direction, [...affectedGroupIds]);
  }

  async toggleGroupCollapse(
    groupId: number,
    collapsed: boolean,
    direction: DiagramLayoutDirection,
  ): Promise<void> {
    const groupVisualId = architectureGroupVisualId(groupId);
    const node = this.modelService.getNodeById<ArchitectureGroupNodeData>(groupVisualId);
    if (!node || !('isGroup' in node) || !node.isGroup) return;
    if (!!node.data.collapsed === collapsed) return;

    if (collapsed) {
      await this.collapseGroup(groupVisualId, node);
    } else {
      await this.expandGroup(groupVisualId, node);
    }
    await this.layout.ensureAllEdgesFloatingAuto();
    if (!collapsed) {
      await this.layout.layoutExpandedGroup(groupId, direction);
    }
  }

  async setNodeExpandLoading(componentId: number, loading: boolean): Promise<void> {
    const visualId = architectureComponentVisualId(componentId);
    const node = this.modelService.getNodeById<ArchitectureComponentNodeData>(visualId);
    if (!node) return;
    await this.modelService.updateNodeData(visualId, {
      ...node.data,
      expandLoading: loading,
    });
  }

  async setGroupLoadMoreLoading(groupId: number, loading: boolean): Promise<void> {
    const visualId = architectureGroupVisualId(groupId);
    const node = this.modelService.getNodeById<ArchitectureGroupNodeData>(visualId);
    if (!node) return;
    await this.modelService.updateNodeData(visualId, {
      ...node.data,
      loadMoreLoading: loading,
    });
  }

  private async collapseGroup(
    groupVisualId: string,
    node: Node<ArchitectureGroupNodeData>,
  ): Promise<void> {
    // Incluye miembros de negocio visualmente fuera (sin groupId) para colapso.
    const businessMembers = this.resolveBusinessMemberNodes(node.data.groupId);
    const memberIds = new Set<string>(
      businessMembers.map((member: Node) => member.id),
    );
    const reroutedEdges = findBoundaryEdges(
      this.modelService.getModel().getEdges(),
      memberIds,
      groupVisualId,
    );

    const expandedSize = node.size ?? architectureEmptyGroupSize();
    const customSize = node.data.customSize ?? expandedSize;

    await this.diagramService.transaction(async () => {
      await this.modelService.updateNodes(
        businessMembers.map(({ id }) => ({ id, hidden: true })),
      );
      await this.modelService.updateEdges(
        reroutedEdges.map(({ edgeId, endpoint }) => ({
          id: edgeId,
          ...endpointPatch(endpoint, groupVisualId),
          routingMode: 'auto' as const,
          points: undefined,
        })),
      );
      await this.modelService.updateNode(groupVisualId, {
        autoSize: false,
        resizable: false,
        size: DIAGRAM_GROUP_COLLAPSED_SIZE,
        data: {
          ...node.data,
          collapsed: true,
          expandedSize,
          customSize,
          reroutedEdges,
        },
      });
    });
  }

  private async expandGroup(
    groupVisualId: string,
    node: Node<ArchitectureGroupNodeData>,
  ): Promise<void> {
    const { expandedSize, reroutedEdges = [], customSize, ...data } = node.data;
    const fromRecorded = buildRestoreUpdates(
      (edgeId) => this.modelService.getEdgeById(edgeId),
      reroutedEdges,
      groupVisualId,
    );
    const fromBusiness = this.buildBusinessRestoreUpdates(groupVisualId);
    const restoreById = new Map<string, (typeof fromRecorded)[number]>();
    for (const update of [...fromRecorded, ...fromBusiness]) {
      const endpoint = update.source != null ? 'source' : 'target';
      restoreById.set(`${update.id}:${endpoint}`, update);
    }
    const restoreUpdates = [...restoreById.values()].map((update) => {
      const { sourcePort: _sp, targetPort: _tp, points: _pts, ...rest } = update;
      return {
        ...rest,
        routingMode: 'auto' as const,
        sourcePort: undefined,
        targetPort: undefined,
        points: undefined,
      };
    });
    const businessMembers = this.resolveBusinessMemberNodes(data.groupId);
    const size = customSize ?? expandedSize ?? architectureEmptyGroupSize();

    await this.diagramService.transaction(async () => {
      if (restoreUpdates.length > 0) {
        await this.modelService.updateEdges(restoreUpdates);
      }
      await this.modelService.updateNodes(
        businessMembers.map(({ id }) => ({ id, hidden: false })),
      );
      await this.modelService.updateNode(groupVisualId, {
        autoSize: false,
        resizable: true,
        size,
        data: {
          ...data,
          customSize,
          collapsed: false,
          reroutedEdges: [],
        },
      });
    });
  }

  /**
   * Miembros de negocio del grupo según el store (no solo hijos visuales).
   * Permite colapsar/expandir componentes temporalmente fuera del grupo.
   */
  private resolveBusinessMemberNodes(groupId: number): Node[] {
    const snapshot = this.store.current;
    if (!snapshot) {
      return this.modelService.getChildren(architectureGroupVisualId(groupId));
    }

    const members: Node[] = [];
    for (const node of snapshot.nodes.values()) {
      if (node.groupId !== groupId) continue;
      const visual = this.modelService.getNodeById(
        architectureComponentVisualId(node.componentId),
      );
      if (visual) members.push(visual);
    }
    return members;
  }

  private buildBusinessRestoreUpdates(
    groupVisualId: string,
  ): Array<Pick<Edge, 'id'> & Partial<Edge>> {
    const snapshot = this.store.current;
    if (!snapshot) return [];

    const childComponentIds = new Set(
      [...snapshot.nodes.values()]
        .filter(
          (node) =>
            node.groupId != null &&
            architectureGroupVisualId(node.groupId) === groupVisualId,
        )
        .map((node) => node.componentId),
    );
    if (childComponentIds.size === 0) return [];

    const updates: Array<Pick<Edge, 'id'> & Partial<Edge>> = [];
    for (const edge of this.modelService.getModel().getEdges()) {
      const dependencyId = parseArchitectureDependencyVisualId(edge.id);
      if (dependencyId == null) continue;
      const business = snapshot.edges.get(dependencyId);
      if (!business) continue;

      if (
        edge.source === groupVisualId &&
        childComponentIds.has(business.originComponentId)
      ) {
        updates.push({
          id: edge.id,
          ...endpointPatch(
            'source',
            architectureComponentVisualId(business.originComponentId),
          ),
        });
      }
      if (
        edge.target === groupVisualId &&
        childComponentIds.has(business.targetComponentId)
      ) {
        updates.push({
          id: edge.id,
          ...endpointPatch(
            'target',
            architectureComponentVisualId(business.targetComponentId),
          ),
        });
      }
    }
    return updates;
  }

  private async appendReroutesForNewEdges(
    edges: Edge<DiagramEdgeData>[],
    snapshot: ArchitectureGraphSnapshot,
  ): Promise<void> {
    for (const groupId of snapshot.collapsedGroupIds) {
      const groupVisualId = architectureGroupVisualId(groupId);
      const groupNode = this.modelService.getNodeById<ArchitectureGroupNodeData>(groupVisualId);
      if (!groupNode?.data.collapsed) continue;

      const childIds = new Set<string>();
      for (const node of snapshot.nodes.values()) {
        if (node.groupId === groupId) {
          childIds.add(architectureComponentVisualId(node.componentId));
        }
      }

      const additions = findBoundaryEdges(edges, childIds, groupVisualId);
      if (additions.length === 0) continue;

      const existing = groupNode.data.reroutedEdges ?? [];
      const known = new Set(existing.map((item) => `${item.edgeId}:${item.endpoint}`));
      const merged = [...existing];
      for (const item of additions) {
        const key = `${item.edgeId}:${item.endpoint}`;
        if (known.has(key)) continue;
        known.add(key);
        merged.push(item);
      }

      await this.modelService.updateNodeData(groupVisualId, {
        ...groupNode.data,
        reroutedEdges: merged,
      });
    }
  }

  private attachInitialReroutes(
    groupNodes: GroupNode<ArchitectureGroupNodeData>[],
    edges: Edge<DiagramEdgeData>[],
    snapshot: ArchitectureGraphSnapshot,
    collapsed: ReadonlySet<number>,
  ): void {
    for (const groupNode of groupNodes) {
      if (!collapsed.has(groupNode.data.groupId)) continue;
      const childIds = new Set<string>();
      for (const node of snapshot.nodes.values()) {
        if (node.groupId === groupNode.data.groupId) {
          childIds.add(architectureComponentVisualId(node.componentId));
        }
      }
      const reroutes = findBoundaryEdges(edges, childIds, groupNode.id);
      // Edges ya apuntan al grupo (buildEdge); registrar extremos de negocio.
      const businessReroutes = [...snapshot.edges.values()]
        .map((edge) => {
          const visualId = architectureDependencyVisualId(edge.dependencyId);
          const modelEdge = edges.find((item) => item.id === visualId);
          if (!modelEdge) return null;
          const originVisual = architectureComponentVisualId(edge.originComponentId);
          const targetVisual = architectureComponentVisualId(edge.targetComponentId);
          if (
            modelEdge.source === groupNode.id &&
            childIds.has(originVisual)
          ) {
            return {
              edgeId: visualId,
              endpoint: 'source' as const,
              originalNodeId: originVisual,
            };
          }
          if (
            modelEdge.target === groupNode.id &&
            childIds.has(targetVisual)
          ) {
            return {
              edgeId: visualId,
              endpoint: 'target' as const,
              originalNodeId: targetVisual,
            };
          }
          return null;
        })
        .filter((item): item is NonNullable<typeof item> => item != null);

      const merged = [...reroutes];
      const known = new Set(merged.map((item) => `${item.edgeId}:${item.endpoint}`));
      for (const item of businessReroutes) {
        const key = `${item.edgeId}:${item.endpoint}`;
        if (known.has(key)) continue;
        known.add(key);
        merged.push(item);
      }
      groupNode.data = {
        ...groupNode.data,
        reroutedEdges: merged,
      };
    }
  }

  private buildGroupNode(
    group: ArchitectureLoadedGroup,
    options: {
      position: Point;
      size: { width: number; height: number };
      collapsed: boolean;
      isPrimary: boolean;
    },
  ): GroupNode<ArchitectureGroupNodeData> {
    return {
      id: architectureGroupVisualId(group.id),
      type: ARCHITECTURE_GROUP_TYPE,
      isGroup: true,
      highlighted: false,
      position: options.position,
      size: options.size,
      autoSize: false,
      resizable: !options.collapsed,
      rotatable: false,
      data: {
        label: group.name,
        groupId: group.id,
        name: group.name,
        componentCount: group.componentCount,
        hasMore: group.hasMore,
        isPrimary: options.isPrimary,
        collapsed: options.collapsed,
      },
    };
  }

  private buildComponentNode(
    node: ArchitectureLoadedNode,
    options: {
      position: Point;
      selectedId: number | null;
      groupVisualId: string | null;
      hidden: boolean;
    },
  ): Node<ArchitectureComponentNodeData> {
    const isRoot = options.selectedId === node.componentId;
    const size = architectureComponentSize({
      componentType: node.componentType,
      isRoot,
    });
    return {
      id: architectureComponentVisualId(node.componentId),
      type: DIAGRAM_NODE_TYPE,
      position: options.position,
      size,
      autoSize: false,
      resizable: false,
      rotatable: false,
      ...(options.groupVisualId ? { groupId: options.groupVisualId } : {}),
      ...(options.hidden ? { hidden: true } : {}),
      data: {
        componentId: String(node.componentId),
        label: architectureNodeDisplayLabel(node),
        typeLabel: resolveArchitectureTypeLabel(node),
        componentType: mapArchitectureComponentType(node.componentType),
        external: node.resourceType === 'E',
        ...(isRoot ? { isRoot: true } : {}),
        tooltipLines: buildArchitectureTooltipLines(node),
        hasMore: node.hasMore,
      },
    };
  }

  private buildEdges(
    snapshot: ArchitectureGraphSnapshot,
    collapsed: ReadonlySet<number>,
  ): Edge<DiagramEdgeData>[] {
    const edges = [...snapshot.edges.values()];
    staggerEdgeLabels(edges);
    return edges.map((edge) => this.buildEdge(edge, snapshot, collapsed));
  }

  private buildEdge(
    edge: ArchitectureLoadedEdge,
    snapshot: ArchitectureGraphSnapshot,
    collapsed: ReadonlySet<number> = snapshot.collapsedGroupIds,
  ): Edge<DiagramEdgeData> {
    const originVisual = architectureComponentVisualId(edge.originComponentId);
    const targetVisual = architectureComponentVisualId(edge.targetComponentId);
    const originGroupId = snapshot.nodes.get(edge.originComponentId)?.groupId ?? null;
    const targetGroupId = snapshot.nodes.get(edge.targetComponentId)?.groupId ?? null;

    const collapsedVisualIds = new Set(
      [...collapsed].map((id) => architectureGroupVisualId(id)),
    );

    const source = resolveCollapsedVisualEndpoint({
      componentVisualId: originVisual,
      ownerGroupVisualId:
        originGroupId != null ? architectureGroupVisualId(originGroupId) : null,
      collapsedGroupVisualIds: collapsedVisualIds,
    });
    const target = resolveCollapsedVisualEndpoint({
      componentVisualId: targetVisual,
      ownerGroupVisualId:
        targetGroupId != null ? architectureGroupVisualId(targetGroupId) : null,
      collapsedGroupVisualIds: collapsedVisualIds,
    });

    const flowTipe = toDiagramFlowTipe(edge.flowType);
    const labelPosition = (edge as ArchitectureLoadedEdge & { labelPosition?: number })
      .labelPosition;

    return {
      id: architectureDependencyVisualId(edge.dependencyId),
      type: DIAGRAM_EDGE_TYPE,
      source,
      target,
      // Floating edges: sin sourcePort/targetPort; anclaje dinámico nativo.
      routing: 'orthogonal',
      routingMode: 'auto',
      data: {
        label: architectureEdgeLabel(edge),
        flowTipe,
        labelPosition:
          typeof labelPosition === 'number' && labelPosition > 0 && labelPosition < 1
            ? labelPosition
            : 0.5,
        description: edge.description ?? null,
      },
      ...arrowheadsForFlowTipe(flowTipe),
    };
  }

  private collectOccupiedBoxes(): Array<{
    position: Point;
    width: number;
    height: number;
  }> {
    return this.modelService
      .getModel()
      .getNodes()
      .filter((node) => !node.computedHidden)
      .map((node) => ({
        position: { ...node.position },
        width: node.size?.width ?? 160,
        height: node.size?.height ?? 72,
      }));
  }

  private anchorNearRelated(
    snapshot: ArchitectureGraphSnapshot,
    componentId: number,
  ): Point | null {
    for (const edge of snapshot.edges.values()) {
      const otherId =
        edge.originComponentId === componentId
          ? edge.targetComponentId
          : edge.targetComponentId === componentId
            ? edge.originComponentId
            : null;
      if (otherId == null) continue;
      const otherNode = this.modelService.getNodeById(
        architectureComponentVisualId(otherId),
      );
      if (otherNode && !otherNode.computedHidden) {
        return { x: otherNode.position.x + 220, y: otherNode.position.y };
      }
      const otherGroupId = snapshot.nodes.get(otherId)?.groupId;
      if (otherGroupId != null) {
        const groupNode = this.modelService.getNodeById(
          architectureGroupVisualId(otherGroupId),
        );
        if (groupNode) {
          return {
            x: groupNode.position.x + (groupNode.size?.width ?? 240) + 72,
            y: groupNode.position.y,
          };
        }
      }
    }
    return null;
  }
}

function staggerEdgeLabels(edges: ArchitectureLoadedEdge[]): void {
  const groups = new Map<string, ArchitectureLoadedEdge[]>();
  for (const edge of edges) {
    const key = `${edge.originComponentId}->${edge.targetComponentId}`;
    const group = groups.get(key);
    if (group) group.push(edge);
    else groups.set(key, [edge]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.forEach((edge, index) => {
      (edge as ArchitectureLoadedEdge & { labelPosition?: number }).labelPosition =
        0.28 + (index / (group.length - 1)) * 0.44;
    });
  }
}
