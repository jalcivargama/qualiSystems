import { computed, Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

/**
 * Sesión visual del Editor de Dependencias.
 * Solo memoria de trabajo: nodos por componentId y aristas por dependencyId (preparado).
 * No persiste posiciones ni llama a la API.
 */
@Injectable()
export class EditorCanvasSession {
  private readonly nodesByComponentId = signal(new Map<number, string>());
  /** Preparado para la carga incremental de dependencias (fase siguiente). */
  private readonly edgesByDependencyId = signal(new Map<number | string, string>());

  /** El host del lienzo se suscribe y ejecuta deleteNodes + unregister. */
  readonly removeRequests$ = new Subject<number>();

  readonly nodeCount = computed(() => this.nodesByComponentId().size);
  readonly edgeCount = computed(() => this.edgesByDependencyId().size);
  readonly hasNodes = computed(() => this.nodeCount() > 0);

  hasComponent(componentId: number): boolean {
    return this.nodesByComponentId().has(componentId);
  }

  getNodeId(componentId: number): string | undefined {
    return this.nodesByComponentId().get(componentId);
  }

  /** Ids de nodo actuales (para limpiar el modelo de ng-diagram). */
  nodeIds(): string[] {
    return [...this.nodesByComponentId().values()];
  }

  registerNode(componentId: number, nodeId: string): void {
    this.nodesByComponentId.update((current) => {
      const next = new Map(current);
      next.set(componentId, nodeId);
      return next;
    });
  }

  unregisterNode(componentId: number): void {
    this.nodesByComponentId.update((current) => {
      if (!current.has(componentId)) return current;
      const next = new Map(current);
      next.delete(componentId);
      return next;
    });
    // En la fase de aristas: retirar también edges incidentes del mapa.
  }

  /** Reserva para merge incremental de aristas persistidas (no usado aún). */
  registerEdge(dependencyKey: number | string, edgeId: string): void {
    this.edgesByDependencyId.update((current) => {
      const next = new Map(current);
      next.set(dependencyKey, edgeId);
      return next;
    });
  }

  hasEdge(dependencyKey: number | string): boolean {
    return this.edgesByDependencyId().has(dependencyKey);
  }

  requestRemove(componentId: number): void {
    this.removeRequests$.next(componentId);
  }

  clear(): void {
    this.nodesByComponentId.set(new Map());
    this.edgesByDependencyId.set(new Map());
  }
}
