import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  initializeModel,
  NgDiagramBackgroundComponent,
  NgDiagramComponent,
} from 'ng-diagram';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { ComponentsService } from '../../modules/catalogo-principal/components/componentes/components.service';
import {
  type CatalogComponent,
  type ComponentType,
} from '../../modules/catalogo-principal/components/componentes/models/component.model';
import { CatalogHeaderComponent } from '../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../shared/catalog/catalog-state.component';
import { provideDiagramEngine } from '../../shared/diagram/diagram.providers';
import { NavIconComponent } from '../../layout/nav-icon.component';
import { createDiagramEditorConfig } from './diagram-editor.config';

type CatalogViewState = 'loading' | 'ready' | 'error';

interface ComponentTypeOption {
  value: ComponentType | '';
  label: string;
}

interface CatalogListItem {
  componentId: number;
  name: string;
  acronym: string | null;
  componentType: ComponentType;
  typeLabel: string;
  icon: string;
  searchText: string;
}

const COMPONENT_TYPE_OPTIONS: ComponentTypeOption[] = [
  { value: '', label: 'Todos los tipos' },
  { value: 'SYSTEM', label: 'SISTEMA' },
  { value: 'API', label: 'API' },
  { value: 'DATABASE', label: 'BASE DE DATOS' },
  { value: 'INFRASTRUCTURE', label: 'INFRAESTRUCTURA' },
  { value: 'EXTERNAL_SERVICE', label: 'SERVICIO EXTERNO' },
  { value: 'MESSAGING', label: 'MENSAJERÍA' },
];

const COMPONENT_TYPE_LABELS: Record<ComponentType, string> = {
  SYSTEM: 'SISTEMA',
  API: 'API',
  DATABASE: 'BASE DE DATOS',
  INFRASTRUCTURE: 'INFRAESTRUCTURA',
  EXTERNAL_SERVICE: 'SERVICIO EXTERNO',
  MESSAGING: 'MENSAJERÍA',
};

const COMPONENT_TYPE_ICONS: Record<ComponentType, string> = {
  SYSTEM: 'systems',
  API: 'apis',
  DATABASE: 'databases',
  INFRASTRUCTURE: 'infrastructure',
  EXTERNAL_SERVICE: 'components',
  MESSAGING: 'flows',
};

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
  ],
  providers: [provideDiagramEngine()],
  templateUrl: './editor-dependencias.component.html',
  styleUrl: './editor-dependencias.component.css',
})
export class EditorDependenciasComponent implements OnInit {
  private readonly componentsService = inject(ComponentsService);
  private readonly injector = inject(Injector);

  readonly componentTypeOptions = COMPONENT_TYPE_OPTIONS;
  readonly config = createDiagramEditorConfig();
  readonly model = signal(initializeModel({ nodes: [], edges: [] }, this.injector));

  readonly catalogState = signal<CatalogViewState>('loading');
  readonly catalogError = signal('');
  readonly components = signal<CatalogListItem[]>([]);
  readonly searchTerm = signal('');
  readonly selectedType = signal<ComponentType | ''>('');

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

  ngOnInit(): void {
    this.loadComponents();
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
    if (!(componentType in COMPONENT_TYPE_LABELS)) return null;

    const name = String(row.name ?? '').trim() || 'Sin nombre';
    const acronym = row.acronym?.trim() || null;
    const typeLabel = COMPONENT_TYPE_LABELS[componentType];

    return {
      componentId,
      name,
      acronym,
      componentType,
      typeLabel,
      icon: COMPONENT_TYPE_ICONS[componentType],
      searchText: `${name} ${acronym ?? ''} ${typeLabel}`.toLocaleLowerCase(),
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
