import { Injectable } from '@angular/core';
import type {
  ArchitectureExpandScope,
  ArchitectureGraphExpandRequest,
  ArchitectureGraphExpandResponse,
  ArchitectureGraphInitialResponse,
  ArchitectureGraphSnapshot,
  ArchitectureLoadedEdge,
  ArchitectureLoadedGroup,
  ArchitectureLoadedNode,
  ArchitectureRootType,
} from '../models/architecture-diagram.models';
import { normalizeArchitectureFlowType } from '../models/architecture-diagram.models';

function mapGroup(dto: ArchitectureGraphInitialResponse['groups'][number]): ArchitectureLoadedGroup {
  return {
    id: dto.id,
    name: dto.name?.trim() || `Grupo ${dto.id}`,
    componentCount: dto.componentCount ?? 0,
    hasMore: dto.hasMore === true,
  };
}

function mapNode(dto: ArchitectureGraphInitialResponse['nodes'][number]): ArchitectureLoadedNode {
  return {
    componentId: dto.componentId,
    componentType: dto.componentType,
    componentTypeLabel: dto.componentTypeLabel,
    name: dto.name?.trim() || `Componente ${dto.componentId}`,
    acronym: dto.acronym,
    isActive: dto.isActive,
    resourceType: dto.resourceType ?? null,
    groupId: dto.groupId ?? null,
    hasMore: dto.hasMore === true,
  };
}

function mapEdge(dto: ArchitectureGraphInitialResponse['edges'][number]): ArchitectureLoadedEdge {
  return {
    dependencyId: dto.dependencyId,
    originComponentId: dto.originComponentId,
    targetComponentId: dto.targetComponentId,
    dependencyType: dto.dependencyType,
    dependencyScope: dto.dependencyScope ?? null,
    criticality: dto.criticality ?? null,
    description: dto.description ?? null,
    flowType: normalizeArchitectureFlowType(dto),
    createdAt: dto.createdAt ?? null,
  };
}

function initialCollapsedGroupIds(
  response: ArchitectureGraphInitialResponse,
): Set<number> {
  const collapsed = new Set<number>();
  const primary = response.primaryGroupId;
  for (const group of response.groups ?? []) {
    if (primary == null || group.id !== primary) {
      collapsed.add(group.id);
    }
  }
  return collapsed;
}

/**
 * Fuente de verdad de negocio del Diagrama de Arquitectura.
 * Independiente de la representación visual de ng-diagram.
 */
@Injectable()
export class ArchitectureGraphStore {
  private snapshot: ArchitectureGraphSnapshot | null = null;
  private queryGeneration = 0;
  private expandLocked = false;

  get generation(): number {
    return this.queryGeneration;
  }

  get current(): ArchitectureGraphSnapshot | null {
    return this.snapshot;
  }

  beginQuery(): number {
    this.queryGeneration += 1;
    this.expandLocked = false;
    this.snapshot = null;
    return this.queryGeneration;
  }

  isCurrent(generation: number): boolean {
    return generation === this.queryGeneration;
  }

  clear(): void {
    this.snapshot = null;
    this.expandLocked = false;
  }

  replaceFromInitial(response: ArchitectureGraphInitialResponse): ArchitectureGraphSnapshot {
    const groups = new Map<number, ArchitectureLoadedGroup>();
    const nodes = new Map<number, ArchitectureLoadedNode>();
    const edges = new Map<number, ArchitectureLoadedEdge>();

    for (const group of response.groups ?? []) {
      groups.set(group.id, mapGroup(group));
    }
    for (const node of response.nodes ?? []) {
      nodes.set(node.componentId, mapNode(node));
    }
    for (const edge of response.edges ?? []) {
      edges.set(edge.dependencyId, mapEdge(edge));
    }

    this.snapshot = {
      rootType: response.rootType,
      rootId: response.rootId,
      primaryGroupId: response.primaryGroupId,
      selectedComponentId: response.selectedComponentId,
      groups,
      nodes,
      edges,
      frontierComponentIds: [...(response.frontierComponentIds ?? [])],
      hasMore: response.hasMore === true,
      collapsedGroupIds: initialCollapsedGroupIds(response),
    };
    return this.snapshot;
  }

  applyExpand(response: ArchitectureGraphExpandResponse): ArchitectureGraphSnapshot {
    const current = this.requireSnapshot();

    for (const group of response.addedGroups ?? []) {
      if (!current.groups.has(group.id)) {
        current.groups.set(group.id, mapGroup(group));
        current.collapsedGroupIds.add(group.id);
      }
    }

    for (const node of response.addedNodes ?? []) {
      if (!current.nodes.has(node.componentId)) {
        current.nodes.set(node.componentId, mapNode(node));
      }
    }

    for (const edge of response.addedEdges ?? []) {
      if (!current.edges.has(edge.dependencyId)) {
        current.edges.set(edge.dependencyId, mapEdge(edge));
      }
    }

    for (const update of response.updatedGroups ?? []) {
      const group = current.groups.get(update.id);
      if (group) {
        group.hasMore = update.hasMore === true;
      }
    }

    for (const update of response.updatedNodes ?? []) {
      const node = current.nodes.get(update.componentId);
      if (node) {
        node.hasMore = update.hasMore === true;
      }
    }

    current.frontierComponentIds = [...(response.frontierComponentIds ?? [])];
    current.hasMore = response.hasMore === true;
    if (response.primaryGroupId != null) {
      current.primaryGroupId = response.primaryGroupId;
    }

    return current;
  }

  buildExpandRequest(
    scope: ArchitectureExpandScope,
    targetId: number | null,
  ): ArchitectureGraphExpandRequest {
    const current = this.requireSnapshot();
    return {
      rootType: current.rootType,
      rootId: current.rootId,
      scope,
      targetId: scope === 'GLOBAL' ? null : targetId,
      loadedGroupIds: [...current.groups.keys()].sort((a, b) => a - b),
      loadedComponentIds: [...current.nodes.keys()].sort((a, b) => a - b),
      loadedDependencyIds: [...current.edges.keys()].sort((a, b) => a - b),
      frontierComponentIds: [...current.frontierComponentIds],
    };
  }

  setGroupCollapsed(groupId: number, collapsed: boolean): void {
    const current = this.requireSnapshot();
    if (collapsed) {
      current.collapsedGroupIds.add(groupId);
    } else {
      current.collapsedGroupIds.delete(groupId);
    }
  }

  isGroupCollapsed(groupId: number): boolean {
    return this.snapshot?.collapsedGroupIds.has(groupId) === true;
  }

  tryAcquireExpandLock(): boolean {
    if (this.expandLocked || !this.snapshot) return false;
    this.expandLocked = true;
    return true;
  }

  releaseExpandLock(): void {
    this.expandLocked = false;
  }

  get isExpandLocked(): boolean {
    return this.expandLocked;
  }

  private requireSnapshot(): ArchitectureGraphSnapshot {
    if (!this.snapshot) {
      throw new Error('No hay grafo de arquitectura cargado.');
    }
    return this.snapshot;
  }
}

export type { ArchitectureRootType };
