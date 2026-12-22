import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { UsuariosComponent } from './usuarios.component';

describe('UsuariosComponent: perfiles', () => {
  let http: HttpTestingController;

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
  });

  it('carga los perfiles del endpoint y permite guardar un identificador cero', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
    const component = fixture.componentInstance;
    component.openCreate();
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush([]);
    component.createForm.usuario = 'nuevo';
    component.createForm.password = 'clave';
    component.createForm.idPerfil = 0;
    component.form.estatus = '1';
    component.save();
    expect(component.formError()).toContain('catálogo de perfiles');
    const profiles = http.expectOne(`${environment.apiUrl}/catalogos/perfiles`);
    expect(profiles.request.method).toBe('GET');
    profiles.flush([{ id: 0, nombre: 'Perfil nuevo' }, { id: 42, nombre: 'Otro perfil' }]);
    expect(component.profileOptions()).toEqual([
      { label: 'Perfil nuevo', value: 0 }, { label: 'Otro perfil', value: 42 },
    ]);
    component.save();
    const request = http.expectOne(`${environment.apiUrl}/user/adduser`);
    expect(request.request.body.idPerfil).toBe(0);
    request.flush({
      codigo: '001', msg: 'OK', body: {
        idUsuario: 1, usuario: 'nuevo', idPerfil: 0, nombreUsuario: null, estatus: '1', email: null, personId: null,
      },
    });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
  });

  it('muestra errores del catálogo de perfiles y permite reintentar', () => {
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
    const component = fixture.componentInstance;
    component.openCreate();
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush([]);
    http.expectOne(`${environment.apiUrl}/catalogos/perfiles`).flush('Error', { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(document.body.textContent).toContain('No fue posible cargar los perfiles');
    component.loadProfiles();
    http.expectOne(`${environment.apiUrl}/catalogos/perfiles`).flush([{ id: 1, nombre: '' }]);
    expect(component.profilesError()).toContain('datos inválidos');
    component.loadProfiles();
    http.expectOne(`${environment.apiUrl}/catalogos/perfiles`).flush([{ id: 7, nombre: 'Perfil recuperado' }]);
    expect(component.profilesError()).toBe('');
    expect(component.profileOptions()).toEqual([{ label: 'Perfil recuperado', value: 7 }]);
  });

  it('conserva un perfil anterior que ya no aparece en el catálogo', () => {
    const user = {
      idUsuario: 1, usuario: 'demo', idPerfil: 99, nombreUsuario: null, estatus: '1', email: null, personId: null,
    };
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [user] });
    const component = fixture.componentInstance;
    component.selectUser(component.users()[0]);
    http.expectOne(`${environment.apiUrl}/user/getuser/1`).flush({ codigo: '001', msg: 'OK', body: user });
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush([]);
    http.expectOne(`${environment.apiUrl}/catalogos/perfiles`).flush([{ id: 7, nombre: 'Actual' }]);
    fixture.detectChanges();
    expect(document.body.textContent).toContain('Perfil actual: 99');
    expect(component.selectableProfiles()[0]).toEqual({
      label: 'Perfil no disponible (ID: 99)', value: 99, disabled: true,
    });
    component.save();
    const request = http.expectOne(`${environment.apiUrl}/user/updateuser/1`);
    expect(request.request.body.idPerfil).toBe(99);
    request.flush({ codigo: '001', msg: 'OK', body: user });
    http.expectOne(`${environment.apiUrl}/user/getusers`).flush({ codigo: '001', msg: 'OK', body: [] });
  });
});
