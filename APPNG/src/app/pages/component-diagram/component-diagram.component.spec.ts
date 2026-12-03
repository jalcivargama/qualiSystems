import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { ShellComponent } from '../../layout/shell.component';
import { AuthService } from '../login/auth.service';
import { DependencyExplorerApiService } from '../explorador-dependencias/dependency-explorer-api.service';
import { ExploradorDependenciasComponent } from '../explorador-dependencias/explorador-dependencias.component';
import {
  DependencyExplorerComponent,
  DependencyExplorerResponse,
} from '../explorador-dependencias/models/dependency-explorer-option.model';
import { ComponentType } from '../../modules/catalogo-principal/components/componentes/models/component.model';
import { ComponentDiagramComponent } from './component-diagram.component';

describe('ComponentDiagramComponent', () => {
  const component = (id: number, componentType: ComponentType): DependencyExplorerComponent => ({
    componentId: id,
    componentType,
    componentTypeLabel: componentType,
    resourceType: id === 1 ? 'I' : 'E',
    name: `Componente ${id}`,
    acronym: `C${id}`,
    isActive: 'Y',
    description: 'Descripción',
    subtype: null,
    responsibilities: [],
    technologies: [],
    deployments: [],
  });
  const root = component(1, 'SYSTEM');
  const targets = [
    component(2, 'DATABASE'),
    component(3, 'API'),
    component(4, 'INFRASTRUCTURE'),
    component(5, 'EXTERNAL_SERVICE'),
  ];
  const response: DependencyExplorerResponse = {
    component: root,
    outgoingDependencies: targets.map((target, index) => ({
      dependencyId: index + 1,
      flowTipe: 'O',
      dependencyType: { dependencyTypeId: 1, typeCode: 'REST_API', typeName: 'API REST' },
      dependencyScope: 'INTERNAL',
      criticality: null,
      description: null,
      createdAt: null,
      targetComponent: target,
    })),
  };
  const dependency = (dependencyId: number, targetComponent: DependencyExplorerComponent) => ({
    dependencyId,
    flowTipe: 'O' as const,
    dependencyType: { dependencyTypeId: 1, typeCode: 'REST_API', typeName: 'API REST' },
    dependencyScope: 'INTERNAL' as const,
    criticality: null,
    description: null,
    createdAt: null,
    targetComponent,
  });
  const getComponent = vi.fn((id: number) =>
    of(
      id === 1
        ? response
        : id === 2
          ? { component: targets[0], outgoingDependencies: [dependency(5, targets[1])] }
          : id === 3
            ? { component: targets[1], outgoingDependencies: [dependency(6, root)] }
            : { component: targets[id - 2], outgoingDependencies: [] },
    ),
  );

  beforeEach(() => {
    getComponent.mockClear();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    TestBed.configureTestingModule({
      imports: [ComponentDiagramComponent, ShellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: {} },
        {
          provide: DependencyExplorerApiService,
          useValue: {
            getComponents: () => of([root, ...targets]),
            getComponent,
          },
        },
      ],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('registers the architecture route in the Inicio menu', () => {
    const shell = TestBed.createComponent(ShellComponent).componentInstance;
    expect(shell.navigationGroups.find((group) => group.label === 'Inicio')?.items).toContainEqual({
      label: 'Arquitectura',
      route: '/component-diagram',
      icon: 'architecture',
    });
    const shellRoute = routes.find((route) => route.component === ShellComponent);
    expect(
      shellRoute?.children?.find((route) => route.path === 'component-diagram')?.component,
    ).toBe(ComponentDiagramComponent);
  });

  it('loads a unique architecture graph without using the explorer host or print controls', async () => {
    const fixture = TestBed.createComponent(ComponentDiagramComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(ExploradorDependenciasComponent))).toBeNull();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('h1')?.textContent).toBe('Arquitectura');
    expect(host.querySelector('.diagram-print-button')).toBeNull();

    const diagram = fixture.componentInstance;
    await diagram.onComponentSelected('1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getComponent.mock.calls.map(([id]) => id)).toEqual([1, 2, 3, 4, 5]);
    expect(diagram.nodeCount()).toBe(5);
    expect(diagram.edgeCount()).toBe(6);
    expect(diagram.viewState()).toBe('layout');
    expect(host.querySelector('ng-diagram')).not.toBeNull();
    expect(host.querySelector('app-diagram-viewport-toolbar')).not.toBeNull();
    expect(host.textContent).toContain('Construyendo diagrama');
  });
});
