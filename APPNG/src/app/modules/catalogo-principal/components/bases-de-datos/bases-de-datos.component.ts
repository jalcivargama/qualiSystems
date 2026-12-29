import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastService } from '../../../../core/toast.service';
import {
  toCatalogUpperCase,
  transformInputToLowerCase,
  transformPasteToLowerCase,
} from '../../../../shared/functions/input.functions';
import { UppercaseInputDirective } from '../../../../shared/directives/uppercase-input.directive';
import { SearchableSelectOption } from '../../../../shared/ui/searchable-select/searchable-select.models';
import { CatalogHeaderComponent } from '../../../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../../../shared/catalog/catalog-state.component';
import { CatalogSurfaceComponent } from '../../../../shared/catalog/catalog-surface.component';
import { CatalogToolbarComponent } from '../../../../shared/catalog/catalog-toolbar.component';
import { TechnologiesService } from '../../../tecnologia/components/tecnologias/technologies.service';
import { Technology } from '../../../tecnologia/components/tecnologias/models/technology.model';
import { ComponentsService } from '../componentes/components.service';
import { CatalogComponent } from '../componentes/models/component.model';
import { DatabaseDetailsService } from './database-details.service';
import {
  DatabaseDetail,
  DatabaseDetailRequest,
  DatabaseDetailUpdateRequest,
} from './models/database-detail.model';

type DatabaseRow = DatabaseDetail & { _rowId: string };

type DatabaseForm = {
  componentId: number | null;
  engine: string;
  engineVersion: string;
  instanceName: string;
  schemaName: string;
};

@Component({
  selector: 'app-bases-de-datos',
  imports: [
    FormsModule,
    TableModule,
    Dialog,
    Button,
    InputText,
    Select,
    UppercaseInputDirective,
    ConfirmDialog,
    CatalogHeaderComponent,
    CatalogToolbarComponent,
    CatalogSurfaceComponent,
    CatalogStateComponent,
  ],
  providers: [ConfirmationService],
  templateUrl: './bases-de-datos.component.html',
  styleUrl: './bases-de-datos.component.css',
})
export class BasesDeDatosComponent implements OnInit {
  private readonly databaseDetailsService = inject(DatabaseDetailsService);
  private readonly componentsService = inject(ComponentsService);
  private readonly technologiesService = inject(TechnologiesService);
  private readonly toastService = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);

  readonly transformToLowerCase = transformInputToLowerCase;
  readonly transformPasteToLower = transformPasteToLowerCase;

  readonly rows = signal<DatabaseRow[]>([]);
  readonly components = signal<CatalogComponent[]>([]);
  readonly technologies = signal<Technology[]>([]);
  readonly loading = signal(false);
  readonly searchTerm = signal('');
  readonly modalOpen = signal(false);
  readonly isEditing = signal(false);
  readonly editingComponentId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly formError = signal('');
  form: DatabaseForm = this.emptyForm();

  readonly availableDatabaseComponents = computed(() => {
    const editingId = this.editingComponentId();
    const usedIds = new Set(
      this.rows()
        .map((row) => Number(row.componentId))
        .filter((id) => Number.isFinite(id) && id !== editingId),
    );
    return this.components().filter((component) => {
      const type = String(component.componentType ?? '').trim().toUpperCase();
      const active = String(component.isActive ?? '').trim().toUpperCase();
      const id = Number(component.componentId);
      return type === 'DATABASE' && active === 'Y' && Number.isFinite(id) && !usedIds.has(id);
    });
  });

  readonly databaseComponentOptions = computed<SearchableSelectOption[]>(() =>
    this.availableDatabaseComponents().map((component) => ({
      value: Number(component.componentId),
      label: component.name?.trim() || String(component.componentId),
      group: 'BASE DE DATOS',
      searchText: component.acronym?.trim() || '',
    })),
  );

  readonly databaseEngineOptions = computed<SearchableSelectOption[]>(() =>
    this.technologies()
      .filter(
        (technology) =>
          String(technology.category ?? '')
            .trim()
            .toUpperCase() === 'DATABASE' && !!technology.name?.trim(),
      )
      .map((technology) => ({
        value: technology.name.trim(),
        label: technology.name.trim(),
        searchText: String(technology.technologyId ?? ''),
      })),
  );

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const rows = this.rows();
    if (!query) return rows;
    return rows.filter((row) =>
      [
        this.componentName(row.componentId),
        row.engine,
        row.engineVersion,
        row.instanceName,
        row.schemaName,
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)),
    );
  });

  ngOnInit(): void {
    this.loadDatabaseDetails();
    this.loadComponents();
    this.loadDatabaseTechnologies();
  }

  get canSubmit(): boolean {
    const componentId = this.resolveComponentId() ?? this.editingComponentId();
    return componentId != null && !!this.form.engine.trim();
  }

  onComponentIdChange(value: number | string | null): void {
    this.form.componentId = this.toComponentId(value);
  }

  onEngineChange(value: number | string | null): void {
    this.form.engine = value == null || value === '' ? '' : String(value);
  }

  componentName(componentId: number | null | undefined): string {
    if (componentId == null) return '—';
    const match = this.components().find(
      (component) => Number(component.componentId) === Number(componentId),
    );
    return match?.name?.trim() || '—';
  }

  openCreate(): void {
    this.isEditing.set(false);
    this.editingComponentId.set(null);
    this.form = this.emptyForm();
    this.formError.set('');
    this.modalOpen.set(true);
    this.loadComponents();
    this.loadDatabaseTechnologies();
  }

  openEdit(row: DatabaseRow): void {
    const componentId = this.toComponentId(row.componentId);
    this.isEditing.set(true);
    this.editingComponentId.set(componentId);
    this.form = {
      componentId,
      engine: row.engine ?? '',
      engineVersion: toCatalogUpperCase(row.engineVersion ?? ''),
      instanceName: (row.instanceName ?? '').toLowerCase(),
      schemaName: toCatalogUpperCase(row.schemaName ?? ''),
    };
    this.formError.set('');
    this.modalOpen.set(true);
    this.loadDatabaseTechnologies();
  }

  onDialogVisible(open: boolean): void {
    if (!open) this.closeModal();
  }

  closeModal(): void {
    if (this.saving() || this.deleting()) return;
    this.modalOpen.set(false);
    this.isEditing.set(false);
    this.editingComponentId.set(null);
    this.formError.set('');
    this.saving.set(false);
    this.deleting.set(false);
  }

  deleteCurrent(): void {
    if (!this.isEditing() || this.saving() || this.deleting()) return;

    const id = this.editingComponentId() ?? this.resolveComponentId();
    if (id == null) {
      this.toastService.error('No se pudo identificar el detalle de base de datos a eliminar.');
      return;
    }

    const label = this.componentName(id);
    this.confirmation.confirm({
      header: 'Eliminar detalle de base de datos',
      message: `¿Eliminar el detalle de base de datos "${label !== '—' ? label : id}"?`,
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined',
      acceptButtonStyleClass: 'p-button-danger',
      defaultFocus: 'reject',
      accept: () => {
        this.deleting.set(true);
        this.formError.set('');

        this.databaseDetailsService.deleteDatabaseDetail(id).subscribe({
          next: () => {
            this.toastService.success('Detalle de base de datos eliminado correctamente');
            this.deleting.set(false);
            this.closeModal();
            this.loadDatabaseDetails();
          },
          error: (error: HttpErrorResponse) => {
            this.deleting.set(false);
            this.toastService.error(this.resolveErrorMessage(error, 'delete'));
          },
        });
      },
    });
  }

  save(): void {
    if (this.saving() || this.deleting() || !this.canSubmit) return;

    const componentId = this.resolveComponentId() ?? this.editingComponentId();
    if (componentId == null) {
      this.formError.set('Selecciona un componente BASE DE DATOS.');
      return;
    }

    const engine = this.form.engine.trim();
    const engineVersion = toCatalogUpperCase(this.form.engineVersion).trim();
    const instanceName = this.form.instanceName.trim().toLowerCase();
    const schemaName = toCatalogUpperCase(this.form.schemaName).trim();
    this.form.engineVersion = engineVersion;
    this.form.instanceName = instanceName;
    this.form.schemaName = schemaName;

    if (!engine) {
      this.formError.set('Completa los campos obligatorios.');
      return;
    }
    if (engineVersion.length > 100) {
      this.formError.set('La versión no puede superar 100 caracteres.');
      return;
    }
    if (instanceName.length > 200) {
      this.formError.set('La instancia no puede superar 200 caracteres.');
      return;
    }
    if (schemaName.length > 200) {
      this.formError.set('El esquema no puede superar 200 caracteres.');
      return;
    }

    this.saving.set(true);
    this.formError.set('');
    this.form.componentId = componentId;

    if (this.isEditing()) {
      const updateBody: DatabaseDetailUpdateRequest = {
        componentId,
        engine,
        engineVersion: engineVersion || null,
        instanceName: instanceName || null,
        schemaName: schemaName || null,
      };

      this.databaseDetailsService.updateDatabaseDetail(componentId, updateBody).subscribe({
        next: () => {
          this.toastService.success('Detalle de base de datos actualizado correctamente');
          this.saving.set(false);
          this.closeModal();
          this.loadDatabaseDetails();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(this.resolveErrorMessage(error, 'update'));
        },
      });
      return;
    }

    const createBody: DatabaseDetailRequest = { componentId, engine };
    if (engineVersion) createBody.engineVersion = engineVersion;
    if (instanceName) createBody.instanceName = instanceName;
    if (schemaName) createBody.schemaName = schemaName;

    this.databaseDetailsService.createDatabaseDetail(createBody).subscribe({
      next: () => {
        this.toastService.success('Detalle de base de datos creado correctamente');
        this.saving.set(false);
        this.closeModal();
        this.loadDatabaseDetails();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toastService.error(this.resolveErrorMessage(error, 'create'));
      },
    });
  }

  private loadDatabaseDetails(): void {
    this.loading.set(true);
    this.databaseDetailsService.getAllDatabaseDetails().subscribe({
      next: (details) => {
        this.rows.set(details.map((detail) => this.toRow(detail)));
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

  private loadDatabaseTechnologies(): void {
    this.technologiesService.getAllTechnologies().subscribe({
      next: (technologies) => {
        this.technologies.set(Array.isArray(technologies) ? technologies : []);
      },
      error: () => {
        this.technologies.set([]);
      },
    });
  }

  private toRow(detail: DatabaseDetail): DatabaseRow {
    return {
      ...detail,
      _rowId: `db-${detail.componentId}`,
    };
  }

  private emptyForm(): DatabaseForm {
    return {
      componentId: null,
      engine: '',
      engineVersion: '',
      instanceName: '',
      schemaName: '',
    };
  }

  private resolveComponentId(): number | null {
    return this.toComponentId(this.form.componentId);
  }

  private toComponentId(value: number | string | null | undefined): number | null {
    if (value == null || value === '') return null;
    const id = Number(value);
    return Number.isFinite(id) ? id : null;
  }

  private resolveErrorMessage(
    error: HttpErrorResponse,
    action: 'list' | 'create' | 'update' | 'delete',
  ): string {
    const body = error.error;
    if (body && typeof body === 'object' && typeof body.msg === 'string' && body.msg.trim()) {
      return body.msg;
    }
    if (typeof body === 'string' && body.trim()) return body;
    if (error.status === 401) return 'Sesión inválida o expirada. Vuelve a iniciar sesión.';
    if (error.status === 403) return 'No tienes autorización para esta operación.';
    if (error.status === 404) return 'El detalle de base de datos no existe o ya fue eliminado.';
    if (error.status === 409) {
      if (action === 'delete') {
        return 'No se puede eliminar: la base de datos tiene registros relacionados.';
      }
      return action === 'update'
        ? 'No se puede actualizar por restricciones relacionadas.'
        : 'Conflicto: el componente ya tiene detalle o no es de tipo BASE DE DATOS.';
    }
    if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
    if (action === 'list') return 'No fue posible cargar los detalles de base de datos.';
    if (action === 'update') return 'No fue posible actualizar el detalle de base de datos.';
    if (action === 'delete') return 'No fue posible eliminar el detalle de base de datos.';
    return 'No fue posible crear el detalle de base de datos.';
  }
}
