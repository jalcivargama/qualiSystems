import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  Injector,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, take } from 'rxjs';
import {
  initializeModel,
  NgDiagramBackgroundComponent,
  NgDiagramComponent,
  NgDiagramEdgeTemplateMap,
  NgDiagramNodeTemplateMap,
  NgDiagramSelectionService,
  type Node,
  type NodeResizeEndedEvent,
  type SelectionMovedEvent,
} from 'ng-diagram';
import { ButtonDirective } from 'primeng/button';
import { Select } from 'primeng/select';
import { Tooltip } from 'primeng/tooltip';
import { ToastService } from '../../core/toast.service';
import { ComponentGroupsService } from '../../modules/catalogo-principal/components/component-groups/component-groups.service';
import type { ComponentGroup } from '../../modules/catalogo-principal/components/component-groups/models/component-group.model';
import { CatalogHeaderComponent } from '../../shared/catalog/catalog-header.component';
import { DIAGRAM_NODE_EXPAND_HANDLER } from '../../shared/diagram/diagram-node-expand.token';
import { createDiagramViewerConfig } from '../../shared/diagram/diagram-viewer.config';
import { provideDiagramEngine } from '../../shared/diagram/diagram.providers';
import { DependencyEdgeComponent } from '../../shared/diagram/edges/dependency-edge.component';
import type { DiagramLayoutDirection } from '../../shared/diagram/layout/diagram-layout.config';
import {
  DIAGRAM_EDGE_TYPE,
  DIAGRAM_NODE_TYPE,
} from '../../shared/diagram/models/diagram.models';
import { ComponentShapeNodeComponent } from '../../shared/diagram/nodes/component-shape-node.component';
import { DiagramViewportToolbarComponent } from '../../shared/diagram/toolbar/diagram-viewport-toolbar.component';
import { SearchableSelectComponent } from '../../shared/ui/searchable-select/searchable-select.component';
import type { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.models';
import { DependencyExplorerApiService } from '../explorador-dependencias/dependency-explorer-api.service';
import type { DependencyExplorerOption } from '../explorador-dependencias/models/dependency-explorer-option.model';
import { architectureComponentIcon, resolveArchitectureTypeLabel } from './architecture-graph.mapper';
import { ArchitectureGroupNodeComponent } from './components/architecture-group-node/architecture-group-node.component';
import {
  encodeArchitectureSelectorValue,
  parseArchitectureSelectorValue,
  type ArchitectureExpandScope,
  type ArchitectureGraphSnapshot,
  type ArchitectureSelectorValue,
} from './models/architecture-diagram.models';
import {
  ARCHITECTURE_GROUP_TYPE,
  type ArchitectureComponentNodeData,
  type ArchitectureGroupNodeData,
} from './models/architecture-diagram-view.models';
import { ArchitectureDiagramActions } from './services/architecture-diagram-actions';
import { ArchitectureDiagramLayoutService } from './services/architecture-diagram-layout.service';
import {
  ArchitectureGraphLoader,
  ArchitectureLoadCancelledError,
} from './services/architecture-graph.loader';
import { ArchitectureGraphStore } from './services/architecture-graph.store';
import { ArchitectureGraphVisualService } from './services/architecture-graph-visual.service';
import {
  architectureCollapsedGroupSize,
  architectureEmptyGroupSize,
} from './services/architecture-graph-layout';

type ArchitectureViewState =
  | 'idle'
  | 'loading-list'
  | 'loading-graph'
  | 'layout'
  | 'ready'
  | 'error';

export type ArchitectureOrientation = 'vertical' | 'horizontal';

type ArchitectureExpandHandler = {
  expandComponent(componentId: string): void;
};

@Component({
  selector: 'app-diagrama-arquitectura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    CatalogHeaderComponent,
    SearchableSelectComponent,
    Select,
    ButtonDirective,
    Tooltip,
    NgDiagramComponent,
    NgDiagramBackgroundComponent,
    DiagramViewportToolbarComponent,
  ],
  providers: [
    provideDiagramEngine(),
    ArchitectureGraphLoader,
    ArchitectureGraphStore,
    ArchitectureDiagramLayoutService,
    ArchitectureGraphVisualService,
    ArchitectureDiagramActions,
    {
      provide: DIAGRAM_NODE_EXPAND_HANDLER,
      useFactory: (actions: ArchitectureDiagramActions): ArchitectureExpandHandler => ({
        expandComponent: (componentId: string) => {
          const id = Number(componentId);
          if (Number.isInteger(id) && id > 0) {
            actions.loadMoreComponent(id);
          }
        },
      }),
      deps: [ArchitectureDiagramActions],
    },
  ],
  templateUrl: './diagrama-arquitectura.component.html',
  styleUrl: './diagrama-arquitectura.component.css',
})
export class DiagramaArquitecturaComponent implements OnInit {
  private readonly explorerApi = inject(DependencyExplorerApiService);
  private readonly groupsApi = inject(ComponentGroupsService);
  private readonly loader = inject(ArchitectureGraphLoader);
  private readonly store = inject(ArchitectureGraphStore);
  private readonly visual = inject(ArchitectureGraphVisualService);
  private readonly actions = inject(ArchitectureDiagramActions);
  private readonly archLayout = inject(ArchitectureDiagramLayoutService);
  private readonly selection = inject(NgDiagramSelectionService);
  private readonly toastService = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);

  private layoutGeneration = 0;
  private initialSelector: ArchitectureSelectorValue | null = null;

  readonly groups = signal<ComponentGroup[]>([]);
  readonly components = signal<DependencyExplorerOption[]>([]);
  readonly selectedKey = signal('');
  readonly viewState = signal<ArchitectureViewState>('loading-list');
  readonly errorMessage = signal('');
  readonly nodeCount = signal(0);
  readonly edgeCount = signal(0);
  readonly groupCount = signal(0);
  readonly ready = signal(false);
  readonly layoutBusy = signal(false);
  readonly expandBusy = signal(false);
  readonly hasMoreGlobal = signal(false);
  readonly orientation = signal<ArchitectureOrientation>('vertical');
  readonly model = signal(initializeModel({ nodes: [], edges: [] }, this.injector));

  readonly orientationOptions: { label: string; value: ArchitectureOrientation }[] = [
    { label: 'Vertical', value: 'vertical' },
    { label: 'Horizontal', value: 'horizontal' },
  ];

  readonly nodeTemplateMap = new NgDiagramNodeTemplateMap([
    [DIAGRAM_NODE_TYPE, ComponentShapeNodeComponent],
    [ARCHITECTURE_GROUP_TYPE, ArchitectureGroupNodeComponent],
  ]);
  readonly edgeTemplateMap = new NgDiagramEdgeTemplateMap([
    [DIAGRAM_EDGE_TYPE, DependencyEdgeComponent],
  ]);
  /**
   * Agrupamiento interactivo restringido: solo reincorporar un componente
   * a su grupo de negocio original (sin reasignar ni HTTP).
   */
  readonly config = createDiagramViewerConfig({
    grouping: {
      canGroup: (node: Node, group: Node) =>
        this.canRejoinArchitectureGroup(node, group),
    },
    resize: {
      defaultResizable: false,
      allowResizeBelowChildrenBounds: false,
      getMinNodeSize: (node: Node) => {
        if ('isGroup' in node && node.isGroup) {
          const collapsed =
            node.data &&
            typeof node.data === 'object' &&
            'collapsed' in node.data &&
            !!(node.data as { collapsed?: boolean }).collapsed;
          return collapsed
            ? architectureCollapsedGroupSize()
            : architectureEmptyGroupSize();
        }
        return { width: 80, height: 40 };
      },
    },
    zoom: {
      min: 0.25,
      max: 1,
      zoomToFit: { onInit: false, padding: 48 },
    },
  });

  readonly selectorOptions = computed<SearchableSelectOption[]>(() => {
    const groupOptions = this.groups().map((group) => ({
      value: encodeArchitectureSelectorValue('group', group.id),
      label: group.name,
      group: 'Grupos',
      icon: 'component-groups',
      priority: 0,
      searchText: `grupo ${group.name}`,
    }));
    const componentOptions = this.components().map((component) => {
      const typeLabel = resolveArchitectureTypeLabel(component);
      return {
        value: encodeArchitectureSelectorValue('component', component.componentId),
        label: component.name ?? '',
        group: typeLabel,
        icon: architectureComponentIcon(component.componentType),
        priority: 1,
        searchText: `${component.acronym ?? ''} ${typeLabel}`,
      };
    });
    return [...groupOptions, ...componentOptions];
  });

  readonly statusMessage = computed(() => {
    switch (this.viewState()) {
      case 'loading-list':
        return 'Cargando catálogo…';
      case 'loading-graph':
        return 'Cargando arquitectura…';
      case 'layout':
        return 'Construyendo diagrama…';
      case 'error':
        return this.errorMessage() || 'No se pudo cargar el diagrama.';
      case 'ready': {
        const nodes = this.nodeCount();
        const edges = this.edgeCount();
        const groups = this.groupCount();
        const groupPart =
          groups > 0 ? `${groups} grupo${groups === 1 ? '' : 's'} · ` : '';
        return `${groupPart}${nodes} componente${nodes === 1 ? '' : 's'} · ${edges} dependencia${edges === 1 ? '' : 's'}`;
      }
      default:
        return 'Selecciona un grupo o componente para visualizar su arquitectura.';
    }
  });

  constructor() {
    this.actions.bind({
      toggleGroupCollapse: (groupId) => void this.onToggleGroupCollapse(groupId),
      loadMoreGroup: (groupId) => void this.expandGraph('GROUP', groupId),
      loadMoreComponent: (componentId) => void this.expandGraph('COMPONENT', componentId),
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(take(1)).subscribe((params) => {
      const groupId = params.get('groupId');
      const componentId = params.get('componentId');
      if (groupId) {
        this.initialSelector = parseArchitectureSelectorValue(`g:${groupId}`);
      } else if (componentId) {
        this.initialSelector = parseArchitectureSelectorValue(`c:${componentId}`);
      }
      this.loadCatalog();
    });
  }

  onRootSelected(value: string | number | null): Promise<void> {
    const key = value == null || value === '' ? '' : String(value);
    this.selectedKey.set(key);
    const parsed = parseArchitectureSelectorValue(key);
    return this.selectRoot(parsed);
  }

  async onOrientationChange(next: ArchitectureOrientation): Promise<void> {
    if (next === this.orientation()) return;
    this.orientation.set(next);
    if (this.viewState() !== 'ready' && this.viewState() !== 'layout') return;
    if (!this.store.current) return;
    await this.reflowPortsAndLayout(true);
  }

  async onDiagramInit(): Promise<void> {
    if (this.viewState() !== 'layout') return;
    const generation = this.store.generation;
    const layoutGen = ++this.layoutGeneration;
    this.layoutBusy.set(true);
    try {
      if (generation !== this.store.generation || layoutGen !== this.layoutGeneration) {
        return;
      }
      await this.archLayout.layoutFull(this.layoutDirection(), { fit: true });
      if (generation !== this.store.generation || layoutGen !== this.layoutGeneration) {
        return;
      }
      this.ready.set(true);
      this.viewState.set('ready');
    } catch (error) {
      if (generation !== this.store.generation || layoutGen !== this.layoutGeneration) {
        return;
      }
      this.ready.set(false);
      this.viewState.set('error');
      this.errorMessage.set('No se pudo calcular la distribución del diagrama.');
      this.toastService.error(
        'No se pudo construir el diagrama',
        error instanceof Error ? error.message : 'Error de layout',
      );
    } finally {
      if (generation === this.store.generation && layoutGen === this.layoutGeneration) {
        this.layoutBusy.set(false);
      }
    }
  }

  onSelectionMoved(event: SelectionMovedEvent): void {
    this.archLayout.releaseManualEdges(event);
  }

  onNodeResizeEnded(event: NodeResizeEndedEvent): void {
    if (event.cancelReason) return;
    void this.archLayout.onNodeResized(event.node.id);
  }

  /**
   * Permite reincorporar visualmente un componente a su grupo de negocio.
   * No permite reasignar a otros grupos ni agrupar componentes libres.
   */
  private canRejoinArchitectureGroup(node: Node, group: Node): boolean {
    if (!('isGroup' in group) || !group.isGroup) return false;
    if (group.type !== ARCHITECTURE_GROUP_TYPE) return false;
    if ('isGroup' in node && node.isGroup) return false;
    if (node.type !== DIAGRAM_NODE_TYPE) return false;

    const componentId = Number(
      (node.data as ArchitectureComponentNodeData | undefined)?.componentId,
    );
    if (!Number.isInteger(componentId) || componentId <= 0) return false;

    const business = this.store.current?.nodes.get(componentId);
    if (!business || business.groupId == null) return false;

    const targetGroupId = (group.data as ArchitectureGroupNodeData | undefined)
      ?.groupId;
    return targetGroupId === business.groupId;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    void this.selection.deselectAll();
  }

  async resetLayout(): Promise<void> {
    const snapshot = this.store.current;
    if (!snapshot || this.viewState() === 'loading-graph') return;
    const layoutGen = ++this.layoutGeneration;
    this.archLayout.invalidate();
    this.layoutBusy.set(true);
    try {
      const built = this.visual.buildInitialModel(snapshot, this.layoutDirection());
      this.model.set(initializeModel(built, this.injector));
      this.viewState.set('layout');
      this.ready.set(false);
      if (layoutGen !== this.layoutGeneration) return;
    } finally {
      if (layoutGen === this.layoutGeneration) {
        this.layoutBusy.set(false);
      }
    }
  }

  async loadMoreGlobal(): Promise<void> {
    await this.expandGraph('GLOBAL', null);
  }

  private loadCatalog(): void {
    this.viewState.set('loading-list');
    forkJoin({
      groups: this.groupsApi.getGroups(),
      components: this.explorerApi.getComponents(),
    }).subscribe({
      next: ({ groups, components }) => {
        this.groups.set(groups ?? []);
        this.components.set(components ?? []);
        const initial = this.initialSelector;
        this.initialSelector = null;
        if (initial && this.selectorExists(initial)) {
          const key = encodeArchitectureSelectorValue(initial.kind, initial.id);
          this.selectedKey.set(key);
          void this.selectRoot(initial);
          return;
        }
        this.viewState.set('idle');
      },
      error: (error: HttpErrorResponse) => {
        this.groups.set([]);
        this.components.set([]);
        this.viewState.set('error');
        this.errorMessage.set(this.resolveErrorMessage(error));
        this.toastService.error(
          'No se pudo cargar el catálogo',
          this.resolveErrorMessage(error),
        );
      },
    });
  }

  private selectorExists(value: ArchitectureSelectorValue): boolean {
    if (value.kind === 'group') {
      return this.groups().some((group) => group.id === value.id);
    }
    return this.components().some((component) => component.componentId === value.id);
  }

  private async selectRoot(selection: ArchitectureSelectorValue | null): Promise<void> {
    const generation = this.store.beginQuery();
    ++this.layoutGeneration;
    this.loader.cancel();
    this.ready.set(false);
    this.layoutBusy.set(false);
    this.expandBusy.set(false);
    this.archLayout.invalidate();
    this.nodeCount.set(0);
    this.edgeCount.set(0);
    this.groupCount.set(0);
    this.hasMoreGlobal.set(false);
    this.errorMessage.set('');
    this.model.set(initializeModel({ nodes: [], edges: [] }, this.injector));

    if (!selection) {
      this.viewState.set('idle');
      return;
    }

    this.viewState.set('loading-graph');
    const isCurrent = () => this.store.isCurrent(generation);

    try {
      const response = await this.loader.loadInitial(
        selection.kind === 'group' ? 'GROUP' : 'COMPONENT',
        selection.id,
        isCurrent,
      );
      if (!isCurrent()) return;

      const snapshot = this.store.replaceFromInitial(response);
      this.syncCounters(snapshot);
      const built = this.visual.buildInitialModel(snapshot, this.layoutDirection());
      this.viewState.set('layout');
      this.ready.set(false);
      this.model.set(initializeModel(built, this.injector));
    } catch (error) {
      if (error instanceof ArchitectureLoadCancelledError || !isCurrent()) {
        return;
      }
      this.viewState.set('error');
      this.errorMessage.set(this.resolveErrorMessage(error));
      this.toastService.error(
        'No se pudo cargar la arquitectura',
        this.resolveErrorMessage(error),
      );
    }
  }

  private async onToggleGroupCollapse(groupId: number): Promise<void> {
    const snapshot = this.store.current;
    if (!snapshot || this.viewState() !== 'ready') return;
    const nextCollapsed = !this.store.isGroupCollapsed(groupId);
    this.store.setGroupCollapsed(groupId, nextCollapsed);
    await this.visual.toggleGroupCollapse(
      groupId,
      nextCollapsed,
      this.layoutDirection(),
    );
  }

  private async expandGraph(
    scope: ArchitectureExpandScope,
    targetId: number | null,
  ): Promise<void> {
    const snapshot = this.store.current;
    if (!snapshot || this.viewState() !== 'ready') return;
    if (!this.store.tryAcquireExpandLock()) return;

    const generation = this.store.generation;
    const isCurrent = () => this.store.isCurrent(generation);
    this.expandBusy.set(true);

    if (scope === 'GROUP' && targetId != null) {
      await this.visual.setGroupLoadMoreLoading(targetId, true);
    }
    if (scope === 'COMPONENT' && targetId != null) {
      await this.visual.setNodeExpandLoading(targetId, true);
    }

    try {
      const body = this.store.buildExpandRequest(scope, targetId);
      const response = await this.loader.expand(body, isCurrent);
      if (!isCurrent()) return;

      const next = this.store.applyExpand(response);
      this.syncCounters(next);
      await this.visual.applyExpandDelta(next, response, this.layoutDirection());
    } catch (error) {
      if (error instanceof ArchitectureLoadCancelledError || !isCurrent()) {
        return;
      }
      if (scope === 'GROUP' && targetId != null) {
        await this.visual.setGroupLoadMoreLoading(targetId, false);
      }
      if (scope === 'COMPONENT' && targetId != null) {
        await this.visual.setNodeExpandLoading(targetId, false);
      }
      this.toastService.error(
        'No se pudieron cargar más dependencias',
        this.resolveErrorMessage(error),
      );
    } finally {
      this.store.releaseExpandLock();
      if (isCurrent()) {
        this.expandBusy.set(false);
      }
    }
  }

  private syncCounters(snapshot: ArchitectureGraphSnapshot): void {
    this.groupCount.set(snapshot.groups.size);
    this.nodeCount.set(snapshot.nodes.size);
    this.edgeCount.set(snapshot.edges.size);
    this.hasMoreGlobal.set(snapshot.hasMore);
  }

  private async reflowPortsAndLayout(fit: boolean): Promise<void> {
    const layoutGen = ++this.layoutGeneration;
    this.layoutBusy.set(true);
    try {
      await this.archLayout.layoutFull(this.layoutDirection(), {
        fit,
        preserveViewport: !fit,
      });
      if (layoutGen !== this.layoutGeneration) return;
      this.ready.set(true);
      this.viewState.set('ready');
    } catch (error) {
      if (layoutGen !== this.layoutGeneration) return;
      this.toastService.error(
        'No se pudo actualizar la orientación',
        error instanceof Error ? error.message : 'Error de layout',
      );
    } finally {
      if (layoutGen === this.layoutGeneration) {
        this.layoutBusy.set(false);
      }
    }
  }

  private layoutDirection(): DiagramLayoutDirection {
    return this.orientation() === 'horizontal' ? 'RIGHT' : 'DOWN';
  }

  private resolveErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'No fue posible conectar con la API.';
      }
      if (typeof error.error?.['message'] === 'string') {
        return error.error['message'];
      }
      if (typeof error.error?.['msg'] === 'string') {
        return error.error['msg'];
      }
      return `La API respondió con el estado ${error.status}.`;
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'Error inesperado al cargar el diagrama.';
  }
}
