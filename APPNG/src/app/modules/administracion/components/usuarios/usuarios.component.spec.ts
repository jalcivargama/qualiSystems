import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { UsuariosComponent } from './usuarios.component';

describe('UsuariosComponent', () => {
  const user = {
    idUsuario: 1,
    usuario: 'DEMO',
    idPerfil: 1,
    nombreUsuario: 'Nombre',
    apaternoUsuario: 'Paterno',
    amaternoUsuario: 'Materno',
    estatus: '1',
    email: null,
    personId: '000123',
  };
  let http: HttpTestingController;

  function flushPeople(): void {
    const request = http.expectOne(`${environment.apiUrl}/catalogos/people`);
    expect(request.request.method).toBe('GET');
    request.flush([
      { personId: 0, fullName: 'Persona Cero', isActive: 'Y' },
      { personId: 456, fullName: 'Persona Ejemplo', isActive: 'Y' },
    ]);
    const profiles = http.match(`${environment.apiUrl}/catalogos/perfiles`);
    profiles.forEach((profileRequest) => profileRequest.flush([
      { id: 1, nombre: 'Administrador' }, { id: 2, nombre: 'Editor' },
      { id: 3, nombre: 'Supervisor' }, { id: 4, nombre: 'Consulta' },
    ]));
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UsuariosComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('muestra la lista y consulta el usuario seleccionado antes de editar', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({
      codigo: '001', msg: 'OK', body: [user],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Nombre Paterno Materno');
    expect(fixture.nativeElement.textContent).toContain('000123');
    fixture.componentInstance.searchTerm.set('000123');
    expect(fixture.componentInstance.filteredUsers().length).toBe(1);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Administrar DEMO"]');
    button.click();
    http.expectOne(`${environment.apiUrl}/user/getuser/1`).flush({
      codigo: '001', msg: 'OK', body: user,
    });
    flushPeople();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedUser()?.idUsuario).toBe(1);
    expect(fixture.componentInstance.form.estatus).toBe('1');
    expect(fixture.componentInstance.modalOpen()).toBe(true);
    expect(document.body.querySelector('#field-estatus')).not.toBeNull();

    expect(fixture.componentInstance.form.personId).toBe('000123');
    fixture.componentInstance.form.personId = '456';
    fixture.componentInstance.save();
    const update = http.expectOne(`${environment.apiUrl}/user/updateuser/1`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({
      idPerfil: 1, nombreUsuario: 'NOMBRE', apaternoUsuario: 'PATERNO', amaternoUsuario: 'MATERNO',
      estatus: '1', email: null, personId: '456', secret: null,
    });
    update.flush({ codigo: '001', msg: 'OK', body: { ...user, personId: '456' } });
    expect(fixture.componentInstance.modalOpen()).toBe(false);
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({
      codigo: '001', msg: 'OK', body: [{ ...user, personId: '456' }],
    });
    expect(fixture.componentInstance.users()[0].personId).toBe('456');
  });

  it('abre el alta, envía los campos del contrato y limpia la contraseña', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
    fixture.detectChanges();

    const button: HTMLButtonElement = Array.from(fixture.nativeElement.querySelectorAll('button'))
      .find((element) => (element as HTMLButtonElement).textContent?.includes('Nuevo usuario')) as HTMLButtonElement;
    button.click();
    flushPeople();
    expect(fixture.componentInstance.modalOpen()).toBe(true);
    fixture.detectChanges();
    expect(document.body.querySelector<HTMLInputElement>('#field-password')?.type).toBe('password');
    expect(fixture.componentInstance.personOptions()).toEqual([
      { label: 'Persona Cero', value: '0' },
      { label: 'Persona Ejemplo', value: '456' },
    ]);
    expect(fixture.nativeElement.querySelector('#user-id')).toBeNull();
    fixture.componentInstance.createForm = {
      usuario: 'nuevo', idPerfil: 2, nombreUsuario: 'Nombre', paterno: 'Paterno', materno: 'Materno',
      password: 'clave',
    };
    fixture.componentInstance.form.estatus = '1';
    fixture.componentInstance.form.personId = '0';
    fixture.componentInstance.save();

    const request = http.expectOne(`${environment.apiUrl}/user/adduser`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      usuario: 'NUEVO', idPerfil: 2, nombreUsuario: 'NOMBRE', paterno: 'PATERNO', materno: 'MATERNO',
      usrsctr: 'clave', estatus: '1', email: null, personId: '0',
    });
    fixture.componentInstance.save();
    http.expectNone(`${environment.apiUrl}/user/adduser`);
    request.flush({ codigo: '001', msg: 'OK', body: { ...user, usuario: 'nuevo' } });
    expect(fixture.componentInstance.modalOpen()).toBe(false);
    expect(fixture.componentInstance.createForm.password).toBe('');
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [user] });
  });

  it('mantiene abierto el alta ante error de negocio y elimina la contraseña', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
    fixture.componentInstance.openCreate();
    flushPeople();
    fixture.componentInstance.createForm.usuario = 'existente';
    fixture.componentInstance.createForm.idPerfil = 1;
    fixture.componentInstance.createForm.password = 'clave';
    fixture.componentInstance.form.estatus = '1';
    fixture.componentInstance.save();
    http.expectOne(`${environment.apiUrl}/user/adduser`).flush({
      codigo: '002', msg: 'El usuario ya existe', body: null,
    });
    expect(fixture.componentInstance.modalOpen()).toBe(true);
    expect(fixture.componentInstance.createForm.password).toBe('');
    fixture.componentInstance.createForm.password = 'otra';
    fixture.componentInstance.closeModal();
    expect(fixture.componentInstance.createForm.password).toBe('');
  });

  it('valida los datos de alta antes de enviar', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
    fixture.componentInstance.openCreate();
    flushPeople();
    fixture.componentInstance.form.estatus = '1';
    fixture.componentInstance.createForm.usuario = 'nuevo';
    fixture.componentInstance.createForm.idPerfil = -1;
    fixture.componentInstance.createForm.password = 'clave';
    fixture.componentInstance.save();
    expect(fixture.componentInstance.formError()).toContain('perfil');
    http.expectNone(`${environment.apiUrl}/user/adduser`);
  });

  it('permite crear sin persona usando los perfiles del catálogo', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
    const component = fixture.componentInstance;
    component.openCreate();
    flushPeople();
    component.createForm.usuario = 'externo';
    component.createForm.password = 'clave';
    component.form.estatus = '0';

    component.onProfileChange(1);
    fixture.detectChanges();
    expect(document.body.querySelector('#field-personId')).not.toBeNull();
    expect(document.body.querySelector('#field-resourceType')).toBeNull();
    expect(document.body.querySelector('#field-organization')).toBeNull();
    expect(document.body.querySelector('#field-isActive')).toBeNull();
    component.save();
    const request = http.expectOne(`${environment.apiUrl}/user/adduser`);
    expect(component.profileOptions().map((option) => option.value)).toEqual([1, 2, 3, 4]);
    expect(request.request.body.idPerfil).toBe(1);
    expect(request.request.body.personId).toBeNull();
    expect(request.request.body).not.toHaveProperty('resourceType');
    expect(request.request.body).not.toHaveProperty('organization');
    expect(request.request.body).not.toHaveProperty('isActive');
    expect(request.request.body.usuario).toBe('EXTERNO');
    expect(request.request.body.usrsctr).toBe('clave');
    expect(request.request.body.estatus).toBe('0');
    request.flush({ codigo: '001', msg: 'OK', body: { ...user, idPerfil: 1, estatus: '0' } });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
  });

  it('conserva la baja lógica y el ID de persona al cambiar el perfil', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    const inactiveUser = { ...user, estatus: 'I' };
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [inactiveUser] });
    fixture.componentInstance.selectUser(fixture.componentInstance.users()[0]);
    http.expectOne(`${environment.apiUrl}/user/getuser/1`).flush({ codigo: '001', msg: 'OK', body: inactiveUser });
    flushPeople();
    expect(fixture.componentInstance.form.estatus).toBe('0');
    fixture.componentInstance.onProfileChange(2);
    fixture.componentInstance.save();
    const request = http.expectOne(`${environment.apiUrl}/user/updateuser/1`);
    expect(request.request.body).toMatchObject({
      idPerfil: 2, estatus: 'I', personId: '000123',
    });
    request.flush({ codigo: '001', msg: 'OK', body: { ...inactiveUser, idPerfil: 2 } });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
  });

  it('valida el límite de 250 bytes del identificador de persona', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
    const component = fixture.componentInstance;
    component.openCreate();
    flushPeople();
    component.createForm.usuario = 'nuevo';
    component.createForm.idPerfil = 1;
    component.createForm.password = 'clave';
    component.form.estatus = '1';
    component.form.personId = 'é'.repeat(126);
    component.save();
    expect(component.formError()).toContain('250 bytes');
    http.expectNone(`${environment.apiUrl}/user/adduser`);
    component.form.personId = 'é'.repeat(125);
    component.save();
    const request = http.expectOne(`${environment.apiUrl}/user/adduser`);
    expect(request.request.body.personId).toBe('é'.repeat(125));
    request.flush({ codigo: '001', msg: 'OK', body: user });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
  });

  it('mantiene nulo el identificador de persona al modificar', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    const noPersonUser = { ...user, personId: null, nombreUsuario: null, apaternoUsuario: null, amaternoUsuario: null };
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [noPersonUser] });
    fixture.componentInstance.selectUser(fixture.componentInstance.users()[0]);
    http.expectOne(`${environment.apiUrl}/user/getuser/1`).flush({ codigo: '001', msg: 'OK', body: noPersonUser });
    flushPeople();
    fixture.componentInstance.save();
    const request = http.expectOne(`${environment.apiUrl}/user/updateuser/1`);
    expect(request.request.body.personId).toBeNull();
    expect(request.request.body).toMatchObject({ nombreUsuario: null, apaternoUsuario: null, amaternoUsuario: null });
    request.flush({ codigo: '001', msg: 'OK', body: noPersonUser });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
  });

  it('permite editar nombre y ambos apellidos desde el formulario', async () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    const original = { ...user, nombreUsuario: null, apaternoUsuario: null, amaternoUsuario: null };
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [original] });
    const component = fixture.componentInstance;
    component.selectUser(component.users()[0]);
    http.expectOne(`${environment.apiUrl}/user/getuser/1`).flush({ codigo: '001', msg: 'OK', body: original });
    flushPeople();
    fixture.detectChanges();
    await fixture.whenStable();
    for (const [id, value] of [['field-nombre', 'Juan'], ['field-paterno', 'Pérez'], ['field-materno', 'López']]) {
      const input = document.body.querySelector<HTMLInputElement>(`#${id}`);
      expect(input?.disabled).toBe(false);
      if (!input) throw new Error(`Campo ${id} no encontrado`);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    component.save();
    const request = http.expectOne(`${environment.apiUrl}/user/updateuser/1`);
    expect(request.request.body).toMatchObject({
      nombreUsuario: 'JUAN', apaternoUsuario: 'PÉREZ', amaternoUsuario: 'LÓPEZ', secret: null,
    });
    request.flush({ codigo: '001', msg: 'OK', body: original });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
  });

  it('cambia la contraseña sin perder los cambios pendientes de edición', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [user] });
    const component = fixture.componentInstance;
    component.selectUser(component.users()[0]);
    http.expectOne(`${environment.apiUrl}/user/getuser/1`).flush({ codigo: '001', msg: 'OK', body: user });
    flushPeople();
    component.createForm.nombreUsuario = 'Nombre pendiente';
    fixture.detectChanges();
    const button = Array.from(document.body.querySelectorAll<HTMLButtonElement>('button'))
      .find((element) => element.textContent?.includes('Cambiar contraseña'));
    expect(button).toBeDefined();
    button?.click();
    fixture.detectChanges();
    expect(document.body.querySelector<HTMLInputElement>('#password-actual')?.type).toBe('password');
    component.passwordForm = { actual: 'anterior', nueva: 'nueva', confirmacion: 'nueva' };
    component.changePassword();
    const request = http.expectOne(`${environment.apiUrl}/user/updatepassword`);
    component.changePassword();
    component.closePasswordModal();
    component.closeModal();
    http.expectNone(`${environment.apiUrl}/user/updatepassword`);
    expect(component.passwordModalOpen()).toBe(true);
    request.flush({ codigo: '001', msg: 'OK', body: null });
    expect(component.passwordModalOpen()).toBe(false);
    expect(component.modalOpen()).toBe(true);
    expect(component.createForm.nombreUsuario).toBe('Nombre pendiente');
    expect(component.passwordForm).toEqual({ actual: '', nueva: '', confirmacion: '' });
  });

  it('valida contraseñas y limpia el formulario tras errores o cancelación', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [user] });
    const component = fixture.componentInstance;
    component.selectUser(component.users()[0]);
    http.expectOne(`${environment.apiUrl}/user/getuser/1`).flush({ codigo: '001', msg: 'OK', body: user });
    flushPeople();
    component.openPasswordModal();
    component.changePassword();
    expect(component.passwordError()).toContain('Completa');
    component.passwordForm = { actual: 'clave', nueva: 'clave', confirmacion: 'clave' };
    component.changePassword();
    expect(component.passwordError()).toContain('distinta');
    component.passwordForm = { actual: 'clave', nueva: 'nueva', confirmacion: 'otra' };
    component.changePassword();
    expect(component.passwordError()).toContain('no coincide');
    http.expectNone(`${environment.apiUrl}/user/updatepassword`);
    for (const codigo of ['002', null]) {
      component.passwordForm = { actual: 'clave', nueva: 'nueva', confirmacion: 'nueva' };
      component.changePassword();
      http.expectOne(`${environment.apiUrl}/user/updatepassword`).flush({ codigo, msg: 'Contraseña incorrecta', body: null });
      expect(component.passwordError()).toBe('Contraseña incorrecta');
      expect(component.passwordForm).toEqual({ actual: '', nueva: '', confirmacion: '' });
      expect(component.passwordModalOpen()).toBe(true);
    }
    component.passwordForm = { actual: 'clave', nueva: 'nueva', confirmacion: 'nueva' };
    component.changePassword();
    http.expectOne(`${environment.apiUrl}/user/updatepassword`).flush('Error', { status: 500, statusText: 'Error' });
    expect(component.passwordError()).toContain('500');
    expect(component.passwordForm.actual).toBe('');
    component.passwordForm.actual = 'pendiente';
    component.closePasswordModal();
    expect(component.passwordForm.actual).toBe('');
    expect(component.passwordError()).toBe('');
  });

  it('conserva el perfil y la persona anteriores aunque no estén disponibles para seleccionar', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    const legacyUser = { ...user, idPerfil: 0 };
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [legacyUser] });
    const component = fixture.componentInstance;
    component.selectUser(component.users()[0]);
    http.expectOne(`${environment.apiUrl}/user/getuser/1`).flush({ codigo: '001', msg: 'OK', body: legacyUser });
    flushPeople();
    expect(component.personOptions()[0]).toEqual({
      label: 'Persona no encontrada (ID: 000123)', value: '000123', disabled: true,
    });
    fixture.detectChanges();
    expect(document.body.textContent).toContain('Perfil actual: 0');
    component.save();
    const request = http.expectOne(`${environment.apiUrl}/user/updateuser/1`);
    expect(request.request.body).toMatchObject({ idPerfil: 0, personId: '000123' });
    request.flush({ codigo: '001', msg: 'OK', body: legacyUser });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [legacyUser] });
  });

  it('muestra errores al cargar personas y permite reintentar', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
    const component = fixture.componentInstance;
    component.openCreate();
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush('Error', { status: 500, statusText: 'Error' });
    http.expectOne(`${environment.apiUrl}/catalogos/perfiles`).flush([]);
    fixture.detectChanges();
    expect(document.body.textContent).toContain('No fue posible cargar las personas');
    component.loadPeople();
    flushPeople();
    expect(component.peopleError()).toBe('');
    expect(component.personOptions()[1].label).toBe('Persona Ejemplo');
  });

  it('selecciona una persona desde la lista y envía su identificador como texto', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: false, media, addEventListener: () => {}, removeEventListener: () => {},
    }));
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
    const component = fixture.componentInstance;
    component.openCreate();
    flushPeople();
    fixture.detectChanges();
    await fixture.whenStable();

    document.body.querySelector<HTMLElement>('#field-personId')?.click();
    fixture.detectChanges();
    const option = Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]'))
      .find((element) => element.textContent?.includes('Persona Cero'));
    expect(option).toBeDefined();
    option?.click();
    fixture.detectChanges();
    expect(component.form.personId).toBe('0');

    component.createForm.usuario = 'nuevo';
    component.createForm.idPerfil = 1;
    component.createForm.password = 'clave';
    component.form.estatus = '1';
    component.save();
    const request = http.expectOne(`${environment.apiUrl}/user/adduser`);
    expect(request.request.body.personId).toBe('0');
    request.flush({ codigo: '001', msg: 'OK', body: user });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
  });

  it('envía el estatus elegido al modificar una baja lógica', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    const inactiveUser = { ...user, estatus: 'I' };
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [inactiveUser] });
    fixture.componentInstance.selectUser(fixture.componentInstance.users()[0]);
    http.expectOne(`${environment.apiUrl}/user/getuser/1`).flush({ codigo: '001', msg: 'OK', body: inactiveUser });
    flushPeople();
    fixture.componentInstance.onStatusChange('1');
    fixture.componentInstance.onStatusChange('0');
    fixture.componentInstance.save();
    const request = http.expectOne(`${environment.apiUrl}/user/updateuser/1`);
    expect(request.request.body.estatus).toBe('0');
    request.flush({ codigo: '001', msg: 'OK', body: inactiveUser });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
  });

  it('muestra errores de negocio del listado aunque HTTP sea exitoso', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({
      codigo: '002', msg: 'Error al obtener usuarios', body: null,
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.listError()).toBe('Error al obtener usuarios');
    expect(fixture.nativeElement.textContent).toContain('Error al obtener usuarios');
  });
});
