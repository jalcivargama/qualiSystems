import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Textarea } from 'primeng/textarea';
import { ToastService } from '../../../../core/toast.service';
import { CatalogDateComponent } from '../../../../shared/catalog/catalog-date.component';
import { CatalogHeaderComponent } from '../../../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../../../shared/catalog/catalog-state.component';
import { CatalogSurfaceComponent } from '../../../../shared/catalog/catalog-surface.component';
import { CatalogToolbarComponent } from '../../../../shared/catalog/catalog-toolbar.component';
import { SearchableSelectOption } from '../../../../shared/ui/searchable-select/searchable-select.models';
import { AreasService } from '../../../areas/components/areas/areas.service';
import { CatalogArea } from '../../../areas/components/areas/models/catalog-area.model';
import { ComponentsService } from '../componentes/components.service';
import { CatalogComponent } from '../componentes/models/component.model';
import { SystemDetailsService } from './system-details.service';
import {
  Criticality,
  SystemDetail,
  SystemDetailRequest,
  SystemDetailUpdateRequest,
  SystemStatus,
} from './models/system-detail.model';

type SystemRow = SystemDetail & { _rowId: string };

type SystemForm = {
  componentId: number | null;
  businessObjective: string;
  ownerArea: string;
  criticality: Criticality | '';
  systemStatus: SystemStatus;
  goLiveDate: string;
  endOfLifeDate: string;
};

@Component({
  selector: 'app-sistemas',
  imports: [
    FormsModule,
    TableModule,
    Dialog,
    Button,
    Select,
    Textarea,
    CatalogDateComponent,
    ConfirmDialog,
    CatalogHeaderComponent,
    CatalogToolbarComponent,
    CatalogSurfaceComponent,
    CatalogStateComponent,
  ],
  providers: [ConfirmationService],
  templateUrl: './sistemas.component.html',
  styleUrl: './sistemas.component.css',
})
export class SistemasComponent implements OnInit {
  private readonly systemDetailsService = inject(SystemDetailsService);
  private readonly componentsService = inject(ComponentsService);
  private readonly areasService = inject(AreasService);
  private readonly toastService = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);

  readonly criticalityOptions: { value: Criticality; label: string }[] = [
    { value: 'LOW', label: 'BAJA' },
    { value: 'MEDIUM', label: 'MEDIA' },
    { value: 'HIGH', label: 'ALTA' },
    { value: 'CRITICAL', label: 'CRÍTICA' },
  ];

  readonly systemStatusOptions: { value: SystemStatus; label: string }[] = [
    { value: 'PLANNED', label: 'PLANIFICADO' },
    { value: 'ACTIVE', label: 'ACTIVO' },
    { value: 'DEPRECATED', label: 'DEPRECADO' },
    { value: 'RETIRED', label: 'RETIRADO' },
  ];

  private readonly criticalityLabels = Object.fromEntries(
    this.criticalityOptions.map((option) => [option.value, option.label]),
  ) as Record<Criticality, string>;

  private readonly systemStatusLabels = Object.fromEntries(
    this.systemStatusOptions.map((option) => [option.value, option.label]),
  ) as Record<SystemStatus, string>;

  readonly rows = signal<SystemRow[]>([]);
  readonly components = signal<CatalogComponent[]>([]);
  readonly areas = signal<CatalogArea[]>([]);
  readonly loading = signal(false);
  readonly searchTerm = signal('');
  readonly modalOpen = signal(false);
  readonly isEditing = signal(false);
  readonly editingComponentId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly formError = signal('');
  form: SystemForm = this.emptyForm();

  readonly availableSystemComponents = computed(() => {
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
      return type === 'SYSTEM' && active === 'Y' && Number.isFinite(id) && !usedIds.has(id);
    });
  });

  readonly systemComponentOptions = computed<SearchableSelectOption[]>(() =>
    this.availableSystemComponents().map((component) => ({
      value: Number(component.componentId),
      label: component.name?.trim() || String(component.componentId),
      group: 'SISTEMA',
      searchText: component.acronym?.trim() || '',
    })),
  );

  readonly areaOptions = computed<SearchableSelectOption[]>(() =>
    this.areas().map((area) => ({
      value: area.areaName,
      label: area.areaName?.trim() || area.areaName,
      searchText: [area.acronym, area.description].filter(Boolean).join(' '),
    })),
  );

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const rows = this.rows();
    if (!query) return rows;
    return rows.filter((row) =>
      [
        this.componentName(row.componentId),
        row.businessObjective,
        row.ownerArea,
        this.labelForCriticality(row.criticality),
        this.labelForSystemStatus(row.systemStatus),
        row.goLiveDate,
        row.endOfLifeDate,
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)),
    );
  });

  ngOnInit(): void {
    this.loadSystemDetails();
    this.loadSystemComponents();
    this.loadAreas();
  }

  get canSubmit(): boolean {
    const componentId = this.resolveComponentId() ?? this.editingComponentId();
    return !!this.form.systemStatus && componentId != null;
  }

  onComponentIdChange(value: number | string | null): void {
    this.form.componentId = this.toComponentId(value);
  }

  onOwnerAreaChange(value: number | string | null): void {
    this.form.ownerArea = value == null || value === '' ? '' : String(value);
  }

  onCriticalityChange(value: Criticality | string | null): void {
    this.form.criticality = value == null || value === '' ? '' : (value as Criticality);
  }

  labelForCriticality(value: string | null | undefined): string {
    if (!value) return '—';
    return this.criticalityLabels[value as Criticality] ?? value;
  }

  labelForSystemStatus(value: string | null | undefined): string {
    if (!value) return '—';
    return this.systemStatusLabels[value as SystemStatus] ?? value;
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
    this.loadSystemComponents();
    this.loadAreas();
  }

  openEdit(row: SystemRow): void {
    const componentId = this.toComponentId(row.componentId);
    this.isEditing.set(true);
    this.editingComponentId.set(componentId);
    this.form = {
      componentId,
      businessObjective: row.businessObjective ?? '',
      ownerArea: row.ownerArea ?? '',
      criticality: (row.criticality as Criticality | null) ?? '',
      systemStatus: row.systemStatus,
      goLiveDate: row.goLiveDate ?? '',
      endOfLifeDate: row.endOfLifeDate ?? '',
    };
    this.formError.set('');
    this.modalOpen.set(true);
    this.loadAreas();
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
      this.toastService.error('No se pudo identificar el detalle de sistema a eliminar.');
      return;
    }

    const label = this.componentName(id);
    this.confirmation.confirm({
      header: 'Eliminar detalle de sistema',
      message: `¿Eliminar el detalle de sistema "${label !== '—' ? label : id}"?`,
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined',
      acceptButtonStyleClass: 'p-button-danger',
      defaultFocus: 'reject',
      accept: () => this.performDelete(id),
    });
  }

  save(): void {
    if (this.saving() || this.deleting() || !this.canSubmit) return;

    if (!this.form.systemStatus) {
      this.formError.set('Completa los campos obligatorios.');
      return;
    }

    const ownerArea = this.form.ownerArea.trim();

    const goLiveDate = this.form.goLiveDate.trim();
    const endOfLifeDate = this.form.endOfLifeDate.trim();
    if (goLiveDate && endOfLifeDate && endOfLifeDate < goLiveDate) {
      this.formError.set('La fecha de fin de vida no puede ser anterior a la puesta en producción.');
      return;
    }

    const businessObjective = this.form.businessObjective.trim();

    this.saving.set(true);
    this.formError.set('');

    const componentId = this.resolveComponentId() ?? this.editingComponentId();
    if (componentId == null) {
      this.saving.set(false);
      this.formError.set('Selecciona un componente SISTEMA.');
      return;
    }
    this.form.componentId = componentId;

    if (this.isEditing()) {
      const updateBody: SystemDetailUpdateRequest = {
        componentId,
        systemStatus: this.form.systemStatus,
        businessObjective: businessObjective || null,
        ownerArea: ownerArea || null,
        criticality: this.form.criticality || null,
        goLiveDate: goLiveDate || null,
        endOfLifeDate: endOfLifeDate || null,
      };

      this.systemDetailsService.updateSystemDetail(componentId, updateBody).subscribe({
        next: () => {
          this.toastService.success('Detalle de sistema actualizado correctamente');
          this.saving.set(false);
          this.closeModal();
          this.loadSystemDetails();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(this.resolveErrorMessage(error, 'update'));
        },
      });
      return;
    }

    const createBody: SystemDetailRequest = {
      componentId,
      systemStatus: this.form.systemStatus,
      goLiveDate: goLiveDate || null,
      endOfLifeDate: endOfLifeDate || null,
    };
    if (businessObjective) createBody.businessObjective = businessObjective;
    if (ownerArea) createBody.ownerArea = ownerArea;
    if (this.form.criticality) createBody.criticality = this.form.criticality;

    this.systemDetailsService.createSystemDetail(createBody).subscribe({
      next: () => {
        this.toastService.success('Detalle de sistema creado correctamente');
        this.saving.set(false);
        this.closeModal();
        this.loadSystemDetails();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toastService.error(this.resolveErrorMessage(error, 'create'));
      },
    });
  }

  private performDelete(id: number): void {
    this.deleting.set(true);
    this.formError.set('');

    this.systemDetailsService.deleteSystemDetail(id).subscribe({
      next: () => {
        this.toastService.success('Detalle de sistema eliminado correctamente');
        this.deleting.set(false);
        this.closeModal();
        this.loadSystemDetails();
      },
      error: (error: HttpErrorResponse) => {
        this.deleting.set(false);
        this.toastService.error(this.resolveErrorMessage(error, 'delete'));
      },
    });
  }

  private loadSystemDetails(): void {
    this.loading.set(true);
    this.systemDetailsService.getAllSystemDetails().subscribe({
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

  private loadSystemComponents(): void {
    this.componentsService.getComponents().subscribe({
      next: (components) => {
        this.components.set(Array.isArray(components) ? components : []);
      },
      error: () => {
        this.components.set([]);
      },
    });
  }

  private loadAreas(): void {
    this.areasService.getAllAreas().subscribe({
      next: (areas) => {
        this.areas.set(Array.isArray(areas) ? areas : []);
      },
      error: () => {
        this.areas.set([]);
      },
    });
  }

  private toRow(detail: SystemDetail): SystemRow {
    return {
      ...detail,
      _rowId: `api-${detail.componentId}`,
    };
  }

  private emptyForm(): SystemForm {
    return {
      componentId: null,
      businessObjective: '',
      ownerArea: '',
      criticality: '',
      systemStatus: 'ACTIVE',
      goLiveDate: '',
      endOfLifeDate: '',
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
    if (error.status === 404) return 'El detalle de sistema no existe o ya fue eliminado.';
    if (error.status === 409) {
      if (action === 'delete') {
        return 'No se puede eliminar: el sistema tiene registros relacionados.';
      }
      return action === 'update'
        ? 'No se puede actualizar por restricciones relacionadas.'
        : 'Conflicto: el componente ya tiene detalle o no es de tipo SISTEMA.';
    }
    if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
    if (action === 'list') return 'No fue posible cargar los detalles de sistema.';
    if (action === 'update') return 'No fue posible actualizar el detalle de sistema.';
    if (action === 'delete') return 'No fue posible eliminar el detalle de sistema.';
    return 'No fue posible crear el detalle de sistema.';
  }
}
