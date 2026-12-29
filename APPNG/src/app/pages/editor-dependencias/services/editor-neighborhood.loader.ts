import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  NgDiagramModelService,
  type Edge,
  type Node,
  type Point,
} from 'ng-diagram';
import { firstValueFrom } from 'rxjs';
import { ToastService } from '../../../core/toast.service';
import type { CatalogComponent } from '../../../modules/catalogo-principal/components/componentes/models/component.model';
import { DependenciesService } from '../../../modules/dependencias/components/dependencias/dependencies.service';
import type { Dependency } from '../../../modules/dependencias/components/dependencias/models/dependency.model';
import { ensureEdgesFloatingAuto } from '../../../shared/diagram/edges/floating-edges.utils';
import { arrowheadsForFlowTipe } from '../../../shared/diagram/mapping/diagram-mapper';
import {
  EDITOR_COMPONENT_TYPE_LABELS,
  editorDisplayAcronym,
  editorTypeIcon,
  editorTypeLabel,
  toDiagramComponentType,
} from '../models/editor-component-type';
import {
  EDITOR_EDGE_TYPE,
  editorEdgeId,
  parallelEdgeStyle,
  toEditorFlowTipe,
  type EditorEdgeData,
} from '../models/editor-edge.models';
import {
  buildEditorNodeData,
  EDITOR_NODE_SIZE,
  EDITOR_NODE_TYPE,
  editorNodeId,
  editorNodeSizeForType,
  type EditorNodeData,
} from '../models/editor-node.models';
import { EditorCanvasSession } from './editor-canvas-session.service';
import { refreshParallelEdgeStyles } from './editor-parallel-edges';
import { layoutNewNodesAroundAnchor } from './editor-partial-layout';

export interface CatalogLookup {
  getById(componentId: number): CatalogComponent | undefined;
  typeName(dependencyTypeId: number): string;
}

export type NeighborhoodNotifyOutcome = 'none' | 'empty' | 'alreadyShown' | 'added';

@Injectable()
export class EditorNeighborhoodLoader {
  private readonly dependenciesService = inject(DependenciesService);
  private readonly modelService = inject(NgDiagramModelService);
  private readonly session = inject(EditorCanvasSession);
  private readonly toast = inject(ToastService);

  /**
   * Carga o reaplica la vecindad directa de un componente presente en el lienzo.
   * @param forceNetwork fuerza GET aunque exista caché (reintento tras error).
   * @param notifyOutcome emite toasts informativos de expansión (+).
   */
  async loadNeighborhood(
    componentId: number,
    catalog: CatalogLookup,
    options: { forceNetwork?: boolean; notifyOutcome?: boolean } = {},
  ): Promise<void> {
    if (!this.session.hasComponent(componentId)) return;

    const status = this.session.getNeighborhoodStatus(componentId);
    const cache = this.session.getCachedNeighborhood(componentId);

    if (!options.forceNetwork && status === 'loaded' && cache) {
      const generation = this.session.snapshotGeneration();
      const outcome = await this.applyNeighborhood(
        componentId,
        cache,
        catalog,
        generation,
        options.notifyOutcome === true,
      );
      if (options.notifyOutcome) this.emitOutcomeToast(outcome);
      return;
    }

    if (status === 'loading' || this.session.isInFlight(componentId)) return;

    const generation = this.session.snapshotGeneration();
    if (!this.session.tryStartInFlight(componentId, generation)) return;
    await this.syncNodeExpandVisual(componentId);

    let outcome: NeighborhoodNotifyOutcome = 'none';
    let failed = false;

    try {
      const rows = await firstValueFrom(
        this.dependenciesService.getDependenciesByComponentId(componentId),
      );
      const dependencies = this.filterLiveDependencies(Array.isArray(rows) ? rows : []);

      if (this.session.isStale(generation) || !this.session.hasComponent(componentId)) {
        return;
      }

      this.session.setCachedNeighborhood(componentId, dependencies);
      outcome = await this.applyNeighborhood(
        componentId,
        dependencies,
        catalog,
        generation,
        options.notifyOutcome === true,
      );

      if (this.session.isStale(generation) || !this.session.hasComponent(componentId)) {
        return;
      }
      this.session.setNeighborhoodStatus(componentId, 'loaded');
      await this.syncNodeExpandVisual(componentId);
    } catch (error: unknown) {
      failed = true;
      if (this.session.isStale(generation) || !this.session.hasComponent(componentId)) {
        return;
      }
      this.session.setNeighborhoodStatus(componentId, 'error');
      await this.syncNodeExpandVisual(componentId);
      this.toast.error('No se pudieron cargar las dependencias', this.resolveError(error));
    } finally {
      this.session.endInFlight(componentId);
      if (
        !this.session.isStale(generation)
        && this.session.hasComponent(componentId)
        && this.session.getNeighborhoodStatus(componentId) === 'loading'
      ) {
        this.session.setNeighborhoodStatus(componentId, 'idle');
      }
    }

    if (options.notifyOutcome && !failed) {
      this.emitOutcomeToast(outcome);
    }
  }

  /**
   * Carga edges entre componentes ya presentes en el lienzo (o un subconjunto).
   * No crea nodos nuevos ni expande el grafo externo.
   */
  async loadRelationsAmongPresent(
    componentIds: number[],
    catalog: CatalogLookup,
  ): Promise<void> {
    const uniqueIds = [...new Set(componentIds)].filter((id) => this.session.hasComponent(id));
    if (uniqueIds.length === 0) return;

    const present = new Set(uniqueIds);
    const generation = this.session.snapshotGeneration();
    const pairCounters = new Map<string, number>();
    const edgesToAdd: Edge<EditorEdgeData>[] = [];
    const edgeMeta = new Map<
      string,
      {
        edgeId: string;
        dependencyId: number;
        originComponentId: number;
        targetComponentId: number;
        dependencyTypeId: number;
      }
    >();

    for (const componentId of uniqueIds) {
      if (this.session.isStale(generation)) return;

      let dependencies = this.session.getCachedNeighborhood(componentId);
      if (!dependencies) {
        try {
          const rows = await firstValueFrom(
            this.dependenciesService.getDependenciesByComponentId(componentId),
          );
          dependencies = this.filterLiveDependencies(Array.isArray(rows) ? rows : []);
          if (this.session.isStale(generation)) return;
          this.session.setCachedNeighborhood(componentId, dependencies);
        } catch {
          continue;
        }
      }

      for (const dependency of this.listDirectDependencies(componentId, dependencies)) {
        const dependencyId = dependency.dependencyId;
        if (dependencyId == null || !Number.isFinite(dependencyId)) continue;
        if (this.session.isDependencyDeleted(dependencyId)) continue;
        if (this.session.hasEdge(dependencyId)) continue;
        if (edgeMeta.has(editorEdgeId(dependencyId))) continue;

        const originId = Number(dependency.originComponentId);
        const targetId = Number(dependency.targetComponentId);
        if (!present.has(originId) || !present.has(targetId)) continue;
        if (!this.session.hasComponent(originId) || !this.session.hasComponent(targetId)) continue;

        const pairKey = `${Math.min(originId, targetId)}:${Math.max(originId, targetId)}`;
        const parallelIndex = pairCounters.get(pairKey) ?? 0;
        pairCounters.set(pairKey, parallelIndex + 1);
        const style = parallelEdgeStyle(parallelIndex);
        const flowTipe = toEditorFlowTipe(dependency.flowTipe);
        const arrows = arrowheadsForFlowTipe(flowTipe);
        const edgeId = editorEdgeId(dependencyId);
        const sourceId = this.session.getNodeId(originId);
        const targetNodeId = this.session.getNodeId(targetId);
        if (!sourceId || !targetNodeId) continue;

        edgesToAdd.push({
          id: edgeId,
          type: EDITOR_EDGE_TYPE,
          source: sourceId,
          target: targetNodeId,
          routing: 'orthogonal',
          routingMode: 'auto',
          ...arrows,
          data: {
            label: catalog.typeName(dependency.dependencyTypeId),
            flowTipe,
            labelPosition: style.labelPosition,
            parallelIndex: style.parallelIndex,
            parallelCount: 1,
            dependencyId,
            dependencyTypeId: dependency.dependencyTypeId,
            dependencyScope: dependency.dependencyScope ?? null,
            criticality: dependency.criticality ?? null,
            description: dependency.description ?? null,
            status: 'persisted',
          },
        });
        edgeMeta.set(edgeId, {
          edgeId,
          dependencyId,
          originComponentId: originId,
          targetComponentId: targetId,
          dependencyTypeId: Number(dependency.dependencyTypeId),
        });
      }
    }

    if (this.session.isStale(generation) || edgesToAdd.length === 0) return;

    for (const edge of edgesToAdd) {
      const meta = edgeMeta.get(edge.id);
      if (!meta || this.session.hasEdge(meta.dependencyId)) continue;
      this.session.registerEdge(meta);
    }

    await this.modelService.addEdges(edgesToAdd);
    await ensureEdgesFloatingAuto(
      this.modelService,
      edgesToAdd.map((edge) => edge.id),
    );
    await refreshParallelEdgeStyles(
      this.modelService,
      edgesToAdd.map((edge) => edge.id),
    );
  }

  private emitOutcomeToast(outcome: NeighborhoodNotifyOutcome): void {
    if (outcome === 'empty') {
      this.toast.info('Sin dependencias');
      return;
    }
    if (outcome === 'alreadyShown') {
      this.toast.info('No hay más dependencias por mostrar');
    }
  }

  private filterLiveDependencies(dependencies: Dependency[]): Dependency[] {
    return dependencies.filter((dependency) => {
      const dependencyId = dependency.dependencyId;
      if (dependencyId == null || !Number.isFinite(dependencyId)) return false;
      return !this.session.isDependencyDeleted(dependencyId);
    });
  }

  /**
   * Dependencias directas válidas del ancla (sin tombstones).
   * No exige que los vecinos existan aún en el catálogo.
   */
  private listDirectDependencies(
    anchorComponentId: number,
    dependencies: Dependency[],
  ): Dependency[] {
    const result: Dependency[] = [];
    for (const dependency of this.filterLiveDependencies(dependencies)) {
      const originId = Number(dependency.originComponentId);
      const targetId = Number(dependency.targetComponentId);
      if (!Number.isFinite(originId) || !Number.isFinite(targetId)) continue;
      if (originId === targetId) continue;
      if (originId !== anchorComponentId && targetId !== anchorComponentId) continue;
      result.push(dependency);
    }
    return result;
  }

  private async applyNeighborhood(
    anchorComponentId: number,
    dependencies: Dependency[],
    catalog: CatalogLookup,
    generation: number,
    analyzeOutcome: boolean,
  ): Promise<NeighborhoodNotifyOutcome> {
    if (this.session.isStale(generation) || !this.session.hasComponent(anchorComponentId)) {
      return 'none';
    }

    const direct = this.listDirectDependencies(anchorComponentId, dependencies);
    if (analyzeOutcome && direct.length === 0) {
      return 'empty';
    }

    const pending = direct.filter((dependency) => {
      const dependencyId = dependency.dependencyId;
      return dependencyId != null && !this.session.hasEdge(dependencyId);
    });

    if (pending.length === 0) {
      return analyzeOutcome ? 'alreadyShown' : 'none';
    }

    const anchorNodeId = this.session.getNodeId(anchorComponentId);
    if (!anchorNodeId) return 'none';

    const anchorNode = this.modelService.getNodeById(anchorNodeId);
    if (!anchorNode) return 'none';

    const pairCounters = new Map<string, number>();
    const nodesToAdd: Node<EditorNodeData>[] = [];
    const edgesToAdd: Edge<EditorEdgeData>[] = [];
    const edgeMeta = new Map<
      string,
      {
        edgeId: string;
        dependencyId: number;
        originComponentId: number;
        targetComponentId: number;
        dependencyTypeId: number;
      }
    >();
    let skippedMissingComponents = 0;
    let addedEdgeCount = 0;

    for (const dependency of pending) {
      const dependencyId = dependency.dependencyId;
      if (dependencyId == null || !Number.isFinite(dependencyId)) continue;
      if (this.session.isDependencyDeleted(dependencyId)) continue;
      if (this.session.hasEdge(dependencyId)) continue;

      const originId = Number(dependency.originComponentId);
      const targetId = Number(dependency.targetComponentId);
      if (!Number.isFinite(originId) || !Number.isFinite(targetId)) continue;
      if (originId === targetId) continue;

      const neighborId = originId === anchorComponentId
        ? targetId
        : targetId === anchorComponentId
          ? originId
          : null;
      if (neighborId == null) continue;

      if (!this.session.hasComponent(originId)) {
        const created = this.buildNodeFromCatalog(originId, catalog);
        if (!created) {
          skippedMissingComponents += 1;
          continue;
        }
        if (!nodesToAdd.some((node) => node.data.componentId === originId)) {
          nodesToAdd.push(created);
        }
      }

      if (!this.session.hasComponent(targetId)) {
        const created = this.buildNodeFromCatalog(targetId, catalog);
        if (!created) {
          skippedMissingComponents += 1;
          continue;
        }
        if (!nodesToAdd.some((node) => node.data.componentId === targetId)) {
          nodesToAdd.push(created);
        }
      }

      const originPresent =
        this.session.hasComponent(originId)
        || nodesToAdd.some((node) => node.data.componentId === originId);
      const targetPresent =
        this.session.hasComponent(targetId)
        || nodesToAdd.some((node) => node.data.componentId === targetId);
      if (!originPresent || !targetPresent) continue;

      const pairKey = `${Math.min(originId, targetId)}:${Math.max(originId, targetId)}`;
      const parallelIndex = pairCounters.get(pairKey) ?? 0;
      pairCounters.set(pairKey, parallelIndex + 1);
      const style = parallelEdgeStyle(parallelIndex);
      const flowTipe = toEditorFlowTipe(dependency.flowTipe);
      const arrows = arrowheadsForFlowTipe(flowTipe);
      const edgeId = editorEdgeId(dependencyId);
      const sourceId = this.resolveNodeId(originId, nodesToAdd);
      const targetNodeId = this.resolveNodeId(targetId, nodesToAdd);
      if (!sourceId || !targetNodeId) continue;

      edgesToAdd.push({
        id: edgeId,
        type: EDITOR_EDGE_TYPE,
        source: sourceId,
        target: targetNodeId,
        routing: 'orthogonal',
        routingMode: 'auto',
        ...arrows,
        data: {
          label: catalog.typeName(dependency.dependencyTypeId),
          flowTipe,
          labelPosition: style.labelPosition,
          parallelIndex: style.parallelIndex,
          parallelCount: 1,
          dependencyId,
          dependencyTypeId: dependency.dependencyTypeId,
          dependencyScope: dependency.dependencyScope ?? null,
          criticality: dependency.criticality ?? null,
          description: dependency.description ?? null,
          status: 'persisted',
        },
      });
      edgeMeta.set(edgeId, {
        edgeId,
        dependencyId,
        originComponentId: originId,
        targetComponentId: targetId,
        dependencyTypeId: Number(dependency.dependencyTypeId),
      });
    }

    if (skippedMissingComponents > 0) {
      this.toast.warning(
        'Componentes no disponibles',
        skippedMissingComponents === 1
          ? 'Una dependencia se omitió porque su componente no está en el catálogo.'
          : `${skippedMissingComponents} dependencias se omitieron porque faltan componentes en el catálogo.`,
      );
    }

    if (this.session.isStale(generation) || !this.session.hasComponent(anchorComponentId)) {
      return 'none';
    }

    for (const node of nodesToAdd) {
      if (!this.session.hasComponent(node.data.componentId)) {
        this.session.registerNode(node.data.componentId, node.id);
        this.session.markCanvasIndependent(node.data.componentId);
        const catalogRow = catalog.getById(node.data.componentId);
        const groupId = catalogRow?.groupId;
        this.session.setPersistedGroupId(
          node.data.componentId,
          groupId != null && Number.isFinite(groupId) ? Number(groupId) : null,
        );
      }
    }
    for (const edge of edgesToAdd) {
      const meta = edgeMeta.get(edge.id);
      if (!meta || this.session.hasEdge(meta.dependencyId)) continue;
      if (this.session.isDependencyDeleted(meta.dependencyId)) continue;
      this.session.registerEdge(meta);
      addedEdgeCount += 1;
    }

    if (this.session.isStale(generation) || !this.session.hasComponent(anchorComponentId)) {
      this.rollbackSessionAdds(nodesToAdd.map((node) => node.data.componentId));
      return 'none';
    }

    if (nodesToAdd.length > 0) {
      await this.modelService.addNodes(nodesToAdd, { waitForMeasurements: true });
    }
    if (this.session.isStale(generation) || !this.session.hasComponent(anchorComponentId)) {
      await this.rollbackModelAdds(
        nodesToAdd.map((node) => node.id),
        edgesToAdd.map((edge) => edge.id),
      );
      this.rollbackSessionAdds(nodesToAdd.map((node) => node.data.componentId));
      return 'none';
    }

    if (edgesToAdd.length > 0) {
      const liveEdges = edgesToAdd.filter((edge) => {
        const meta = edgeMeta.get(edge.id);
        return meta != null && !this.session.isDependencyDeleted(meta.dependencyId);
      });
      if (liveEdges.length > 0) {
        await this.modelService.addEdges(liveEdges);
        await ensureEdgesFloatingAuto(
          this.modelService,
          liveEdges.map((edge) => edge.id),
        );
        await refreshParallelEdgeStyles(
          this.modelService,
          liveEdges.map((edge) => edge.id),
        );
      }
    }
    if (this.session.isStale(generation) || !this.session.hasComponent(anchorComponentId)) {
      await this.rollbackModelAdds(
        nodesToAdd.map((node) => node.id),
        edgesToAdd.map((edge) => edge.id),
      );
      this.rollbackSessionAdds(nodesToAdd.map((node) => node.data.componentId));
      return 'none';
    }

    if (nodesToAdd.length > 0) {
      const occupied = this.modelService
        .getModel()
        .getNodes()
        .filter((node) => !nodesToAdd.some((added) => added.id === node.id))
        .map((node) => ({
          id: node.id,
          position: node.position,
          width: node.size?.width ?? EDITOR_NODE_SIZE.width,
          height: node.size?.height ?? EDITOR_NODE_SIZE.height,
        }));

      const positions = await layoutNewNodesAroundAnchor({
        anchorId: anchorNodeId,
        anchorPosition: anchorNode.position as Point,
        newNodes: nodesToAdd,
        edges: edgesToAdd,
        occupied,
      });

      if (this.session.isStale(generation) || !this.session.hasComponent(anchorComponentId)) {
        await this.rollbackModelAdds(
          nodesToAdd.map((node) => node.id),
          edgesToAdd.map((edge) => edge.id),
        );
        this.rollbackSessionAdds(nodesToAdd.map((node) => node.data.componentId));
        return 'none';
      }

      if (positions.length > 0) {
        await this.modelService.updateNodes(positions);
      }
    }

    if (!analyzeOutcome) {
      return addedEdgeCount > 0 || nodesToAdd.length > 0 ? 'added' : 'none';
    }

    if (addedEdgeCount === 0 && nodesToAdd.length === 0) {
      // Pendientes omitidas por componentes ausentes en catálogo
      return direct.every((dependency) => {
        const id = dependency.dependencyId;
        return id != null && this.session.hasEdge(id);
      })
        ? 'alreadyShown'
        : 'none';
    }

    return 'added';
  }

  private rollbackSessionAdds(componentIds: number[]): void {
    for (const componentId of componentIds) {
      this.session.unregisterNode(componentId);
    }
  }

  private async rollbackModelAdds(nodeIds: string[], edgeIds: string[]): Promise<void> {
    if (edgeIds.length > 0) {
      await this.modelService.deleteEdges(edgeIds).catch(() => undefined);
    }
    if (nodeIds.length > 0) {
      await this.modelService.deleteNodes(nodeIds).catch(() => undefined);
    }
  }

  private buildNodeFromCatalog(
    componentId: number,
    catalog: CatalogLookup,
  ): Node<EditorNodeData> | null {
    const row = catalog.getById(componentId);
    if (!row) return null;

    const name = String(row.name ?? '').trim() || 'Sin nombre';
    const rawType = String(row.componentType ?? '').trim().toUpperCase();
    if (!(rawType in EDITOR_COMPONENT_TYPE_LABELS)) return null;
    const catalogType = rawType as keyof typeof EDITOR_COMPONENT_TYPE_LABELS;
    const componentType = toDiagramComponentType(catalogType);
    const typeLabel = editorTypeLabel(catalogType);
    const acronym = editorDisplayAcronym(name, row.acronym);
    const icon = editorTypeIcon(catalogType);

    const size = editorNodeSizeForType(componentType);
    return {
      id: editorNodeId(componentId),
      type: EDITOR_NODE_TYPE,
      position: { x: 0, y: 0 },
      size: { width: size.width, height: size.height },
      autoSize: false,
      resizable: false,
      rotatable: false,
      data: buildEditorNodeData({
        componentId,
        name,
        typeLabel,
        componentType,
        acronym,
        icon,
      }),
    };
  }

  private resolveNodeId(
    componentId: number,
    pending: Node<EditorNodeData>[],
  ): string | undefined {
    return (
      this.session.getNodeId(componentId)
      ?? pending.find((node) => node.data.componentId === componentId)?.id
    );
  }

  private async syncNodeExpandVisual(componentId: number): Promise<void> {
    const nodeId = this.session.getNodeId(componentId);
    if (!nodeId) return;
    const node = this.modelService.getNodeById(nodeId);
    if (!node?.data || typeof node.data !== 'object') return;
    const status = this.session.getNeighborhoodStatus(componentId);
    await this.modelService.updateNode(nodeId, {
      data: {
        ...(node.data as EditorNodeData),
        expandLoading: status === 'loading',
        expandError: status === 'error',
        hasMore: true,
      },
    });
  }

  private resolveError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const msg = (error.error as { msg?: string } | null)?.msg;
      if (typeof msg === 'string' && msg.trim()) return msg.trim();
      if (error.status === 404) return 'El componente no existe en el catálogo de dependencias.';
      if (error.status === 400) return 'Identificador de componente inválido.';
      if (error.status === 0) return 'No fue posible conectar con el servicio.';
    }
    return 'Intenta expandir el nodo de nuevo.';
  }
}
