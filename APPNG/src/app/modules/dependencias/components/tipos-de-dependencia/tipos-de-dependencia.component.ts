import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { ToastService } from '../../../../core/toast.service';
import { CatalogHeaderComponent } from '../../../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../../../shared/catalog/catalog-state.component';
import { CatalogSurfaceComponent } from '../../../../shared/catalog/catalog-surface.component';
import { CatalogToolbarComponent } from '../../../../shared/catalog/catalog-toolbar.component';
import { UppercaseInputDirective } from '../../../../shared/directives/uppercase-input.directive';
import { toCatalogUpperCase } from '../../../../shared/functions/input.functions';
import { DependencyTypesService } from './dependency-types.service';
import { DependencyType, DependencyTypeRequest } from './models/dependency-type.model';

type DependencyTypeRow = DependencyType & { _rowId: string };

type DependencyTypeForm = {
  typeCode: string;
  typeName: string;
};

@Component({
  selector: 'app-tipos-de-dependencia',
  imports: [
    FormsModule,
    TableModule,
    Dialog,
    Button,
    InputText,
    ConfirmDialog,
    CatalogHeaderComponent,
    CatalogToolbarComponent,
    CatalogSurfaceComponent,
    CatalogStateComponent,
    UppercaseInputDirective,
  ],
  providers: [ConfirmationService],
  templateUrl: './tipos-de-dependencia.component.html',
  styleUrl: './tipos-de-dependencia.component.css',
})
export class TiposDeDependenciaComponent implements OnInit {
  private readonly dependencyTypesService = inject(DependencyTypesService);
  private readonly toastService = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);

  readonly rows = signal<DependencyTypeRow[]>([]);
  readonly loading = signal(false);
  readonly searchTerm = signal('');
  readonly modalOpen = signal(false);
  readonly isEditing = signal(false);
  readonly editingDependencyTypeId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly formError = signal('');
  form: DependencyTypeForm = this.emptyForm();

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const rows = this.rows();
    if (!query) return rows;
    return rows.filter((row) =>
      [row.dependencyTypeId, row.typeCode, row.typeName].some((value) =>
        String(value ?? '').toLocaleLowerCase().includes(query),
      ),
    );
  });

  ngOnInit(): void {
    this.loadDependencyTypes();
  }

  get canSubmit(): boolean {
    return this.form.typeCode.trim().length > 0 && this.form.typeName.trim().length > 0;
  }

  openCreate(): void {
    this.isEditing.set(false);
    this.editingDependencyTypeId.set(null);
    this.form = this.emptyForm();
    this.formError.set('');
    this.modalOpen.set(true);
  }

  openEdit(row: DependencyTypeRow): void {
    this.isEditing.set(true);
    this.editingDependencyTypeId.set(row.dependencyTypeId ?? null);
    this.form = {
      typeCode: toCatalogUpperCase(row.typeCode),
      typeName: toCatalogUpperCase(row.typeName),
    };
    this.formError.set('');
    this.modalOpen.set(true);
  }

  onDialogVisible(open: boolean): void {
    if (!open) this.closeModal();
  }

  closeModal(): void {
    this.modalOpen.set(false);
    this.isEditing.set(false);
    this.editingDependencyTypeId.set(null);
    this.formError.set('');
    this.saving.set(false);
    this.deleting.set(false);
  }

  deleteCurrent(): void {
    if (!this.isEditing() || this.saving() || this.deleting()) return;

    const id = this.editingDependencyTypeId();
    if (id == null) {
      this.toastService.error('No se pudo identificar el tipo de dependencia a eliminar.');
      return;
    }

    const label = this.form.typeName.trim() || id;
    this.confirmation.confirm({
      header: 'Eliminar tipo de dependencia',
      message: `¿Eliminar el tipo de dependencia "${label}"?`,
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined',
      acceptButtonStyleClass: 'p-button-danger',
      defaultFocus: 'reject',
      accept: () => {
        this.deleting.set(true);
        this.formError.set('');
        this.dependencyTypesService.deleteDependencyType(id).subscribe({
          next: () => {
            this.toastService.success('Tipo de dependencia eliminado correctamente');
            this.closeModal();
            this.loadDependencyTypes();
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

    const typeCode = toCatalogUpperCase(this.form.typeCode.trim());
    const typeName = toCatalogUpperCase(this.form.typeName.trim());
    this.form.typeCode = typeCode;
    this.form.typeName = typeName;

    if (!typeCode || !typeName) {
      this.formError.set('Completa los campos obligatorios.');
      return;
    }

    if (typeCode.length > 40) {
      this.formError.set('El código no puede superar 40 caracteres.');
      return;
    }

    if (typeName.length > 100) {
      this.formError.set('El nombre no puede superar 100 caracteres.');
      return;
    }

    const body: DependencyTypeRequest = { typeCode, typeName };

    this.saving.set(true);
    this.formError.set('');

    if (this.isEditing()) {
      const id = this.editingDependencyTypeId();
      if (id == null) {
        this.saving.set(false);
        this.toastService.error('No se pudo identificar el tipo de dependencia a actualizar.');
        return;
      }

      this.dependencyTypesService.updateDependencyType(id, body).subscribe({
        next: () => {
          this.toastService.success('Tipo de dependencia actualizado correctamente');
          this.closeModal();
          this.loadDependencyTypes();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(this.resolveErrorMessage(error, 'update'));
        },
      });
      return;
    }

    this.dependencyTypesService.createDependencyType(body).subscribe({
      next: () => {
        this.toastService.success('Tipo de dependencia creado correctamente');
        this.closeModal();
        this.loadDependencyTypes();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toastService.error(this.resolveErrorMessage(error, 'create'));
      },
    });
  }

  private loadDependencyTypes(): void {
    this.loading.set(true);
    this.dependencyTypesService.getAllDependencyTypes().subscribe({
      next: (types) => {
        this.rows.set(types.map((type) => this.toRow(type)));
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.rows.set([]);
        this.toastService.error(this.resolveErrorMessage(error, 'list'));
      },
    });
  }

  private toRow(type: DependencyType): DependencyTypeRow {
    return {
      ...type,
      _rowId: `dep-type-${type.dependencyTypeId ?? type.typeCode}`,
    };
  }

  private emptyForm(): DependencyTypeForm {
    return {
      typeCode: '',
      typeName: '',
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
    if (error.status === 404) return 'El tipo de dependencia no existe o ya fue eliminado.';
    if (error.status === 409) {
      return action === 'delete'
        ? 'No se puede eliminar: el tipo tiene dependencias asociadas.'
        : 'Conflicto: ya existe un tipo con ese código o nombre.';
    }
    if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
    if (action === 'list') return 'No fue posible cargar los tipos de dependencia.';
    if (action === 'update') return 'No fue posible actualizar el tipo de dependencia.';
    if (action === 'delete') return 'No fue posible eliminar el tipo de dependencia.';
    return 'No fue posible crear el tipo de dependencia.';
  }
}
