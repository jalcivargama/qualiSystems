import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Textarea } from 'primeng/textarea';
import { ToastService } from '../../../../../core/toast.service';
import { TIPOS_RECURSOS_OPTIONS } from '../../../../../shared/enum/tipos.recuros.enum';
import { UppercaseInputDirective } from '../../../../../shared/directives/uppercase-input.directive';
import { toCatalogUpperCase } from '../../../../../shared/functions/input.functions';
import { CatalogHeaderComponent } from '../../../../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../../../../shared/catalog/catalog-state.component';
import { CatalogSurfaceComponent } from '../../../../../shared/catalog/catalog-surface.component';
import { CatalogToolbarComponent } from '../../../../../shared/catalog/catalog-toolbar.component';
import { ComponentsService } from '../components.service';
import {
  ActiveFlag,
  CatalogComponent,
  ComponentRequest,
  ComponentType,
  DrpFlag,
  drpFromCheckbox,
  isDrpChecked,
  normalizeDrp,
} from '../models/component.model';
import { NuevoSistemaModalComponent } from '../nuevo-sistema-modal/nuevo-sistema-modal.component';
import { NuevoSistemaForm } from '../nuevo-sistema-modal/nuevo-sistema-modal.models';
import { NuevoComponenteModalComponent } from '../nuevo-componente-modal/nuevo-componente-modal.component';
import { InfraestructuraFormComponent } from '../../infraestructura/infraestructura-form/infraestructura-form.component';
import { InfrastructureCatalogService } from '../../infraestructura/infrastructure-catalog.service';
import { resolveInfrastructureCatalogError } from '../../infraestructura/infrastructure-catalog-errors';
import {
  InfrastructureCatalogResponse,
  InfrastructureUpdateRequest,
} from '../../infraestructura/models/infrastructure-catalog.model';
import {
  DATABASE_COMPONENT_NAME_MAX_LENGTH,
  DATABASE_NAME_CORE_MAX_LENGTH,
  DATABASE_NAME_PREFIX,
  DATABASE_NAME_SUFFIX,
  buildDatabaseComponentName,
  stripDatabaseNameAffixes,
} from '../database-component-name';

type ComponentRow = CatalogComponent & { _rowId: string };

type CreateForm = {
  componentType: ComponentType;
  name: string;
  acronym: string;
  resourceType: string;
  description: string;
  isActive: ActiveFlag;
  drpChecked: boolean;
  originalDrp: DrpFlag;
  drpTouched: boolean;
};

@Component({
  selector: 'app-componentes',
  imports: [
    FormsModule,
    TableModule,
    Dialog,
    Button,
    InputText,
    Textarea,
    Select,
    ConfirmDialog,
    CatalogHeaderComponent,
    CatalogToolbarComponent,
    CatalogSurfaceComponent,
    CatalogStateComponent,
    NuevoSistemaModalComponent,
    NuevoComponenteModalComponent,
    UppercaseInputDirective,
    InfraestructuraFormComponent,
  ],
  providers: [ConfirmationService],
  templateUrl: './componentes.component.html',
  styleUrl: './componentes.component.css',
})
export class ComponentesComponent implements OnInit {
  private readonly componentsService = inject(ComponentsService);
  private readonly infrastructureCatalogService = inject(InfrastructureCatalogService);
  private readonly toastService = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly infraForm = viewChild(InfraestructuraFormComponent);

  readonly componentTypeOptions: { value: ComponentType; label: string }[] = [
    { value: 'SYSTEM', label: 'SISTEMA' },
    { value: 'API', label: 'API' },
    { value: 'DATABASE', label: 'BASE DE DATOS' },
    { value: 'INFRASTRUCTURE', label: 'INFRAESTRUCTURA' },
    { value: 'EXTERNAL_SERVICE', label: 'SERVICIO EXTERNO' },
    { value: 'MESSAGING', label: 'MENSAJERÍA' },
  ];

  readonly activeFlagOptions: { value: ActiveFlag; label: string }[] = [
    { value: 'Y', label: 'SÍ' },
    { value: 'N', label: 'NO' },
  ];

  readonly resourceTypeOptions = TIPOS_RECURSOS_OPTIONS;
  readonly resourceTypeSelectOptions = TIPOS_RECURSOS_OPTIONS;
  readonly databaseNamePrefix = DATABASE_NAME_PREFIX;
  readonly databaseNameSuffix = DATABASE_NAME_SUFFIX;
  readonly databaseNameCoreMaxLength = DATABASE_NAME_CORE_MAX_LENGTH;

  private readonly componentTypeLabels = Object.fromEntries(
    this.componentTypeOptions.map((option) => [option.value, option.label]),
  ) as Record<ComponentType, string>;

  private readonly activeFlagLabels = Object.fromEntries(
    this.activeFlagOptions.map((option) => [option.value, option.label]),
  ) as Record<ActiveFlag, string>;

  readonly rows = signal<ComponentRow[]>([]);
  readonly loading = signal(false);
  readonly searchTerm = signal('');
  readonly selectedType = signal<ComponentType | ''>('');
  readonly modalOpen = signal(false);
  readonly nuevoSistemaModalOpen = signal(false);
  readonly nuevoComponenteModalOpen = signal(false);
  readonly isEditing = signal(false);
  readonly editingComponentId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly formError = signal('');
  readonly isInfrastructureEdit = signal(false);
  readonly infraDetail = signal<InfrastructureCatalogResponse | null>(null);
  readonly loadingInfraDetail = signal(false);
  readonly infraFormEpoch = signal(0);
  form: CreateForm = this.emptyForm();

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const type = this.selectedType();
    let rows = this.rows();

    if (type) {
      rows = rows.filter(
        (row) => String(row.componentType ?? '').trim().toUpperCase() === type,
      );
    }

    if (!query) return rows;

    return rows.filter((row) =>
      [
        this.labelForComponentType(row.componentType),
        row.name,
        row.acronym,
        row.description,
        this.labelForActiveFlag(row.isActive),
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)),
    );
  });

  ngOnInit(): void {
    this.loadComponents();
  }

  labelForComponentType(value: string | null | undefined): string {
    if (!value) return '—';
    return this.componentTypeLabels[value as ComponentType] ?? value;
  }

  labelForActiveFlag(value: string | null | undefined): string {
    if (!value) return '—';
    return this.activeFlagLabels[value as ActiveFlag] ?? value;
  }

  openCreate(): void {
    this.isEditing.set(false);
    this.editingComponentId.set(null);
    this.form = this.emptyForm();
    this.formError.set('');
    this.modalOpen.set(true);
  }

  openNuevoSistema(): void {
    this.nuevoSistemaModalOpen.set(true);
  }

  closeNuevoSistema(): void {
    this.nuevoSistemaModalOpen.set(false);
  }

  onNuevoSistemaSaved(_payload: NuevoSistemaForm): void {
    this.nuevoSistemaModalOpen.set(false);
  }

  openNuevoComponente(): void {
    this.nuevoComponenteModalOpen.set(true);
  }

  closeNuevoComponente(): void {
    this.nuevoComponenteModalOpen.set(false);
  }

  onNuevoComponenteSaved(_payload: CatalogComponent[]): void {
    this.nuevoComponenteModalOpen.set(false);
    this.loadComponents();
  }

  openEdit(row: ComponentRow): void {
    if (row.componentType === 'INFRASTRUCTURE') {
      this.openInfrastructureEdit(row);
      return;
    }
    this.isInfrastructureEdit.set(false);
    this.infraDetail.set(null);
    this.loadingInfraDetail.set(false);
    this.isEditing.set(true);
    this.editingComponentId.set(row.componentId ?? null);
    const componentType = row.componentType;
    const rawName = row.name ?? '';
    this.form = {
      componentType,
      name: toCatalogUpperCase(
        componentType === 'DATABASE'
          ? stripDatabaseNameAffixes(rawName)
          : rawName,
      ),
      acronym: toCatalogUpperCase(row.acronym ?? ''),
      resourceType: row.resourceType ?? '',
      description: row.description ?? '',
      isActive: (row.isActive === 'N' ? 'N' : 'Y') as ActiveFlag,
      drpChecked: isDrpChecked(row.drp),
      originalDrp: normalizeDrp(row.drp),
      drpTouched: false,
    };
    this.formError.set('');
    this.modalOpen.set(true);
  }

  onComponentTypeChange(type: ComponentType): void {
    const previousType = this.form.componentType;
    if (previousType !== 'DATABASE' && type === 'DATABASE') {
      this.form.name = toCatalogUpperCase(stripDatabaseNameAffixes(this.form.name));
    }
    this.form.componentType = type;
  }

  onDatabaseNameChange(value: string): void {
    this.form.name = toCatalogUpperCase(stripDatabaseNameAffixes(value));
  }

  onDrpChange(checked: boolean): void {
    this.form.drpChecked = checked;
    this.form.drpTouched = true;
  }

  onDialogVisible(open: boolean): void {
    if (!open) this.closeModal();
  }

  closeModal(): void {
    if (this.saving() || this.deleting()) return;
    this.modalOpen.set(false);
    this.isEditing.set(false);
    this.editingComponentId.set(null);
    this.form = this.emptyForm();
    this.formError.set('');
    this.saving.set(false);
    this.deleting.set(false);
    this.isInfrastructureEdit.set(false);
    this.infraDetail.set(null);
    this.loadingInfraDetail.set(false);
    this.infraFormEpoch.update((value) => value + 1);
  }

  clearSearch(): void {
    this.searchTerm.set('');
    this.selectedType.set('');
  }

  deleteCurrent(): void {
    if (!this.isEditing() || this.saving() || this.deleting()) return;

    const id = this.editingComponentId();
    if (id == null) {
      this.toastService.error('No se pudo identificar el componente a eliminar.');
      return;
    }

    const label = this.isInfrastructureEdit()
      ? this.infraDetail()?.name?.trim() || String(id)
      : this.resolvePayloadName() || String(id);
    this.confirmation.confirm({
      header: 'Eliminar componente',
      message: this.isInfrastructureEdit()
        ? `¿Eliminar el componente "${label}"? También se eliminarán el detalle de infraestructura y sus servicios asociados.`
        : `¿Eliminar el componente "${label}"?`,
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined',
      acceptButtonStyleClass: 'p-button-danger',
      defaultFocus: 'reject',
      accept: () => {
        this.deleting.set(true);
        this.formError.set('');
        this.componentsService.deleteComponent(id).subscribe({
          next: () => {
            this.toastService.success('Componente eliminado correctamente');
            this.deleting.set(false);
            this.closeModal();
            this.loadComponents();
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
    if (this.saving() || this.deleting() || this.loadingInfraDetail()) return;
    if (this.isInfrastructureEdit()) {
      this.saveInfrastructure();
      return;
    }

    const name = this.resolvePayloadName();
    this.form.name = toCatalogUpperCase(this.form.name);
    if (!this.form.componentType || !name || !this.form.isActive) {
      this.formError.set('Completa los campos obligatorios.');
      return;
    }

    if (name.length > DATABASE_COMPONENT_NAME_MAX_LENGTH) {
      this.formError.set('El nombre no puede superar 200 caracteres.');
      return;
    }

    const acronym = toCatalogUpperCase(this.form.acronym).trim();
    this.form.acronym = acronym;
    if (acronym.length > 50) {
      this.formError.set('El acrónimo no puede superar 50 caracteres.');
      return;
    }

    const resourceType = this.form.resourceType.trim();
    const description = this.form.description.trim();
    this.saving.set(true);
    this.formError.set('');

    if (this.isEditing()) {
      const id = this.editingComponentId();
      if (id == null) {
        this.saving.set(false);
        this.toastService.error('No se pudo identificar el componente a actualizar.');
        return;
      }

      const body: ComponentRequest = {
        componentType: this.form.componentType,
        name,
        acronym: acronym || null,
        resourceType: resourceType || null,
        description: description || null,
        isActive: this.form.isActive,
        drp: this.form.drpTouched ? drpFromCheckbox(this.form.drpChecked) : this.form.originalDrp,
      };

      this.componentsService.updateComponent(id, body).subscribe({
        next: () => {
          this.toastService.success('Componente actualizado correctamente');
          this.saving.set(false);
          this.closeModal();
          this.loadComponents();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(this.resolveErrorMessage(error, 'update'));
        },
      });
      return;
    }

    const body: ComponentRequest = {
      componentType: this.form.componentType,
      name,
      isActive: this.form.isActive,
      drp: drpFromCheckbox(this.form.drpChecked),
    };
    if (acronym) body.acronym = acronym;
    if (resourceType) body.resourceType = resourceType;
    if (description) body.description = description;

    this.componentsService.createNewComponent(body).subscribe({
      next: () => {
        this.toastService.success('Componente creado correctamente');
        this.saving.set(false);
        this.closeModal();
        this.loadComponents();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toastService.error(this.resolveErrorMessage(error, 'create'));
      },
    });
  }

  private openInfrastructureEdit(row: ComponentRow): void {
    const componentId = Number(row.componentId);
    if (!Number.isFinite(componentId)) {
      this.toastService.error('No se pudo identificar el componente a actualizar.');
      return;
    }
    this.isInfrastructureEdit.set(true);
    this.isEditing.set(true);
    this.editingComponentId.set(componentId);
    this.infraDetail.set(null);
    this.loadingInfraDetail.set(true);
    this.infraFormEpoch.update((value) => value + 1);
    this.formError.set('');
    this.modalOpen.set(true);
    this.infrastructureCatalogService.get(componentId).subscribe({
      next: (detail) => {
        this.infraDetail.set(detail);
        this.infraFormEpoch.update((value) => value + 1);
        this.loadingInfraDetail.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadingInfraDetail.set(false);
        this.toastService.error(resolveInfrastructureCatalogError(error, 'get'));
        this.closeModal();
      },
    });
  }

  private saveInfrastructure(): void {
    const id = this.editingComponentId();
    const payload = this.infraForm()?.buildPayload() ?? null;
    if (id == null || !payload) return;

    this.saving.set(true);
    this.formError.set('');
    this.infrastructureCatalogService.update(id, payload as InfrastructureUpdateRequest).subscribe({
      next: () => {
        this.toastService.success('Infraestructura actualizada correctamente');
        this.saving.set(false);
        this.closeModal();
        this.loadComponents();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toastService.error(resolveInfrastructureCatalogError(error, 'update'));
      },
    });
  }

  private resolvePayloadName(): string {
    const raw = toCatalogUpperCase(this.form.name).trim();
    if (!raw) return '';
    if (this.form.componentType === 'DATABASE') {
      return buildDatabaseComponentName(raw);
    }
    return raw;
  }

  private loadComponents(): void {
    this.loading.set(true);
    this.componentsService.getComponents().subscribe({
      next: (components) => {
        this.rows.set(components.map((component) => this.toRow(component)));
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.rows.set([]);
        this.toastService.error(this.resolveErrorMessage(error, 'list'));
      },
    });
  }

  private toRow(component: CatalogComponent): ComponentRow {
    return {
      ...component,
      _rowId: `api-${component.componentId ?? component.name}`,
    };
  }

  private emptyForm(): CreateForm {
    return {
      componentType: 'SYSTEM',
      name: '',
      acronym: '',
      resourceType: '',
      description: '',
      isActive: 'Y',
      drpChecked: false,
      originalDrp: null,
      drpTouched: false,
    };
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
    if (error.status === 404) return 'El componente no existe o ya fue eliminado.';
    if (error.status === 409) {
      return action === 'delete'
        ? 'No se puede eliminar: el componente tiene registros relacionados.'
        : 'Ya existe un componente con ese nombre y tipo.';
    }
    if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
    if (action === 'list') return 'No fue posible cargar los componentes.';
    if (action === 'update') return 'No fue posible actualizar el componente.';
    if (action === 'delete') return 'No fue posible eliminar el componente.';
    return 'No fue posible crear el componente.';
  }
}
