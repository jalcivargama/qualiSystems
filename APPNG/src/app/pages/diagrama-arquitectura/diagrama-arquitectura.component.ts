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
import { take } from 'rxjs';
import {
  initializeModel,
  NgDiagramBackgroundComponent,
  NgDiagramComponent,
  NgDiagramEdgeTemplateMap,
  NgDiagramModelService,
  NgDiagramNodeTemplateMap,
  NgDiagramSelectionService,
  type SelectionMovedEvent,
} from 'ng-diagram';
import { Select } from 'primeng/select';
import { ToastService } from '../../core/toast.service';
import { CatalogHeaderComponent } from '../../shared/catalog/catalog-header.component';
import { createDiagramViewerConfig } from '../../shared/diagram/diagram-viewer.config';
import { provideDiagramEngine } from '../../shared/diagram/diagram.providers';
import { DependencyEdgeComponent } from '../../shared/diagram/edges/dependency-edge.component';
import {
  portsForLayoutDirection,
  type DiagramLayoutDirection,
} from '../../shared/diagram/layout/diagram-layout.config';
import { DiagramLayoutService } from '../../shared/diagram/layout/diagram-layout.service';
import { buildDiagramModel } from '../../shared/diagram/mapping/diagram-mapper';
import {
  DIAGRAM_EDGE_TYPE,
  DIAGRAM_NODE_TYPE,
  type DiagramGraphInput,
} from '../../shared/diagram/models/diagram.models';
import { ComponentShapeNodeComponent } from '../../shared/diagram/nodes/component-shape-node.component';
import { DiagramViewportToolbarComponent } from '../../shared/diagram/toolbar/diagram-viewport-toolbar.component';
import { SearchableSelectComponent } from '../../shared/ui/searchable-select/searchable-select.component';
import type { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.models';
import { DependencyExplorerApiService } from '../explorador-dependencias/dependency-explorer-api.service';
import type { DependencyExplorerOption } from '../explorador-dependencias/models/dependency-explorer-option.model';
import { resolveTypeLabel } from './architecture-graph.builder';
import {
  ArchitectureGraphLoader,
  ArchitectureLoadCancelledError,
} from './architecture-graph.loader';

type ArchitectureViewState =
  | 'idle'
  | 'loading-list'
  | 'loading-graph'
  | 'layout'
  | 'ready'
  | 'error';

export type ArchitectureOrientation = 'vertical' | 'horizontal';

/** Espaciado ELK un poco mayor solo en Diagrama de Arquitectura (grafos densos reales). */
const ARCHITECTURE_ELK_OVERRIDES: Record<string, string> = {
  'elk.spacing.edgeEdge': '40',
  'elk.spacing.edgeNode': '44',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '44',
  'elk.layered.spacing.edgeNodeBetweenLayers': '56',
};

@Component({
  selector: 'app-diagrama-arquitectura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    CatalogHeaderComponent,
    SearchableSelectComponent,
    Select,
    NgDiagramComponent,
    NgDiagramBackgroundComponent,
    DiagramViewportToolbarComponent,
  ],
  providers: [provideDiagramEngine(), ArchitectureGraphLoader],
  templateUrl: './diagrama-arquitectura.component.html',
  styleUrl: './diagrama-arquitectura.component.css',
})
export class DiagramaArquitecturaComponent implements OnInit {
  private readonly api = inject(DependencyExplorerApiService);
  private readonly loader = inject(ArchitectureGraphLoader);
  private readonly layoutService = inject(DiagramLayoutService);
  private readonly modelService = inject(NgDiagramModelService);
  private readonly selection = inject(NgDiagramSelectionService);
  private readonly toastService = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);

  private loadGeneration = 0;
  private layoutGeneration = 0;
  private initialComponentId = '';
  private lastGraph: DiagramGraphInput | null = null;

  readonly components = signal<DependencyExplorerOption[]>([]);
  readonly selectedId = signal('');
  readonly viewState = signal<ArchitectureViewState>('loading-list');
  readonly errorMessage = signal('');
  readonly nodeCount = signal(0);
  readonly edgeCount = signal(0);
  readonly ready = signal(false);
  readonly layoutBusy = signal(false);
  readonly orientation = signal<ArchitectureOrientation>('vertical');
  readonly model = signal(initializeModel({ nodes: [], edges: [] }, this.injector));

  readonly orientationOptions: { label: string; value: ArchitectureOrientation }[] = [
    { label: 'Vertical', value: 'vertical' },
    { label: 'Horizontal', value: 'horizontal' },
  ];

  readonly nodeTemplateMap = new NgDiagramNodeTemplateMap([
    [DIAGRAM_NODE_TYPE, ComponentShapeNodeComponent],
  ]);
  readonly edgeTemplateMap = new NgDiagramEdgeTemplateMap([
    [DIAGRAM_EDGE_TYPE, DependencyEdgeComponent],
  ]);
  readonly config = createDiagramViewerConfig();

  readonly componentOptions = computed<SearchableSelectOption[]>(() =>
    this.components().map((component) => {
      const typeLabel = resolveTypeLabel(component);
      const name = component.name ?? '';
      const acronym = component.acronym ?? '';
      return {
        value: String(component.componentId),
        label: name,
        group: typeLabel,
        searchText: `${acronym} ${typeLabel}`,
      };
    }),
  );

  readonly statusMessage = computed(() => {
    switch (this.viewState()) {
      case 'loading-list':
        return 'Cargando catálogo de componentes…';
      case 'loading-graph':
        return 'Cargando dependencias…';
      case 'layout':
        return 'Construyendo diagrama…';
      case 'error':
        return this.errorMessage() || 'No se pudo cargar el diagrama.';
      case 'ready': {
        const nodes = this.nodeCount();
        const edges = this.edgeCount();
        if (nodes === 1 && edges === 0) {
          return 'Componente sin dependencias salientes.';
        }
        return `${nodes} componente${nodes === 1 ? '' : 's'} · ${edges} dependencia${edges === 1 ? '' : 's'}`;
      }
      default:
        return 'Selecciona un componente inicial para visualizar su arquitectura.';
    }
  });

  ngOnInit(): void {
    this.route.queryParamMap.pipe(take(1)).subscribe((params) => {
      this.initialComponentId = params.get('componentId') ?? '';
      this.loadComponents();
    });
  }

  onComponentSelected(value: string | number | null): Promise<void> {
    const id = value == null || value === '' ? '' : String(value);
    this.selectedId.set(id);
    return this.selectComponent(id);
  }

  async onOrientationChange(next: ArchitectureOrientation): Promise<void> {
    if (next === this.orientation()) {
      return;
    }
    this.orientation.set(next);
    if (!this.lastGraph || !this.selectedId()) {
      return;
    }
    if (this.viewState() !== 'ready' && this.viewState() !== 'layout') {
      return;
    }
    await this.reflowCurrentGraph();
  }

  async onDiagramInit(): Promise<void> {
    if (this.viewState() !== 'layout') {
      return;
    }
    const generation = this.loadGeneration;
    const layoutGen = ++this.layoutGeneration;
    this.layoutBusy.set(true);
    try {
      this.configureLayout(this.selectedId());
      await this.layoutService.layout(true);
      if (generation !== this.loadGeneration || layoutGen !== this.layoutGeneration) {
        return;
      }
      this.ready.set(true);
      this.viewState.set('ready');
    } catch (error) {
      if (generation !== this.loadGeneration || layoutGen !== this.layoutGeneration) {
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
      if (generation === this.loadGeneration && layoutGen === this.layoutGeneration) {
        this.layoutBusy.set(false);
      }
    }
  }

  onSelectionMoved(event: SelectionMovedEvent): void {
    this.layoutService.releaseManualEdges(event);
  }

  /** Escape no deselecciona por defecto en ng-diagram 1.4.0 (solo cancela gestos). */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    void this.selection.deselectAll();
  }

  async resetLayout(): Promise<void> {
    if (!this.selectedId() || this.viewState() === 'loading-graph') {
      return;
    }
    const layoutGen = ++this.layoutGeneration;
    this.layoutBusy.set(true);
    try {
      this.configureLayout(this.selectedId());
      await this.syncEdgePorts();
      if (layoutGen !== this.layoutGeneration) {
        return;
      }
      await this.layoutService.layout(true);
    } finally {
      if (layoutGen === this.layoutGeneration) {
        this.layoutBusy.set(false);
      }
    }
  }

  private loadComponents(): void {
    this.viewState.set('loading-list');
    this.api.getComponents().subscribe({
      next: (components) => {
        this.components.set(components);
        if (
          this.initialComponentId &&
          components.some((component) => String(component.componentId) === this.initialComponentId)
        ) {
          const id = this.initialComponentId;
          this.initialComponentId = '';
          this.selectedId.set(id);
          void this.selectComponent(id);
          return;
        }
        this.viewState.set('idle');
      },
      error: (error: HttpErrorResponse) => {
        this.components.set([]);
        this.viewState.set('error');
        this.errorMessage.set(this.resolveErrorMessage(error));
        this.toastService.error(
          'No se pudieron cargar los componentes',
          this.resolveErrorMessage(error),
        );
      },
    });
  }

  private async selectComponent(id: string): Promise<void> {
    const generation = ++this.loadGeneration;
    ++this.layoutGeneration;
    this.loader.cancel();
    this.ready.set(false);
    this.layoutBusy.set(false);
    this.layoutService.invalidate();
    this.nodeCount.set(0);
    this.edgeCount.set(0);
    this.errorMessage.set('');
    this.lastGraph = null;
    this.model.set(initializeModel({ nodes: [], edges: [] }, this.injector));

    if (!id) {
      this.viewState.set('idle');
      return;
    }

    const componentId = Number(id);
    if (!Number.isInteger(componentId) || componentId <= 0) {
      this.viewState.set('idle');
      return;
    }

    this.viewState.set('loading-graph');
    const isCurrent = () => generation === this.loadGeneration;

    try {
      const graph = await this.loader.loadGraph(componentId, isCurrent);
      if (!isCurrent()) {
        return;
      }
      this.applyGraph(graph, componentId);
    } catch (error) {
      if (error instanceof ArchitectureLoadCancelledError || !isCurrent()) {
        return;
      }
      this.viewState.set('error');
      this.errorMessage.set(this.resolveErrorMessage(error));
      this.toastService.error(
        'No se pudieron cargar las dependencias',
        this.resolveErrorMessage(error),
      );
    }
  }

  private applyGraph(graph: DiagramGraphInput, rootComponentId: number): void {
    this.lastGraph = graph;
    this.nodeCount.set(graph.nodes.length);
    this.edgeCount.set(graph.edges.length);
    this.configureLayout(String(rootComponentId));
    this.viewState.set('layout');
    this.ready.set(false);
    this.model.set(
      initializeModel(
        buildDiagramModel({
          ...graph,
          defaultPorts: portsForLayoutDirection(this.layoutDirection()),
        }),
        this.injector,
      ),
    );
  }

  private async reflowCurrentGraph(): Promise<void> {
    const graph = this.lastGraph;
    const rootId = this.selectedId();
    if (!graph || !rootId) {
      return;
    }
    const layoutGen = ++this.layoutGeneration;
    this.layoutBusy.set(true);
    this.ready.set(false);
    try {
      this.configureLayout(rootId);
      const ports = portsForLayoutDirection(this.layoutDirection());
      // Actualiza puertos in-place para no recrear el modelo ni consultar el API.
      await this.modelService.updateEdges(
        this.modelService.getModel().getEdges().map((edge) => ({
          id: edge.id,
          sourcePort: ports.sourcePort,
          targetPort: ports.targetPort,
          routingMode: 'auto' as const,
        })),
      );
      if (layoutGen !== this.layoutGeneration) {
        return;
      }
      await this.layoutService.layout(true);
      if (layoutGen !== this.layoutGeneration) {
        return;
      }
      this.ready.set(true);
      this.viewState.set('ready');
    } catch (error) {
      if (layoutGen !== this.layoutGeneration) {
        return;
      }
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

  private configureLayout(rootNodeId: string | null): void {
    this.layoutService.configure({
      strategy: 'layered-down',
      direction: this.layoutDirection(),
      rootNodeId,
      fitPadding: 48,
      elkOverrides: ARCHITECTURE_ELK_OVERRIDES,
    });
  }

  private layoutDirection(): DiagramLayoutDirection {
    return this.orientation() === 'horizontal' ? 'RIGHT' : 'DOWN';
  }

  private async syncEdgePorts(): Promise<void> {
    const ports = portsForLayoutDirection(this.layoutDirection());
    const edges = this.modelService.getModel().getEdges();
    if (edges.length === 0) {
      return;
    }
    await this.modelService.updateEdges(
      edges.map((edge) => ({
        id: edge.id,
        sourcePort: ports.sourcePort,
        targetPort: ports.targetPort,
      })),
    );
  }

  private resolveErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'No fue posible conectar con la API.';
      }
      if (typeof error.error?.['message'] === 'string') {
        return error.error['message'];
      }
      return `La API respondió con el estado ${error.status}.`;
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'Error inesperado al cargar el diagrama.';
  }
}
