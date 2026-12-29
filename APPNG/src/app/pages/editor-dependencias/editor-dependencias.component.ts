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
  NgDiagramGroupsService,
  NgDiagramModelService,
  NgDiagramNodeTemplateMap,
  NgDiagramPaletteItemComponent,
  NgDiagramPaletteItemPreviewComponent,
  NgDiagramSelectionService,
  NgDiagramViewportService,
  type Edge,
  type EdgeDrawEndedEvent,
  type GroupMembershipChangedEvent,
  type LinkingConfig,
  type NgDiagramConfig,
  type NodeResizeEndedEvent,
  type PaletteItemDroppedEvent,
  type Point,
  type SelectionChangedEvent,
  type SelectionMovedEvent,
} from 'ng-diagram';
import { firstValueFrom } from 'rxjs';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { ToastService } from '../../core/toast.service';
import { toCatalogUpperCase } from '../../shared/functions/input.functions';
import { NavIconComponent } from '../../layout/nav-icon.component';
import { ComponentGroupsService } from '../../modules/catalogo-principal/components/component-groups/component-groups.service';
import type { ComponentGroup } from '../../modules/catalogo-principal/components/component-groups/models/component-group.model';
import { ComponentsService } from '../../modules/catalogo-principal/components/componentes/components.service';
import { NuevoComponenteModalComponent } from '../../modules/catalogo-principal/components/componentes/nuevo-componente-modal/nuevo-componente-modal.component';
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
import { DeleteGroupDialogComponent } from '../../shared/catalog/delete-group-dialog/delete-group-dialog.component';
import { DIAGRAM_NODE_EXPAND_HANDLER } from '../../shared/diagram/diagram-node-expand.token';
import { DIAGRAM_NODE_REMOVE_HANDLER } from '../../shared/diagram/diagram-node-remove.token';
import { provideDiagramEngine } from '../../shared/diagram/diagram.providers';
import { DependencyEdgeComponent } from '../../shared/diagram/edges/dependency-edge.component';
import { ensureEdgesFloatingAuto } from '../../shared/diagram/edges/floating-edges.utils';
import type { DiagramLayoutDirection } from '../../shared/diagram/layout/diagram-layout.config';
import { DiagramLayoutService } from '../../shared/diagram/layout/diagram-layout.service';
import { arrowheadsForFlowTipe } from '../../shared/diagram/mapping/diagram-mapper';
import { ComponentShapeNodeComponent } from '../../shared/diagram/nodes/component-shape-node.component';
import { DiagramViewportToolbarComponent } from '../../shared/diagram/toolbar/diagram-viewport-toolbar.component';
import { EditorCreateGroupDialogComponent } from './components/editor-create-group-dialog/editor-create-group-dialog.component';
import { EditorGroupNodeComponent } from './components/editor-group-node/editor-group-node.component';
import {
  EditorGroupPanelComponent,
  type EditorGroupPanelContext,
  type EditorGroupPanelMember,
} from './components/editor-group-panel/editor-group-panel.component';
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
  toDiagramComponentType,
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
  buildEditorGroupPaletteItem,
  buildNewGroupPaletteItem,
  EDITOR_GROUP_TYPE,
  EDITOR_NEW_GROUP_MARKER,
  isEditorGroupData,
  type EditorGroupData,
  type EditorGroupPaletteItem,
} from './models/editor-group.models';
import {
  buildEditorPaletteItem,
  EDITOR_NODE_SIZE,
  EDITOR_NODE_TYPE,
  type EditorNodeData,
  type EditorPaletteItem,
} from './models/editor-node.models';
import { EditorCanvasSession } from './services/editor-canvas-session.service';
import { EditorGroupCanvasService } from './services/editor-group-canvas.service';
import { EditorGroupLayoutService } from './services/editor-group-layout.service';
import { EditorGroupMembershipService } from './services/editor-group-membership.service';
import { EditorNeighborhoodLoader } from './services/editor-neighborhood.loader';
import { refreshParallelEdgeStyles } from './services/editor-parallel-edges';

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
  groupId: number | null;
}

interface GroupListItem {
  groupId: number;
  name: string;
  paletteItem: EditorGroupPaletteItem;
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
    DiagramViewportToolbarComponent,
    EditorPropertyPanelComponent,
    EditorGroupPanelComponent,
    EditorCreateGroupDialogComponent,
    DeleteGroupDialogComponent,
    NuevoComponenteModalComponent,
  ],
  providers: [
    provideDiagramEngine(),
    EditorCanvasSession,
    EditorNeighborhoodLoader,
    EditorGroupMembershipService,
    EditorGroupCanvasService,
    EditorGroupLayoutService,
    ConfirmationService,
    {
      provide: DIAGRAM_NODE_EXPAND_HANDLER,
      useFactory: (session: EditorCanvasSession) => ({
        expandComponent: (componentId: string | number) => {
          const id = Number(componentId);
          if (Number.isFinite(id)) session.requestExpand(id);
        },
      }),
      deps: [EditorCanvasSession],
    },
    {
      provide: DIAGRAM_NODE_REMOVE_HANDLER,
      useFactory: (session: EditorCanvasSession) => ({
        removeComponent: (componentId: string | number) => {
          const id = Number(componentId);
          if (Number.isFinite(id)) session.requestRemove(id);
        },
      }),
      deps: [EditorCanvasSession],
    },
  ],
  templateUrl: './editor-dependencias.component.html',
  styleUrl: './editor-dependencias.component.css',
})
export class EditorDependenciasComponent implements OnInit {
  private readonly componentsService = inject(ComponentsService);
  private readonly componentGroupsService = inject(ComponentGroupsService);
  private readonly dependencyTypesService = inject(DependencyTypesService);
  private readonly dependenciesService = inject(DependenciesService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modelService = inject(NgDiagramModelService);
  private readonly groupsService = inject(NgDiagramGroupsService);
  private readonly selection = inject(NgDiagramSelectionService);
  private readonly viewport = inject(NgDiagramViewportService);
  private readonly layoutService = inject(DiagramLayoutService);
  private readonly neighborhoodLoader = inject(EditorNeighborhoodLoader);
  private readonly groupCanvas = inject(EditorGroupCanvasService);
  private readonly groupLayout = inject(EditorGroupLayoutService);
  private readonly membership = inject(EditorGroupMembershipService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);
  readonly session = inject(EditorCanvasSession);

  readonly componentTypeOptions = EDITOR_COMPONENT_TYPE_OPTIONS;
  readonly nodeSize = EDITOR_NODE_SIZE;
  readonly orientation = signal<'vertical' | 'horizontal'>('vertical');
  readonly orientationOptions = [
    { label: 'Vertical', value: 'vertical' as const },
    { label: 'Horizontal', value: 'horizontal' as const },
  ];
  readonly layoutBusy = signal(false);

  private readonly linking: Partial<LinkingConfig> = {
    validateConnection: (source, _sourcePort, target) => {
      if (!source || !target) return false;
      if (source.id === target.id) return false;
      if ('isGroup' in source && source.isGroup) return false;
      if ('isGroup' in target && target.isGroup) return false;
      if (source.type === EDITOR_GROUP_TYPE || target.type === EDITOR_GROUP_TYPE) return false;
      if (this.session.hasDraft()) return false;
      if (this.saving()) return false;
      return true;
    },
    temporaryEdgeDataBuilder: (edge) => ({
      ...edge,
      type: EDITOR_EDGE_TYPE,
      routing: edge.routing ?? 'orthogonal',
      sourcePort: undefined,
      sourceArrowhead: undefined,
      ...arrowheadsForFlowTipe('O'),
    }),
    finalEdgeDataBuilder: (edge) => {
      const draftId = editorDraftEdgeId();
      const data: EditorEdgeData = {
        label: 'Nueva dependencia',
        flowTipe: 'O',
        labelPosition: 0.5,
        parallelIndex: 0,
        parallelCount: 1,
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
        routingMode: 'auto',
        relinkable: false,
        sourcePort: undefined,
        targetPort: undefined,
        points: undefined,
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
    [EDITOR_NODE_TYPE, ComponentShapeNodeComponent],
    [EDITOR_GROUP_TYPE, EditorGroupNodeComponent],
  ]);
  readonly edgeTemplateMap = new NgDiagramEdgeTemplateMap([
    [EDITOR_EDGE_TYPE, DependencyEdgeComponent],
  ]);

  readonly catalogState = signal<CatalogViewState>('loading');
  readonly catalogError = signal('');
  readonly components = signal<CatalogListItem[]>([]);
  readonly groups = signal<GroupListItem[]>([]);
  readonly groupsState = signal<CatalogViewState>('loading');
  readonly groupsError = signal('');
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

  readonly groupPanelOpen = signal(false);
  readonly groupPanelContext = signal<EditorGroupPanelContext | null>(null);
  readonly groupPanelLoading = signal(false);
  readonly groupDeleting = signal(false);
  readonly groupRemoving = signal(false);

  readonly createGroupVisible = signal(false);
  readonly createGroupSaving = signal(false);
  readonly createGroupError = signal('');
  private pendingCreateGroupPosition: Point | null = null;
  private pendingCreatedGroupId: number | null = null;

  readonly createComponentVisible = signal(false);

  readonly deleteGroupVisible = signal(false);
  readonly deleteGroupError = signal('');
  readonly deleteGroupLoading = signal(false);
  readonly deleteGroupReady = signal(false);
  private readonly deleteGroupTarget = signal<{
    groupId: number;
    name: string;
    componentCount: number;
  } | null>(null);

  readonly newGroupPaletteItem = buildNewGroupPaletteItem();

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
    const groups = this.session.groupCount();
    const edges = this.session.edgeCount();
    const nodePart = nodes === 1 ? '1 componente' : `${nodes} componentes`;
    const groupPart = groups === 1 ? '1 grupo' : `${groups} grupos`;
    const edgePart = edges === 1 ? '1 dependencia' : `${edges} dependencias`;
    return `${nodePart} · ${groupPart} · ${edgePart}`;
  });

  readonly workspacePanelOpen = computed(
    () =>
      (this.panelOpen() && this.panelContext() != null)
      || (this.groupPanelOpen() && this.groupPanelContext() != null),
  );

  readonly deleteGroupName = computed(() => this.deleteGroupTarget()?.name ?? '');
  readonly deleteGroupComponentCount = computed(
    () => this.deleteGroupTarget()?.componentCount ?? 0,
  );

  constructor() {
    this.session.removeRequests$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((componentId) => {
      void this.removeComponentFromCanvas(componentId);
    });
    this.session.expandRequests$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((componentId) => {
      void this.expandComponent(componentId);
    });
    this.membership.membershipPersisted$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((groupIds) => {
        const openId = this.groupPanelContext()?.groupId;
        if (openId != null && groupIds.includes(openId)) {
          void this.refreshGroupPanelMembers(openId);
        }
      });
  }

  ngOnInit(): void {
    this.loadComponents();
    this.loadGroups();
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
    // No layout automático tras movimientos manuales; solo libera edges manuales residuales.
    this.layoutService.releaseManualEdges(event);
  }

  onNodeResizeEnded(event: NodeResizeEndedEvent): void {
    const node = event.node;
    if (!node || !('isGroup' in node) || !node.isGroup || !node.size) return;
    void this.groupLayout.markCustomSize(node.id, {
      width: node.size.width,
      height: node.size.height,
    });
  }

  layoutDirection(): DiagramLayoutDirection {
    return this.orientation() === 'horizontal' ? 'RIGHT' : 'DOWN';
  }

  async onOrientationChange(value: 'vertical' | 'horizontal'): Promise<void> {
    if (this.orientation() === value || this.layoutBusy()) return;
    this.orientation.set(value);
    this.layoutBusy.set(true);
    try {
      // Solo reflow visual de interiores de grupos; sin HTTP ni ELK top-level.
      await this.groupLayout.layoutAllExpandedGroups(this.layoutDirection());
    } finally {
      this.layoutBusy.set(false);
    }
  }

  async onToolbarReset(): Promise<void> {
    if (this.layoutBusy()) return;
    this.layoutBusy.set(true);
    try {
      await this.groupLayout.layoutAllExpandedGroups(this.layoutDirection());
    } finally {
      this.layoutBusy.set(false);
    }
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

    await ensureEdgesFloatingAuto(this.modelService, [edge.id]);
    await refreshParallelEdgeStyles(this.modelService, [edge.id]);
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
      this.closeGroupPanel();

      await this.openExistingEdge(selectedEdge);
      return;
    }

    const selectedGroup = event.selectedNodes.find(
      (node) => ('isGroup' in node && node.isGroup) || node.type === EDITOR_GROUP_TYPE,
    );
    if (selectedGroup && event.selectedNodes.length === 1 && event.selectedEdges.length === 0) {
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
      } else if (this.active?.mode === 'create') {
        await this.discardActive(false);
      } else {
        this.closePanelState();
      }

      await this.openGroupPanel(selectedGroup.id);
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
      this.closeGroupPanel();
      return;
    }

    if (this.panelOpen() && this.active?.mode === 'create') {
      await this.discardActive(true);
      this.closeGroupPanel();
      return;
    }

    if (this.panelOpen()) {
      this.closePanelState();
    }
    this.closeGroupPanel();
  }

  onGroupMembershipChanged(event: GroupMembershipChangedEvent): void {
    this.membership.onMembershipChanged(event);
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
        await refreshParallelEdgeStyles(this.modelService);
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
    if (('isGroup' in event.node && event.node.isGroup) || event.node.type === EDITOR_GROUP_TYPE) {
      await this.onGroupPaletteDropped(event);
      return;
    }

    const data = event.node.data as EditorNodeData;
    const componentId = data?.componentId;
    if (componentId == null || !Number.isFinite(componentId)) {
      await this.modelService.deleteNodes([event.node.id]);
      return;
    }

    const existingId = this.session.getNodeId(componentId);
    if (existingId) {
      await this.modelService.deleteNodes([event.node.id]);
      this.session.markCanvasIndependent(componentId);
      await this.focusNode(existingId);
      await this.ensureComponentInPersistedGroup(componentId, existingId);
      const status = this.session.getNeighborhoodStatus(componentId);
      if (status === 'idle' || status === 'error') {
        await this.neighborhoodLoader.loadNeighborhood(componentId, this.catalogLookup(), {
          forceNetwork: true,
        });
      }
      return;
    }

    this.session.registerNode(componentId, event.node.id);
    this.session.markCanvasIndependent(componentId);
    const persistedGroupId = this.resolveCatalogGroupId(componentId);
    this.session.setPersistedGroupId(componentId, persistedGroupId);

    const dropGroup = this.findGroupAt(event.dropPosition);
    if (dropGroup) {
      const dropGroupId = this.session.getGroupIdByNodeId(dropGroup.id) ?? null;
      await this.membership.joinDroppedComponent(event.node.id, componentId, dropGroup.id, {
        persist: dropGroupId !== persistedGroupId,
        persistedGroupId,
      });
    } else if (persistedGroupId != null && this.session.hasGroup(persistedGroupId)) {
      await this.membership.runSuppressed(async () => {
        const groupNodeId = this.session.getGroupNodeId(persistedGroupId);
        if (groupNodeId) {
          await this.groupsService.addToGroup(groupNodeId, [event.node.id]);
        }
      });
    }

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
    this.closeGroupPanel();

    const edgeIds = this.session.allEdgeIdsIncludingDraft();
    const nodeIds = this.session.allDiagramNodeIds();
    await this.membership.runSuppressed(async () => {
      this.session.clear();
      if (!this.diagramReady()) return;
      if (edgeIds.length > 0) {
        await this.modelService.deleteEdges(edgeIds);
      }
      if (nodeIds.length > 0) {
        await this.modelService.deleteNodes(nodeIds);
      }
    });
  }

  async onCreateGroupConfirm(name: string): Promise<void> {
    if (this.createGroupSaving()) return;
    const trimmed = toCatalogUpperCase(name).trim();
    if (!trimmed || trimmed.length > 200) {
      this.createGroupError.set('El nombre es obligatorio y no puede exceder 200 caracteres.');
      return;
    }

    const position = this.pendingCreateGroupPosition ?? { x: 120, y: 120 };
    this.createGroupSaving.set(true);
    this.createGroupError.set('');

    try {
      const groupId = await this.persistCreatedGroup(trimmed);
      let recovered = false;
      try {
        const group = await this.loadCreatedGroup(groupId);
        recovered = true;
        const groupName = String(group.name ?? '').trim();
        if (!groupName) {
          throw new Error('La respuesta del grupo no incluye nombre válido.');
        }

        const nodeId = await this.groupCanvas.addEmptyGroup(group.id, groupName, position);
        this.upsertGroupListItem({ id: group.id, name: groupName });
        this.createGroupVisible.set(false);
        this.pendingCreateGroupPosition = null;
        this.pendingCreatedGroupId = null;
        this.createGroupError.set('');
        await this.focusNode(nodeId);
        this.toast.success('Grupo creado correctamente');
      } catch (error: unknown) {
        if (!recovered) {
          this.createGroupError.set(
            'El grupo se creó, pero no fue posible recuperar su información.',
          );
          this.loadGroups();
        } else {
          this.createGroupError.set(this.resolveGroupError(error, 'create'));
          this.loadGroups();
        }
      }
    } catch (error: unknown) {
      this.createGroupError.set(this.resolveGroupError(error, 'create'));
    } finally {
      this.createGroupSaving.set(false);
    }
  }

  onCreateGroupCancel(): void {
    if (this.createGroupSaving()) return;
    this.createGroupVisible.set(false);
    this.createGroupError.set('');
    this.pendingCreateGroupPosition = null;
    if (this.pendingCreatedGroupId != null) {
      this.pendingCreatedGroupId = null;
      this.loadGroups();
    }
  }

  openCreateComponent(): void {
    this.createComponentVisible.set(true);
  }

  closeCreateComponent(): void {
    this.createComponentVisible.set(false);
  }

  onCreateComponentSaved(created: CatalogComponent[]): void {
    this.createComponentVisible.set(false);
    for (const row of created) {
      this.upsertComponentListItem(row);
    }
  }

  async onRemoveGroupFromCanvas(): Promise<void> {
    const ctx = this.groupPanelContext();
    if (!ctx || this.groupDeleting() || this.groupRemoving() || this.deleteGroupLoading()) {
      return;
    }

    this.groupRemoving.set(true);
    try {
      await this.removeGroupFromCanvasSession(ctx.groupId);
    } finally {
      this.groupRemoving.set(false);
    }
  }

  async onDeleteGroupRequest(): Promise<void> {
    const ctx = this.groupPanelContext();
    if (!ctx || this.groupDeleting() || this.groupRemoving() || this.deleteGroupLoading()) return;

    this.deleteGroupError.set('');
    this.deleteGroupReady.set(false);
    this.deleteGroupTarget.set(null);
    this.deleteGroupLoading.set(true);
    this.deleteGroupVisible.set(true);

    try {
      const [group, members] = await Promise.all([
        firstValueFrom(this.componentGroupsService.getGroup(ctx.groupId)),
        firstValueFrom(this.componentGroupsService.getGroupComponents(ctx.groupId)),
      ]);

      const name = String(group?.name ?? '').trim();
      if (!name || group?.id == null || !Number.isFinite(group.id)) {
        throw new Error('La respuesta del grupo no incluye nombre válido.');
      }

      const memberList = Array.isArray(members) ? members : [];
      const componentCount = memberList.filter(
        (row) => row.componentId != null && Number.isFinite(row.componentId),
      ).length;

      this.deleteGroupTarget.set({
        groupId: group.id,
        name,
        componentCount,
      });
      this.deleteGroupReady.set(true);
    } catch (error: unknown) {
      this.deleteGroupReady.set(false);
      this.deleteGroupTarget.set(null);
      this.deleteGroupError.set(this.resolveGroupError(error, 'load'));
    } finally {
      this.deleteGroupLoading.set(false);
    }
  }

  onDeleteGroupCancel(): void {
    if (this.groupDeleting()) return;
    this.deleteGroupVisible.set(false);
    this.deleteGroupError.set('');
    this.deleteGroupReady.set(false);
    this.deleteGroupLoading.set(false);
    this.deleteGroupTarget.set(null);
  }

  async onDeleteGroupConfirm(): Promise<void> {
    const target = this.deleteGroupTarget();
    if (
      !target
      || !this.deleteGroupReady()
      || this.groupDeleting()
      || this.groupRemoving()
      || this.deleteGroupLoading()
    ) {
      return;
    }

    this.groupDeleting.set(true);
    this.deleteGroupError.set('');

    try {
      // Miembros persistidos (incluidos no visibles) ya consultados al abrir el modal.
      const members = await firstValueFrom(
        this.componentGroupsService.getGroupComponents(target.groupId),
      );
      const memberIds = (Array.isArray(members) ? members : [])
        .map((row) => row.componentId)
        .filter((id): id is number => id != null && Number.isFinite(id));

      await firstValueFrom(this.componentGroupsService.deleteGroup(target.groupId));

      await this.membership.runSuppressed(async () => {
        const groupNodeId = this.session.getGroupNodeId(target.groupId) ?? `group-${target.groupId}`;
        const canvasMemberNodeIds = memberIds
          .map((id) => this.session.getNodeId(id))
          .filter((id): id is string => !!id);
        const edgeIds = new Set<string>();
        for (const componentId of memberIds) {
          for (const edgeId of this.session.unregisterNode(componentId)) {
            edgeIds.add(edgeId);
          }
        }
        this.session.unregisterGroup(target.groupId);
        this.session.clearPersistedGroupIds(memberIds);

        if (edgeIds.size > 0) {
          await this.modelService.deleteEdges([...edgeIds]).catch(() => undefined);
        }
        const nodesToDelete = [...canvasMemberNodeIds, groupNodeId];
        if (nodesToDelete.length > 0) {
          await this.modelService.deleteNodes([...new Set(nodesToDelete)]).catch(() => undefined);
        }
      });

      this.groups.update((rows) => rows.filter((row) => row.groupId !== target.groupId));
      this.loadComponents();
      this.closeGroupPanel();
      this.deleteGroupVisible.set(false);
      this.deleteGroupReady.set(false);
      this.deleteGroupTarget.set(null);
      await this.guardedSelect([]);
      this.toast.success('Grupo eliminado correctamente');
    } catch (error: unknown) {
      this.deleteGroupError.set(this.resolveGroupError(error, 'delete'));
    } finally {
      this.groupDeleting.set(false);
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
      routing: 'orthogonal',
      routingMode: 'auto',
      relinkable: false,
      ...arrows,
      data: {
        label: typeName,
        flowTipe,
        labelPosition: draftEdge?.data?.labelPosition ?? 0.5,
        parallelIndex: draftEdge?.data?.parallelIndex ?? 0,
        parallelCount: draftEdge?.data?.parallelCount ?? 1,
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
    await ensureEdgesFloatingAuto(this.modelService, [persistedId]);
    await refreshParallelEdgeStyles(this.modelService, [persistedId]);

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
      if (this.diagramReady()) {
        await refreshParallelEdgeStyles(this.modelService);
      }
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

  private async removeGroupFromCanvasSession(groupId: number): Promise<void> {
    if (this.active?.mode === 'create') {
      await this.discardActive(false);
    } else if (this.panelOpen()) {
      this.closePanelState();
    }
    this.closeGroupPanel();

    const result = await this.groupCanvas.removeGroupFromCanvas(groupId);
    const removedNodeIds = new Set(result.removedNodeIds);

    const draftId = this.session.draftEdgeId();
    if (draftId) {
      const draftEdge = this.modelService.getEdgeById(draftId) as Edge | undefined;
      if (
        draftEdge
        && (removedNodeIds.has(draftEdge.source) || removedNodeIds.has(draftEdge.target))
      ) {
        this.session.clearDraft();
        if (this.diagramReady()) {
          await this.modelService.deleteEdges([draftId]).catch(() => undefined);
        }
      }
    }

    if (this.diagramReady()) {
      if (result.removedEdgeIds.length > 0) {
        await refreshParallelEdgeStyles(this.modelService);
      }
      await this.guardedSelect([]);
    }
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
      await refreshParallelEdgeStyles(this.modelService);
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

  private async persistCreatedGroup(name: string): Promise<number> {
    if (this.pendingCreatedGroupId != null) {
      return this.pendingCreatedGroupId;
    }

    const created = await firstValueFrom(
      this.componentGroupsService.createGroup({ name: toCatalogUpperCase(name).trim() }),
    );
    const groupId = created?.id;
    if (groupId == null || !Number.isFinite(groupId)) {
      throw new Error('La respuesta no incluye id de grupo.');
    }
    this.pendingCreatedGroupId = groupId;
    return groupId;
  }

  private async loadCreatedGroup(id: number): Promise<ComponentGroup> {
    const asCreatedGroup = (group: ComponentGroup | undefined): ComponentGroup | null => {
      const name = String(group?.name ?? '').trim();
      if (group?.id !== id || !name) return null;
      return { id, name };
    };

    try {
      const loaded = asCreatedGroup(await firstValueFrom(this.componentGroupsService.getGroup(id)));
      if (loaded) return loaded;
    } catch {
      // Reintenta la consulta del grupo persistido.
    }

    try {
      const retried = asCreatedGroup(await firstValueFrom(this.componentGroupsService.getGroup(id)));
      if (retried) return retried;
    } catch {
      // Recupera el grupo desde el listado para no repetir el POST.
    }

    const groups = await firstValueFrom(this.componentGroupsService.getGroups());
    const found = asCreatedGroup(
      (Array.isArray(groups) ? groups : []).find((group) => group?.id === id),
    );
    if (found) return found;
    throw new Error('No fue posible recuperar el grupo creado.');
  }

  private loadGroups(): void {
    this.groupsState.set('loading');
    this.groupsError.set('');

    this.componentGroupsService.getGroups().subscribe({
      next: (rows) => {
        const list = (Array.isArray(rows) ? rows : [])
          .map((row) => this.toGroupListItem(row))
          .filter((row): row is GroupListItem => row !== null)
          .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
        this.groups.set(list);
        this.groupsState.set('ready');
      },
      error: (error: unknown) => {
        this.groups.set([]);
        this.groupsState.set('error');
        this.groupsError.set(this.resolveGroupError(error, 'load'));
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

  private async onGroupPaletteDropped(event: PaletteItemDroppedEvent): Promise<void> {
    const data = event.node.data;
    if (!isEditorGroupData(data)) {
      await this.modelService.deleteNodes([event.node.id]);
      return;
    }

    const dropPosition = event.dropPosition ?? event.node.position;
    await this.modelService.deleteNodes([event.node.id]);

    if (data.groupId === EDITOR_NEW_GROUP_MARKER) {
      this.pendingCreateGroupPosition = dropPosition;
      this.pendingCreatedGroupId = null;
      this.createGroupError.set('');
      this.createGroupVisible.set(true);
      return;
    }

    if (this.session.hasGroup(data.groupId)) {
      const existingId = this.session.getGroupNodeId(data.groupId);
      if (existingId) await this.focusNode(existingId);
      return;
    }

    try {
      const members = await firstValueFrom(
        this.componentGroupsService.getGroupComponents(data.groupId),
      );
      const nodeId = await this.groupCanvas.loadExistingGroup({
        groupId: data.groupId,
        name: data.name,
        position: dropPosition,
        members: Array.isArray(members) ? members : [],
        catalog: this.catalogLookup(),
        catalogById: this.componentsById(),
        direction: this.layoutDirection(),
      });
      await this.focusNode(nodeId);
    } catch (error: unknown) {
      this.toast.error('No se pudo cargar el grupo', this.resolveGroupError(error, 'load'));
    }
  }

  private findGroupAt(position: Point) {
    return this.modelService
      .getNodesInRange(position, 1)
      .filter((node) => ('isGroup' in node && node.isGroup) || node.type === EDITOR_GROUP_TYPE)
      .sort((a, b) => (b.computedZIndex ?? 0) - (a.computedZIndex ?? 0))[0] ?? null;
  }

  private resolveCatalogGroupId(componentId: number): number | null {
    const raw = this.componentsById().get(componentId);
    const groupId = raw?.groupId;
    return groupId != null && Number.isFinite(groupId) ? groupId : null;
  }

  private async ensureComponentInPersistedGroup(
    componentId: number,
    nodeId: string,
  ): Promise<void> {
    const persistedGroupId =
      this.session.getPersistedGroupId(componentId) ?? this.resolveCatalogGroupId(componentId);
    this.session.setPersistedGroupId(componentId, persistedGroupId);
    if (persistedGroupId == null || !this.session.hasGroup(persistedGroupId)) return;

    const groupNodeId = this.session.getGroupNodeId(persistedGroupId);
    if (!groupNodeId) return;
    const node = this.modelService.getNodeById(nodeId);
    if (node?.groupId === groupNodeId) return;

    await this.membership.runSuppressed(async () => {
      await this.groupsService.addToGroup(groupNodeId, [nodeId]);
    });
  }

  private async openGroupPanel(nodeId: string): Promise<void> {
    const node = this.modelService.getNodeById(nodeId);
    const data = node?.data as EditorGroupData | undefined;
    const groupId = data?.groupId ?? this.session.getGroupIdByNodeId(nodeId);
    if (groupId == null || !Number.isFinite(groupId)) {
      this.closeGroupPanel();
      return;
    }

    this.groupPanelOpen.set(true);
    this.groupPanelContext.set({
      groupId,
      name: data?.name ?? `Grupo ${groupId}`,
      members: [],
    });
    await this.refreshGroupPanelMembers(groupId);
  }

  private async refreshGroupPanelMembers(groupId: number): Promise<void> {
    this.groupPanelLoading.set(true);
    try {
      const members = await firstValueFrom(
        this.componentGroupsService.getGroupComponents(groupId),
      );
      const mapped: EditorGroupPanelMember[] = (Array.isArray(members) ? members : [])
        .map((row) => this.toGroupPanelMember(row))
        .filter((row): row is EditorGroupPanelMember => row !== null)
        .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));

      const current = this.groupPanelContext();
      if (!current || current.groupId !== groupId) return;
      this.groupPanelContext.set({ ...current, members: mapped });
    } catch (error: unknown) {
      this.toast.error('No se pudieron cargar los componentes del grupo', this.resolveGroupError(error, 'load'));
    } finally {
      this.groupPanelLoading.set(false);
    }
  }

  private closeGroupPanel(): void {
    this.groupPanelOpen.set(false);
    this.groupPanelContext.set(null);
    this.groupPanelLoading.set(false);
  }

  private toGroupPanelMember(row: CatalogComponent): EditorGroupPanelMember | null {
    const componentId = row.componentId;
    if (componentId == null || !Number.isFinite(componentId)) return null;
    const componentType = String(row.componentType ?? '')
      .trim()
      .toUpperCase() as ComponentType;
    if (!(componentType in EDITOR_COMPONENT_TYPE_LABELS)) return null;
    const name = String(row.name ?? '').trim() || 'Sin nombre';
    return {
      componentId,
      name,
      typeLabel: editorTypeLabel(componentType),
      componentType,
      icon: editorTypeIcon(componentType),
      acronym: editorDisplayAcronym(name, row.acronym),
    };
  }

  private toGroupListItem(row: ComponentGroup): GroupListItem | null {
    const groupId = row.id;
    if (groupId == null || !Number.isFinite(groupId)) return null;
    const name = String(row.name ?? '').trim() || `Grupo ${groupId}`;
    return {
      groupId,
      name,
      paletteItem: buildEditorGroupPaletteItem({ groupId, name }),
    };
  }

  private upsertGroupListItem(row: ComponentGroup): void {
    const item = this.toGroupListItem(row);
    if (!item) return;
    this.groups.update((current) => {
      const next = current.filter((entry) => entry.groupId !== item.groupId);
      next.push(item);
      return next.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    });
  }

  private upsertComponentListItem(row: CatalogComponent): void {
    const item = this.toListItem(row);
    if (!item) return;
    this.components.update((current) => {
      const next = current.filter((entry) => entry.componentId !== item.componentId);
      next.push(item);
      return next.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    });
    if (this.catalogState() !== 'ready') {
      this.catalogState.set('ready');
      this.catalogError.set('');
    }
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
    const groupId =
      row.groupId != null && Number.isFinite(row.groupId) ? Number(row.groupId) : null;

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
        componentType: toDiagramComponentType(componentType),
        acronym,
        icon,
      }),
      raw: row,
      groupId,
    };
  }

  private resolveGroupError(
    error: unknown,
    action: 'create' | 'delete' | 'load',
  ): string {
    if (error instanceof HttpErrorResponse) {
      const msg = (error.error as { msg?: string } | null)?.msg;
      if (typeof msg === 'string' && msg.trim()) return msg.trim();
      if (error.status === 0) return 'No fue posible conectar con el servicio de grupos.';
      if (error.status === 403) return 'No tienes autorización para esta operación.';
      if (error.status === 404) {
        return action === 'create'
          ? 'No fue posible crear el grupo.'
          : 'El grupo no existe o ya fue eliminado.';
      }
      if (error.status === 409) return 'Ya existe un grupo con ese nombre.';
      if (error.status === 400) return 'Datos inválidos. Revisa el nombre del grupo.';
    }
    if (action === 'delete') return 'No fue posible eliminar el grupo.';
    if (action === 'create') return 'No fue posible crear el grupo.';
    return 'No fue posible consultar los grupos.';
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
