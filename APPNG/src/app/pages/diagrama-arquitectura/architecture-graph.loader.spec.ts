import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DependencyExplorerApiService } from '../explorador-dependencias/dependency-explorer-api.service';
import type { ArchitectureGraphResponse } from '../explorador-dependencias/models/architecture-graph-response.model';
import {
  ArchitectureGraphLoader,
  ArchitectureLoadCancelledError,
} from './architecture-graph.loader';

describe('ArchitectureGraphLoader', () => {
  const response: ArchitectureGraphResponse = {
    rootComponentId: 82,
    components: [
      {
        componentId: 82,
        componentType: 'SYSTEM',
        componentTypeLabel: 'Sistema',
        name: 'Qcolision',
        acronym: 'Qcolision',
        isActive: 'Y',
        resourceType: 'I',
      },
    ],
    dependencies: [],
  };

  it('requests consolidated /graph once and maps the payload', async () => {
    const getComponentGraph = vi.fn(() => of(response));
    TestBed.configureTestingModule({
      providers: [
        ArchitectureGraphLoader,
        { provide: DependencyExplorerApiService, useValue: { getComponentGraph } },
      ],
    });

    const loader = TestBed.inject(ArchitectureGraphLoader);
    const graph = await loader.loadGraph(82, () => true);

    expect(getComponentGraph).toHaveBeenCalledTimes(1);
    expect(getComponentGraph).toHaveBeenCalledWith(82);
    expect(graph.nodes).toHaveLength(1);
    expect(graph.nodes[0].isRoot).toBe(true);
    expect(graph.edges).toHaveLength(0);
  });

  it('cancels an in-flight request when a newer selection starts', async () => {
    const first$ = new Subject<ArchitectureGraphResponse>();
    const secondResponse: ArchitectureGraphResponse = {
      ...response,
      rootComponentId: 121,
      components: [
        {
          componentId: 121,
          componentType: 'DATABASE',
          componentTypeLabel: 'Base de datos',
          name: 'Base Mongo',
          acronym: 'BMG',
          isActive: 'Y',
          resourceType: 'E',
        },
      ],
    };
    const getComponentGraph = vi
      .fn()
      .mockReturnValueOnce(first$.asObservable())
      .mockReturnValueOnce(of(secondResponse));

    TestBed.configureTestingModule({
      providers: [
        ArchitectureGraphLoader,
        { provide: DependencyExplorerApiService, useValue: { getComponentGraph } },
      ],
    });

    const loader = TestBed.inject(ArchitectureGraphLoader);
    let generation = 1;
    const first = loader.loadGraph(82, () => generation === 1);
    generation = 2;
    const second = await loader.loadGraph(121, () => generation === 2);
    first$.next(response);
    first$.complete();

    await expect(first).rejects.toBeInstanceOf(ArchitectureLoadCancelledError);
    expect(second.nodes.map((node) => node.componentId)).toEqual(['121']);
    expect(getComponentGraph).toHaveBeenCalledTimes(2);
  });
});
