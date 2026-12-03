import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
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
import { ArquitecturaComponent } from './arquitectura.component';

describe('ArquitecturaComponent', () => {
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
  const emit = <T>(value: T) =>
    new Observable<T>((subscriber) => {
      queueMicrotask(() => {
        subscriber.next(value);
        subscriber.complete();
      });
    });
  const getComponent = vi.fn((id: number) => emit(
    id === 1
      ? response
      : id === 2
        ? { component: targets[0], outgoingDependencies: [dependency(5, targets[1])] }
        : id === 3
          ? { component: targets[1], outgoingDependencies: [dependency(6, root)] }
          : { component: targets[id - 2], outgoingDependencies: [] },
  ));

  beforeEach(() => {
    getComponent.mockClear();
    vi.stubGlobal('ResizeObserver', class {
      observe(): void {}
      disconnect(): void {}
    });
    TestBed.configureTestingModule({
      imports: [ArquitecturaComponent, ShellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: {} },
        { provide: DependencyExplorerApiService, useValue: {
          getComponents: () => of([root, ...targets]),
          getComponent,
        } },
      ],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('registers the architecture route in the Inicio menu', () => {
    const shell = TestBed.createComponent(ShellComponent).componentInstance;
    expect(shell.navigationGroups.find((group) => group.label === 'Inicio')?.items)
      .toContainEqual({ label: 'Arquitectura', route: '/component-diagram', icon: 'architecture' });
    const shellRoute = routes.find((route) => route.component === ShellComponent);
    expect(shellRoute?.children?.find((route) => route.path === 'component-diagram')?.component)
      .toBe(ArquitecturaComponent);
  });

  it('recursively renders unique components while retaining converging and cyclic dependencies', async () => {
    const fixture = TestBed.createComponent(ArquitecturaComponent);
    fixture.detectChanges();
    const explorer = fixture.debugElement.query(By.directive(ExploradorDependenciasComponent))
      .componentInstance as ExploradorDependenciasComponent;
    explorer.onComponentSelected('1');
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('h1')?.textContent).toBe('Arquitectura');
    expect(host.querySelector('.diagram-type-icon')?.getAttribute('src')).toBe('assets/system.png');
    expect(host.querySelector('.resource-icon')).toBeNull();
    expect(host.querySelector('.diagram-acronym')?.textContent).toBe('C1');
    expect(host.querySelector('.component-type')).toBeNull();
    expect(host.querySelector('.component-title')).toBeNull();
    expect(host.querySelector('.component-summary')).toBeNull();
    const rootTooltip = host.querySelector<HTMLElement>('.diagram-tooltip')!;
    expect(host.querySelector('.diagram-loading-overlay')).not.toBeNull();
    expect(host.querySelector<HTMLButtonElement>('.diagram-print-button')?.disabled).toBe(true);
    expect(rootTooltip.textContent).toContain('Componente 1');
    expect(rootTooltip.textContent).toContain('SYSTEM');
    expect(rootTooltip.textContent).toContain('Activo');
    expect(rootTooltip.textContent).toContain('Recurso interno');
    expect(host.querySelector('.diagram-graph-card')?.getAttribute('aria-describedby'))
      .toBe(rootTooltip.id);
    expect(host.querySelector('.details-toggle')).toBeNull();
    expect(host.querySelector('.component-details')).toBeNull();
    expect(host.querySelector('.expand-prompt')).toBeNull();

    const cards = host.querySelectorAll<HTMLElement>('.component-card');
    expect(cards).toHaveLength(5);
    expect(Array.from(cards, (card) => card.querySelector('img.diagram-type-icon')?.getAttribute('src') ?? null))
      .toEqual(['assets/system.png', 'assets/database.png', 'assets/api.png', 'assets/server.png', null]);
    expect(cards[4].querySelector('.diagram-icon-placeholder')).not.toBeNull();
    expect(cards[1].querySelector('.diagram-acronym')?.textContent).toBe('C2');
    expect(cards[1].querySelector('.diagram-tooltip')?.textContent).toContain('Proveedor');
    expect(host.querySelector('.dependency-graph-connections')).not.toBeNull();
    expect(host.querySelectorAll('.diagram-graph-edge')).toHaveLength(6);
    expect(Array.from(host.querySelectorAll<HTMLElement>('[data-diagram-component-id]'),
      (card) => card.dataset['diagramComponentId']))
      .toEqual(['1', '2', '3', '4', '5']);

    expect(getComponent.mock.calls.map(([id]) => id)).toEqual([1, 2, 3, 4, 5]);
    expect(cards[4].querySelector('.diagram-tooltip')?.textContent)
      .toContain('No tiene dependencias salientes');

    fixture.detectChanges();
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    fixture.detectChanges();
    expect(host.querySelector('.diagram-loading-overlay')).toBeNull();
    expect(host.querySelector<HTMLButtonElement>('.diagram-print-button')?.disabled).toBe(false);
    expect(host.querySelectorAll('.dependency-graph-connections > path')).toHaveLength(6);
    expect(host.querySelectorAll('.dependency-graph-connections > text')).toHaveLength(12);
    expect(cards[3].querySelector('.diagram-type-icon')?.getAttribute('src')).toBe('assets/server.png');

    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    host.querySelector<HTMLButtonElement>('.diagram-print-button')!.click();
    expect(print).toHaveBeenCalledOnce();
    expect(document.body.classList.contains('printing-component-diagram')).toBe(false);
    print.mockRestore();

    fixture.destroy();
  });
});
