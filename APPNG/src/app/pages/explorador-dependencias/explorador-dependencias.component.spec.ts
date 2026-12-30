import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ToastService } from '../../core/toast.service';
import { DependencyExplorerApiService } from './dependency-explorer-api.service';
import { ExploradorDependenciasComponent } from './explorador-dependencias.component';
import {
  DependencyExplorerComponent,
  DependencyExplorerResponse,
} from './models/dependency-explorer-option.model';

describe('ExploradorDependenciasComponent', () => {
  let resizeCallback: ResizeObserverCallback;
  const search = vi.fn();
  const component = (id: number, resourceType: 'I' | 'E' | null): DependencyExplorerComponent => ({
    componentId: id,
    componentType: 'API',
    componentTypeLabel: 'API',
    resourceType,
    name: `Componente ${id}`,
    acronym: null,
    isActive: 'Y',
    description: null,
    subtype: null,
    responsibilities: [],
    technologies: [],
    deployments: [],
  });
  const root = component(1, 'I');
  const response: DependencyExplorerResponse = {
    component: root,
    outgoingDependencies: (['I', 'O', 'B', null] as const).map((flowTipe, index) => ({
      dependencyId: index + 1,
      flowTipe,
      dependencyType: { dependencyTypeId: 1, typeCode: 'API', typeName: 'API' },
      dependencyScope: 'INTERNAL',
      criticality: null,
      description: null,
      createdAt: null,
      targetComponent: component(index + 2, index === 0 ? 'E' : null),
    })),
  };

  beforeEach(() => {
    search.mockReset();
    search.mockReturnValue(of([]));
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { resizeCallback = callback; }
      observe(): void {}
      disconnect(): void {}
    });
    TestBed.configureTestingModule({
      imports: [ExploradorDependenciasComponent],
      providers: [
        provideRouter([]),
        { provide: DependencyExplorerApiService, useValue: {
          getComponents: () => of([root]),
          getComponent: () => of(response),
          getComponentsByName: search,
        } },
      ],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('searches after three characters with the selected type and selects a result', async () => {
    vi.useFakeTimers();
    try {
      search.mockReturnValue(of([root]));
      const fixture = TestBed.createComponent(ExploradorDependenciasComponent);
      fixture.detectChanges();
      const host: HTMLElement = fixture.nativeElement;
      const type = host.querySelector<HTMLSelectElement>('#component-type')!;
      expect(Array.from(type.options, (option) => option.value)).toEqual([
        'API', 'SYSTEM', 'DATABASE', 'INFRASTRUCTURE',
      ]);
      type.value = 'SYSTEM';
      type.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      const input = host.querySelector<HTMLInputElement>('#component-search')!;
      expect(input.maxLength).toBe(200);
      input.value = 'cl';
      input.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(300);
      expect(search).not.toHaveBeenCalled();
      input.value = 'clientes';
      input.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(300);
      fixture.detectChanges();
      expect(search).toHaveBeenCalledWith('SYSTEM', 'clientes');
      expect(fixture.componentInstance.suggestions).toEqual([root]);
      const option = document.querySelector<HTMLElement>('[role="option"]');
      expect(option?.textContent).toContain(root.name);
      option!.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.root?.component['component_id']).toBe(1);
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('loads a component supplied through the query string without loading the complete list', () => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { queryParamMap: of(convertToParamMap({ componentId: '1' })) },
    });
    const fixture = TestBed.createComponent(ExploradorDependenciasComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.root?.component['component_id']).toBe(1);
    expect(fixture.componentInstance.searchValue).toEqual(root);
    expect(search).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('discards pending searches when the text or type changes', () => {
    const pending = new Subject<typeof root[]>();
    search.mockReturnValue(pending);
    const fixture = TestBed.createComponent(ExploradorDependenciasComponent);
    fixture.detectChanges();
    const instance = fixture.componentInstance;
    instance.onSearchValueChange('clientes');
    instance.searchComponents({ originalEvent: new Event('input'), query: 'clientes' });
    expect(search).toHaveBeenCalledTimes(1);
    instance.onSearchValueChange('cl');
    pending.next([root]);
    expect(instance.suggestions).toEqual([]);
    instance.searchComponents({ originalEvent: new Event('input'), query: 'clientes' });
    expect(search).toHaveBeenCalledTimes(1);
    instance.onSearchValueChange('clientes');
    instance.searchComponents({ originalEvent: new Event('input'), query: 'clientes' });
    instance.onTypeChange('DATABASE');
    pending.next([root]);
    expect(instance.suggestions).toEqual([]);
    instance.onSearchValueChange('x'.repeat(201));
    instance.searchComponents({ originalEvent: new Event('input'), query: 'x'.repeat(201) });
    expect(search).toHaveBeenCalledTimes(2);
    fixture.destroy();
  });

  it('reports search errors', () => {
    search.mockReturnValue(throwError(() => new Error('Error de prueba')));
    const toast = TestBed.inject(ToastService);
    const error = vi.spyOn(toast, 'error');
    const fixture = TestBed.createComponent(ExploradorDependenciasComponent);
    fixture.detectChanges();
    fixture.componentInstance.onSearchValueChange('abc');
    fixture.componentInstance.searchComponents({ originalEvent: new Event('input'), query: 'abc' });
    expect(error).toHaveBeenCalledWith('No se pudieron buscar los componentes', 'Error de prueba');
    fixture.destroy();
  });

  it('shows a severity icon beside dependency and system criticality labels', () => {
    const system: DependencyExplorerComponent = {
      ...root,
      componentType: 'SYSTEM',
      subtype: {
        type: 'SYSTEM', businessObjective: null, ownerArea: null, criticality: 'CRITICAL',
        systemStatus: 'ACTIVE', goLiveDate: null, endOfLifeDate: null,
      },
    };
    const criticalities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', null] as const;
    const testResponse: DependencyExplorerResponse = {
      component: system,
      outgoingDependencies: criticalities.map((criticality, index) => ({
        ...response.outgoingDependencies[0],
        dependencyId: index + 1,
        targetComponent: component(index + 2, null),
        criticality,
      })),
    };
    TestBed.overrideProvider(DependencyExplorerApiService, { useValue: {
      getComponent: () => of(testResponse),
      getComponentsByName: search,
    } });
    const fixture = TestBed.createComponent(ExploradorDependenciasComponent);
    fixture.detectChanges();
    fixture.componentInstance.onComponentSelected('1');
    fixture.componentInstance.toggle(fixture.componentInstance.root!);
    fixture.componentInstance.toggleDetails(fixture.componentInstance.root!);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const labels = host.querySelectorAll<HTMLElement>('.edge-label .criticality-value');
    expect(Array.from(labels, (label) => label.textContent?.trim())).toEqual(['Baja', 'Media', 'Alta', 'Crítica']);
    labels.forEach((label, index) => {
      const icon = label.querySelector<SVGElement>('.criticality-icon')!;
      expect(icon.getAttribute('aria-hidden')).toBe('true');
      expect(icon.getAttribute('data-level')).toBe(String(index + 1));
      expect(icon.querySelectorAll('rect.active')).toHaveLength(index + 1);
    });
    expect(host.querySelectorAll('.edge-label')).toHaveLength(5);
    const detail = Array.from(host.querySelectorAll<HTMLElement>('.detail-item'))
      .find((item) => item.querySelector('small')?.textContent === 'Criticidad');
    expect(detail?.querySelector('b')?.textContent?.trim()).toBe('Crítica');
    expect(detail?.querySelector('.criticality-icon')?.getAttribute('data-level')).toBe('4');
    fixture.destroy();
  });

  it('renders resource icons and independent flow endpoints, and redraws after resizing', async () => {
    const fixture = TestBed.createComponent(ExploradorDependenciasComponent);
    fixture.detectChanges();
    fixture.componentInstance.selectedId = '1';
    fixture.componentInstance.selectComponent('1');
    fixture.componentInstance.toggle(fixture.componentInstance.root!);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const cards = host.querySelectorAll<HTMLElement>('.component-card');
    expect(cards[0].querySelector('img')?.getAttribute('title')).toBe('Recurso interno');
    expect(cards[0].querySelector('img')?.getAttribute('src')).toBe('assets/internal.jpg');
    expect(cards[1].querySelector('img')?.getAttribute('title')).toBe('Proveedor');
    expect(cards[1].querySelector('img')?.getAttribute('src')).toBe('assets/external.png');
    expect(cards[2].querySelector('img')).toBeNull();

    const list = host.querySelector<HTMLUListElement>('.tree-children')!;
    let childTop = 100;
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 50, 1000, 200));
    vi.spyOn(cards[0], 'getBoundingClientRect').mockReturnValue(new DOMRect(350, 0, 300, 50));
    cards.forEach((card, index) => {
      if (index > 0) {
        vi.spyOn(card, 'getBoundingClientRect').mockImplementation(
          () => new DOMRect((index - 1) * 250, childTop, 200, 50),
        );
      }
    });
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const svg = list.querySelector('svg')!;
    expect(Array.from(svg.children).map((element) => element.tagName.toLowerCase())).toEqual([
      'path', 'polygon', 'circle',
      'path', 'circle', 'polygon',
      'path', 'polygon', 'polygon',
      'path',
    ]);
    expect(svg.children[1].getAttribute('points')).toContain(',0 ');
    expect(svg.children[2].getAttribute('cy')).toBe('47');
    expect(svg.children[4].getAttribute('cy')).toBe('3');
    expect(svg.children[5].getAttribute('points')).toContain(',50 ');

    childTop = 120;
    resizeCallback([], {} as ResizeObserver);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    expect(svg.children[2].getAttribute('cy')).toBe('67');
    fixture.destroy();
  });
});
