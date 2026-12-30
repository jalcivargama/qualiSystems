import { computed, Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import type { Dependency } from '../../../modules/dependencias/components/dependencias/models/dependency.model';

export type NeighborhoodStatus = 'idle' | 'loading' | 'loaded' | 'error';

export interface EditorEdgeRecord {
  edgeId: string;
  dependencyId: number;
  originComponentId: number;
  targetComponentId: number;
  dependencyTypeId: number;
}

/**
 * Sesión visual del Editor de Dependencias.
 * Memoria de trabajo: nodos, aristas persistidas, borrador, estado de vecindad y caché.
 */
@Injectable()
export class EditorCanvasSession {
  private readonly nodesByComponentId = signal(new Map<number, string>());
  private readonly edgesByDependencyId = signal(new Map<number, EditorEdgeRecord>());
  private readonly neighborhoodStatus = signal(new Map<number, NeighborhoodStatus>());
  private readonly neighborhoodCache = signal(new Map<number, Dependency[]>());
  private readonly inFlight = new Map<number, number>();
  private readonly draftEdgeIdSignal = signal<string | null>(null);
  /** Impide que un GET en vuelo reincorpore dependencias ya eliminadas en la sesión. */
  private readonly deletedDependencyIds = signal(new Set<number>());
  /** Nodos Group en el lienzo: groupId de negocio → nodeId. */
  private readonly groupsById = signal(new Map<number, string>());
  /** Pertenencia persistida conocida en sesión (fuente de verdad local tras sync). */
  private readonly persistedGroupByComponentId = signal(new Map<number, number | null>());
  /**
   * Componentes presentes por una representación distinta a la carga de un grupo:
   * paleta, expansión de vecindad o reutilización explícita.
   */
  private readonly independentComponentIds = signal(new Set<number>());

  /** Generación global: limpia respuestas tardías tras clear. */
  private generation = 0;

  readonly removeRequests$ = new Subject<number>();
  readonly expandRequests$ = new Subject<number>();

  readonly nodeCount = computed(() => this.nodesByComponentId().size);
  readonly groupCount = computed(() => this.groupsById().size);
  readonly edgeCount = computed(() => this.edgesByDependencyId().size);
  readonly hasNodes = computed(() => this.nodeCount() > 0 || this.groupCount() > 0);
  readonly draftEdgeId = this.draftEdgeIdSignal.asReadonly();
  readonly hasDraft = computed(() => this.draftEdgeIdSignal() != null);

  currentGeneration(): number {
    return this.generation;
  }

  hasComponent(componentId: number): boolean {
    return this.nodesByComponentId().has(componentId);
  }

  getNodeId(componentId: number): string | undefined {
    return this.nodesByComponentId().get(componentId);
  }

  getComponentIdByNodeId(nodeId: string): number | undefined {
    for (const [componentId, id] of this.nodesByComponentId()) {
      if (id === nodeId) return componentId;
    }
    return undefined;
  }

  nodeIds(): string[] {
    return [...this.nodesByComponentId().values()];
  }

  groupNodeIds(): string[] {
    return [...this.groupsById().values()];
  }

  allDiagramNodeIds(): string[] {
    return [...this.nodeIds(), ...this.groupNodeIds()];
  }

  hasGroup(groupId: number): boolean {
    return this.groupsById().has(groupId);
  }

  getGroupNodeId(groupId: number): string | undefined {
    return this.groupsById().get(groupId);
  }

  getGroupIdByNodeId(nodeId: string): number | undefined {
    for (const [groupId, id] of this.groupsById()) {
      if (id === nodeId) return groupId;
    }
    return undefined;
  }

  groupIds(): number[] {
    return [...this.groupsById().keys()];
  }

  registerGroup(groupId: number, nodeId: string): void {
    this.groupsById.update((current) => {
      const next = new Map(current);
      next.set(groupId, nodeId);
      return next;
    });
  }

  unregisterGroup(groupId: number): void {
    this.groupsById.update((current) => {
      if (!current.has(groupId)) return current;
      const next = new Map(current);
      next.delete(groupId);
      return next;
    });
  }

  getPersistedGroupId(componentId: number): number | null {
    if (this.persistedGroupByComponentId().has(componentId)) {
      return this.persistedGroupByComponentId().get(componentId) ?? null;
    }
    return null;
  }

  setPersistedGroupId(componentId: number, groupId: number | null): void {
    this.persistedGroupByComponentId.update((current) => {
      const next = new Map(current);
      next.set(componentId, groupId);
      return next;
    });
  }

  clearPersistedGroupIds(componentIds: number[]): void {
    this.persistedGroupByComponentId.update((current) => {
      const next = new Map(current);
      for (const componentId of componentIds) {
        next.delete(componentId);
      }
      return next;
    });
  }

  markCanvasIndependent(componentId: number): void {
    if (!this.nodesByComponentId().has(componentId)) return;
    this.independentComponentIds.update((current) => {
      if (current.has(componentId)) return current;
      const next = new Set(current);
      next.add(componentId);
      return next;
    });
  }

  isCanvasIndependent(componentId: number): boolean {
    return this.independentComponentIds().has(componentId);
  }

  edgeIds(): string[] {
    return [...this.edgesByDependencyId().values()].map((edge) => edge.edgeId);
  }

  allEdgeIdsIncludingDraft(): string[] {
    const ids = this.edgeIds();
    const draftId = this.draftEdgeIdSignal();
    if (draftId && !ids.includes(draftId)) ids.push(draftId);
    return ids;
  }

  registerNode(componentId: number, nodeId: string): void {
    this.nodesByComponentId.update((current) => {
      const next = new Map(current);
      next.set(componentId, nodeId);
      return next;
    });
    this.neighborhoodStatus.update((current) => {
      if (current.has(componentId)) return current;
      const next = new Map(current);
      next.set(componentId, 'idle');
      return next;
    });
  }

  /**
   * Quita el nodo y las aristas incidentes de la sesión.
   * Devuelve los edgeIds a borrar del modelo (incluye borrador si aplica).
   */
  unregisterNode(componentId: number): string[] {
    const removedEdgeIds: string[] = [];

    this.edgesByDependencyId.update((current) => {
      const next = new Map(current);
      for (const [dependencyId, edge] of current) {
        if (edge.originComponentId === componentId || edge.targetComponentId === componentId) {
          removedEdgeIds.push(edge.edgeId);
          next.delete(dependencyId);
        }
      }
      return next;
    });

    this.nodesByComponentId.update((current) => {
      if (!current.has(componentId)) return current;
      const next = new Map(current);
      next.delete(componentId);
      return next;
    });

    this.neighborhoodStatus.update((current) => {
      if (!current.has(componentId)) return current;
      const next = new Map(current);
      next.delete(componentId);
      return next;
    });

    this.neighborhoodCache.update((current) => {
      if (!current.has(componentId)) return current;
      const next = new Map(current);
      next.delete(componentId);
      return next;
    });

    this.inFlight.delete(componentId);
    this.independentComponentIds.update((current) => {
      if (!current.has(componentId)) return current;
      const next = new Set(current);
      next.delete(componentId);
      return next;
    });
    return removedEdgeIds;
  }

  hasEdge(dependencyId: number): boolean {
    return this.edgesByDependencyId().has(dependencyId);
  }

  getEdge(dependencyId: number): EditorEdgeRecord | undefined {
    return this.edgesByDependencyId().get(dependencyId);
  }

  getEdgeByEdgeId(edgeId: string): EditorEdgeRecord | undefined {
    for (const edge of this.edgesByDependencyId().values()) {
      if (edge.edgeId === edgeId) return edge;
    }
    return undefined;
  }

  registerEdge(record: EditorEdgeRecord): void {
    this.edgesByDependencyId.update((current) => {
      const next = new Map(current);
      next.set(record.dependencyId, record);
      return next;
    });
  }

  unregisterEdge(dependencyId: number): string | undefined {
    const existing = this.edgesByDependencyId().get(dependencyId);
    if (!existing) return undefined;
    this.edgesByDependencyId.update((current) => {
      const next = new Map(current);
      next.delete(dependencyId);
      return next;
    });
    return existing.edgeId;
  }

  markDependencyDeleted(dependencyId: number): void {
    this.deletedDependencyIds.update((current) => {
      const next = new Set(current);
      next.add(dependencyId);
      return next;
    });
    this.purgeDependencyFromCaches(dependencyId);
  }

  isDependencyDeleted(dependencyId: number): boolean {
    return this.deletedDependencyIds().has(dependencyId);
  }

  private purgeDependencyFromCaches(dependencyId: number): void {
    this.neighborhoodCache.update((current) => {
      let changed = false;
      const next = new Map<number, Dependency[]>();
      for (const [componentId, rows] of current) {
        const filtered = rows.filter((row) => Number(row.dependencyId) !== dependencyId);
        if (filtered.length !== rows.length) changed = true;
        next.set(componentId, filtered);
      }
      return changed ? next : current;
    });
  }

  setDraftEdgeId(edgeId: string | null): void {
    this.draftEdgeIdSignal.set(edgeId);
  }

  clearDraft(): void {
    this.draftEdgeIdSignal.set(null);
  }

  /**
   * Tripleta origen + destino + tipo conocida por la sesión
   * (aristas en lienzo + cachés de vecindad).
   */
  hasKnownTriple(
    originComponentId: number,
    targetComponentId: number,
    dependencyTypeId: number,
    excludeDependencyId?: number | null,
  ): boolean {
    for (const edge of this.edgesByDependencyId().values()) {
      if (excludeDependencyId != null && edge.dependencyId === excludeDependencyId) continue;
      if (
        edge.originComponentId === originComponentId
        && edge.targetComponentId === targetComponentId
        && edge.dependencyTypeId === dependencyTypeId
      ) {
        return true;
      }
    }

    for (const dependencies of this.neighborhoodCache().values()) {
      for (const dependency of dependencies) {
        if (
          excludeDependencyId != null
          && dependency.dependencyId != null
          && dependency.dependencyId === excludeDependencyId
        ) {
          continue;
        }
        if (
          Number(dependency.originComponentId) === originComponentId
          && Number(dependency.targetComponentId) === targetComponentId
          && Number(dependency.dependencyTypeId) === dependencyTypeId
        ) {
          return true;
        }
      }
    }

    return false;
  }

  getNeighborhoodStatus(componentId: number): NeighborhoodStatus {
    return this.neighborhoodStatus().get(componentId) ?? 'idle';
  }

  /** Expuesto para la plantilla de nodo (reactividad). */
  readonly neighborhoodStatusMap = this.neighborhoodStatus.asReadonly();

  setNeighborhoodStatus(componentId: number, status: NeighborhoodStatus): void {
    this.neighborhoodStatus.update((current) => {
      const next = new Map(current);
      next.set(componentId, status);
      return next;
    });
  }

  getCachedNeighborhood(componentId: number): Dependency[] | undefined {
    return this.neighborhoodCache().get(componentId);
  }

  setCachedNeighborhood(componentId: number, dependencies: Dependency[]): void {
    this.neighborhoodCache.update((current) => {
      const next = new Map(current);
      next.set(componentId, dependencies);
      return next;
    });
  }

  /** Invalida caché de vecindad para forzar GET en la próxima expansión. */
  invalidateNeighborhood(componentId: number): void {
    this.neighborhoodCache.update((current) => {
      if (!current.has(componentId)) return current;
      const next = new Map(current);
      next.delete(componentId);
      return next;
    });
    if (this.hasComponent(componentId)) {
      const status = this.getNeighborhoodStatus(componentId);
      if (status === 'loaded' || status === 'error') {
        this.setNeighborhoodStatus(componentId, 'idle');
      }
    }
  }

  invalidateNeighborhoods(componentIds: number[]): void {
    for (const componentId of componentIds) {
      this.invalidateNeighborhood(componentId);
    }
  }

  /** Marca consulta en curso. Devuelve false si ya hay una. */
  tryStartInFlight(componentId: number, generation: number): boolean {
    if (this.inFlight.has(componentId)) return false;
    this.inFlight.set(componentId, generation);
    this.setNeighborhoodStatus(componentId, 'loading');
    return true;
  }

  endInFlight(componentId: number): void {
    this.inFlight.delete(componentId);
  }

  isInFlight(componentId: number): boolean {
    return this.inFlight.has(componentId);
  }

  isStale(generation: number): boolean {
    return generation !== this.generation;
  }

  bumpGeneration(): number {
    this.generation += 1;
    this.inFlight.clear();
    return this.generation;
  }

  snapshotGeneration(): number {
    return this.generation;
  }

  requestRemove(componentId: number): void {
    this.removeRequests$.next(componentId);
  }

  requestExpand(componentId: number): void {
    this.expandRequests$.next(componentId);
  }

  clear(): void {
    this.bumpGeneration();
    this.nodesByComponentId.set(new Map());
    this.edgesByDependencyId.set(new Map());
    this.neighborhoodStatus.set(new Map());
    this.neighborhoodCache.set(new Map());
    this.deletedDependencyIds.set(new Set());
    this.groupsById.set(new Map());
    this.persistedGroupByComponentId.set(new Map());
    this.independentComponentIds.set(new Set());
    this.draftEdgeIdSignal.set(null);
  }
}
