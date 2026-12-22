import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;
  const router = { navigateByUrl: () => Promise.resolve(true) };

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: router }, provideHttpClient()],
    });
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => sessionStorage.clear());

  it('tracks session state from the stored token', () => {
    expect(auth.signedIn()).toBe(false);
    expect(auth.hasSession()).toBe(false);
    auth.setToken('token-demo');
    expect(auth.hasSession()).toBe(true);
  });

  it('clears the session on signOut', () => {
    auth.setToken('token-demo');
    auth.signOut();
    expect(auth.hasSession()).toBe(false);
    expect(auth.signedIn()).toBe(false);
  });

  it('obtiene el nombre del token y lo recupera tras recargar el servicio', () => {
    auth.setToken(tokenWithClaims({
      NOM_USUARIO: ' José María ', AP_USUARIO: 'Pérez', AM_USUARIO: 'Muñoz',
    }));
    expect(auth.displayName).toBe('José María Pérez Muñoz');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: router }, provideHttpClient()] });
    auth = TestBed.inject(AuthService);
    expect(auth.displayName).toBe('José María Pérez Muñoz');
    auth.signOut();
    expect(auth.displayName).toBe('');
  });

  it('omite apellidos ausentes y muestra un mensaje si no se puede recuperar el nombre', () => {
    auth.setToken(tokenWithClaims({ NOM_USUARIO: 'Ana', AP_USUARIO: null, AM_USUARIO: '  López ' }));
    expect(auth.displayName).toBe('Ana López');
    auth.setToken(tokenWithClaims({ NOM_USUARIO: '', AP_USUARIO: null }));
    expect(auth.displayName).toBe('Nombre no disponible');
    auth.setToken('token-inválido');
    expect(auth.displayName).toBe('Nombre no disponible');
    expect(auth.hasSession()).toBe(true);
  });
});

function tokenWithClaims(claims: object): string {
  const bytes = new TextEncoder().encode(JSON.stringify(claims));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  const payload = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `header.${payload}.signature`;
}
