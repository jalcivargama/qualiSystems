import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { ArchitectureGraphInitialResponse } from '../models/architecture-diagram.models';
import { ArchitectureDiagramApiService } from './architecture-diagram-api.service';
import {
  ArchitectureGraphLoader,
  ArchitectureLoadCancelledError,
} from './architecture-graph.loader';

describe('ArchitectureGraphLoader', () => {
  const response: ArchitectureGraphInitialResponse = {
    rootType: 'COMPONENT',
    rootId: 82,
    primaryGroupId: null,
    selectedComponentId: 82,
    groups: [],
    nodes: [],
    edges: [],
    hasMore: false,
    frontierComponentIds: [],
  };

  it('carga grafo inicial por componente', async () => {
    const getComponentGraph = vi.fn(() => of(response));
    TestBed.configureTestingModule({
      providers: [
        ArchitectureGraphLoader,
        {
          provide: ArchitectureDiagramApiService,
          useValue: {
            getComponentGraph,
            getGroupGraph: vi.fn(),
            expandGraph: vi.fn(),
          },
        },
      ],
    });

    const loader = TestBed.inject(ArchitectureGraphLoader);
    const graph = await loader.loadInitial('COMPONENT', 82, () => true);
    expect(getComponentGraph).toHaveBeenCalledWith(82);
    expect(graph.rootId).toBe(82);
  });

  it('cancela la petición previa al cambiar de raíz', async () => {
    const first$ = new Subject<ArchitectureGraphInitialResponse>();
    const secondResponse: ArchitectureGraphInitialResponse = {
      ...response,
      rootId: 99,
      selectedComponentId: 99,
    };
    const getComponentGraph = vi
      .fn()
      .mockImplementationOnce(() => first$.asObservable())
      .mockImplementationOnce(() => of(secondResponse));

    TestBed.configureTestingModule({
      providers: [
        ArchitectureGraphLoader,
        {
          provide: ArchitectureDiagramApiService,
          useValue: {
            getComponentGraph,
            getGroupGraph: vi.fn(),
            expandGraph: vi.fn(),
          },
        },
      ],
    });

    const loader = TestBed.inject(ArchitectureGraphLoader);
    const first = loader.loadInitial('COMPONENT', 82, () => true);
    const second = loader.loadInitial('COMPONENT', 99, () => true);
    first$.next(response);
    first$.complete();

    await expect(first).rejects.toBeInstanceOf(ArchitectureLoadCancelledError);
    await expect(second).resolves.toMatchObject({ rootId: 99 });
    expect(getComponentGraph).toHaveBeenCalledTimes(2);
  });
});
