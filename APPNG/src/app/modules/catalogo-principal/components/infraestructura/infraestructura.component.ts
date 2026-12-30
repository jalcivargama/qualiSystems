import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { TableModule } from 'primeng/table';
import { ToastService } from '../../../../core/toast.service';
import { CatalogHeaderComponent } from '../../../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../../../shared/catalog/catalog-state.component';
import { CatalogSurfaceComponent } from '../../../../shared/catalog/catalog-surface.component';
import { CatalogToolbarComponent } from '../../../../shared/catalog/catalog-toolbar.component';
import { InfraestructuraFormComponent } from './infraestructura-form/infraestructura-form.component';
import { InfrastructureCatalogService } from './infrastructure-catalog.service';
import { InfrastructureDetailsService } from './infrastructure-details.service';
import { resolveInfrastructureCatalogError } from './infrastructure-catalog-errors';
import {
  INFRASTRUCTURE_HOSTING_MODEL_OPTIONS,
  InfrastructureCatalogListResponse,
  InfrastructureCatalogResponse,
  InfrastructureCreateRequest,
  InfrastructureUpdateRequest,
} from './models/infrastructure-catalog.model';
import { HostingModel } from './models/infrastructure-detail.model';

type InfrastructureRow = InfrastructureCatalogListResponse & { _rowId: string };

@Component({
  selector: 'app-infraestructura',
  imports: [
    FormsModule,
    TableModule,
    Dialog,
    Button,
    ConfirmDialog,
    CatalogHeaderComponent,
    CatalogToolbarComponent,
    CatalogSurfaceComponent,
    CatalogStateComponent,
    InfraestructuraFormComponent,
  ],
  providers: [ConfirmationService],
  templateUrl: './infraestructura.component.html',
  styleUrl: './infraestructura.component.css',
})
export class InfraestructuraComponent implements OnInit {
  private readonly infrastructureCatalogService = inject(InfrastructureCatalogService);
  private readonly infrastructureDetailsService = inject(InfrastructureDetailsService);
  private readonly toastService = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly infraForm = viewChild(InfraestructuraFormComponent);

  private readonly hostingModelLabels = Object.fromEntries(
    INFRASTRUCTURE_HOSTING_MODEL_OPTIONS.map((option) => [option.value, option.label]),
  ) as Record<HostingModel, string>;

  readonly rows = signal<InfrastructureRow[]>([]);
  readonly loading = signal(false);
  readonly searchTerm = signal('');
  readonly modalOpen = signal(false);
  readonly isEditing = signal(false);
  readonly editingComponentId = signal<number | null>(null);
  readonly editDetail = signal<InfrastructureCatalogResponse | null>(null);
  readonly loadingDetail = signal(false);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly formEpoch = signal(0);

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const rows = this.rows();
    if (!query) return rows;
    return rows.filter((row) =>
      [
        row.name,
        row.hostname,
        row.ipAddress,
        row.operatingSystem,
        this.labelForHostingModel(row.hostingModel),
        String(row.serviceCount ?? ''),
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)),
    );
  });

  ngOnInit(): void {
    this.loadInfrastructureList();
  }

  labelForHostingModel(value: string | null | undefined): string {
    if (!value) return '—';
    return this.hostingModelLabels[value as HostingModel] ?? value;
  }

  displayValue(value: string | null | undefined): string {
    return value?.trim() ? value : '—';
  }

  openCreate(): void {
    if (this.saving() || this.deleting()) return;
    this.isEditing.set(false);
    this.editingComponentId.set(null);
    this.editDetail.set(null);
    this.loadingDetail.set(false);
    this.formEpoch.update((value) => value + 1);
    this.modalOpen.set(true);
  }

  openEdit(row: InfrastructureRow): void {
    const componentId = Number(row.componentId);
    if (!Number.isFinite(componentId) || this.saving() || this.deleting()) return;
    this.isEditing.set(true);
    this.editingComponentId.set(componentId);
    this.editDetail.set(null);
    this.loadingDetail.set(true);
    this.formEpoch.update((value) => value + 1);
    this.modalOpen.set(true);
    this.infrastructureCatalogService.get(componentId).subscribe({
      next: (detail) => {
        this.editDetail.set(detail);
        this.formEpoch.update((value) => value + 1);
        this.loadingDetail.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadingDetail.set(false);
        this.toastService.error(resolveInfrastructureCatalogError(error, 'get'));
        this.closeModal();
      },
    });
  }

  onDialogVisible(open: boolean): void {
    if (!open) this.closeModal();
  }

  closeModal(): void {
    if (this.saving() || this.deleting()) return;
    this.modalOpen.set(false);
    this.isEditing.set(false);
    this.editingComponentId.set(null);
    this.editDetail.set(null);
    this.loadingDetail.set(false);
    this.saving.set(false);
    this.deleting.set(false);
    this.formEpoch.update((value) => value + 1);
  }

  deleteCurrent(): void {
    if (!this.isEditing() || this.saving() || this.deleting() || this.loadingDetail()) return;

    const id = this.editingComponentId();
    if (id == null) {
      this.toastService.error('No se pudo identificar el detalle de infraestructura a eliminar.');
      return;
    }

    const label = this.editDetail()?.name?.trim() || String(id);
    this.confirmation.confirm({
      header: 'Eliminar detalle de infraestructura',
      message: `¿Eliminar el detalle de infraestructura "${label}"? También se eliminarán los servicios asociados. El componente principal se conservará.`,
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined',
      acceptButtonStyleClass: 'p-button-danger',
      defaultFocus: 'reject',
      accept: () => {
        this.deleting.set(true);
        this.infrastructureDetailsService.deleteInfrastructureDetail(id).subscribe({
          next: () => {
            this.toastService.success('Detalle de infraestructura eliminado correctamente');
            this.deleting.set(false);
            this.closeModal();
            this.loadInfrastructureList();
          },
          error: (error: HttpErrorResponse) => {
            this.deleting.set(false);
            this.toastService.error(resolveInfrastructureCatalogError(error, 'delete'));
          },
        });
      },
    });
  }

  save(): void {
    if (this.saving() || this.deleting() || this.loadingDetail()) return;
    const form = this.infraForm();
    const payload = form?.buildPayload() ?? null;
    if (!payload) return;

    this.saving.set(true);
    if (this.isEditing()) {
      const id = this.editingComponentId();
      if (id == null) {
        this.saving.set(false);
        this.toastService.error('No se pudo identificar la infraestructura a actualizar.');
        return;
      }
      this.infrastructureCatalogService.update(id, payload as InfrastructureUpdateRequest).subscribe({
        next: () => {
          this.toastService.success('Infraestructura actualizada correctamente');
          this.saving.set(false);
          this.closeModal();
          this.loadInfrastructureList();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(resolveInfrastructureCatalogError(error, 'update'));
        },
      });
      return;
    }

    this.infrastructureCatalogService.create(payload as InfrastructureCreateRequest).subscribe({
      next: () => {
        this.toastService.success('Infraestructura creada correctamente');
        this.saving.set(false);
        this.closeModal();
        this.loadInfrastructureList();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toastService.error(resolveInfrastructureCatalogError(error, 'create'));
      },
    });
  }

  private loadInfrastructureList(): void {
    this.loading.set(true);
    this.infrastructureCatalogService.list().subscribe({
      next: (rows) => {
        this.rows.set((Array.isArray(rows) ? rows : []).map((row) => this.toRow(row)));
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.toastService.error(resolveInfrastructureCatalogError(error, 'list'));
      },
    });
  }

  private toRow(row: InfrastructureCatalogListResponse): InfrastructureRow {
    return {
      ...row,
      _rowId: `infra-${row.componentId}`,
    };
  }
}
