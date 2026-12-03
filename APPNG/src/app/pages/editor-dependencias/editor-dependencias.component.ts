import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  initializeModel,
  NgDiagramBackgroundComponent,
  NgDiagramComponent,
  NgDiagramModelService,
  NgDiagramNodeTemplateMap,
  NgDiagramPaletteItemComponent,
  NgDiagramPaletteItemPreviewComponent,
  NgDiagramSelectionService,
  NgDiagramViewportService,
  type PaletteItemDroppedEvent,
} from 'ng-diagram';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { NavIconComponent } from '../../layout/nav-icon.component';
import { ComponentsService } from '../../modules/catalogo-principal/components/componentes/components.service';
import {
  type CatalogComponent,
  type ComponentType,
} from '../../modules/catalogo-principal/components/componentes/models/component.model';
import { CatalogHeaderComponent } from '../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../shared/catalog/catalog-state.component';
import { provideDiagramEngine } from '../../shared/diagram/diagram.providers';
import { createDiagramEditorConfig } from './diagram-editor.config';
import { EditorCanvasSession } from './editor-canvas-session.service';
import {
  EDITOR_COMPONENT_TYPE_LABELS,
  EDITOR_COMPONENT_TYPE_OPTIONS,
  editorDisplayAcronym,
  editorTypeIcon,
  editorTypeLabel,
} from './editor-component-type';
import {
  buildEditorPaletteItem,
  EDITOR_NODE_SIZE,
  EDITOR_NODE_TYPE,
  type EditorNodeData,
  type EditorPaletteItem,
} from './editor-node.models';
import { EditorComponentNodeComponent } from './nodes/editor-component-node.component';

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
    NgDiagramComponent,
    NgDiagramBackgroundComponent,
    NgDiagramPaletteItemComponent,
    NgDiagramPaletteItemPreviewComponent,
  ],
  providers: [provideDiagramEngine(), EditorCanvasSession],
  templateUrl: './editor-dependencias.component.html',
  styleUrl: './editor-dependencias.component.css',
})
export class EditorDependenciasComponent implements OnInit {
  private readonly componentsService = inject(ComponentsService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modelService = inject(NgDiagramModelService);
  private readonly selection = inject(NgDiagramSelectionService);
  private readonly viewport = inject(NgDiagramViewportService);
  readonly session = inject(EditorCanvasSession);

  readonly componentTypeOptions = EDITOR_COMPONENT_TYPE_OPTIONS;
  readonly nodeSize = EDITOR_NODE_SIZE;
  readonly config = createDiagramEditorConfig();
  readonly model = signal(initializeModel({ nodes: [], edges: [] }, this.injector));
  readonly nodeTemplateMap = new NgDiagramNodeTemplateMap([
    [EDITOR_NODE_TYPE, EditorComponentNodeComponent],
  ]);

  readonly catalogState = signal<CatalogViewState>('loading');
  readonly catalogError = signal('');
  readonly components = signal<CatalogListItem[]>([]);
  readonly searchTerm = signal('');
  readonly selectedType = signal<ComponentType | ''>('');
  readonly diagramReady = signal(false);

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
    const count = this.session.nodeCount();
    return count === 1 ? '1 componente en el lienzo' : `${count} componentes en el lienzo`;
  });

  constructor() {
    this.session.removeRequests$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((componentId) => {
      void this.removeComponentFromCanvas(componentId);
    });
  }

  ngOnInit(): void {
    this.loadComponents();
  }

  onDiagramInit(): void {
    this.diagramReady.set(true);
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
      return;
    }

    this.session.registerNode(componentId, event.node.id);
    await this.selection.select([event.node.id]);
  }

  async clearCanvas(): Promise<void> {
    const ids = this.session.nodeIds();
    this.session.clear();
    if (ids.length === 0) return;
    if (!this.diagramReady()) return;
    await this.modelService.deleteNodes(ids);
  }

  private async removeComponentFromCanvas(componentId: number): Promise<void> {
    const nodeId = this.session.getNodeId(componentId);
    if (!nodeId) return;
    this.session.unregisterNode(componentId);
    if (!this.diagramReady()) return;
    await this.modelService.deleteNodes([nodeId]);
  }

  private async focusNode(nodeId: string): Promise<void> {
    if (!this.diagramReady()) return;
    await this.selection.select([nodeId]);
    await this.viewport.centerOnNode(nodeId);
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
}
