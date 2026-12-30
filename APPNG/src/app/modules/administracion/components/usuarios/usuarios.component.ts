import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
import { toCatalogUpperCase, toCatalogUpperCaseOrNull } from '../../../../shared/functions/input.functions';
import { PeopleService } from '../../../personas-y-roles/components/personas/people.service';
import { ApiResponse, User, UserCreateRequest, UserUpdateRequest } from './models/user.model';
import { UsersService } from './users.service';

type UserForm = Pick<User, 'estatus' | 'email' | 'personId'>;
type CreateForm = {
  usuario: string;
  idPerfil: number | null;
  nombreUsuario: string;
  paterno: string;
  materno: string;
  password: string;
};
type PasswordForm = {
  actual: string;
  nueva: string;
  confirmacion: string;
};

@Component({
  selector: 'app-usuarios',
  imports: [
    FormsModule,
    Button,
    ConfirmDialog,
    Dialog,
    InputText,
    Select,
    TableModule,
    CatalogHeaderComponent,
    CatalogSurfaceComponent,
    CatalogToolbarComponent,
    CatalogStateComponent,
    UppercaseInputDirective,
  ],
  providers: [ConfirmationService],
  templateUrl: './usuarios.component.html',
  styleUrl: './usuarios.component.css',
})
export class UsuariosComponent implements OnInit {
  private readonly usersService = inject(UsersService);
  private readonly peopleService = inject(PeopleService);
  private readonly toastService = inject(ToastService);
  private readonly confirmation = inject(ConfirmationService);

  readonly loading = signal(false);
  readonly loadingList = signal(false);
  readonly listError = signal('');
  readonly users = signal<User[]>([]);
  readonly searchTerm = signal('');
  readonly saving = signal(false);
  readonly deactivating = signal(false);
  readonly modalOpen = signal(false);
  readonly passwordModalOpen = signal(false);
  readonly savingPassword = signal(false);
  readonly passwordError = signal('');
  readonly selectedUser = signal<User | null>(null);
  readonly formError = signal('');
  readonly loadingPeople = signal(false);
  readonly peopleError = signal('');
  readonly peopleOptions = signal<{ label: string; value: string; disabled?: boolean }[]>([]);
  readonly loadingProfiles = signal(false);
  readonly profilesError = signal('');
  readonly profileOptions = signal<{ label: string; value: number; disabled?: boolean }[]>([]);
  readonly statusOptions = [
    { label: 'Activo', value: '1' },
    { label: 'Inactivo', value: '0' },
  ];
  form: UserForm = this.emptyForm();
  createForm: CreateForm = this.emptyCreateForm();
  passwordForm: PasswordForm = this.emptyPasswordForm();
  private refreshPending = false;
  private statusChanged = false;

  readonly personOptions = computed(() => {
    const options = this.peopleOptions();
    const currentId = this.selectedUser()?.personId;
    if (currentId != null && currentId !== '' && !options.some((option) => option.value === currentId)) {
      return [{ label: `Persona no encontrada (ID: ${currentId})`, value: currentId, disabled: true }, ...options];
    }
    return options;
  });

  readonly selectableProfiles = computed(() => {
    const options = this.profileOptions();
    const currentId = this.selectedUser()?.idPerfil;
    if (!this.loadingProfiles() && !this.profilesError() && currentId != null
      && !options.some((option) => option.value === currentId)) {
      return [{ label: `Perfil no disponible (ID: ${currentId})`, value: currentId, disabled: true }, ...options];
    }
    return options;
  });

  readonly filteredUsers = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase();
    return this.users().filter((user) =>
      [user.idUsuario, user.usuario, this.fullName(user), user.email, user.personId]
        .some((value) => String(value ?? '').toLocaleLowerCase().includes(query)),
    );
  });

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    if (this.loadingList()) {
      this.refreshPending = true;
      return;
    }
    this.loadingList.set(true);
    this.listError.set('');
    this.usersService.getUsers().subscribe({
      next: (response) => {
        this.loadingList.set(false);
        if (response.codigo !== '001' || !response.body) {
          this.listError.set(response.msg || 'No fue posible cargar el listado de usuarios.');
        } else {
          this.users.set(response.body);
        }
        this.finishListRefresh();
      },
      error: (error: HttpErrorResponse) => {
        this.loadingList.set(false);
        this.listError.set(`No fue posible cargar el listado de usuarios. ${this.httpError(error)}`);
        this.finishListRefresh();
      },
    });
  }

  selectUser(user: User): void {
    if (this.loading() || this.saving() || this.deactivating() || this.modalOpen()) return;
    if (!Number.isSafeInteger(user.idUsuario) || user.idUsuario <= 0) {
      this.toastService.error('El usuario no tiene un ID válido.');
      return;
    }
    this.loading.set(true);
    this.formError.set('');
    this.selectedUser.set(null);
    this.usersService.getUser(user.idUsuario).subscribe({
      next: (response) => {
        this.loading.set(false);
        const user = this.successBody(response);
        if (!user) return;
        this.setSelectedUser(user);
        this.modalOpen.set(true);
        this.loadPeople();
        this.loadProfiles();
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.toastService.error('No fue posible consultar el usuario', this.httpError(error));
      },
    });
  }

  openCreate(): void {
    if (this.loading() || this.saving() || this.deactivating()) return;
    this.selectedUser.set(null);
    this.form = this.emptyForm();
    this.createForm = this.emptyCreateForm();
    this.formError.set('');
    this.statusChanged = false;
    this.modalOpen.set(true);
    this.loadPeople();
    this.loadProfiles();
  }

  loadProfiles(): void {
    if (this.loadingProfiles()) return;
    this.loadingProfiles.set(true);
    this.profilesError.set('');
    this.profileOptions.set([]);
    this.usersService.getProfiles().subscribe({
      next: (profiles) => {
        this.loadingProfiles.set(false);
        if (!Array.isArray(profiles) || profiles.some((profile) =>
          profile == null || !Number.isSafeInteger(profile.id) || typeof profile.nombre !== 'string' || !profile.nombre.trim(),
        ) || new Set(profiles.map((profile) => profile.id)).size !== profiles.length) {
          this.profilesError.set('El catálogo de perfiles contiene datos inválidos.');
          return;
        }
        this.profileOptions.set(profiles.map((profile) => ({ label: profile.nombre, value: profile.id })));
      },
      error: (error: HttpErrorResponse) => {
        this.loadingProfiles.set(false);
        this.profilesError.set(`No fue posible cargar los perfiles. ${this.httpError(error)}`);
      },
    });
  }

  loadPeople(): void {
    if (this.loadingPeople()) return;
    this.loadingPeople.set(true);
    this.peopleError.set('');
    this.peopleOptions.set([]);
    this.peopleService.getPeople().subscribe({
      next: (people) => {
        this.loadingPeople.set(false);
        if (!Array.isArray(people) || people.some((person) =>
          person == null || !Number.isSafeInteger(person.personId) || typeof person.fullName !== 'string' || !person.fullName.trim(),
        )) {
          this.peopleError.set('El catálogo de personas contiene datos inválidos.');
          return;
        }
        const options = people.map((person) => ({ label: person.fullName, value: String(person.personId) }));
        if (new Set(options.map((option) => option.value)).size !== options.length) {
          this.peopleError.set('El catálogo de personas contiene identificadores duplicados.');
          return;
        }
        this.peopleOptions.set(options);
      },
      error: (error: HttpErrorResponse) => {
        this.loadingPeople.set(false);
        this.peopleError.set(`No fue posible cargar las personas. ${this.httpError(error)}`);
      },
    });
  }

  closeModal(): void {
    if (this.saving() || this.deactivating() || this.passwordModalOpen()) return;
    this.modalOpen.set(false);
    this.selectedUser.set(null);
    this.createForm = this.emptyCreateForm();
    this.form = this.emptyForm();
    this.formError.set('');
  }

  onDialogVisible(open: boolean): void {
    if (!open) this.closeModal();
  }

  save(): void {
    const user = this.selectedUser();
    if (!this.modalOpen() || this.saving() || this.deactivating() || this.passwordModalOpen()) return;

    const validationError = this.validateForm() || this.validateProfile() || this.validateNames()
      || (!user ? this.validateCreateForm() : '');
    if (validationError) {
      this.formError.set(validationError);
      return;
    }

    const idPerfil = this.createForm.idPerfil;
    if (idPerfil === null) {
      this.formError.set('Selecciona un perfil.');
      return;
    }
    const fields: UserUpdateRequest = {
      idPerfil,
      nombreUsuario: toCatalogUpperCaseOrNull(this.nameValue(this.createForm.nombreUsuario, user?.nombreUsuario)),
      apaternoUsuario: toCatalogUpperCaseOrNull(this.nameValue(this.createForm.paterno, user?.aPaternoUsuario)),
      amaternoUsuario: toCatalogUpperCaseOrNull(this.nameValue(this.createForm.materno, user?.aMaternoUsuario)),
      estatus: user?.estatus === 'I' && !this.statusChanged ? 'I' : this.form.estatus,
      email: user && this.form.email === user.email ? user.email : this.form.email?.trim() || null,
      personId: this.form.personId === '' ? null : this.form.personId,
      secret: null,
    };

    this.saving.set(true);
    this.formError.set('');
    let request;
    if (user) {
      request = this.usersService.updateUser(user.idUsuario, fields);
    } else {
      request = this.usersService.createUser({
          usuario: toCatalogUpperCase(this.createForm.usuario.trim()),
          idPerfil,
          nombreUsuario: toCatalogUpperCaseOrNull(this.createForm.nombreUsuario),
          paterno: toCatalogUpperCaseOrNull(this.createForm.paterno),
          materno: toCatalogUpperCaseOrNull(this.createForm.materno),
          usrsctr: this.createForm.password,
          estatus: fields.estatus,
          email: fields.email,
          personId: fields.personId,
        } satisfies UserCreateRequest);
    }
    request.subscribe({
      next: (response) => {
        this.saving.set(false);
        this.createForm.password = '';
        const updated = this.successBody(response);
        if (!updated) return;
        this.closeModal();
        this.toastService.success(user ? 'Usuario actualizado correctamente' : 'Usuario creado correctamente');
        this.loadUsers();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.createForm.password = '';
        this.toastService.error(
          user ? 'No fue posible actualizar el usuario' : 'No fue posible crear el usuario',
          this.httpError(error),
        );
      },
    });
  }

  openPasswordModal(): void {
    if (!this.selectedUser() || !this.modalOpen() || this.saving() || this.deactivating() || this.passwordModalOpen()) return;
    this.passwordForm = this.emptyPasswordForm();
    this.passwordError.set('');
    this.passwordModalOpen.set(true);
  }

  closePasswordModal(): void {
    if (this.savingPassword()) return;
    this.passwordModalOpen.set(false);
    this.passwordForm = this.emptyPasswordForm();
    this.passwordError.set('');
  }

  changePassword(): void {
    const user = this.selectedUser();
    if (!user || !this.passwordModalOpen() || this.savingPassword()) return;
    const { actual, nueva, confirmacion } = this.passwordForm;
    if (!actual.trim() || !nueva.trim() || !confirmacion.trim()) {
      this.passwordError.set('Completa todos los campos de contraseña.');
      return;
    }
    if (actual === nueva) {
      this.passwordError.set('La nueva contraseña debe ser distinta de la actual.');
      return;
    }
    if (nueva !== confirmacion) {
      this.passwordError.set('La confirmación no coincide con la nueva contraseña.');
      return;
    }
    this.savingPassword.set(true);
    this.passwordError.set('');
    this.usersService.updatePassword({
      usuario: user.usuario,
      contrasenaactual: actual,
      contrasenanueva: nueva,
      contrasenadoble: confirmacion,
    }).subscribe({
      next: (response) => {
        this.savingPassword.set(false);
        this.passwordForm = this.emptyPasswordForm();
        if (response.codigo !== '001') {
          this.passwordError.set(response.msg || 'No fue posible cambiar la contraseña.');
          return;
        }
        this.closePasswordModal();
        this.toastService.success('Contraseña actualizada correctamente');
      },
      error: (error: HttpErrorResponse) => {
        this.savingPassword.set(false);
        this.passwordForm = this.emptyPasswordForm();
        this.passwordError.set(`No fue posible cambiar la contraseña. Error HTTP ${error.status || 'de red'}.`);
      },
    });
  }

  confirmDeactivate(): void {
    const user = this.selectedUser();
    if (!user || this.saving() || this.deactivating() || this.passwordModalOpen()) return;

    this.confirmation.confirm({
      header: 'Desactivar usuario',
      message: `¿Deseas desactivar al usuario "${user.usuario}"? Se conservará el registro y su estatus cambiará a inactivo.`,
      acceptLabel: 'Desactivar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-outlined',
      acceptButtonStyleClass: 'p-button-danger',
      defaultFocus: 'reject',
      accept: () => this.deactivate(user.idUsuario),
    });
  }

  isInactive(): boolean {
    const status = this.selectedUser()?.estatus;
    return status === 'I' || status === '0';
  }

  onStatusChange(value: string): void {
    if (value !== this.form.estatus) this.statusChanged = true;
    this.form.estatus = value;
  }

  onProfileChange(value: number | null): void {
    this.createForm.idPerfil = value;
  }

  fullName(user: User): string {
    return [user.nombreUsuario, user.aPaternoUsuario, user.aMaternoUsuario]
      .filter(Boolean)
      .join(' ') || '—';
  }

  private deactivate(id: number): void {
    this.deactivating.set(true);
    this.formError.set('');
    this.usersService.deactivateUser(id).subscribe({
      next: (response) => {
        if (response.codigo !== '001') {
          this.deactivating.set(false);
          this.toastService.warning(response.msg || 'No fue posible desactivar el usuario');
          return;
        }
        this.usersService.getUser(id).subscribe({
          next: (result) => {
            this.deactivating.set(false);
            const user = this.successBody(result);
            if (!user) {
              this.closeModal();
              this.loadUsers();
              return;
            }
            this.setSelectedUser(user);
            this.toastService.success('Usuario desactivado correctamente');
            this.loadUsers();
          },
          error: (error: HttpErrorResponse) => {
            this.deactivating.set(false);
            this.closeModal();
            this.loadUsers();
            this.toastService.warning(
              'El usuario fue desactivado, pero no pudo recargarse',
              this.httpError(error),
            );
          },
        });
      },
      error: (error: HttpErrorResponse) => {
        this.deactivating.set(false);
        this.toastService.error('No fue posible desactivar el usuario', this.httpError(error));
      },
    });
  }

  private finishListRefresh(): void {
    if (!this.refreshPending) return;
    this.refreshPending = false;
    this.loadUsers();
  }

  private setSelectedUser(user: User): void {
    this.selectedUser.set(user);
    this.statusChanged = false;
    this.createForm.idPerfil = user.idPerfil;
    this.createForm.nombreUsuario = toCatalogUpperCase(user.nombreUsuario);
    this.createForm.paterno = toCatalogUpperCase(user.aPaternoUsuario);
    this.createForm.materno = toCatalogUpperCase(user.aMaternoUsuario);
    this.form = {
      estatus: user.estatus === 'I' ? '0' : user.estatus,
      email: user.email ?? '',
      personId: user.personId,
    };
  }

  private validateProfile(): string {
    if (this.loadingProfiles() || this.profilesError()) return 'Es necesario cargar el catálogo de perfiles.';
    const profile = this.createForm.idPerfil;
    const existing = this.selectedUser();
    return !this.profileOptions().some((option) => option.value === profile)
      && !(existing && profile !== null && profile === existing.idPerfil)
      ? 'Selecciona un perfil válido.'
      : '';
  }

  private validateCreateForm(): string {
    const name = this.createForm.usuario.trim();
    if (!name || name.length > 25) return 'El usuario es obligatorio y no puede superar 25 caracteres.';
    if (!this.createForm.password.trim()) return 'La contraseña es obligatoria.';
    return '';
  }

  private validateNames(): string {
    return this.createForm.nombreUsuario.trim().length > 50 || this.createForm.paterno.trim().length > 50
      ? 'El nombre y el apellido paterno no pueden superar 50 caracteres.'
      : '';
  }

  private nameValue(value: string, original: string | null | undefined): string | null {
    return value === (original ?? '') ? original ?? null : value.trim() || null;
  }

  private validateForm(): string {
    if (this.form.estatus !== '0' && this.form.estatus !== '1') return 'Selecciona un estatus válido.';

    const email = this.form.email?.trim() ?? '';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'Ingresa un correo con formato válido.';
    }
    if (this.byteLength(email) > 250) return 'El correo no puede superar 250 bytes.';
    if (this.byteLength(this.form.personId ?? '') > 250) {
      return 'El ID de persona no puede superar 250 bytes.';
    }
    return '';
  }

  private successBody(response: ApiResponse<User>): User | null {
    if (response.codigo !== '001' || !response.body) {
      this.toastService.warning(
        response.codigo === '001' ? 'La respuesta no contiene datos del usuario.' : response.msg || 'La operación no pudo completarse',
      );
      return null;
    }
    return response.body;
  }

  private httpError(error: HttpErrorResponse): string {
    if (typeof error.error === 'string' && error.error.trim()) return error.error;
    if (error.error && typeof error.error.msg === 'string') return error.error.msg;
    if (error.status === 401) return 'Sesión inválida o expirada. Vuelve a iniciar sesión.';
    if (error.status === 403) return 'No tienes autorización para esta operación.';
    return `Error HTTP ${error.status || 'de red'}.`;
  }

  private byteLength(value: string): number {
    return new TextEncoder().encode(value).length;
  }

  private emptyForm(): UserForm {
    return {
      estatus: '',
      email: '',
      personId: null,
    };
  }

  private emptyCreateForm(): CreateForm {
    return { usuario: '', idPerfil: null, nombreUsuario: '', paterno: '', materno: '', password: '' };
  }

  private emptyPasswordForm(): PasswordForm {
    return { actual: '', nueva: '', confirmacion: '' };
  }
}
