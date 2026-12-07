import { Injectable, inject } from '@angular/core';
import {
  NgDiagramModelService,
  NgDiagramService,
  NgDiagramViewportService,
  type Edge,
  type Node,
  type Point,
  type SelectionMovedEvent,
  type Size,
} from 'ng-diagram';
import type { DiagramLayoutDirection } from '../../../shared/diagram/layout/diagram-layout.config';
import {
  architectureComponentVisualId,
  architectureGroupVisualId,
} from '../models/architecture-diagram.models';
import type { ArchitectureGroupNodeData } from '../models/architecture-diagram-view.models';
import { ArchitectureGraphStore } from './architecture-graph.store';
import {
  ARCH_GROUP_PADDING,
  ARCH_GROUP_PADDING_BOTTOM,
  architectureCollapsedGroupSize,
  architectureEmptyGroupSize,
  architectureGroupContentTop,
  layoutGroupMembersByType,
  layoutTopLevelWithElk,
  sizeFromMemberBounds,
} from './architecture-graph-layout';

/** Patch para edges floating ortogonales en auto. */
const FLOATING_AUTO = {
  routing: 'orthogonal' as const,
  routingMode: 'auto' as const,
  sourcePort: undefined,
  targetPort: undefined,
  points: undefined,
};

/**
 * Layout en dos fases + floating edges para Diagrama de Arquitectura.
 * Fase 1: jerarquía visual Sistema→API→BD dentro de cada grupo.
 * Fase 2: ELK top-level (grupos + componentes libres por dependencias).
 * Edges: floating nativas + orthogonal auto (sin puertos fijos ni bendPoints manuales).
 */
@Injectable()
export class ArchitectureDiagramLayoutService {
  private readonly diagram = inject(NgDiagramService);
  private readonly modelService = inject(NgDiagramModelService);
  private readonly viewport = inject(NgDiagramViewportService);
  private readonly store = inject(ArchitectureGraphStore);

  private generation = 0;

  invalidate(): void {
    this.generation += 1;
  }

  async layoutFull(
    direction: DiagramLayoutDirection,
    options: { fit?: boolean; preserveViewport?: boolean } = {},
  ): Promise<void> {
    const gen = ++this.generation;
    const snapshot = this.store.current;
    if (!snapshot) return;

    const viewportBefore = options.preserveViewport
      ? { ...this.viewport.viewport() }
      : null;

    await this.applyTwoPhaseLayout(direction, snapshot.primaryGroupId, snapshot.selectedComponentId);
    if (gen !== this.generation) return;

    await this.ensureAllEdgesFloatingAuto();
    if (gen !== this.generation) return;

    if (options.fit) {
      await this.fitClamped();
    } else if (viewportBefore) {
      await this.viewport.setViewport(
        viewportBefore.x,
        viewportBefore.y,
        viewportBefore.scale,
      );
    }
  }

  async layoutExpandedGroup(
    groupId: number,
    direction: DiagramLayoutDirection,
  ): Promise<void> {
    const gen = this.generation;
    const groupVisualId = architectureGroupVisualId(groupId);
    const group = this.modelService.getNodeById<ArchitectureGroupNodeData>(groupVisualId);
    if (!group || group.data.collapsed) return;

    await this.layoutSingleGroupInternals(
      groupVisualId,
      direction,
      { ...group.position },
      group.data.customSize,
    );
    if (gen !== this.generation) return;

    await this.resolveGroupCollisions(groupVisualId);
    if (gen !== this.generation) return;

    await this.ensureEdgesFloatingAuto(this.collectRelatedEdgeIds(groupVisualId));
  }

  async layoutAfterExpand(
    direction: DiagramLayoutDirection,
    affectedGroupIds: number[],
  ): Promise<void> {
    const gen = this.generation;
    const viewportBefore = { ...this.viewport.viewport() };

    for (const groupId of affectedGroupIds) {
      if (this.store.isGroupCollapsed(groupId)) continue;
      await this.layoutExpandedGroup(groupId, direction);
      if (gen !== this.generation) return;
    }

    await this.ensureAllEdgesFloatingAuto();
    if (gen !== this.generation) return;

    await this.viewport.setViewport(
      viewportBefore.x,
      viewportBefore.y,
      viewportBefore.scale,
    );
  }

  /**
   * Floating + auto: ng-diagram re-enruta al mover nodos.
   * No hace falta liberar rutas ni reasignar puertos.
   */
  releaseManualEdges(_event: SelectionMovedEvent): void {}

  async onNodeResized(nodeId: string): Promise<void> {
    const node = this.modelService.getNodeById<ArchitectureGroupNodeData>(nodeId);
    if (!node || !('isGroup' in node) || !node.isGroup) return;
    if (node.data.collapsed) return;

    const size = node.size ?? architectureEmptyGroupSize();
    await this.modelService.updateNodeData(nodeId, {
      ...node.data,
      customSize: { ...size },
      expandedSize: { ...size },
    });

    await this.resolveGroupCollisions(nodeId);
  }

  clearCustomSizes(): void {
    for (const node of this.modelService.getModel().getNodes()) {
      if (!('isGroup' in node) || !node.isGroup) continue;
      const data = node.data as ArchitectureGroupNodeData;
      if (!data.customSize) continue;
      const { customSize: _removed, ...rest } = data;
      void this.modelService.updateNodeData(node.id, { ...rest });
    }
  }

  private async applyTwoPhaseLayout(
    direction: DiagramLayoutDirection,
    primaryGroupId: number | null,
    selectedComponentId: number | null,
  ): Promise<void> {
    const model = this.modelService.getModel();
    const groups = model
      .getNodes()
      .filter((node) => 'isGroup' in node && node.isGroup && !node.computedHidden);

    for (const group of groups) {
      const data = group.data as ArchitectureGroupNodeData;
      if (data.collapsed) {
        await this.modelService.updateNode(group.id, {
          size: architectureCollapsedGroupSize(),
          autoSize: false,
          resizable: false,
        });
        continue;
      }

      await this.layoutSingleGroupInternals(
        group.id,
        direction,
        { ...group.position },
        data.customSize,
      );
    }

    const topLevelNodes = this.modelService
      .getModel()
      .getNodes()
      .filter((node) => !node.computedHidden && !node.groupId);
    const topIds = new Set(topLevelNodes.map((node) => node.id));
    const membersByGroup = new Map<string, Node[]>();
    for (const node of this.modelService.getModel().getNodes()) {
      if (!node.groupId || node.computedHidden) continue;
      const list = membersByGroup.get(node.groupId) ?? [];
      list.push(node);
      membersByGroup.set(node.groupId, list);
    }

    const proxyEdges = this.buildTopLevelProxyEdges(
      this.modelService.getModel().getEdges(),
      topIds,
      membersByGroup,
    );
    const rootUnitId =
      primaryGroupId != null
        ? architectureGroupVisualId(primaryGroupId)
        : selectedComponentId != null
          ? architectureComponentVisualId(selectedComponentId)
          : null;

    const beforePositions = new Map(
      topLevelNodes.map((node) => [node.id, { ...node.position }]),
    );

    const topResult = await layoutTopLevelWithElk({
      units: topLevelNodes,
      edges: proxyEdges,
      direction,
      rootUnitId,
    });

    const positionUpdates: Array<{ id: string; position: Point }> = [];

    for (const placed of topResult.nodes) {
      const previous = beforePositions.get(placed.id);
      if (!previous) continue;
      const dx = placed.position.x - previous.x;
      const dy = placed.position.y - previous.y;
      positionUpdates.push({ id: placed.id, position: placed.position });

      const current = this.modelService.getNodeById(placed.id);
      if (current && 'isGroup' in current && current.isGroup) {
        for (const child of this.modelService.getChildrenNested(placed.id)) {
          positionUpdates.push({
            id: child.id,
            position: {
              x: child.position.x + dx,
              y: child.position.y + dy,
            },
          });
        }
      }
    }

    if (positionUpdates.length > 0) {
      await this.diagram.transaction(async () => {
        await this.modelService.updateNodes(positionUpdates);
      });
    }
  }

  private async layoutSingleGroupInternals(
    groupVisualId: string,
    direction: DiagramLayoutDirection,
    origin: Point,
    customSize?: Size | null,
  ): Promise<void> {
    // Solo miembros visuales actuales del grupo (no recentrar huérfanos visuales).
    const members = this.modelService
      .getChildren(groupVisualId)
      .filter((node) => !node.computedHidden);

    if (members.length === 0) {
      const size = customSize ?? architectureEmptyGroupSize();
      await this.modelService.updateNode(groupVisualId, {
        position: origin,
        size,
        autoSize: false,
        resizable: true,
      });
      return;
    }

    // Primera pasada: medir contenido sin área forzada.
    const probe = layoutGroupMembersByType({ members, direction });
    const size = sizeFromMemberBounds(probe.contentSize, customSize);
    const contentTop = architectureGroupContentTop();
    const usefulArea: Size = {
      width: Math.max(0, size.width - ARCH_GROUP_PADDING * 2),
      height: Math.max(
        0,
        size.height - contentTop - ARCH_GROUP_PADDING_BOTTOM,
      ),
    };

    const result = layoutGroupMembersByType({
      members,
      direction,
      usefulArea,
    });

    const memberUpdates: Array<{ id: string; position: Point }> = result.nodes.map(
      (placed) => ({
        id: placed.id,
        position: {
          x: origin.x + ARCH_GROUP_PADDING + placed.position.x,
          y: origin.y + contentTop + placed.position.y,
        },
      }),
    );

    await this.diagram.transaction(async () => {
      await this.modelService.updateNodes([
        ...memberUpdates,
        {
          id: groupVisualId,
          position: origin,
          size,
          autoSize: false,
          resizable: true,
        },
      ]);
    });
  }

  private buildTopLevelProxyEdges(
    edges: Edge[],
    topIds: ReadonlySet<string>,
    membersByGroup: Map<string, Node[]>,
  ): Edge[] {
    const ownerUnit = (nodeId: string): string | null => {
      if (topIds.has(nodeId)) return nodeId;
      for (const [groupId, members] of membersByGroup) {
        if (members.some((member) => member.id === nodeId)) return groupId;
      }
      return this.modelService.getNodeById(nodeId)?.groupId ?? null;
    };

    const proxies: Edge[] = [];
    const seen = new Set<string>();
    for (const edge of edges) {
      const sourceUnit = ownerUnit(edge.source);
      const targetUnit = ownerUnit(edge.target);
      if (!sourceUnit || !targetUnit || sourceUnit === targetUnit) continue;
      if (!topIds.has(sourceUnit) || !topIds.has(targetUnit)) continue;
      const key = `${sourceUnit}->${targetUnit}`;
      if (seen.has(key)) continue;
      seen.add(key);
      proxies.push({
        ...edge,
        id: `proxy-${edge.id}`,
        source: sourceUnit,
        target: targetUnit,
        sourcePort: undefined,
        targetPort: undefined,
        points: undefined,
        routingMode: 'auto',
        routing: 'orthogonal',
      });
    }
    return proxies;
  }

  async ensureAllEdgesFloatingAuto(): Promise<void> {
    const edges = this.modelService.getModel().getEdges();
    if (edges.length === 0) return;
    await this.ensureEdgesFloatingAuto(edges.map((edge) => edge.id));
  }

  private async ensureEdgesFloatingAuto(edgeIds: string[]): Promise<void> {
    if (edgeIds.length === 0) return;
    const dirtyIds: string[] = [];
    const replacements: Edge[] = [];
    for (const id of edgeIds) {
      const edge = this.modelService.getEdgeById(id);
      if (!edge) continue;
      const needsClear =
        edge.sourcePort != null ||
        edge.targetPort != null ||
        edge.routingMode === 'manual' ||
        (edge.points?.length ?? 0) > 0 ||
        edge.routing !== 'orthogonal';
      if (!needsClear) continue;
      dirtyIds.push(id);
      const { points: _points, sourcePort: _sp, targetPort: _tp, ...rest } = edge;
      replacements.push({ ...rest, ...FLOATING_AUTO });
    }
    if (replacements.length === 0) return;
    // Reemplazo: updateEdges con undefined no siempre elimina sourcePort/targetPort.
    await this.modelService.deleteEdges(dirtyIds);
    await this.modelService.addEdges(replacements);
  }

  private collectRelatedEdgeIds(nodeId: string): string[] {
    const ids = new Set<string>();
    const visit = (id: string) => {
      for (const edge of this.modelService.getConnectedEdges(id)) {
        ids.add(edge.id);
      }
    };
    visit(nodeId);
    for (const child of this.modelService.getChildrenNested(nodeId)) {
      visit(child.id);
    }
    return [...ids];
  }

  private async resolveGroupCollisions(groupVisualId: string): Promise<void> {
    const group = this.modelService.getNodeById(groupVisualId);
    if (!group) return;
    const size = group.size ?? architectureEmptyGroupSize();
    const occupied = this.modelService
      .getModel()
      .getNodes()
      .filter(
        (node) =>
          node.id !== groupVisualId && !node.groupId && !node.computedHidden,
      )
      .map((node) => ({
        position: { ...node.position },
        width: node.size?.width ?? 160,
        height: node.size?.height ?? 72,
      }));

    let next = { ...group.position };
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const collides = occupied.some(
        (other) =>
          !(
            next.x + size.width + 32 <= other.position.x ||
            other.position.x + other.width + 32 <= next.x ||
            next.y + size.height + 32 <= other.position.y ||
            other.position.y + other.height + 32 <= next.y
          ),
      );
      if (!collides) break;
      next = { x: next.x + size.width + 48, y: next.y };
    }

    const dx = next.x - group.position.x;
    const dy = next.y - group.position.y;
    if (dx === 0 && dy === 0) return;

    await this.modelService.updateNodes([
      { id: groupVisualId, position: next },
      ...this.modelService.getChildrenNested(groupVisualId).map((child) => ({
        id: child.id,
        position: { x: child.position.x + dx, y: child.position.y + dy },
      })),
    ]);
  }

  private async fitClamped(): Promise<void> {
    await this.viewport.zoomToFit({ padding: 48 });
    const viewport = this.viewport.viewport();
    if (viewport.scale <= 1) return;

    const width = viewport.width ?? 1;
    const height = viewport.height ?? 1;
    const cx = width / 2;
    const cy = height / 2;
    const flowX = (cx - viewport.x) / viewport.scale;
    const flowY = (cy - viewport.y) / viewport.scale;
    await this.viewport.setViewport(cx - flowX, cy - flowY, 1);
  }
}
