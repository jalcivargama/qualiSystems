import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { DiagramGraphInput } from '../../shared/diagram/models/diagram.models';
import { DependencyExplorerApiService } from '../explorador-dependencias/dependency-explorer-api.service';
import type { DependencyExplorerResponse } from '../explorador-dependencias/models/dependency-explorer-option.model';
import { buildArchitectureGraph } from './architecture-graph.builder';

export class ArchitectureLoadCancelledError extends Error {
  constructor() {
    super('Carga de arquitectura cancelada');
    this.name = 'ArchitectureLoadCancelledError';
  }
}

/**
 * Carga recursiva de dependencias salientes para Arquitectura.
 * Conserva visitados para no reconsultar, caché de respuestas y cancelación por generación.
 */
@Injectable()
export class ArchitectureGraphLoader {
  private readonly api = inject(DependencyExplorerApiService);
  private readonly responseCache = new Map<string, DependencyExplorerResponse>();

  clearCache(): void {
    this.responseCache.clear();
  }

  async loadGraph(
    rootComponentId: number,
    isCurrent: () => boolean,
  ): Promise<DiagramGraphInput> {
    const rootId = String(rootComponentId);
    const responses = new Map<string, DependencyExplorerResponse>();
    const visited = new Set<string>([rootId]);
    const queue: number[] = [rootComponentId];

    while (queue.length > 0) {
      this.assertCurrent(isCurrent);
      const componentId = queue.shift()!;
      const response = await this.fetchComponent(componentId);
      this.assertCurrent(isCurrent);

      const responseId = String(response.component.componentId);
      responses.set(responseId, response);

      for (const dependency of response.outgoingDependencies) {
        const targetId = String(dependency.targetComponent.componentId);
        if (visited.has(targetId)) {
          continue;
        }
        visited.add(targetId);
        queue.push(dependency.targetComponent.componentId);
      }
    }

    this.assertCurrent(isCurrent);
    return buildArchitectureGraph(rootId, responses);
  }

  private async fetchComponent(componentId: number): Promise<DependencyExplorerResponse> {
    const key = String(componentId);
    const cached = this.responseCache.get(key);
    if (cached) {
      return cached;
    }
    const response = await firstValueFrom(this.api.getComponent(componentId));
    this.responseCache.set(String(response.component.componentId), response);
    return response;
  }

  private assertCurrent(isCurrent: () => boolean): void {
    if (!isCurrent()) {
      throw new ArchitectureLoadCancelledError();
    }
  }
}
