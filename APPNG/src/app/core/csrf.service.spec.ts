import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { CsrfService } from './csrf.service';

describe('CsrfService', () => {
  let service: CsrfService;
  let http: HttpTestingController;

  beforeEach(() => {
    clearCsrfCookie();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), CsrfService],
    });
    service = TestBed.inject(CsrfService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    clearCsrfCookie();
  });

  it('solicita el token antes del login y reutiliza la petición en curso', () => {
    let completed = 0;
    service.prepareLogin().subscribe(() => completed++);
    service.prepareLogin().subscribe(() => completed++);

    const request = http.expectOne(`${environment.apiUrl}/csrf`);
    expect(request.request.method).toBe('GET');
    document.cookie = 'XSRF-TOKEN=test-token; Path=/';
    request.flush({
      token: 'test-token',
      headerName: 'X-XSRF-TOKEN',
      parameterName: '_csrf',
      cookieName: 'XSRF-TOKEN',
    });

    expect(completed).toBe(2);
  });

  it('omite la recuperación cuando la cookie ya está disponible', () => {
    document.cookie = 'XSRF-TOKEN=existing; Path=/';
    let completed = false;
    service.recoverIfNeeded().subscribe(() => {
      completed = true;
    });
    http.expectNone(`${environment.apiUrl}/csrf`);
    expect(completed).toBe(true);
  });

  it('recupera el token cuando la cookie no está disponible', () => {
    let completed = false;
    service.recoverIfNeeded().subscribe(() => {
      completed = true;
    });

    const request = http.expectOne(`${environment.apiUrl}/csrf`);
    document.cookie = 'XSRF-TOKEN=recovered; Path=/';
    request.flush({
      token: 'recovered',
      headerName: 'X-XSRF-TOKEN',
      parameterName: '_csrf',
      cookieName: 'XSRF-TOKEN',
    });

    expect(completed).toBe(true);
  });
});

function clearCsrfCookie(): void {
  document.cookie = 'XSRF-TOKEN=; Max-Age=0; Path=/';
}
