import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { encrypt } from '../config/crypto';
import { AuthService } from '../pages/login/auth.service';
import { authInterceptor } from './auth.interceptor';
import { ToastService } from './toast.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let originalToken: string | null;
  const signOut = vi.fn();
  const warning = vi.fn();

  beforeEach(() => {
    originalToken = sessionStorage.getItem('TOKEN');
    sessionStorage.setItem('TOKEN', encrypt('token-prueba'));
    signOut.mockReset();
    warning.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { signOut } },
        { provide: ToastService, useValue: { warning } },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    if (originalToken === null) sessionStorage.removeItem('TOKEN');
    else sessionStorage.setItem('TOKEN', originalToken);
    TestBed.resetTestingModule();
  });

  it('notifica un 403, conserva la sesión y propaga el error al consumidor', () => {
    const token = sessionStorage.getItem('TOKEN');
    let receivedError: HttpErrorResponse | undefined;
    http.delete('/api/recurso').subscribe({ error: (error: HttpErrorResponse) => receivedError = error });
    const request = controller.expectOne('/api/recurso');
    expect(request.request.headers.get('Authorization')).toBe('Bearer token-prueba');
    request.flush({ msg: 'Acceso denegado' }, { status: 403, statusText: 'Forbidden' });

    expect(sessionStorage.getItem('TOKEN')).toBe(token);
    expect(signOut).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledOnce();
    expect(warning).toHaveBeenCalledWith('No tienes autorización para esta operación.');
    expect(receivedError?.status).toBe(403);
    expect(receivedError?.error).toEqual({ msg: 'Acceso denegado' });
  });

  it('mantiene el cierre de sesión para un 401 fuera del login', () => {
    http.get('/api/recurso').subscribe({ error: () => {} });
    controller.expectOne('/api/recurso').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(signOut).toHaveBeenCalledOnce();
    expect(warning).not.toHaveBeenCalled();
  });

  it('no cierra la sesión ante un 401 de login ni ante otros errores', () => {
    http.post('/api/login', {}).subscribe({ error: () => {} });
    controller.expectOne('/api/login').flush(null, { status: 401, statusText: 'Unauthorized' });
    http.get('/api/recurso').subscribe({ error: () => {} });
    controller.expectOne('/api/recurso').flush(null, { status: 500, statusText: 'Server Error' });
    expect(signOut).not.toHaveBeenCalled();
    expect(warning).not.toHaveBeenCalled();
  });
});
