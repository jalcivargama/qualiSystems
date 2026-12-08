import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of, Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../core/toast.service';
import { ComponentGroupsService } from '../../modules/catalogo-principal/components/component-groups/component-groups.service';
import { DependencyExplorerApiService } from '../explorador-dependencias/dependency-explorer-api.service';
import { DiagramaArquitecturaComponent } from './diagrama-arquitectura.component';
import type { ArchitectureGraphInitialResponse } from './models/architecture-diagram.models';
import { ArchitectureDiagramApiService } from './services/architecture-diagram-api.service';

describe('DiagramaArquitecturaComponent', () => {
  const graphResponse: ArchitectureGraphInitialResponse = {
    rootType: 'COMPONENT',
    rootId: 1,
    primaryGroupId: null,
    selectedComponentId: 1,
    groups: [],
    nodes: [
      {
        componentId: 1,
        componentType: 'API',
        componentTypeLabel: 'API',
        name: 'API Raíz',
        acronym: 'ROOT',
        isActive: 'Y',
        resourceType: null,
        groupId: null,
        hasMore: false,
      },
    ],
    edges: [],
    hasMore: false,
    frontierComponentIds: [],
  };

  const getGroupGraph = vi.fn(() => of(graphResponse));
  const getComponentGraph = vi.fn(() => of(graphResponse));
  const expandGraph = vi.fn(() =>
    of({
      rootType: 'COMPONENT' as const,
      rootId: 1,
      primaryGroupId: null,
      addedGroups: [],
      addedNodes: [],
      addedEdges: [],
      updatedGroups: [],
      updatedNodes: [],
      hasMore: false,
      frontierComponentIds: [],
    }),
  );

  beforeEach(async () => {
    getGroupGraph.mockReset();
    getComponentGraph.mockReset();
    expandGraph.mockReset();
    getGroupGraph.mockImplementation(() => of(graphResponse));
    getComponentGraph.mockImplementation(() => of(graphResponse));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );

    await TestBed.configureTestingModule({
      imports: [DiagramaArquitecturaComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of({
              get: () => null,
            }),
          },
        },
        {
          provide: ToastService,
          useValue: {
            error: vi.fn(),
            success: vi.fn(),
            info: vi.fn(),
          },
        },
        {
          provide: DependencyExplorerApiService,
          useValue: {
            getComponents: () =>
              of([
                {
                  componentId: 1,
                  componentType: 'API',
                  componentTypeLabel: 'API',
                  name: 'API Raíz',
                  acronym: 'ROOT',
                  isActive: 'Y',
                },
              ]),
          },
        },
        {
          provide: ComponentGroupsService,
          useValue: {
            getGroups: () => of([{ id: 7, name: 'Grupo Demo' }]),
          },
        },
        {
          provide: ArchitectureDiagramApiService,
          useValue: {
            getGroupGraph,
            getComponentGraph,
            expandGraph,
          },
        },
      ],
    }).compileComponents();
  });

  function createFixture(): ComponentFixture<DiagramaArquitecturaComponent> {
    const fixture = TestBed.createComponent(DiagramaArquitecturaComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('carga catálogo con grupos priorizados sobre componentes', async () => {
    const fixture = createFixture();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    expect(component.groups().length).toBe(1);
    expect(component.components().length).toBe(1);
    expect(component.selectorOptions()[0]?.priority).toBe(0);
    expect(component.selectorOptions()[0]?.icon).toBe('component-groups');
  });

  it('consulta grafo por componente con architecture API', async () => {
    const fixture = createFixture();
    await fixture.whenStable();
    await fixture.componentInstance.onRootSelected('c:1');
    expect(getComponentGraph).toHaveBeenCalledWith(1);
    expect(getGroupGraph).not.toHaveBeenCalled();
  });

  it('consulta grafo por grupo con architecture API', async () => {
    const fixture = createFixture();
    await fixture.whenStable();
    await fixture.componentInstance.onRootSelected('g:7');
    expect(getGroupGraph).toHaveBeenCalledWith(7);
  });

  it('descarta respuestas obsoletas al cambiar de selección', async () => {
    const first$ = new Subject<ArchitectureGraphInitialResponse>();
    getComponentGraph
      .mockImplementationOnce(() => first$.asObservable())
      .mockImplementationOnce(() => of(graphResponse));

    const fixture = createFixture();
    await fixture.whenStable();
    const component = fixture.componentInstance;

    const first = component.onRootSelected('c:1');
    await component.onRootSelected('c:1');
    first$.next(graphResponse);
    first$.complete();
    await first;

    expect(getComponentGraph).toHaveBeenCalledTimes(2);
    expect(component.viewState()).not.toBe('error');
  });
});
