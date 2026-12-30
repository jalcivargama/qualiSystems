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
import { Textarea } from 'primeng/textarea';
import { ToastService } from '../../../../core/toast.service';
import { CatalogHeaderComponent } from '../../../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../../../shared/catalog/catalog-state.component';
import { CatalogSurfaceComponent } from '../../../../shared/catalog/catalog-surface.component';
import { CatalogToolbarComponent } from '../../../../shared/catalog/catalog-toolbar.component';
import { SearchableSelectOption } from '../../../../shared/ui/searchable-select/searchable-select.models';
import { ComponentsService } from '../../../catalogo-principal/components/componentes/components.service';
import { CatalogComponent } from '../../../catalogo-principal/components/componentes/models/component.model';
import { DependenciesService } from '../dependencias/dependencies.service';
import { Dependency } from '../dependencias/models/dependency.model';
import { DataFlowsService } from './data-flows.service';
import { DataFlow, DataFlowRequest, Sensitivity } from './models/data-flow.model';

type DataFlowRow = DataFlow & { _rowId: string };

type DataFlowForm = {
  dependencyId: number | null;
  dataName: string;
  periodicity: string;
  sensitivity: Sensitivity | '';
  dataFormat: string;
  description: string;
};

@Component({
  selector: 'app-flujos-de-datos',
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
  ],
  providers: [ConfirmationService],
  templateUrl: './flujos-de-datos.component.html',
  styleUrl: './flujos-de-datos.component.css',
})
export class FlujosDeDatosComponent implements OnInit {
  private readonly dataFlowsService = inject(DataFlowsService);
  private readonly dependenciesService = inject(DependenciesService);
  private readonly componentsService = inject(ComponentsService);
  private readonly toastService = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);

  readonly sensitivityOptions: { value: Sensitivity; label: string }[] = [
    { value: 'PUBLIC', label: 'PÚBLICA' },
    { value: 'INTERNAL', label: 'INTERNA' },
    { value: 'CONFIDENTIAL', label: 'CONFIDENCIAL' },
    { value: 'RESTRICTED', label: 'RESTRINGIDA' },
  ];

  private readonly sensitivityLabels = Object.fromEntries(
    this.sensitivityOptions.map((option) => [option.value, option.label]),
  ) as Record<Sensitivity, string>;

  readonly rows = signal<DataFlowRow[]>([]);
  readonly dependencies = signal<Dependency[]>([]);
  readonly components = signal<CatalogComponent[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly searchTerm = signal('');
  readonly modalOpen = signal(false);
  readonly isEditing = signal(false);
  readonly editingDataFlowId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly formError = signal('');
  form: DataFlowForm = this.emptyForm();

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const rows = this.rows();
    if (!query) return rows;
    return rows.filter((row) =>
      [
        row.dataFlowId,
        this.dependencyLabel(row.dependencyId),
        row.dataName,
        row.periodicity,
        this.labelForSensitivity(row.sensitivity),
        row.dataFormat,
        row.description,
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)),
    );
  });

  readonly dependencyOptions = computed<SearchableSelectOption[]>(() =>
    this.dependencies()
      .filter((dependency) => dependency.dependencyId != null)
      .map((dependency) => ({
        value: Number(dependency.dependencyId),
        label: this.dependencyLabel(dependency.dependencyId),
        searchText: `${this.componentName(dependency.originComponentId)} ${this.componentName(dependency.targetComponentId)}`,
      })),
  );

  ngOnInit(): void {
    this.loadDataFlows();
    this.loadDependencies();
    this.loadComponents();
  }

  get canSubmit(): boolean {
    return this.form.dependencyId != null && this.form.dataName.trim().length > 0;
  }

  onDependencyIdChange(value: number | string | null): void {
    this.form.dependencyId = this.toId(value);
  }

  componentName(componentId: number | null | undefined): string {
    if (componentId == null) return '—';
    const match = this.components().find(
      (component) => Number(component.componentId) === Number(componentId),
    );
    return match?.name?.trim() || String(componentId);
  }

  dependencyLabel(dependencyId: number | null | undefined): string {
    if (dependencyId == null) return '—';
    const dependency = this.dependencies().find(
      (item) => Number(item.dependencyId) === Number(dependencyId),
    );
    if (!dependency) return String(dependencyId);
    const origin = this.componentName(dependency.originComponentId);
    const target = this.componentName(dependency.targetComponentId);
    return `#${dependency.dependencyId}: ${origin} → ${target}`;
  }

  labelForSensitivity(value: string | null | undefined): string {
    if (!value) return '—';
    return this.sensitivityLabels[value as Sensitivity] ?? value;
  }

  clearSearch(): void {
    this.searchTerm.set('');
  }

  openCreate(): void {
    this.isEditing.set(false);
    this.editingDataFlowId.set(null);
    this.form = this.emptyForm();
    this.formError.set('');
    this.modalOpen.set(true);
    this.loadDependencies();
    this.loadComponents();
  }

  openEdit(row: DataFlowRow): void {
    this.isEditing.set(true);
    this.editingDataFlowId.set(this.toId(row.dataFlowId));
    this.form = {
      dependencyId: this.toId(row.dependencyId),
      dataName: row.dataName ?? '',
      periodicity: row.periodicity ?? '',
      sensitivity: (row.sensitivity as Sensitivity | null) ?? '',
      dataFormat: row.dataFormat ?? '',
      description: row.description ?? '',
    };
    this.formError.set('');
    this.modalOpen.set(true);
    this.loadDependencies();
    this.loadComponents();
  }

  onDialogVisible(open: boolean): void {
    if (!open) this.closeModal();
  }

  closeModal(): void {
    if (this.saving() || this.deleting()) return;
    this.modalOpen.set(false);
    this.isEditing.set(false);
    this.editingDataFlowId.set(null);
    this.formError.set('');
    this.saving.set(false);
    this.deleting.set(false);
  }

  deleteCurrent(): void {
    if (!this.isEditing() || this.saving() || this.deleting()) return;

    const id = this.editingDataFlowId();
    if (id == null) {
      this.toastService.error('No se pudo identificar el flujo de datos a eliminar.');
      return;
    }

    const label = this.form.dataName.trim() || id;
    this.confirmation.confirm({
      header: 'Eliminar flujo de datos',
      message: `¿Eliminar el flujo de datos "${label}"?`,
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined',
      acceptButtonStyleClass: 'p-button-danger',
      defaultFocus: 'reject',
      accept: () => {
        this.deleting.set(true);
        this.formError.set('');

        this.dataFlowsService.deleteDataFlow(id).subscribe({
          next: () => {
            this.toastService.success('Flujo de datos eliminado correctamente');
            this.deleting.set(false);
            this.closeModal();
            this.loadDataFlows();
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

    const dependencyId = this.toId(this.form.dependencyId);
    const dataName = this.form.dataName.trim();
    const periodicity = this.form.periodicity.trim();
    const dataFormat = this.form.dataFormat.trim();
    const description = this.form.description.trim();

    if (dependencyId == null || !dataName) {
      this.formError.set('Completa los campos obligatorios.');
      return;
    }

    if (dataName.length > 200) {
      this.formError.set('El dato intercambiado no puede superar 200 caracteres.');
      return;
    }

    if (periodicity.length > 100) {
      this.formError.set('La periodicidad no puede superar 100 caracteres.');
      return;
    }

    if (dataFormat.length > 100) {
      this.formError.set('El formato no puede superar 100 caracteres.');
      return;
    }

    this.saving.set(true);
    this.formError.set('');

    if (this.isEditing()) {
      const id = this.editingDataFlowId();
      if (id == null) {
        this.saving.set(false);
        this.toastService.error('No se pudo identificar el flujo de datos a actualizar.');
        return;
      }

      const updateBody: DataFlowRequest = {
        dependencyId,
        dataName,
        periodicity: periodicity || null,
        sensitivity: this.form.sensitivity || null,
        dataFormat: dataFormat || null,
        description: description || null,
      };

      this.dataFlowsService.updateDataFlow(id, updateBody).subscribe({
        next: () => {
          this.toastService.success('Flujo de datos actualizado correctamente');
          this.saving.set(false);
          this.closeModal();
          this.loadDataFlows();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(this.resolveErrorMessage(error, 'update'));
        },
      });
      return;
    }

    const createBody: DataFlowRequest = { dependencyId, dataName };
    if (periodicity) createBody.periodicity = periodicity;
    if (this.form.sensitivity) createBody.sensitivity = this.form.sensitivity;
    if (dataFormat) createBody.dataFormat = dataFormat;
    if (description) createBody.description = description;

    this.dataFlowsService.createDataFlow(createBody).subscribe({
      next: () => {
        this.toastService.success('Flujo de datos creado correctamente');
        this.saving.set(false);
        this.closeModal();
        this.loadDataFlows();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toastService.error(this.resolveErrorMessage(error, 'create'));
      },
    });
  }

  private loadDataFlows(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.dataFlowsService.getAllDataFlows().subscribe({
      next: (flows) => {
        this.rows.set(flows.map((flow) => this.toRow(flow)));
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.rows.set([]);
        const message = this.resolveErrorMessage(error, 'list');
        this.loadError.set(message);
        this.toastService.error(message);
      },
    });
  }

  private loadDependencies(): void {
    this.dependenciesService.getAllDependencies().subscribe({
      next: (dependencies) => {
        this.dependencies.set(Array.isArray(dependencies) ? dependencies : []);
      },
      error: () => {
        this.dependencies.set([]);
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

  private toRow(flow: DataFlow): DataFlowRow {
    return {
      ...flow,
      _rowId: `data-flow-${flow.dataFlowId ?? `${flow.dependencyId}-${flow.dataName}`}`,
    };
  }

  private emptyForm(): DataFlowForm {
    return {
      dependencyId: null,
      dataName: '',
      periodicity: '',
      sensitivity: '',
      dataFormat: '',
      description: '',
    };
  }

  private toId(value: number | string | null | undefined): number | null {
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
    if (error.status === 404) return 'El flujo de datos no existe o ya fue eliminado.';
    if (error.status === 409) {
      return action === 'delete'
        ? 'No se puede eliminar: el flujo tiene relaciones asociadas.'
        : 'Conflicto: la dependencia no existe o hay una restricción en base de datos.';
    }
    if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
    if (action === 'list') return 'No fue posible cargar los flujos de datos.';
    if (action === 'update') return 'No fue posible actualizar el flujo de datos.';
    if (action === 'delete') return 'No fue posible eliminar el flujo de datos.';
    return 'No fue posible crear el flujo de datos.';
  }
}
