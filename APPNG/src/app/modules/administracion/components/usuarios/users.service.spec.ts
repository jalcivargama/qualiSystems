import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { UsersService } from './users.service';
import { UserUpdateRequest } from './models/user.model';

describe('UsersService', () => {
  let service: UsersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), UsersService],
    });
    service = TestBed.inject(UsersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista usuarios y normaliza los apellidos sin conservar contraseñas', () => {
    service.getUsers().subscribe((response) => {
      expect(response.body?.[0].aPaternoUsuario).toBe('Paterno');
      expect(response.body?.[0].aMaternoUsuario).toBe('Materno');
      expect(response.body?.[0].secret).toBeNull();
      expect(response.body?.[0].personId).toBe('000123');
    });

    const request = http.expectOne(`${environment.apiUrl}/user/getusers`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Accept')).toBe('application/json');
    request.flush({
      codigo: '001',
      msg: 'OK',
      body: [{ idUsuario: 1, usuario: 'DEMO', apaternoUsuario: 'Paterno', amaternoUsuario: 'Materno', personId: '000123', secret: 'hash' }],
    });
  });

  it('consulta un usuario por ID con JSON', () => {
    service.getUser(12).subscribe((response) => {
      expect(response.body?.secret).toBeNull();
    });

    const request = http.expectOne(`${environment.apiUrl}/user/getuser/12`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Accept')).toBe('application/json');
    request.flush({ codigo: '001', msg: null, body: { idUsuario: 12, secret: '$2a$hash' } });
  });

  it('actualiza el estado completo mediante PUT', () => {
    const body: UserUpdateRequest = {
      idPerfil: 2,
      nombreUsuario: 'Juan',
      apaternoUsuario: 'Pérez',
      amaternoUsuario: 'López',
      estatus: '1',
      email: null,
      personId: '000123',
      secret: null,
    };
    service.updateUser(12, body).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/user/updateuser/12`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(body);
    expect(request.request.headers.get('Content-Type')).toBe('application/json');
    request.flush({ codigo: '001', msg: null, body: null });
  });

  it('envía las contraseñas codificadas en el cuerpo y acepta respuesta sin body', () => {
    service.updatePassword({
      usuario: 'DEMO', contrasenaactual: 'a&=+', contrasenanueva: 'ñ +%', contrasenadoble: 'ñ +%',
    }).subscribe((response) => expect(response).toEqual({ codigo: '001', msg: 'OK', body: null }));
    const request = http.expectOne(`${environment.apiUrl}/user/updatepassword`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('Accept')).toBe('application/json');
    expect(request.request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
    const form = new URLSearchParams(request.request.body);
    expect(Array.from(form.entries())).toEqual([
      ['usuario', 'DEMO'], ['contrasenaactual', 'a&=+'],
      ['contrasenanueva', 'ñ +%'], ['contrasenadoble', 'ñ +%'],
    ]);
    request.flush({ codigo: '001', msg: 'OK', body: null });
  });

  it('desactiva y descarta el cuerpo de DELETE', () => {
    service.deactivateUser(12).subscribe((response) => expect(response.body).toBeNull());

    const request = http.expectOne(`${environment.apiUrl}/user/deleteuser/12`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ codigo: '001', msg: 'OK', body: { secret: '$2a$hash' } });
  });
});
