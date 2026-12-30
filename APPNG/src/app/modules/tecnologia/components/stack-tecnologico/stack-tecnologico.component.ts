import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastService } from '../../../../core/toast.service';
import { SearchableSelectOption } from '../../../../shared/ui/searchable-select/searchable-select.models';
import { CatalogHeaderComponent } from '../../../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../../../shared/catalog/catalog-state.component';
import { CatalogSurfaceComponent } from '../../../../shared/catalog/catalog-surface.component';
import { CatalogToolbarComponent } from '../../../../shared/catalog/catalog-toolbar.component';
import { ComponentsService } from '../../../catalogo-principal/components/componentes/components.service';
import {
  CatalogComponent,
  ComponentType,
} from '../../../catalogo-principal/components/componentes/models/component.model';
import { TechnologiesService } from '../tecnologias/technologies.service';
import { Technology, TechnologyCategory } from '../tecnologias/models/technology.model';
import { ComponentTechnologiesService } from './component-technologies.service';
import {
  GroupedComponentTechnology,
  GroupedTechnology,
} from './models/component-technology.model';

type ComponentTechnologyRow = GroupedComponentTechnology & { _rowId: string };

type ComponentTechnologyForm = {
  componentId: number | null;
  technologyIds: number[];
};

@Component({
  selector: 'app-stack-tecnologico',
  imports: [
    FormsModule,
    TableModule,
    Dialog,
    Button,
    Select,
    ConfirmDialog,
    CatalogHeaderComponent,
    CatalogToolbarComponent,
    CatalogSurfaceComponent,
    CatalogStateComponent,
  ],
  providers: [ConfirmationService],
  templateUrl: './stack-tecnologico.component.html',
  styleUrl: './stack-tecnologico.component.css',
})
export class StackTecnologicoComponent implements OnInit {
  private readonly componentTechnologiesService = inject(ComponentTechnologiesService);
  private readonly componentsService = inject(ComponentsService);
  private readonly technologiesService = inject(TechnologiesService);
  private readonly toastService = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);

  private readonly componentTypeLabels: Record<ComponentType, string> = {
    SYSTEM: 'SISTEMA',
    API: 'API',
    DATABASE: 'BASE DE DATOS',
    INFRASTRUCTURE: 'INFRAESTRUCTURA',
    EXTERNAL_SERVICE: 'SERVICIO EXTERNO',
    MESSAGING: 'MENSAJERÍA',
  };

  private readonly categoryLabels: Record<TechnologyCategory, string> = {
    LANGUAGE: 'LENGUAJE',
    FRAMEWORK: 'FRAMEWORK',
    DATABASE: 'BASE DE DATOS',
    FRONTEND: 'FRONTEND',
    BACKEND: 'BACKEND',
    MESSAGING: 'MENSAJERÍA',
    CONTAINER: 'CONTENEDOR',
    ORCHESTRATION: 'ORQUESTACIÓN',
    MONITORING: 'MONITOREO',
    OTHER: 'OTRO',
  };

  readonly rows = signal<ComponentTechnologyRow[]>([]);
  readonly components = signal<CatalogComponent[]>([]);
  readonly technologies = signal<Technology[]>([]);
  readonly loading = signal(false);
  readonly searchTerm = signal('');
  readonly modalOpen = signal(false);
  readonly isEditing = signal(false);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly selectedComponentId = signal<number | null>(null);
  readonly selectedTechnologyIds = signal<number[]>([]);
  readonly editingComponentName = signal('');
  readonly associatedTechnologies = signal<GroupedTechnology[]>([]);
  form: ComponentTechnologyForm = this.emptyForm();

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const rows = this.rows();
    if (!query) return rows;
    return rows.filter((row) =>
      String(row.componentName ?? '')
        .toLocaleLowerCase()
        .includes(query),
    );
  });

  readonly componentOptions = computed<SearchableSelectOption[]>(() =>
    this.components()
      .filter((component) => component.componentId != null)
      .map((component) => {
        const typeLabel =
          this.componentTypeLabels[component.componentType as ComponentType] ??
          component.componentType ??
          '';
        return {
          value: Number(component.componentId),
          label: component.name?.trim() || String(component.componentId),
          group: typeLabel,
          searchText: `${component.acronym ?? ''} ${typeLabel}`,
        };
      }),
  );

  readonly editingComponentOptions = computed<SearchableSelectOption[]>(() => {
    const componentId = this.selectedComponentId();
    if (componentId == null) return [];
    return [
      {
        value: componentId,
        label: this.editingComponentName() || String(componentId),
      },
    ];
  });

  readonly usedTechnologyIdsForComponent = computed(() => {
    const componentId = this.selectedComponentId();
    const match = this.rows().find((row) => Number(row.componentId) === Number(componentId));
    return new Set((match?.technologies ?? []).map((technology) => Number(technology.technologyId)));
  });

  readonly availableTechnologies = computed(() => {
    const selected = new Set(this.selectedTechnologyIds());
    const used = this.isEditing() ? new Set<number>() : this.usedTechnologyIdsForComponent();
    return this.technologies().filter((technology) => {
      const id = Number(technology.technologyId);
      return Number.isFinite(id) && !used.has(id) && !selected.has(id);
    });
  });

  readonly selectedTechnologies = computed(() => {
    const selected = this.selectedTechnologyIds();
    const catalog = new Map(
      this.technologies()
        .filter((technology) => technology.technologyId != null)
        .map((technology) => [Number(technology.technologyId), technology.name?.trim() || String(technology.technologyId)]),
    );
    const associated = new Map(
      this.associatedTechnologies().map((technology) => [
        Number(technology.technologyId),
        technology.technologyName?.trim() || String(technology.technologyId),
      ]),
    );
    return selected.map((technologyId) => ({
      technologyId,
      name: catalog.get(technologyId) || associated.get(technologyId) || String(technologyId),
    }));
  });

  ngOnInit(): void {
    this.loadGroupedStack();
  }

  get canSubmit(): boolean {
    if (this.form.componentId == null) return false;
    if (this.isEditing()) return true;
    return this.selectedTechnologyIds().length > 0;
  }

  onComponentIdChange(value: number | string | null): void {
    if (this.isEditing()) return;
    this.form.componentId = this.toId(value);
    this.selectedComponentId.set(this.form.componentId);
    this.form.technologyIds = [];
    this.selectedTechnologyIds.set([]);
  }

  toggleTechnology(technologyId: number): void {
    this.selectedTechnologyIds.update((ids) => {
      const next = ids.includes(technologyId)
        ? ids.filter((id) => id !== technologyId)
        : [...ids, technologyId];
      this.form.technologyIds = next;
      return next;
    });
  }

  removeTechnology(technologyId: number): void {
    this.selectedTechnologyIds.update((ids) => {
      const next = ids.filter((id) => id !== technologyId);
      this.form.technologyIds = next;
      return next;
    });
  }

  technologyOptionLabel(technology: Technology): string {
    const name = technology.name?.trim() || String(technology.technologyId ?? '—');
    const categoryLabel =
      this.categoryLabels[technology.category as TechnologyCategory] ?? technology.category;
    return `${name} - ${categoryLabel}`;
  }

  openCreate(): void {
    this.isEditing.set(false);
    this.form = this.emptyForm();
    this.selectedComponentId.set(null);
    this.selectedTechnologyIds.set([]);
    this.associatedTechnologies.set([]);
    this.editingComponentName.set('');
    this.formError.set('');
    this.modalOpen.set(true);
    this.loadComponents();
    this.loadTechnologies();
  }

  openEdit(row: ComponentTechnologyRow): void {
    const componentId = this.toId(row.componentId);
    const technologies = Array.isArray(row.technologies) ? row.technologies : [];
    const technologyIds = technologies
      .map((technology) => this.toId(technology.technologyId))
      .filter((id): id is number => id != null);
    this.isEditing.set(true);
    this.form = {
      componentId,
      technologyIds,
    };
    this.selectedComponentId.set(componentId);
    this.selectedTechnologyIds.set(technologyIds);
    this.associatedTechnologies.set(technologies);
    this.editingComponentName.set(row.componentName?.trim() || String(componentId ?? ''));
    this.formError.set('');
    this.modalOpen.set(true);
    this.loadTechnologies();
  }

  onDialogVisible(open: boolean): void {
    if (!open) this.closeModal();
  }

  closeModal(): void {
    if (this.saving()) return;
    this.modalOpen.set(false);
    this.isEditing.set(false);
    this.selectedComponentId.set(null);
    this.selectedTechnologyIds.set([]);
    this.associatedTechnologies.set([]);
    this.editingComponentName.set('');
    this.formError.set('');
    this.saving.set(false);
  }

  save(): void {
    if (this.saving() || !this.canSubmit) return;

    const componentId = this.toId(this.form.componentId);
    if (componentId == null) {
      this.formError.set('Completa los campos obligatorios.');
      return;
    }

    if (this.isEditing()) {
      const technologyIds = [...this.selectedTechnologyIds()];
      if (technologyIds.length === 0) {
        this.confirmRemoveAll(componentId);
        return;
      }
      this.persistEdit(componentId, technologyIds);
      return;
    }

    const technologies = [...this.selectedTechnologyIds()];
    if (technologies.length === 0) {
      this.formError.set('Selecciona al menos una tecnología.');
      return;
    }

    this.saving.set(true);
    this.formError.set('');
    this.componentTechnologiesService
      .createComponentTechnologiesBatch({
        componentId,
        technologies,
        version: null,
        isPrimary: 'N',
      })
      .subscribe({
        next: () => {
          this.toastService.success('Stack tecnológico creado correctamente');
          this.saving.set(false);
          this.closeModal();
          this.loadGroupedStack();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(this.resolveErrorMessage(error, 'create'));
        },
      });
  }

  private confirmRemoveAll(componentId: number): void {
    this.confirmation.confirm({
      header: 'Eliminar asociaciones tecnológicas',
      message:
        'Se eliminarán todas las asociaciones tecnológicas del componente. El componente permanecerá en el catálogo.',
      acceptLabel: 'Eliminar asociaciones',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined',
      acceptButtonStyleClass: 'p-button-danger',
      defaultFocus: 'reject',
      accept: () => this.persistEdit(componentId, []),
    });
  }

  private persistEdit(componentId: number, technologyIds: number[]): void {
    this.saving.set(true);
    this.formError.set('');
    this.componentTechnologiesService
      .syncGroupedComponentTechnologies(componentId, { technologyIds })
      .subscribe({
        next: () => {
          this.toastService.success('Stack tecnológico actualizado correctamente');
          this.saving.set(false);
          this.closeModal();
          this.loadGroupedStack();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(this.resolveErrorMessage(error, 'update'));
        },
      });
  }

  private loadGroupedStack(): void {
    this.loading.set(true);
    this.componentTechnologiesService.getGroupedComponentTechnologies().subscribe({
      next: (items) => {
        this.rows.set((Array.isArray(items) ? items : []).map((item) => this.toRow(item)));
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.rows.set([]);
        this.toastService.error(this.resolveErrorMessage(error, 'list'));
      },
    });
  }

  private loadComponents(): void {
    this.componentsService.getComponents().subscribe({
      next: (components) => {
        this.components.set(Array.isArray(components) ? components : []);
      },
      error: () => {
        this.components.set([]);
      },
    });
  }

  private loadTechnologies(): void {
    this.technologiesService.getAllTechnologies().subscribe({
      next: (technologies) => {
        this.technologies.set(Array.isArray(technologies) ? technologies : []);
      },
      error: () => {
        this.technologies.set([]);
      },
    });
  }

  private toRow(item: GroupedComponentTechnology): ComponentTechnologyRow {
    const technologies = Array.isArray(item.technologies) ? item.technologies : [];
    return {
      componentId: item.componentId,
      componentName: item.componentName?.trim() || String(item.componentId ?? ''),
      technologies,
      _rowId: `stack-${item.componentId}`,
    };
  }

  private emptyForm(): ComponentTechnologyForm {
    return {
      componentId: null,
      technologyIds: [],
    };
  }

  private toId(value: number | string | null | undefined): number | null {
    if (value == null || value === '') return null;
    const id = Number(value);
    return Number.isFinite(id) ? id : null;
  }

  private resolveErrorMessage(
    error: HttpErrorResponse,
    action: 'list' | 'create' | 'update',
  ): string {
    const body = error.error;
    if (body && typeof body === 'object' && typeof body.msg === 'string' && body.msg.trim()) {
      return body.msg;
    }
    if (body && typeof body === 'object' && typeof body.message === 'string' && body.message.trim()) {
      return body.message;
    }
    if (typeof body === 'string' && body.trim()) return body;
    if (error.status === 401) return 'Sesión inválida o expirada. Vuelve a iniciar sesión.';
    if (error.status === 403) return 'No tienes autorización para esta operación.';
    if (error.status === 404) return 'El componente o la relación tecnológica no existe.';
    if (error.status === 409) {
      return 'Conflicto: la relación ya existe o el componente/tecnología no es válido.';
    }
    if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
    if (action === 'list') return 'No fue posible cargar el stack tecnológico.';
    if (action === 'update') return 'No fue posible actualizar el stack tecnológico.';
    return 'No fue posible crear el stack tecnológico.';
  }
}
