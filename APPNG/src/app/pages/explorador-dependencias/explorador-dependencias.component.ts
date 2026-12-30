import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  HostListener,
  Input,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AutoComplete, AutoCompleteCompleteEvent, AutoCompleteSelectEvent } from 'primeng/autocomplete';
import { catchError, EMPTY, Subject, switchMap, take } from 'rxjs';
import { ToastService } from '../../core/toast.service';
import {
  ComponentCardDetails,
  DependencyExplorerService,
  DependencyTreeNode,
} from '../../core/dependency-explorer.service';
import { MockRecord } from '../../core/catalog-store.service';
import { CatalogHeaderComponent } from '../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../shared/catalog/catalog-state.component';
import { SearchableSelectComponent } from '../../shared/ui/searchable-select/searchable-select.component';
import { SearchableSelectOption } from '../../shared/ui/searchable-select/searchable-select.models';
import { ComponentType } from '../../modules/catalogo-principal/components/componentes/models/component.model';
import { DependencyExplorerApiService } from './dependency-explorer-api.service';
import { DependencyConnectionsDirective } from './dependency-connections.directive';
import { DependencyGraphConnectionsDirective } from './dependency-graph-connections.directive';
import {
  DependencyExplorerComponent,
  DependencyExplorerOption,
  DependencyExplorerResponse,
  DependencyExplorerSubtype,
} from './models/dependency-explorer-option.model';

interface DiagramNode {
  id: string;
  component: MockRecord;
  depth: number;
  offsetX: number;
  offsetY: number;
  loading: boolean;
  loaded: boolean;
  failed: boolean;
  dragging: boolean;
}

interface DiagramEdge {
  originId: string;
  targetId: string;
  dependency: MockRecord;
}

@Component({
  selector: 'app-explorador-dependencias',
  imports: [
    CommonModule,
    FormsModule,
    CatalogHeaderComponent,
    CatalogStateComponent,
    DependencyConnectionsDirective,
    DependencyGraphConnectionsDirective,
    SearchableSelectComponent,
    AutoComplete,
  ],
  templateUrl: './explorador-dependencias.component.html',
  styleUrls: ['./explorador-dependencias.component.css', './dependency-connections.css', './diagram-card.css'],
})
export class ExploradorDependenciasComponent implements OnInit {
  @Input() diagramMode = false;
  private readonly api = inject(DependencyExplorerApiService);
  private readonly toastService = inject(ToastService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild(DependencyGraphConnectionsDirective)
  private diagramConnections?: DependencyGraphConnectionsDirective;

  readonly components = signal<MockRecord[]>([]);
  selectedId = '';
  root: DependencyTreeNode | null = null;
  loadingComponents = false;
  readonly componentTypes: ComponentType[] = ['API', 'SYSTEM', 'DATABASE', 'INFRASTRUCTURE'];
  selectedType: ComponentType = 'API';
  searchValue: string | DependencyExplorerOption | null = null;
  suggestions: DependencyExplorerOption[] = [];
  private readonly searchRequests = new Subject<{ type: ComponentType; name: string } | null>();
  private readonly detailCache = new Map<string, ComponentCardDetails>();
  private readonly responseCache = new Map<string, DependencyExplorerResponse>();
  private readonly expandedDetails = new Set<string>();
  private initialComponentId = '';
  diagramNodes: DiagramNode[] = [];
  diagramEdges: DiagramEdge[] = [];
  diagramLoading = false;
  private readonly diagramNodeById = new Map<string, DiagramNode>();
  private readonly diagramVisited = new Set<string>();
  private diagramPendingRequests = 0;
  private diagramWaitingForRender = false;
  private activeDiagramDrag: {
    nodeId: string;
    pointerId: number;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
  } | null = null;

  get diagramRows(): DiagramNode[][] {
    const rows: DiagramNode[][] = [];
    for (const node of this.diagramNodes) {
      (rows[node.depth] ??= []).push(node);
    }
    return rows;
  }

  hasDiagramDependencies(componentId: string): boolean {
    return this.diagramEdges.some((edge) => edge.originId === componentId);
  }

  readonly componentOptions = computed<SearchableSelectOption[]>(() =>
    this.components().map((component) => {
      const typeLabel = this.explorer.componentType(component);
      const name = String(component['name'] ?? '');
      const acronym = String(component['acronym'] ?? '');
      return {
        value: String(component['component_id'] ?? ''),
        label: name,
        group: typeLabel,
        searchText: `${acronym} ${typeLabel}`,
      };
    }),
  );

  constructor(readonly explorer: DependencyExplorerService) {}

  ngOnInit(): void {
    this.searchRequests.pipe(
      switchMap((search) => {
        if (!search) return EMPTY;
        return this.api.getComponentsByName(search.type, search.name).pipe(
          catchError((error: HttpErrorResponse) => {
            this.suggestions = [];
            this.toastService.error('No se pudieron buscar los componentes', this.resolveErrorMessage(error));
            this.changeDetector.markForCheck();
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((components) => {
      this.suggestions = components;
      this.changeDetector.markForCheck();
    });
    this.route.queryParamMap.pipe(take(1)).subscribe((params) => {
      this.initialComponentId = params.get('componentId') ?? '';
      if (this.diagramMode) {
        this.loadComponents();
      } else if (this.initialComponentId) {
        this.selectedId = this.initialComponentId;
        this.selectComponent(this.initialComponentId);
      }
    });
  }

  onSearchValueChange(value: string | DependencyExplorerOption | null): void {
    this.searchValue = value;
    this.searchRequests.next(null);
    this.suggestions = [];
    if (typeof value === 'string' || value === null) {
      this.initialComponentId = '';
      if (this.selectedId) this.onComponentSelected(null);
    }
  }

  onTypeChange(type: ComponentType): void {
    this.selectedType = type;
    this.onSearchValueChange(null);
  }

  searchComponents(event: AutoCompleteCompleteEvent): void {
    const name = event.query.trim();
    if (event.query === this.searchValue && name.length >= 3 && name.length <= 200) {
      this.searchRequests.next({ type: this.selectedType, name });
    } else {
      this.suggestions = [];
    }
  }

  onSearchSelection(event: AutoCompleteSelectEvent): void {
    const component: DependencyExplorerOption = event.value;
    this.onComponentSelected(component.componentId);
  }

  String(value: unknown): string {
    return String(value ?? '');
  }

  onComponentSelected(value: string | number | null): void {
    const id = value == null || value === '' ? '' : String(value);
    this.selectedId = id;
    this.selectComponent(id);
  }

  selectComponent(id: string): void {
    this.detailCache.clear();
    this.responseCache.clear();
    this.expandedDetails.clear();
    this.root = null;
    this.diagramNodes = [];
    this.diagramEdges = [];
    this.diagramNodeById.clear();
    this.diagramVisited.clear();
    this.activeDiagramDrag = null;
    this.diagramLoading = false;
    this.diagramPendingRequests = 0;
    this.diagramWaitingForRender = false;
    if (!id) return;

    const componentId = Number(id);
    if (!Number.isInteger(componentId) || componentId <= 0) return;

    this.diagramLoading = this.diagramMode;
    this.diagramPendingRequests = this.diagramMode ? 1 : 0;
    this.loadingComponents = true;
    this.api.getComponent(componentId).subscribe({
      next: (response) => {
        this.loadingComponents = false;
        if (this.selectedId !== id) {
          this.changeDetector.markForCheck();
          return;
        }
        this.cacheResponse(response);
        if (!this.diagramMode && this.initialComponentId === id) {
          this.searchValue = response.component;
          if (this.componentTypes.includes(response.component.componentType)) {
            this.selectedType = response.component.componentType;
          }
          this.initialComponentId = '';
        }
        this.root = this.explorer.createRoot(this.toComponentRecord(response.component));
        if (this.diagramMode) {
          const rootNode = this.addDiagramNode(response.component, 0);
          rootNode.loading = false;
          rootNode.loaded = true;
          this.diagramVisited.add(rootNode.id);
          this.loadDiagramBranches(response, rootNode, id);
        }
        this.changeDetector.markForCheck();
        this.completeDiagramRequest();
      },
      error: (error: HttpErrorResponse) => {
        this.loadingComponents = false;
        if (this.selectedId !== id) {
          this.changeDetector.markForCheck();
          return;
        }
        this.toastService.error(
          'No se pudo cargar el componente',
          this.resolveErrorMessage(error),
        );
        this.diagramPendingRequests = 0;
        this.diagramLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  toggle(node: DependencyTreeNode): void {
    if (node.cycle || node.loading) return;
    if (node.children !== null) {
      node.children = null;
      node.expanded = false;
      return;
    }

    const componentId = String(node.component['component_id']);
    const cachedResponse = this.responseCache.get(componentId);
    if (cachedResponse) {
      this.expandNode(node, cachedResponse);
      return;
    }

    node.loading = true;
    this.api.getComponent(Number(componentId)).subscribe({
      next: (response) => {
        node.loading = false;
        this.cacheResponse(response);
        node.component = this.toComponentRecord(response.component);
        this.expandNode(node, response);
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        node.loading = false;
        this.toastService.error(
          'No se pudieron cargar las dependencias',
          this.resolveErrorMessage(error),
        );
        this.changeDetector.markForCheck();
      },
    });
  }

  toggleDetails(node: DependencyTreeNode): void {
    if (this.expandedDetails.has(node.path)) {
      this.expandedDetails.delete(node.path);
    } else {
      this.expandedDetails.add(node.path);
    }
    this.changeDetector.markForCheck();
  }

  detailsOpen(node: DependencyTreeNode): boolean {
    return this.expandedDetails.has(node.path);
  }

  startDiagramDrag(event: PointerEvent, node: DiagramNode): void {
    if (event.button !== 0 || this.activeDiagramDrag) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.activeDiagramDrag = {
      nodeId: node.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: node.offsetX,
      offsetY: node.offsetY,
    };
    node.dragging = true;
  }

  moveDiagramDrag(event: PointerEvent, node: DiagramNode): void {
    const drag = this.activeDiagramDrag;
    if (!drag || drag.nodeId !== node.id || drag.pointerId !== event.pointerId) return;
    node.offsetX = drag.offsetX + event.clientX - drag.startX;
    node.offsetY = drag.offsetY + event.clientY - drag.startY;
    this.diagramConnections?.redraw();
  }

  endDiagramDrag(event: PointerEvent): void {
    const drag = this.activeDiagramDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const node = this.diagramNodeById.get(drag.nodeId);
    if (node) node.dragging = false;
    this.activeDiagramDrag = null;
    this.diagramConnections?.redraw();
  }

  moveDiagramByKeyboard(event: KeyboardEvent, node: DiagramNode): void {
    const movement = 12;
    const offsets: Record<string, [number, number]> = {
      ArrowUp: [0, -movement],
      ArrowDown: [0, movement],
      ArrowLeft: [-movement, 0],
      ArrowRight: [movement, 0],
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    node.offsetX += offset[0];
    node.offsetY += offset[1];
    this.diagramConnections?.redraw();
  }

  onDiagramDrawn(): void {
    if (!this.diagramWaitingForRender || this.diagramPendingRequests > 0) return;
    this.diagramWaitingForRender = false;
    this.diagramLoading = false;
    this.changeDetector.markForCheck();
  }

  printDiagram(): void {
    if (!this.diagramMode || this.diagramLoading || this.diagramNodes.length === 0) return;
    document.body.classList.add('printing-component-diagram');
    try {
      window.print();
    } finally {
      document.body.classList.remove('printing-component-diagram');
    }
  }

  @HostListener('window:beforeprint')
  prepareDiagramForPrint(): void {
    if (this.diagramMode && !this.diagramLoading) {
      this.diagramConnections?.redrawImmediately();
    }
  }

  detailsFor(component: MockRecord): ComponentCardDetails {
    const id = String(component['component_id']);
    const cached = this.detailCache.get(id);
    if (cached) return cached;
    const details = this.explorer.details(component);
    this.detailCache.set(id, details);
    return details;
  }

  initials(name: string): string {
    return name.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase();
  }

  readable(value: string): string {
    return value.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  componentImage(component: MockRecord): string | null {
    switch (component['component_type']) {
      case 'DATABASE': return 'assets/database.png';
      case 'SYSTEM': return 'assets/system.png';
      case 'API': return 'assets/api.png';
      case 'INFRASTRUCTURE':
      case 'INFRAESTRUCTURE': return 'assets/server.png';
      default: return null;
    }
  }

  private loadComponents(): void {
    this.loadingComponents = true;
    this.api.getComponents().subscribe({
      next: (components) => {
        this.components.set(
          components.map((component) => ({
            _mockId: `api-${component.componentId}`,
            component_id: component.componentId,
            component_type: component.componentType,
            component_type_label: component.componentTypeLabel,
            name: component.name,
            acronym: component.acronym ?? '',
            description: '',
            is_active: component.isActive,
          })),
        );
        this.loadingComponents = false;
        if (
          this.initialComponentId &&
          this.components().some(
            (component) =>
              String(component['component_id']) === this.initialComponentId,
          )
        ) {
          this.selectedId = this.initialComponentId;
          this.selectComponent(this.initialComponentId);
          this.initialComponentId = '';
          return;
        }
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.components.set([]);
        this.loadingComponents = false;
        this.toastService.error(
          'No se pudieron cargar los componentes',
          this.resolveErrorMessage(error),
        );
        this.changeDetector.markForCheck();
      },
    });
  }

  private resolveErrorMessage(error: HttpErrorResponse): string {
    if (error instanceof Error) {
      return error.message;
    }
    if (error.status === 0) {
      return 'No fue posible conectar con la API en localhost.';
    }
    if (typeof error.error?.['message'] === 'string') {
      return error.error['message'];
    }
    return `La API respondió con el estado ${error.status}.`;
  }

  private cacheResponse(response: DependencyExplorerResponse): void {
    const componentId = String(response.component.componentId);
    this.responseCache.set(componentId, response);
    this.detailCache.set(componentId, this.toCardDetails(response.component));
    for (const dependency of response.outgoingDependencies) {
      const target = dependency.targetComponent;
      this.detailCache.set(String(target.componentId), this.toCardDetails(target));
    }
  }

  private expandNode(node: DependencyTreeNode, response: DependencyExplorerResponse): void {
    const currentId = String(node.component['component_id']);
    node.children = response.outgoingDependencies.map((dependency) => {
      const target = dependency.targetComponent;
      const targetId = String(target.componentId);
      const pathIds = node.path.split('/').map((segment) => segment.split(':').at(-1));
      return {
        component: this.toComponentRecord(target),
        dependency: {
          _mockId: `api-dependency-${dependency.dependencyId}`,
          dependency_id: dependency.dependencyId,
          flow_tipe: dependency.flowTipe ?? null,
          origin_component_id: Number(currentId),
          target_component_id: target.componentId,
          dependency_type_id: dependency.dependencyType.dependencyTypeId,
          dependency_type_code: dependency.dependencyType.typeCode,
          dependency_type_name: dependency.dependencyType.typeName,
          dependency_scope: dependency.dependencyScope,
          criticality: dependency.criticality,
          description: dependency.description,
          created_at: dependency.createdAt,
        },
        path: `${node.path}/${dependency.dependencyId}:${targetId}`,
        children: null,
        expanded: false,
        cycle: pathIds.includes(targetId) || currentId === targetId,
      };
    });
    node.expanded = true;
  }

  private loadDiagramBranches(
    response: DependencyExplorerResponse,
    origin: DiagramNode,
    selectedId: string,
  ): void {
    for (const dependency of response.outgoingDependencies) {
      const target = dependency.targetComponent;
      const targetId = String(target.componentId);
      this.diagramEdges.push({
        originId: String(response.component.componentId),
        targetId,
        dependency: this.toDependencyRecord(dependency, response.component.componentId),
      });

      let targetNode = this.diagramNodeById.get(targetId);
      if (!targetNode) {
        targetNode = this.addDiagramNode(target, origin.depth + 1);
      }

      if (this.diagramVisited.has(targetId)) continue;
      this.diagramVisited.add(targetId);
      targetNode.loading = true;
      this.diagramPendingRequests++;
      this.api.getComponent(target.componentId).subscribe({
        next: (branchResponse) => {
          if (this.selectedId !== selectedId) return;
          this.cacheResponse(branchResponse);
          targetNode!.component = this.toComponentRecord(branchResponse.component);
          targetNode!.loading = false;
          targetNode!.loaded = true;
          this.loadDiagramBranches(branchResponse, targetNode!, selectedId);
          this.changeDetector.markForCheck();
          this.completeDiagramRequest();
        },
        error: (error: HttpErrorResponse) => {
          if (this.selectedId !== selectedId) return;
          targetNode!.loading = false;
          targetNode!.failed = true;
          this.toastService.error(
            'No se pudieron cargar las dependencias',
            this.resolveErrorMessage(error),
          );
          this.changeDetector.markForCheck();
          this.completeDiagramRequest();
        },
      });
    }
  }

  private completeDiagramRequest(): void {
    if (!this.diagramMode || this.diagramPendingRequests === 0) return;
    this.diagramPendingRequests--;
    if (this.diagramPendingRequests > 0) return;
    if (!this.root || this.diagramNodes.length === 0) {
      this.diagramLoading = false;
      return;
    }

    this.diagramWaitingForRender = true;
    this.changeDetector.markForCheck();
    this.diagramConnections?.redraw();
  }

  private addDiagramNode(
    component: DependencyExplorerComponent,
    depth: number,
  ): DiagramNode {
    const id = String(component.componentId);
    const node: DiagramNode = {
      id,
      component: this.toComponentRecord(component),
      depth,
      offsetX: 0,
      offsetY: 0,
      loading: false,
      loaded: false,
      failed: false,
      dragging: false,
    };
    this.diagramNodes.push(node);
    this.diagramNodeById.set(id, node);
    return node;
  }

  private toDependencyRecord(
    dependency: DependencyExplorerResponse['outgoingDependencies'][number],
    originComponentId: number,
  ): MockRecord {
    return {
      _mockId: `api-dependency-${dependency.dependencyId}`,
      dependency_id: dependency.dependencyId,
      flow_tipe: dependency.flowTipe ?? null,
      origin_component_id: originComponentId,
      target_component_id: dependency.targetComponent.componentId,
      dependency_type_id: dependency.dependencyType.dependencyTypeId,
      dependency_type_code: dependency.dependencyType.typeCode,
      dependency_type_name: dependency.dependencyType.typeName,
      dependency_scope: dependency.dependencyScope,
      criticality: dependency.criticality,
      description: dependency.description,
      created_at: dependency.createdAt,
    };
  }

  private toComponentRecord(component: DependencyExplorerComponent): MockRecord {
    return {
      _mockId: `api-${component.componentId}`,
      component_id: component.componentId,
      component_type: component.componentType,
      component_type_label: component.componentTypeLabel,
      resource_type: component.resourceType ?? null,
      name: component.name,
      acronym: component.acronym ?? '',
      description: component.description,
      is_active: component.isActive,
    };
  }

  private toCardDetails(component: DependencyExplorerComponent): ComponentCardDetails {
    return {
      description: component.description ?? '',
      subtype: this.subtypeDetails(component.subtype),
      people: component.responsibilities.map((responsibility) => ({
        name: responsibility.fullName,
        role: responsibility.roleName,
      })),
      technologies: component.technologies.map((technology) => {
        const version = technology.version?.trim();
        return `${technology.name}${version ? ` · ${version}` : ''}`;
      }),
      deployments: component.deployments.map((deployment) =>
        [this.displayLabel(deployment.environment), deployment.url]
          .filter(Boolean)
          .join(' · '),
      ),
    };
  }

  private subtypeDetails(subtype: DependencyExplorerSubtype | null): Array<{
    label: string;
    value: string;
  }> {
    if (!subtype) return [];

    const fields: Array<{ label: string; value: string | null }> =
      subtype.type === 'SYSTEM'
        ? [
            { label: 'Objetivo', value: subtype.businessObjective },
            { label: 'Área propietaria', value: subtype.ownerArea },
            { label: 'Criticidad', value: subtype.criticality },
            { label: 'Estado del sistema', value: subtype.systemStatus },
            { label: 'Puesta en producción', value: subtype.goLiveDate },
            { label: 'Fin de vida', value: subtype.endOfLifeDate },
          ]
        : subtype.type === 'API'
          ? [
              { label: 'Versión', value: subtype.apiVersion },
              { label: 'URL', value: subtype.url },
              { label: 'Protocolo', value: subtype.protocol },
              { label: 'Autenticación', value: subtype.authenticationMethod },
              { label: 'SLA', value: subtype.slaDescription },
            ]
          : subtype.type === 'DATABASE'
            ? [
                { label: 'Motor', value: subtype.engine },
                { label: 'Versión', value: subtype.engineVersion },
                { label: 'Instancia', value: subtype.instanceName },
                { label: 'Esquema', value: subtype.schemaName },
              ]
            : [
                { label: 'Hostname', value: subtype.hostname },
                { label: 'Dirección IP', value: subtype.ipAddress },
                { label: 'Sistema operativo', value: subtype.operatingSystem },
                { label: 'Alojamiento', value: subtype.hostingModel },
              ];

    return fields
      .filter((field): field is { label: string; value: string } => Boolean(field.value))
      .map((field) => ({ label: field.label, value: this.displayLabel(field.value) }));
  }

  criticalityLevel(value: string): number {
    switch (value.toUpperCase()) {
      case 'LOW':
      case 'BAJA': return 1;
      case 'MEDIUM':
      case 'MEDIA': return 2;
      case 'HIGH':
      case 'ALTA': return 3;
      case 'CRITICAL':
      case 'CRÍTICA': return 4;
      default: return 0;
    }
  }

  displayLabel(value: string): string {
    const labels: Record<string, string> = {
      ACTIVE: 'Activo',
      PLANNED: 'Planeado',
      DEPRECATED: 'Obsoleto',
      RETIRED: 'Retirado',
      CRITICAL: 'Crítica',
      HIGH: 'Alta',
      MEDIUM: 'Media',
      LOW: 'Baja',
      CLOUD: 'Nube',
      ON_PREMISE: 'Local',
      DEVELOPMENT: 'Desarrollo',
      TEST: 'Pruebas',
      QA: 'Calidad',
      STAGING: 'Preproducción',
      PRODUCTION: 'Producción',
      DR: 'Recuperación ante desastres',
    };
    return labels[value] ?? value.replaceAll('_', ' ');
  }
}
