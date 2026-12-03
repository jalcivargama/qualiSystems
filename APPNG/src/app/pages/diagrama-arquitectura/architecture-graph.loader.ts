import { Injectable, inject } from '@angular/core';
import { Subscription } from 'rxjs';
import type { DiagramGraphInput } from '../../shared/diagram/models/diagram.models';
import { DependencyExplorerApiService } from '../explorador-dependencias/dependency-explorer-api.service';
import { mapArchitectureGraphResponse } from './architecture-graph.builder';

export class ArchitectureLoadCancelledError extends Error {
  constructor() {
    super('Carga de arquitectura cancelada');
    this.name = 'ArchitectureLoadCancelledError';
  }
}

/**
 * Carga el grafo consolidado de Diagrama de Arquitectura (una petición `/graph` por selección).
 * Cancela la petición en curso al cambiar de componente y descarta respuestas obsoletas.
 */
@Injectable()
export class ArchitectureGraphLoader {
  private readonly api = inject(DependencyExplorerApiService);
  private inflight: Subscription | null = null;
  private rejectInflight: ((error: ArchitectureLoadCancelledError) => void) | null = null;

  /** Cancela la petición HTTP en curso (p. ej. al cambiar o limpiar selección). */
  cancel(): void {
    const reject = this.rejectInflight;
    this.inflight?.unsubscribe();
    this.inflight = null;
    this.rejectInflight = null;
    reject?.(new ArchitectureLoadCancelledError());
  }

  async loadGraph(
    rootComponentId: number,
    isCurrent: () => boolean,
  ): Promise<DiagramGraphInput> {
    this.cancel();
    this.assertCurrent(isCurrent);

    return new Promise<DiagramGraphInput>((resolve, reject) => {
      this.rejectInflight = reject;
      this.inflight = this.api.getComponentGraph(rootComponentId).subscribe({
        next: (response) => {
          this.inflight = null;
          this.rejectInflight = null;
          if (!isCurrent()) {
            reject(new ArchitectureLoadCancelledError());
            return;
          }
          try {
            resolve(mapArchitectureGraphResponse(response));
          } catch (error) {
            reject(error);
          }
        },
        error: (error: unknown) => {
          this.inflight = null;
          this.rejectInflight = null;
          if (!isCurrent()) {
            reject(new ArchitectureLoadCancelledError());
            return;
          }
          reject(error);
        },
      });
    });
  }

  private assertCurrent(isCurrent: () => boolean): void {
    if (!isCurrent()) {
      throw new ArchitectureLoadCancelledError();
    }
  }
}
