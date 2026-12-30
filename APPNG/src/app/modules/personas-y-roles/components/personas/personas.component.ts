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
import { CatalogHeaderComponent } from '../../../../shared/catalog/catalog-header.component';
import { CatalogStateComponent } from '../../../../shared/catalog/catalog-state.component';
import { CatalogSurfaceComponent } from '../../../../shared/catalog/catalog-surface.component';
import { CatalogToolbarComponent } from '../../../../shared/catalog/catalog-toolbar.component';
import { UppercaseInputDirective } from '../../../../shared/directives/uppercase-input.directive';
import { toCatalogUpperCase } from '../../../../shared/functions/input.functions';
import { PeopleService } from './people.service';
import {
  ActiveFlag,
  PERSON_RESOURCE_TYPE_OPTIONS,
  Person,
  PersonRequest,
  PersonResourceType,
} from './models/person.model';

type PersonRow = Person & { _rowId: string };

type PersonForm = {
  fullName: string;
  email: string;
  organization: string;
  isActive: ActiveFlag;
  resourceType: PersonResourceType | '';
};

@Component({
  selector: 'app-personas',
  imports: [
    FormsModule,
    TableModule,
    Dialog,
    Button,
    InputText,
    Select,
    ConfirmDialog,
    CatalogHeaderComponent,
    CatalogToolbarComponent,
    CatalogSurfaceComponent,
    CatalogStateComponent,
    UppercaseInputDirective,
  ],
  providers: [ConfirmationService],
  templateUrl: './personas.component.html',
  styleUrl: './personas.component.css',
})
export class PersonasComponent implements OnInit {
  private readonly peopleService = inject(PeopleService);
  private readonly toastService = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);

  readonly activeFlagOptions: { value: ActiveFlag; label: string }[] = [
    { value: 'Y', label: 'SÍ' },
    { value: 'N', label: 'NO' },
  ];

  readonly resourceTypeOptions = PERSON_RESOURCE_TYPE_OPTIONS;

  private readonly activeFlagLabels = Object.fromEntries(
    this.activeFlagOptions.map((option) => [option.value, option.label]),
  ) as Record<ActiveFlag, string>;

  private readonly resourceTypeLabels = Object.fromEntries(
    this.resourceTypeOptions.map((option) => [option.value, option.label]),
  ) as Record<PersonResourceType, string>;

  readonly rows = signal<PersonRow[]>([]);
  readonly loading = signal(false);
  readonly searchTerm = signal('');
  readonly modalOpen = signal(false);
  readonly isEditing = signal(false);
  readonly editingPersonId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly formError = signal('');
  form: PersonForm = this.emptyForm();

  readonly filteredRows = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    const rows = this.rows();
    if (!query) return rows;
    return rows.filter((row) =>
      [
        row.fullName,
        row.email,
        row.organization,
        this.labelForActiveFlag(row.isActive),
        this.labelForResourceType(row.resourceType),
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)),
    );
  });

  ngOnInit(): void {
    this.loadPeople();
  }

  labelForActiveFlag(value: string | null | undefined): string {
    if (!value) return '—';
    return this.activeFlagLabels[value as ActiveFlag] ?? value;
  }

  labelForResourceType(value: string | null | undefined): string {
    if (!value) return '—';
    return this.resourceTypeLabels[value as PersonResourceType] ?? value;
  }

  private readonly emailDomain = '@qualitas.com.mx';

  get canSubmit(): boolean {
    return this.form.fullName.trim().length > 0 && this.isValidCompanyEmail(this.form.email);
  }

  isValidCompanyEmail(email: string): boolean {
    const value = email.trim().toLocaleLowerCase();
    const at = value.lastIndexOf('@');
    if (at <= 0) return false;
    return value.slice(at) === this.emailDomain;
  }

  openCreate(): void {
    this.isEditing.set(false);
    this.editingPersonId.set(null);
    this.form = this.emptyForm();
    this.formError.set('');
    this.modalOpen.set(true);
  }

  openEdit(row: PersonRow): void {
    this.isEditing.set(true);
    this.editingPersonId.set(row.personId ?? null);
    this.form = {
      fullName: toCatalogUpperCase(row.fullName),
      email: row.email ?? '',
      organization: row.organization ?? '',
      isActive: (row.isActive === 'N' ? 'N' : 'Y') as ActiveFlag,
      resourceType: this.toResourceType(row.resourceType),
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
    this.editingPersonId.set(null);
    this.formError.set('');
    this.saving.set(false);
    this.deleting.set(false);
  }

  deleteCurrent(): void {
    if (!this.isEditing() || this.saving() || this.deleting()) return;

    const id = this.editingPersonId();
    if (id == null) {
      this.toastService.error('No se pudo identificar la persona a eliminar.');
      return;
    }

    const label = this.form.fullName.trim() || id;
    this.confirmation.confirm({
      header: 'Eliminar persona',
      message: `¿Eliminar a "${label}"?`,
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined',
      acceptButtonStyleClass: 'p-button-danger',
      defaultFocus: 'reject',
      accept: () => {
        this.deleting.set(true);
        this.formError.set('');
        this.peopleService.deletePerson(id).subscribe({
          next: () => {
            this.toastService.success('Persona eliminada correctamente');
            this.closeModal();
            this.loadPeople();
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

    const fullName = toCatalogUpperCase(this.form.fullName.trim());
    this.form.fullName = fullName;
    const email = this.form.email.trim();

    if (!fullName || !email || !this.form.isActive) {
      this.formError.set('Completa los campos obligatorios.');
      return;
    }

    if (fullName.length > 200) {
      this.formError.set('El nombre no puede superar 200 caracteres.');
      return;
    }

    if (email.length > 320) {
      this.formError.set('El correo no puede superar 320 caracteres.');
      return;
    }

    if (!this.isValidCompanyEmail(email)) {
      this.formError.set(`El correo debe terminar con ${this.emailDomain}.`);
      return;
    }

    const organization = this.form.organization.trim();
    if (organization.length > 200) {
      this.formError.set('La organización no puede superar 200 caracteres.');
      return;
    }

    const resourceType = this.toResourceType(this.form.resourceType);

    this.saving.set(true);
    this.formError.set('');

    if (this.isEditing()) {
      const id = this.editingPersonId();
      if (id == null) {
        this.saving.set(false);
        this.toastService.error('No se pudo identificar la persona a actualizar.');
        return;
      }

      const updateBody: PersonRequest = {
        fullName,
        email,
        organization: organization || null,
        isActive: this.form.isActive,
        resourceType: resourceType || null,
      };

      this.peopleService.updatePerson(id, updateBody).subscribe({
        next: () => {
          this.toastService.success('Persona actualizada correctamente');
          this.closeModal();
          this.loadPeople();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(this.resolveErrorMessage(error, 'update'));
        },
      });
      return;
    }

    const createBody: PersonRequest = {
      fullName,
      email,
      isActive: this.form.isActive,
    };
    if (organization) createBody.organization = organization;
    if (resourceType) createBody.resourceType = resourceType;

    this.peopleService.createPerson(createBody).subscribe({
      next: () => {
        this.toastService.success('Persona creada correctamente');
        this.closeModal();
        this.loadPeople();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toastService.error(this.resolveErrorMessage(error, 'create'));
      },
    });
  }

  private loadPeople(): void {
    this.loading.set(true);
    this.peopleService.getPeople().subscribe({
      next: (people) => {
        this.rows.set(people.map((person) => this.toRow(person)));
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.rows.set([]);
        this.toastService.error(this.resolveErrorMessage(error, 'list'));
      },
    });
  }

  private toRow(person: Person): PersonRow {
    return {
      ...person,
      _rowId: `api-${person.personId ?? person.fullName}`,
    };
  }

  private emptyForm(): PersonForm {
    return {
      fullName: '',
      email: '',
      organization: '',
      isActive: 'Y',
      resourceType: '',
    };
  }

  private toResourceType(value: string | null | undefined): PersonResourceType | '' {
    if (value === 'INTERNAL' || value === 'EXTERNAL') return value;
    return '';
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
    if (error.status === 404) return 'La persona no existe o ya fue eliminada.';
    if (error.status === 409) {
      return action === 'delete'
        ? 'No se puede eliminar: la persona tiene registros relacionados.'
        : 'Ya existe una persona con ese correo.';
    }
    if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
    if (action === 'list') return 'No fue posible cargar las personas.';
    if (action === 'update') return 'No fue posible actualizar la persona.';
    if (action === 'delete') return 'No fue posible eliminar la persona.';
    return 'No fue posible crear la persona.';
  }
}
