import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { ToastService } from '../../../../../core/toast.service';
import { CatalogHeaderComponent } from '../../../../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../../../../shared/catalog/catalog-state.component';
import { CatalogSurfaceComponent } from '../../../../../shared/catalog/catalog-surface.component';
import { CatalogToolbarComponent } from '../../../../../shared/catalog/catalog-toolbar.component';
import { DeleteGroupDialogComponent } from '../../../../../shared/catalog/delete-group-dialog/delete-group-dialog.component';
import { UppercaseInputDirective } from '../../../../../shared/directives/uppercase-input.directive';
import { toCatalogUpperCase } from '../../../../../shared/functions/input.functions';
import { ComponentGroupsService } from '../component-groups.service';
import type { ComponentGroup } from '../models/component-group.model';

type GroupRow = ComponentGroup & { _rowId: string };

const MAX_NAME_LENGTH = 200;

@Component({
  selector: 'app-grupos-de-componentes',
  imports: [
    FormsModule,
    TableModule,
    Dialog,
    Button,
    InputText,
    CatalogHeaderComponent,
    CatalogToolbarComponent,
    CatalogSurfaceComponent,
    CatalogStateComponent,
    DeleteGroupDialogComponent,
    UppercaseInputDirective,
  ],
  templateUrl: './grupos-de-componentes.component.html',
  styleUrl: './grupos-de-componentes.component.css',
})
export class GruposDeComponentesComponent implements OnInit {
  private readonly groupsService = inject(ComponentGroupsService);
  private readonly toastService = inject(ToastService);

  readonly rows = signal<GroupRow[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly searchTerm = signal('');
  readonly modalOpen = signal(false);
  readonly isEditing = signal(false);
  readonly editingGroupId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');
  formName = '';

  readonly deleteVisible = signal(false);
  readonly deleteError = signal('');
  readonly deleteLoading = signal(false);
  readonly deleteReady = signal(false);
  readonly deleting = signal(false);
  private readonly deleteTarget = signal<{
    groupId: number;
    name: string;
    componentCount: number;
  } | null>(null);

  readonly deleteGroupName = computed(() => this.deleteTarget()?.name ?? '');
  readonly deleteGroupComponentCount = computed(
    () => this.deleteTarget()?.componentCount ?? 0,
  );

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const rows = this.rows();
    if (!query) return rows;
    return rows.filter((row) =>
      String(row.name ?? '')
        .toLocaleLowerCase()
        .includes(query),
    );
  });

  readonly maxNameLength = MAX_NAME_LENGTH;

  ngOnInit(): void {
    this.loadGroups();
  }

  get canSubmit(): boolean {
    const name = toCatalogUpperCase(this.formName).trim();
    return name.length > 0 && name.length <= MAX_NAME_LENGTH;
  }

  openCreate(): void {
    this.isEditing.set(false);
    this.editingGroupId.set(null);
    this.formName = '';
    this.formError.set('');
    this.modalOpen.set(true);
  }

  openEdit(row: GroupRow): void {
    this.isEditing.set(true);
    this.editingGroupId.set(row.id);
    this.formName = toCatalogUpperCase(row.name ?? '');
    this.formError.set('');
    this.modalOpen.set(true);
  }

  closeModal(): void {
    if (this.saving() || this.deleting() || this.deleteLoading() || this.deleteVisible()) return;
    this.resetEditForm();
  }

  onDialogVisible(open: boolean): void {
    if (!open) this.closeModal();
  }

  save(): void {
    if (this.saving() || this.deleting() || this.deleteLoading() || this.deleteVisible() || !this.canSubmit) {
      return;
    }

    const name = toCatalogUpperCase(this.formName).trim();
    this.formName = name;
    if (!name) {
      this.formError.set('Completa los campos obligatorios.');
      return;
    }
    if (name.length > MAX_NAME_LENGTH) {
      this.formError.set(`El nombre no puede superar ${MAX_NAME_LENGTH} caracteres.`);
      return;
    }

    this.saving.set(true);
    this.formError.set('');

    if (this.isEditing()) {
      const id = this.editingGroupId();
      if (id == null) {
        this.saving.set(false);
        this.toastService.error('No se pudo identificar el grupo a actualizar.');
        return;
      }

      this.groupsService.updateGroup(id, { name }).subscribe({
        next: (group) => {
          this.toastService.success('Grupo actualizado correctamente');
          this.saving.set(false);
          this.closeModal();
          this.upsertRow(group);
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.formError.set(this.resolveErrorMessage(error, 'update'));
        },
      });
      return;
    }

    this.groupsService.createGroup({ name }).subscribe({
      next: (created) => {
        const id = created?.id;
        if (id == null || !Number.isFinite(id)) {
          this.saving.set(false);
          this.formError.set('La respuesta no incluye id de grupo.');
          this.loadGroups();
          return;
        }
        this.loadCreatedGroup(id);
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.formError.set(this.resolveErrorMessage(error, 'create'));
      },
    });
  }

  async deleteCurrent(): Promise<void> {
    if (!this.isEditing() || this.saving() || this.deleting() || this.deleteLoading()) return;

    const id = this.editingGroupId();
    if (id == null) {
      this.toastService.error('No se pudo identificar el grupo a eliminar.');
      return;
    }

    this.deleteError.set('');
    this.deleteReady.set(false);
    this.deleteTarget.set(null);
    this.deleteLoading.set(true);
    this.deleteVisible.set(true);

    try {
      const [group, members] = await Promise.all([
        firstValueFrom(this.groupsService.getGroup(id)),
        firstValueFrom(this.groupsService.getGroupComponents(id)),
      ]);

      const name = String(group?.name ?? '').trim();
      if (!name || group?.id == null || !Number.isFinite(group.id)) {
        throw new Error('La respuesta del grupo no incluye nombre válido.');
      }

      const memberList = Array.isArray(members) ? members : [];
      const componentCount = memberList.filter(
        (member) => member.componentId != null && Number.isFinite(member.componentId),
      ).length;

      this.deleteTarget.set({
        groupId: group.id,
        name,
        componentCount,
      });
      this.deleteReady.set(true);
    } catch (error: unknown) {
      this.deleteReady.set(false);
      this.deleteTarget.set(null);
      this.deleteError.set(this.resolveErrorMessage(error, 'load'));
    } finally {
      this.deleteLoading.set(false);
    }
  }

  onDeleteCancel(): void {
    if (this.deleting()) return;
    this.deleteVisible.set(false);
    this.deleteError.set('');
    this.deleteReady.set(false);
    this.deleteLoading.set(false);
    this.deleteTarget.set(null);
    // El formulario de edición permanece abierto con la información ingresada.
  }

  async onDeleteConfirm(): Promise<void> {
    const target = this.deleteTarget();
    if (!target || !this.deleteReady() || this.deleting() || this.deleteLoading()) {
      return;
    }

    this.deleting.set(true);
    this.deleteError.set('');

    try {
      await firstValueFrom(this.groupsService.deleteGroup(target.groupId));
      this.toastService.success('Grupo eliminado correctamente');
      this.deleteVisible.set(false);
      this.deleteReady.set(false);
      this.deleteTarget.set(null);
      this.rows.update((rows) => rows.filter((row) => row.id !== target.groupId));
      this.resetEditForm();
    } catch (error: unknown) {
      this.deleteError.set(this.resolveErrorMessage(error, 'delete'));
    } finally {
      this.deleting.set(false);
    }
  }

  private resetEditForm(): void {
    this.modalOpen.set(false);
    this.isEditing.set(false);
    this.editingGroupId.set(null);
    this.formName = '';
    this.formError.set('');
    this.saving.set(false);
  }

  private loadCreatedGroup(id: number, retried = false): void {
    this.groupsService.getGroup(id).subscribe({
      next: (group) => {
        const name = String(group?.name ?? '').trim();
        if (group?.id !== id || !name) {
          if (!retried) {
            this.loadCreatedGroup(id, true);
            return;
          }
          this.recoverCreatedGroupFromList(id);
          return;
        }
        this.toastService.success('Grupo creado correctamente');
        this.saving.set(false);
        this.closeModal();
        this.upsertRow({ id, name });
      },
      error: () => {
        if (!retried) {
          this.loadCreatedGroup(id, true);
          return;
        }
        this.recoverCreatedGroupFromList(id);
      },
    });
  }

  private recoverCreatedGroupFromList(id: number): void {
    this.groupsService.getGroups().subscribe({
      next: (groups) => {
        const found = (Array.isArray(groups) ? groups : []).find(
          (group) => group?.id === id,
        );
        const name = String(found?.name ?? '').trim();
        this.saving.set(false);
        this.closeModal();
        if (found && name) {
          this.toastService.success('Grupo creado correctamente');
          this.upsertRow({ id, name });
          return;
        }
        this.toastService.error(
          'El grupo se creó, pero no fue posible recuperar su información.',
        );
        this.loadGroups();
      },
      error: () => {
        this.saving.set(false);
        this.closeModal();
        this.toastService.error(
          'El grupo se creó, pero no fue posible recuperar su información.',
        );
        this.loadGroups();
      },
    });
  }

  private loadGroups(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.groupsService.getGroups().subscribe({
      next: (groups) => {
        const list = Array.isArray(groups) ? groups : [];
        this.rows.set(
          list
            .filter((group) => group?.id != null && Number.isFinite(group.id))
            .map((group) => this.toRow(group))
            .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })),
        );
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

  private upsertRow(group: ComponentGroup): void {
    if (group?.id == null || !Number.isFinite(group.id)) {
      this.loadGroups();
      return;
    }

    const next = this.toRow(group);
    this.rows.update((rows) => {
      const without = rows.filter((row) => row.id !== next.id);
      return [...without, next].sort((a, b) =>
        a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }),
      );
    });
  }

  private toRow(group: ComponentGroup): GroupRow {
    return {
      ...group,
      name: String(group.name ?? '').trim(),
      _rowId: `group-${group.id}`,
    };
  }

  private resolveErrorMessage(
    error: unknown,
    action: 'list' | 'create' | 'update' | 'delete' | 'load',
  ): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error;
      if (body && typeof body === 'object' && typeof body.msg === 'string' && body.msg.trim()) {
        return body.msg.trim();
      }
      if (typeof body === 'string' && body.trim()) return body.trim();
      if (error.status === 0) return 'No fue posible conectar con el servicio de grupos.';
      if (error.status === 401) return 'Sesión inválida o expirada. Vuelve a iniciar sesión.';
      if (error.status === 403) return 'No tienes autorización para esta operación.';
      if (error.status === 404) {
        return action === 'create' || action === 'list'
          ? 'No fue posible completar la operación.'
          : 'El grupo no existe o ya fue eliminado.';
      }
      if (error.status === 409) return 'Ya existe un grupo con ese nombre.';
      if (error.status === 400) return 'Datos inválidos. Revisa el nombre del grupo.';
    }
    if (action === 'list') return 'No fue posible cargar los grupos de componentes.';
    if (action === 'update') return 'No fue posible actualizar el grupo.';
    if (action === 'delete') return 'No fue posible eliminar el grupo.';
    if (action === 'load') return 'No fue posible consultar el grupo.';
    return 'No fue posible crear el grupo.';
  }
}
