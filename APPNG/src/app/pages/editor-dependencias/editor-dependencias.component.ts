import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  Injector,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialog } from 'primeng/confirmdialog';
import {
  initializeModel,
  NgDiagramBackgroundComponent,
  NgDiagramComponent,
  NgDiagramEdgeTemplateMap,
  NgDiagramModelService,
  NgDiagramNodeTemplateMap,
  NgDiagramPaletteItemComponent,
  NgDiagramPaletteItemPreviewComponent,
  NgDiagramSelectionService,
  NgDiagramViewportService,
  type Edge,
  type EdgeDrawEndedEvent,
  type LinkingConfig,
  type NgDiagramConfig,
  type PaletteItemDroppedEvent,
  type SelectionChangedEvent,
  type SelectionMovedEvent,
} from 'ng-diagram';
import { firstValueFrom } from 'rxjs';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { ToastService } from '../../core/toast.service';
import { NavIconComponent } from '../../layout/nav-icon.component';
import { ComponentsService } from '../../modules/catalogo-principal/components/componentes/components.service';
import {
  type CatalogComponent,
  type ComponentType,
} from '../../modules/catalogo-principal/components/componentes/models/component.model';
import { DependenciesService } from '../../modules/dependencias/components/dependencias/dependencies.service';
import type {
  Criticality,
  DependencyRequest,
  DependencyScope,
  FlowTipe,
} from '../../modules/dependencias/components/dependencias/models/dependency.model';
import { DependencyTypesService } from '../../modules/dependencias/components/tipos-de-dependencia/dependency-types.service';
import type { DependencyType } from '../../modules/dependencias/components/tipos-de-dependencia/models/dependency-type.model';
import { CatalogHeaderComponent } from '../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../shared/catalog/catalog-state.component';
import { provideDiagramEngine } from '../../shared/diagram/diagram.providers';
import { DiagramLayoutService } from '../../shared/diagram/layout/diagram-layout.service';
import { arrowheadsForFlowTipe } from '../../shared/diagram/mapping/diagram-mapper';
import { EditorComponentNodeComponent } from './components/editor-component-node/editor-component-node.component';
import { EditorDependencyEdgeComponent } from './components/editor-dependency-edge/editor-dependency-edge.component';
import {
  EditorPropertyPanelComponent,
  type EditorPropertyForm,
  type EditorPropertyPanelContext,
} from './components/editor-property-panel/editor-property-panel.component';
import { createDiagramEditorConfig } from './config/diagram-editor.config';
import {
  EDITOR_COMPONENT_TYPE_LABELS,
  EDITOR_COMPONENT_TYPE_OPTIONS,
  editorDisplayAcronym,
  editorTypeIcon,
  editorTypeLabel,
} from './models/editor-component-type';
import {
  EDITOR_EDGE_TYPE,
  editorDraftEdgeId,
  editorEdgeId,
  toEditorFlowTipe,
  toFlowTipeOrDefault,
  type EditorEdgeData,
} from './models/editor-edge.models';
import {
  buildEditorPaletteItem,
  EDITOR_NODE_SIZE,
  EDITOR_NODE_TYPE,
  type EditorNodeData,
  type EditorPaletteItem,
} from './models/editor-node.models';
import { EditorCanvasSession } from './services/editor-canvas-session.service';
import { EditorNeighborhoodLoader } from './services/editor-neighborhood.loader';

type CatalogViewState = 'loading' | 'ready' | 'error';

interface CatalogListItem {
  componentId: number;
  name: string;
  acronym: string | null;
  componentType: ComponentType;
  typeLabel: string;
  icon: string;
  searchText: string;
  paletteItem: EditorPaletteItem;
  raw: CatalogComponent;
}

interface ActiveConnection {
  edgeId: string;
  mode: 'create' | 'edit';
  originComponentId: number;
  targetComponentId: number;
  dependencyId: number | null;
  baseline: EditorPropertyForm;
  snapshot: EditorEdgeData | null;
  snapshotArrows: Pick<Edge, 'sourceArrowhead' | 'targetArrowhead'>;
}

function serializeForm(form: EditorPropertyForm): string {
  return JSON.stringify({
    dependencyTypeId: form.dependencyTypeId,
    dependencyScope: form.dependencyScope,
    flowTipe: form.flowTipe,
    criticality: form.criticality || '',
    description: form.description.trim(),
  });
}

@Component({
  selector: 'app-editor-dependencias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    CatalogHeaderComponent,
    CatalogStateComponent,
    NavIconComponent,
    InputText,
    Select,
    ConfirmDialog,
    NgDiagramComponent,
    NgDiagramBackgroundComponent,
    NgDiagramPaletteItemComponent,
    NgDiagramPaletteItemPreviewComponent,
    EditorPropertyPanelComponent,
  ],
  providers: [
    provideDiagramEngine(),
    EditorCanvasSession,
    EditorNeighborhoodLoader,
    ConfirmationService,
  ],
  templateUrl: './editor-dependencias.component.html',
  styleUrl: './editor-dependencias.component.css',
})
export class EditorDependenciasComponent implements OnInit {
  private readonly componentsService = inject(ComponentsService);
  private readonly dependencyTypesService = inject(DependencyTypesService);
  private readonly dependenciesService = inject(DependenciesService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modelService = inject(NgDiagramModelService);
  private readonly selection = inject(NgDiagramSelectionService);
  private readonly viewport = inject(NgDiagramViewportService);
  private readonly layoutService = inject(DiagramLayoutService);
  private readonly neighborhoodLoader = inject(EditorNeighborhoodLoader);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);
  readonly session = inject(EditorCanvasSession);

  readonly componentTypeOptions = EDITOR_COMPONENT_TYPE_OPTIONS;
  readonly nodeSize = EDITOR_NODE_SIZE;

  private readonly linking: Partial<LinkingConfig> = {
    validateConnection: (source, _sourcePort, target) => {
      if (!source || !target) return false;
      if (source.id === target.id) return false;
      if (this.session.hasDraft()) return false;
      if (this.saving()) return false;
      return true;
    },
    temporaryEdgeDataBuilder: (edge) => ({
      ...edge,
      type: EDITOR_EDGE_TYPE,
      routing: edge.routing ?? 'orthogonal',
      sourceArrowhead: undefined,
      ...arrowheadsForFlowTipe('O'),
    }),
    finalEdgeDataBuilder: (edge) => {
      const draftId = editorDraftEdgeId();
      const data: EditorEdgeData = {
        label: 'Nueva dependencia',
        flowTipe: 'O',
        labelPosition: 0.5,
        dependencyId: null,
        dependencyTypeId: null,
        dependencyScope: 'INTERNAL',
        criticality: null,
        description: null,
        status: 'draft',
      };
      return {
        ...edge,
        id: draftId,
        type: EDITOR_EDGE_TYPE,
        routing: 'orthogonal',
        relinkable: false,
        sourceArrowhead: undefined,
        ...arrowheadsForFlowTipe('O'),
        data,
      };
    },
    defaultRelinkable: false,
    selectNodeOnPortPress: false,
  };

  readonly config: NgDiagramConfig = createDiagramEditorConfig({}, this.linking);
  readonly model = signal(initializeModel({ nodes: [], edges: [] }, this.injector));
  readonly nodeTemplateMap = new NgDiagramNodeTemplateMap([
    [EDITOR_NODE_TYPE, EditorComponentNodeComponent],
  ]);
  readonly edgeTemplateMap = new NgDiagramEdgeTemplateMap([
    [EDITOR_EDGE_TYPE, EditorDependencyEdgeComponent],
  ]);

  readonly catalogState = signal<CatalogViewState>('loading');
  readonly catalogError = signal('');
  readonly components = signal<CatalogListItem[]>([]);
  readonly dependencyTypes = signal<DependencyType[]>([]);
  readonly searchTerm = signal('');
  readonly selectedType = signal<ComponentType | ''>('');
  readonly diagramReady = signal(false);

  readonly panelOpen = signal(false);
  readonly panelContext = signal<EditorPropertyPanelContext | null>(null);
  readonly propertyForm = signal<EditorPropertyForm>(this.emptyForm());
  readonly formError = signal('');
  readonly saving = signal(false);
  readonly deleting = signal(false);

  private active: ActiveConnection | null = null;
  private selectionGuardDepth = 0;

  private readonly componentsById = computed(() => {
    const map = new Map<number, CatalogComponent>();
    for (const item of this.components()) {
      map.set(item.componentId, item.raw);
    }
    return map;
  });

  private readonly typeNamesById = computed(() => {
    const map = new Map<number, string>();
    for (const type of this.dependencyTypes()) {
      if (type.dependencyTypeId != null) {
        map.set(type.dependencyTypeId, type.typeName || type.typeCode || `Tipo ${type.dependencyTypeId}`);
      }
    }
    return map;
  });

  readonly filteredComponents = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const type = this.selectedType();
    let rows = this.components();

    if (type) {
      rows = rows.filter((row) => row.componentType === type);
    }

    if (!query) return rows;

    return rows.filter((row) => row.searchText.includes(query));
  });

  readonly catalogCount = computed(() =>
    this.catalogState() === 'ready' ? this.components().length : null,
  );

  readonly catalogCountText = computed(() => {
    const count = this.catalogCount();
    if (count === null) return null;
    return count === 1 ? '1 componente disponible' : `${count} componentes disponibles`;
  });

  readonly canvasCountLabel = computed(() => {
    const nodes = this.session.nodeCount();
    const edges = this.session.edgeCount();
    const nodePart = nodes === 1 ? '1 componente' : `${nodes} componentes`;
    const edgePart = edges === 1 ? '1 dependencia' : `${edges} dependencias`;
    return `${nodePart} · ${edgePart}`;
  });

  readonly workspacePanelOpen = computed(() => this.panelOpen() && this.panelContext() != null);

  constructor() {
    this.session.removeRequests$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((componentId) => {
      void this.removeComponentFromCanvas(componentId);
    });
    this.session.expandRequests$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((componentId) => {
      void this.expandComponent(componentId);
    });
  }

  ngOnInit(): void {
    this.loadComponents();
    this.loadDependencyTypes();
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasPendingChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  /** Usado por canDeactivate de la ruta. */
  confirmLeave(): boolean | Promise<boolean> {
    if (!this.hasPendingChanges()) return true;
    return this.confirmDiscard('Salir del editor', 'Hay cambios pendientes. ¿Descartarlos y salir?');
  }

  onDiagramInit(): void {
    this.diagramReady.set(true);
  }

  onSelectionMoved(event: SelectionMovedEvent): void {
    this.layoutService.releaseManualEdges(event);
  }

  async onEdgeDrawEnded(event: EdgeDrawEndedEvent): Promise<void> {
    if (!event.success || !event.edge || !event.target || !event.source) return;

    const edge = event.edge as Edge<EditorEdgeData>;
    if (edge.data?.status !== 'draft') return;

    const originComponentId = this.resolveComponentId(event.source.id);
    const targetComponentId = this.resolveComponentId(event.target.id);

    if (
      originComponentId == null
      || targetComponentId == null
      || originComponentId === targetComponentId
    ) {
      await this.modelService.deleteEdges([edge.id]);
      return;
    }

    if (this.session.hasDraft() && this.session.draftEdgeId() !== edge.id) {
      await this.modelService.deleteEdges([edge.id]);
      return;
    }

    if (this.hasPendingChanges() && this.active && this.active.edgeId !== edge.id) {
      const keep = await this.confirmDiscard(
        'Cambios pendientes',
        'Hay cambios sin guardar. ¿Descartarlos para crear una nueva dependencia?',
      );
      if (!keep) {
        await this.modelService.deleteEdges([edge.id]);
        await this.reselectActive();
        return;
      }
      await this.discardActive(false);
    }

    this.session.setDraftEdgeId(edge.id);
    this.openPanel({
      edgeId: edge.id,
      mode: 'create',
      originComponentId,
      targetComponentId,
      dependencyId: null,
      baseline: this.emptyForm(),
      snapshot: null,
      snapshotArrows: {
        sourceArrowhead: edge.sourceArrowhead,
        targetArrowhead: edge.targetArrowhead,
      },
    });
    await this.guardedSelect([edge.id]);
  }

  async onSelectionChanged(event: SelectionChangedEvent): Promise<void> {
    if (this.selectionGuardDepth > 0) return;

    const selectedEdge = event.selectedEdges[0] as Edge<EditorEdgeData> | undefined;
    if (selectedEdge && event.selectedEdges.length === 1) {
      if (this.active?.edgeId === selectedEdge.id && this.panelOpen()) return;

      if (this.hasPendingChanges()) {
        const ok = await this.confirmDiscard(
          'Cambios pendientes',
          'Hay cambios sin guardar. ¿Descartarlos?',
        );
        if (!ok) {
          await this.reselectActive();
          return;
        }
        await this.discardActive(false);
      } else if (this.active && this.active.mode === 'create') {
        await this.discardActive(false);
      } else {
        this.closePanelState();
      }

      await this.openExistingEdge(selectedEdge);
      return;
    }

    if (this.panelOpen() && this.hasPendingChanges()) {
      const ok = await this.confirmDiscard(
        'Cambios pendientes',
        'Hay cambios sin guardar. ¿Descartarlos?',
      );
      if (!ok) {
        await this.reselectActive();
        return;
      }
      await this.discardActive(true);
      return;
    }

    if (this.panelOpen() && this.active?.mode === 'create') {
      await this.discardActive(true);
      return;
    }

    if (this.panelOpen()) {
      this.closePanelState();
    }
  }

  onSearchChange(value: string): void {
    this.searchTerm.set(value);
  }

  onTypeChange(value: ComponentType | '' | null): void {
    this.selectedType.set(value ?? '');
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.selectedType.set('');
  }

  onPropertyFormChange(form: EditorPropertyForm): void {
    this.propertyForm.set(form);
    this.formError.set('');
  }

  async onFlowPreview(flow: FlowTipe): Promise<void> {
    if (!this.active) return;
    await this.applyFlowArrows(this.active.edgeId, flow);
    const edge = this.modelService.getEdgeById(this.active.edgeId) as Edge<EditorEdgeData> | undefined;
    if (edge?.data) {
      await this.modelService.updateEdgeData(this.active.edgeId, {
        ...edge.data,
        flowTipe: flow,
      } satisfies EditorEdgeData);
    }
  }

  async onCancelProperties(): Promise<void> {
    if (this.saving() || this.deleting()) return;
    if (this.active?.mode === 'create') {
      await this.discardActive(true);
      return;
    }
    if (this.hasPendingChanges()) {
      const ok = await this.confirmDiscard(
        'Descartar cambios',
        '¿Descartar los cambios de esta dependencia?',
      );
      if (!ok) return;
    }
    await this.restoreActiveSnapshot();
    this.closePanelState();
    await this.guardedSelect([]);
  }

  async onDeleteProperties(): Promise<void> {
    if (this.saving() || this.deleting() || !this.active) return;
    if (this.active.mode !== 'edit' || this.active.dependencyId == null) return;

    const dependencyId = this.active.dependencyId;
    const edgeId = this.active.edgeId;
    const originComponentId = this.active.originComponentId;
    const targetComponentId = this.active.targetComponentId;

    const confirmed = await new Promise<boolean>((resolve) => {
      this.confirmation.confirm({
        header: 'Eliminar dependencia',
        message:
          '¿Estás seguro de que deseas eliminar esta dependencia? También se eliminarán los flujos de datos asociados. Esta acción no se puede deshacer.',
        acceptLabel: 'Eliminar dependencia',
        rejectLabel: 'Cancelar',
        rejectButtonStyleClass: 'p-button-outlined',
        acceptButtonStyleClass: 'p-button-danger',
        defaultFocus: 'reject',
        accept: () => resolve(true),
        reject: () => resolve(false),
      });
    });

    if (!confirmed) return;

    this.deleting.set(true);
    this.formError.set('');

    try {
      await firstValueFrom(this.dependenciesService.deleteDependency(dependencyId));

      this.session.markDependencyDeleted(dependencyId);
      this.session.unregisterEdge(dependencyId);
      this.session.invalidateNeighborhoods([originComponentId, targetComponentId]);

      if (this.diagramReady()) {
        await this.modelService.deleteEdges([edgeId]).catch(() => undefined);
      }

      this.closePanelState();
      await this.guardedSelect([]);
      this.toast.success('Dependencia eliminada correctamente');
    } catch (error: unknown) {
      this.formError.set(this.resolvePersistError(error, 'delete'));
    } finally {
      this.deleting.set(false);
    }
  }

  async onSaveProperties(): Promise<void> {
    if (this.saving() || this.deleting() || !this.active) return;

    const form = this.propertyForm();
    const originComponentId = this.active.originComponentId;
    const targetComponentId = this.active.targetComponentId;
    const dependencyTypeId = form.dependencyTypeId;

    if (dependencyTypeId == null || !form.dependencyScope || !form.flowTipe) {
      this.formError.set('Completa los campos obligatorios.');
      return;
    }

    if (originComponentId === targetComponentId) {
      this.formError.set('El componente destino debe ser distinto del origen.');
      return;
    }

    if (
      this.session.hasKnownTriple(
        originComponentId,
        targetComponentId,
        dependencyTypeId,
        this.active.dependencyId,
      )
    ) {
      this.formError.set('Ya existe una dependencia con el mismo origen, destino y tipo.');
      return;
    }

    const description = form.description.trim();
    const body: DependencyRequest = {
      originComponentId,
      targetComponentId,
      dependencyTypeId,
      dependencyScope: form.dependencyScope,
      flowTipe: form.flowTipe,
      criticality: (form.criticality || null) as Criticality | null,
      description: description || null,
    };

    this.saving.set(true);
    this.formError.set('');
    await this.setEdgeStatus(this.active.edgeId, 'saving');

    try {
      if (this.active.mode === 'create') {
        await this.persistCreate(body, form);
      } else {
        await this.persistUpdate(body, form);
      }
    } catch (error: unknown) {
      await this.setEdgeStatus(
        this.active.edgeId,
        this.active.mode === 'create' ? 'draft' : 'persisted',
      );
      this.formError.set(
        this.resolvePersistError(error, this.active.mode === 'create' ? 'create' : 'update'),
      );
    } finally {
      this.saving.set(false);
    }
  }

  async onPaletteItemDropped(event: PaletteItemDroppedEvent): Promise<void> {
    const data = event.node.data as EditorNodeData;
    const componentId = data?.componentId;
    if (componentId == null || !Number.isFinite(componentId)) {
      await this.modelService.deleteNodes([event.node.id]);
      return;
    }

    const existingId = this.session.getNodeId(componentId);
    if (existingId) {
      await this.modelService.deleteNodes([event.node.id]);
      await this.focusNode(existingId);
      const status = this.session.getNeighborhoodStatus(componentId);
      if (status === 'idle' || status === 'error') {
        await this.neighborhoodLoader.loadNeighborhood(componentId, this.catalogLookup(), {
          forceNetwork: true,
        });
      }
      return;
    }

    this.session.registerNode(componentId, event.node.id);
    await this.selection.select([event.node.id]);
    await this.neighborhoodLoader.loadNeighborhood(componentId, this.catalogLookup(), {
      forceNetwork: true,
    });
  }

  async clearCanvas(): Promise<void> {
    if (this.hasPendingChanges()) {
      const ok = await this.confirmDiscard(
        'Limpiar lienzo',
        'Hay cambios pendientes. ¿Descartarlos y limpiar el lienzo?',
      );
      if (!ok) return;
      await this.discardActive(false);
    } else if (this.active?.mode === 'create') {
      await this.discardActive(false);
    } else {
      this.closePanelState();
    }

    const edgeIds = this.session.allEdgeIdsIncludingDraft();
    const nodeIds = this.session.nodeIds();
    this.session.clear();
    if (!this.diagramReady()) return;
    if (edgeIds.length > 0) {
      await this.modelService.deleteEdges(edgeIds);
    }
    if (nodeIds.length > 0) {
      await this.modelService.deleteNodes(nodeIds);
    }
  }

  private async persistCreate(
    body: DependencyRequest,
    form: EditorPropertyForm,
  ): Promise<void> {
    if (!this.active) return;
    const draftId = this.active.edgeId;
    const created = await firstValueFrom(this.dependenciesService.createDependency(body));
    const dependencyId = created.dependencyId;
    if (dependencyId == null || !Number.isFinite(dependencyId)) {
      throw new Error('La respuesta no incluye dependencyId.');
    }

    const draftEdge = this.modelService.getEdgeById(draftId) as Edge<EditorEdgeData> | undefined;
    const typeName = this.typeNamesById().get(form.dependencyTypeId!) ?? 'Dependencia';
    const flowTipe = toEditorFlowTipe(form.flowTipe);
    const arrows = this.arrowPayload(form.flowTipe);
    const persistedId = editorEdgeId(dependencyId);

    const persistedEdge: Edge<EditorEdgeData> = {
      id: persistedId,
      type: EDITOR_EDGE_TYPE,
      source: draftEdge?.source ?? '',
      target: draftEdge?.target ?? '',
      sourcePort: draftEdge?.sourcePort,
      targetPort: draftEdge?.targetPort,
      routing: draftEdge?.routing ?? 'orthogonal',
      routingMode: draftEdge?.routingMode,
      points: draftEdge?.points,
      relinkable: false,
      ...arrows,
      data: {
        label: typeName,
        flowTipe,
        labelPosition: draftEdge?.data?.labelPosition ?? 0.5,
        dependencyId,
        dependencyTypeId: form.dependencyTypeId,
        dependencyScope: form.dependencyScope,
        criticality: (form.criticality || null) as string | null,
        description: form.description.trim() || null,
        status: 'persisted',
      },
    };

    await this.modelService.deleteEdges([draftId]);
    await this.modelService.addEdges([persistedEdge]);

    this.session.clearDraft();
    this.session.registerEdge({
      edgeId: persistedId,
      dependencyId,
      originComponentId: this.active.originComponentId,
      targetComponentId: this.active.targetComponentId,
      dependencyTypeId: form.dependencyTypeId!,
    });
    this.session.invalidateNeighborhoods([
      this.active.originComponentId,
      this.active.targetComponentId,
    ]);

    this.toast.success('Dependencia creada correctamente');
    this.closePanelState();
    await this.guardedSelect([persistedId]);
  }

  private async persistUpdate(
    body: DependencyRequest,
    form: EditorPropertyForm,
  ): Promise<void> {
    if (!this.active || this.active.dependencyId == null) return;
    const edgeId = this.active.edgeId;
    const dependencyId = this.active.dependencyId;

    await firstValueFrom(this.dependenciesService.updateDependency(dependencyId, body));

    const typeName = this.typeNamesById().get(form.dependencyTypeId!) ?? 'Dependencia';
    const flowTipe = toEditorFlowTipe(form.flowTipe);
    const current = this.modelService.getEdgeById(edgeId) as Edge<EditorEdgeData> | undefined;

    await this.modelService.updateEdge(edgeId, this.arrowPayload(form.flowTipe));
    await this.modelService.updateEdgeData(edgeId, {
      label: typeName,
      flowTipe,
      labelPosition: current?.data?.labelPosition ?? 0.5,
      dependencyId,
      dependencyTypeId: form.dependencyTypeId,
      dependencyScope: form.dependencyScope,
      criticality: (form.criticality || null) as string | null,
      description: form.description.trim() || null,
      status: 'persisted',
    } satisfies EditorEdgeData);

    this.session.registerEdge({
      edgeId,
      dependencyId,
      originComponentId: this.active.originComponentId,
      targetComponentId: this.active.targetComponentId,
      dependencyTypeId: form.dependencyTypeId!,
    });
    this.session.invalidateNeighborhoods([
      this.active.originComponentId,
      this.active.targetComponentId,
    ]);

    this.toast.success('Dependencia actualizada correctamente');
    this.openPanel({
      ...this.active,
      baseline: { ...form, description: form.description },
      snapshot: {
        label: typeName,
        flowTipe,
        labelPosition: current?.data?.labelPosition ?? 0.5,
        dependencyId,
        dependencyTypeId: form.dependencyTypeId,
        dependencyScope: form.dependencyScope,
        criticality: (form.criticality || null) as string | null,
        description: form.description.trim() || null,
        status: 'persisted',
      },
      snapshotArrows: this.arrowPayload(form.flowTipe),
    });
  }

  private async openExistingEdge(edge: Edge<EditorEdgeData>): Promise<void> {
    const data = edge.data;
    if (!data) return;

    if (data.status === 'draft' || data.dependencyId == null) {
      const originComponentId = this.resolveComponentId(edge.source);
      const targetComponentId = this.resolveComponentId(edge.target);
      if (originComponentId == null || targetComponentId == null) return;
      this.session.setDraftEdgeId(edge.id);
      this.openPanel({
        edgeId: edge.id,
        mode: 'create',
        originComponentId,
        targetComponentId,
        dependencyId: null,
        baseline: this.emptyForm(),
        snapshot: null,
        snapshotArrows: {
          sourceArrowhead: edge.sourceArrowhead,
          targetArrowhead: edge.targetArrowhead,
        },
      });
      return;
    }

    const record = this.session.getEdge(data.dependencyId);
    const originComponentId =
      record?.originComponentId ?? this.resolveComponentId(edge.source);
    const targetComponentId =
      record?.targetComponentId ?? this.resolveComponentId(edge.target);
    if (originComponentId == null || targetComponentId == null) return;

    const form: EditorPropertyForm = {
      dependencyTypeId: data.dependencyTypeId ?? record?.dependencyTypeId ?? null,
      dependencyScope: (data.dependencyScope as DependencyScope) || 'INTERNAL',
      flowTipe: toFlowTipeOrDefault(data.flowTipe, 'O'),
      criticality: (data.criticality as Criticality | null) || '',
      description: data.description ?? '',
    };

    this.openPanel({
      edgeId: edge.id,
      mode: 'edit',
      originComponentId,
      targetComponentId,
      dependencyId: data.dependencyId,
      baseline: { ...form },
      snapshot: { ...data },
      snapshotArrows: {
        sourceArrowhead: edge.sourceArrowhead,
        targetArrowhead: edge.targetArrowhead,
      },
    });
  }

  private openPanel(active: ActiveConnection): void {
    this.active = active;
    const origin = this.componentMeta(active.originComponentId);
    const target = this.componentMeta(active.targetComponentId);
    this.panelContext.set({
      mode: active.mode,
      originName: origin.name,
      targetName: target.name,
      originTypeLabel: origin.typeLabel,
      targetTypeLabel: target.typeLabel,
    });
    this.propertyForm.set(
      active.mode === 'create' ? this.emptyForm() : { ...active.baseline },
    );
    this.formError.set('');
    this.panelOpen.set(true);
  }

  private closePanelState(): void {
    this.active = null;
    this.panelOpen.set(false);
    this.panelContext.set(null);
    this.propertyForm.set(this.emptyForm());
    this.formError.set('');
  }

  private async discardActive(clearSelection: boolean): Promise<void> {
    const current = this.active;
    if (!current) {
      this.closePanelState();
      return;
    }

    if (current.mode === 'create') {
      this.session.clearDraft();
      await this.modelService.deleteEdges([current.edgeId]).catch(() => undefined);
    } else {
      await this.restoreActiveSnapshot();
    }

    this.closePanelState();
    if (clearSelection) {
      await this.guardedSelect([]);
    }
  }

  private async restoreActiveSnapshot(): Promise<void> {
    if (!this.active?.snapshot) return;
    const edgeId = this.active.edgeId;
    await this.modelService.updateEdge(edgeId, {
      sourceArrowhead: this.active.snapshotArrows.sourceArrowhead ?? '',
      targetArrowhead: this.active.snapshotArrows.targetArrowhead ?? '',
    });
    await this.modelService.updateEdgeData(edgeId, { ...this.active.snapshot });
  }

  private hasPendingChanges(): boolean {
    if (!this.active || !this.panelOpen()) return false;
    if (this.active.mode === 'create') return true;
    return serializeForm(this.propertyForm()) !== serializeForm(this.active.baseline);
  }

  private confirmDiscard(header: string, message: string): Promise<boolean> {
    return new Promise((resolve) => {
      this.confirmation.confirm({
        header,
        message,
        acceptLabel: 'Descartar',
        rejectLabel: 'Seguir editando',
        rejectButtonStyleClass: 'p-button-outlined',
        acceptButtonStyleClass: 'p-button-danger',
        defaultFocus: 'reject',
        accept: () => resolve(true),
        reject: () => resolve(false),
      });
    });
  }

  private async expandComponent(componentId: number): Promise<void> {
    if (!this.session.hasComponent(componentId)) return;
    const status = this.session.getNeighborhoodStatus(componentId);
    await this.neighborhoodLoader.loadNeighborhood(componentId, this.catalogLookup(), {
      forceNetwork: status !== 'loaded',
      notifyOutcome: true,
    });
  }

  private async removeComponentFromCanvas(componentId: number): Promise<void> {
    const nodeId = this.session.getNodeId(componentId);
    if (!nodeId) return;

    const affectsActive =
      this.active
      && (this.active.originComponentId === componentId
        || this.active.targetComponentId === componentId);

    if (affectsActive && this.hasPendingChanges()) {
      const ok = await this.confirmDiscard(
        'Quitar componente',
        'Hay cambios pendientes en una dependencia de este componente. ¿Descartarlos y quitar el componente?',
      );
      if (!ok) return;
      await this.discardActive(false);
    } else if (affectsActive && this.active?.mode === 'create') {
      await this.discardActive(false);
    } else if (affectsActive) {
      this.closePanelState();
    }

    const draftId = this.session.draftEdgeId();
    const edgeIds = this.session.unregisterNode(componentId);
    if (draftId) {
      const draftEdge = this.modelService.getEdgeById(draftId) as Edge | undefined;
      if (
        draftEdge
        && (draftEdge.source === nodeId || draftEdge.target === nodeId)
      ) {
        this.session.clearDraft();
        edgeIds.push(draftId);
      }
    }

    if (!this.diagramReady()) return;
    if (edgeIds.length > 0) {
      await this.modelService.deleteEdges([...new Set(edgeIds)]);
    }
    await this.modelService.deleteNodes([nodeId]);
  }

  private async focusNode(nodeId: string): Promise<void> {
    if (!this.diagramReady()) return;
    await this.selection.select([nodeId]);
    await this.viewport.centerOnNode(nodeId);
  }

  private async guardedSelect(ids: string[]): Promise<void> {
    this.selectionGuardDepth += 1;
    try {
      await this.selection.select(ids);
    } finally {
      this.selectionGuardDepth -= 1;
    }
  }

  private async reselectActive(): Promise<void> {
    if (!this.active) return;
    await this.guardedSelect([this.active.edgeId]);
  }

  private async applyFlowArrows(edgeId: string, flow: FlowTipe): Promise<void> {
    await this.modelService.updateEdge(edgeId, this.arrowPayload(flow));
  }

  private arrowPayload(flow: FlowTipe): Pick<Edge, 'sourceArrowhead' | 'targetArrowhead'> {
    const arrows = arrowheadsForFlowTipe(flow);
    return {
      sourceArrowhead: arrows.sourceArrowhead ?? '',
      targetArrowhead: arrows.targetArrowhead ?? '',
    };
  }

  private async setEdgeStatus(
    edgeId: string,
    status: EditorEdgeData['status'],
  ): Promise<void> {
    const edge = this.modelService.getEdgeById(edgeId) as Edge<EditorEdgeData> | undefined;
    if (!edge?.data) return;
    await this.modelService.updateEdgeData(edgeId, { ...edge.data, status });
  }

  private resolveComponentId(nodeId: string): number | undefined {
    const fromSession = this.session.getComponentIdByNodeId(nodeId);
    if (fromSession != null) return fromSession;
    const node = this.modelService.getNodeById(nodeId);
    const componentId = (node?.data as EditorNodeData | undefined)?.componentId;
    return componentId != null && Number.isFinite(componentId) ? componentId : undefined;
  }

  private componentMeta(componentId: number): { name: string; typeLabel: string } {
    const row = this.componentsById().get(componentId);
    if (!row) {
      return { name: `Componente ${componentId}`, typeLabel: '—' };
    }
    const componentType = String(row.componentType ?? '')
      .trim()
      .toUpperCase() as ComponentType;
    return {
      name: String(row.name ?? '').trim() || `Componente ${componentId}`,
      typeLabel: editorTypeLabel(componentType),
    };
  }

  private emptyForm(): EditorPropertyForm {
    return {
      dependencyTypeId: null,
      dependencyScope: 'INTERNAL',
      flowTipe: 'O',
      criticality: '',
      description: '',
    };
  }

  private catalogLookup() {
    const componentsById = this.componentsById();
    const typeNamesById = this.typeNamesById();
    return {
      getById: (componentId: number) => componentsById.get(componentId),
      typeName: (dependencyTypeId: number) =>
        typeNamesById.get(dependencyTypeId) ?? `Tipo ${dependencyTypeId}`,
    };
  }

  private loadComponents(): void {
    this.catalogState.set('loading');
    this.catalogError.set('');

    this.componentsService.getComponents().subscribe({
      next: (rows) => {
        const list = (Array.isArray(rows) ? rows : [])
          .map((row) => this.toListItem(row))
          .filter((row): row is CatalogListItem => row !== null)
          .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));

        this.components.set(list);
        this.catalogState.set('ready');
      },
      error: (error: unknown) => {
        this.components.set([]);
        this.catalogState.set('error');
        this.catalogError.set(this.resolveLoadError(error));
      },
    });
  }

  private loadDependencyTypes(): void {
    this.dependencyTypesService.getAllDependencyTypes().subscribe({
      next: (rows) => {
        this.dependencyTypes.set(Array.isArray(rows) ? rows : []);
      },
      error: () => {
        this.dependencyTypes.set([]);
      },
    });
  }

  private toListItem(row: CatalogComponent): CatalogListItem | null {
    const componentId = row.componentId;
    if (componentId == null || !Number.isFinite(componentId)) return null;

    const componentType = String(row.componentType ?? '')
      .trim()
      .toUpperCase() as ComponentType;
    if (!(componentType in EDITOR_COMPONENT_TYPE_LABELS)) return null;

    const name = String(row.name ?? '').trim() || 'Sin nombre';
    const acronym = editorDisplayAcronym(name, row.acronym);
    const typeLabel = editorTypeLabel(componentType);
    const icon = editorTypeIcon(componentType);

    return {
      componentId,
      name,
      acronym,
      componentType,
      typeLabel,
      icon,
      searchText: `${name} ${row.acronym ?? ''} ${typeLabel}`.toLocaleLowerCase(),
      paletteItem: buildEditorPaletteItem({
        componentId,
        name,
        typeLabel,
        componentType,
        acronym,
        icon,
      }),
      raw: row,
    };
  }

  private resolveLoadError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const msg = (error.error as { msg?: string } | null)?.msg;
      if (typeof msg === 'string' && msg.trim()) return msg.trim();
      if (error.status === 0) return 'No fue posible conectar con el servicio de componentes.';
      if (error.status === 403) return 'No tienes autorización para consultar componentes.';
      if (error.status >= 500) return 'El servicio de componentes no está disponible.';
    }
    return 'No fue posible cargar el catálogo de componentes.';
  }

  private resolvePersistError(error: unknown, action: 'create' | 'update' | 'delete'): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error;
      if (body && typeof body === 'object' && typeof (body as { msg?: string }).msg === 'string') {
        const msg = (body as { msg: string }).msg.trim();
        if (msg) return msg;
      }
      if (typeof body === 'string' && body.trim()) return body.trim();
      if (error.status === 401) return 'Sesión inválida o expirada. Vuelve a iniciar sesión.';
      if (error.status === 403) return 'No tienes autorización para esta operación.';
      if (error.status === 404) {
        return action === 'create'
          ? 'Uno de los componentes o el tipo no existe.'
          : 'La dependencia no existe o ya fue eliminada.';
      }
      if (error.status === 409) {
        return action === 'delete'
          ? 'No se puede eliminar: la dependencia tiene relaciones asociadas.'
          : 'Conflicto: Esta dependencia ya existe.';
      }
      if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
    }
    if (action === 'delete') return 'No fue posible eliminar la dependencia.';
    if (action === 'update') return 'No fue posible actualizar la dependencia.';
    return 'No fue posible crear la dependencia.';
  }
}
