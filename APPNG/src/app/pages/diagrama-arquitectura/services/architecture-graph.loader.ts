import { Injectable, inject } from '@angular/core';
import { Subscription } from 'rxjs';
import type {
  ArchitectureExpandScope,
  ArchitectureGraphExpandRequest,
  ArchitectureGraphExpandResponse,
  ArchitectureGraphInitialResponse,
  ArchitectureRootType,
} from '../models/architecture-diagram.models';
import { ArchitectureDiagramApiService } from './architecture-diagram-api.service';

export class ArchitectureLoadCancelledError extends Error {
  constructor() {
    super('Carga de arquitectura cancelada');
    this.name = 'ArchitectureLoadCancelledError';
  }
}

/**
 * Cargas HTTP cancelables del Diagrama de Arquitectura.
 * Separa carga inicial y expansión; invalida respuestas obsoletas.
 */
@Injectable()
export class ArchitectureGraphLoader {
  private readonly api = inject(ArchitectureDiagramApiService);
  private inflight: Subscription | null = null;
  private rejectInflight: ((error: ArchitectureLoadCancelledError) => void) | null = null;

  cancel(): void {
    const reject = this.rejectInflight;
    this.inflight?.unsubscribe();
    this.inflight = null;
    this.rejectInflight = null;
    reject?.(new ArchitectureLoadCancelledError());
  }

  loadInitial(
    rootType: ArchitectureRootType,
    rootId: number,
    isCurrent: () => boolean,
  ): Promise<ArchitectureGraphInitialResponse> {
    this.cancel();
    this.assertCurrent(isCurrent);

    const request$ =
      rootType === 'GROUP'
        ? this.api.getGroupGraph(rootId)
        : this.api.getComponentGraph(rootId);

    return this.toCancellable(request$, isCurrent);
  }

  expand(
    body: ArchitectureGraphExpandRequest,
    isCurrent: () => boolean,
  ): Promise<ArchitectureGraphExpandResponse> {
    this.assertCurrent(isCurrent);
    // La expansión no cancela la consulta raíz, pero sí evita solapar expands
    // cancelando un expand previo si existiera.
    this.cancel();
    return this.toCancellable(this.api.expandGraph(body), isCurrent);
  }

  private toCancellable<T>(source$: import('rxjs').Observable<T>, isCurrent: () => boolean): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.rejectInflight = reject;
      this.inflight = source$.subscribe({
        next: (response) => {
          this.inflight = null;
          this.rejectInflight = null;
          if (!isCurrent()) {
            reject(new ArchitectureLoadCancelledError());
            return;
          }
          resolve(response);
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

export type { ArchitectureExpandScope };
