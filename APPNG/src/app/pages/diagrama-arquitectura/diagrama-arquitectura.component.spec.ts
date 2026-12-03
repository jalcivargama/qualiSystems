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
import type { ArchitectureGraphResponse } from '../explorador-dependencias/models/architecture-graph-response.model';
import type { DependencyExplorerOption } from '../explorador-dependencias/models/dependency-explorer-option.model';
import { ComponentType } from '../../modules/catalogo-principal/components/componentes/models/component.model';
import { DiagramaArquitecturaComponent } from './diagrama-arquitectura.component';

describe('DiagramaArquitecturaComponent', () => {
  const option = (
    id: number,
    componentType: ComponentType,
    name = `Componente ${id}`,
  ): DependencyExplorerOption => ({
    componentId: id,
    componentType,
    componentTypeLabel: componentType,
    name,
    acronym: `C${id}`,
    isActive: 'Y',
  });

  const graphResponse: ArchitectureGraphResponse = {
    rootComponentId: 1,
    components: [
      {
        componentId: 1,
        componentType: 'SYSTEM',
        componentTypeLabel: 'Sistema',
        name: 'Componente 1',
        acronym: 'C1',
        isActive: 'Y',
        resourceType: 'I',
      },
      {
        componentId: 2,
        componentType: 'DATABASE',
        componentTypeLabel: 'Base de datos',
        name: 'Componente 2',
        acronym: 'C2',
        isActive: 'Y',
        resourceType: 'I',
      },
      {
        componentId: 3,
        componentType: 'API',
        componentTypeLabel: 'API',
        name: 'Componente 3',
        acronym: 'C3',
        isActive: 'Y',
        resourceType: 'I',
      },
      {
        componentId: 4,
        componentType: 'INFRASTRUCTURE',
        componentTypeLabel: 'Infraestructura',
        name: 'Componente 4',
        acronym: 'C4',
        isActive: 'Y',
        resourceType: 'I',
      },
      {
        componentId: 5,
        componentType: 'EXTERNAL_SERVICE',
        componentTypeLabel: 'Servicio externo',
        name: 'Componente 5',
        acronym: 'C5',
        isActive: 'Y',
        resourceType: 'E',
      },
    ],
    dependencies: [
      {
        dependencyId: 1,
        originComponentId: 1,
        targetComponentId: 2,
        flowTipe: 'O',
        dependencyType: { dependencyTypeId: 1, typeCode: 'REST_API', typeName: 'API REST' },
      },
      {
        dependencyId: 2,
        originComponentId: 1,
        targetComponentId: 3,
        flowTipe: 'O',
        dependencyType: { dependencyTypeId: 1, typeCode: 'REST_API', typeName: 'API REST' },
      },
      {
        dependencyId: 3,
        originComponentId: 1,
        targetComponentId: 4,
        flowTipe: 'O',
        dependencyType: { dependencyTypeId: 1, typeCode: 'REST_API', typeName: 'API REST' },
      },
      {
        dependencyId: 4,
        originComponentId: 1,
        targetComponentId: 5,
        flowTipe: 'O',
        dependencyType: { dependencyTypeId: 1, typeCode: 'REST_API', typeName: 'API REST' },
      },
      {
        dependencyId: 5,
        originComponentId: 2,
        targetComponentId: 3,
        flowTipe: 'O',
        dependencyType: { dependencyTypeId: 1, typeCode: 'REST_API', typeName: 'API REST' },
      },
      {
        dependencyId: 6,
        originComponentId: 3,
        targetComponentId: 1,
        flowTipe: 'O',
        dependencyType: { dependencyTypeId: 1, typeCode: 'REST_API', typeName: 'API REST' },
      },
    ],
  };

  const getComponent = vi.fn();
  const getComponentGraph = vi.fn(() => of(graphResponse));

  beforeEach(() => {
    getComponent.mockClear();
    getComponentGraph.mockClear();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    TestBed.configureTestingModule({
      imports: [DiagramaArquitecturaComponent, ShellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: {} },
        {
          provide: DependencyExplorerApiService,
          useValue: {
            getComponents: () =>
              of([
                option(1, 'SYSTEM'),
                option(2, 'DATABASE'),
                option(3, 'API'),
                option(4, 'INFRASTRUCTURE'),
                option(5, 'EXTERNAL_SERVICE'),
              ]),
            getComponent,
            getComponentGraph,
          },
        },
      ],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('registers the architecture diagram route in the Inicio menu', () => {
    const shell = TestBed.createComponent(ShellComponent).componentInstance;
    expect(shell.navigationGroups.find((group) => group.label === 'Inicio')?.items).toContainEqual({
      label: 'Diagrama de Arquitectura',
      route: '/diagrama-arquitectura',
      icon: 'architecture-diagram',
    });
    const shellRoute = routes.find((route) => route.component === ShellComponent);
    expect(
      shellRoute?.children?.find((route) => route.path === 'diagrama-arquitectura')?.component,
    ).toBe(DiagramaArquitecturaComponent);
  });

  it('loads architecture from consolidated /graph without BFS or explorer host', async () => {
    const fixture = TestBed.createComponent(DiagramaArquitecturaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(ExploradorDependenciasComponent))).toBeNull();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('h1')?.textContent).toBe('Diagrama de Arquitectura');
    expect(host.querySelector('.diagram-print-button')).toBeNull();

    const diagram = fixture.componentInstance;
    await diagram.onComponentSelected('1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getComponent).not.toHaveBeenCalled();
    expect(getComponentGraph).toHaveBeenCalledTimes(1);
    expect(getComponentGraph).toHaveBeenCalledWith(1);
    expect(diagram.nodeCount()).toBe(5);
    expect(diagram.edgeCount()).toBe(6);
    expect(diagram.viewState()).toBe('layout');
    expect(host.querySelector('ng-diagram')).not.toBeNull();
    expect(host.querySelector('app-diagram-viewport-toolbar')).not.toBeNull();
    expect(host.textContent).toContain('Construyendo diagrama');
  });
});
