import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DependencyExplorerApiService } from './dependency-explorer-api.service';

describe('DependencyExplorerApiService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('requests components by type and name and unwraps the response', () => {
    const api = TestBed.inject(DependencyExplorerApiService);
    const http = TestBed.inject(HttpTestingController);
    const results = [{
      componentId: 345, componentType: 'API', componentTypeLabel: 'API',
      name: 'clientes', acronym: null, isActive: 'Y', resourceType: 'I',
    }];
    api.getComponentsByName('API', 'clientes & socios').subscribe((value) => {
      expect(value).toEqual(results);
    });
    const request = http.expectOne((req) => req.url === '/sysapi/catalogos/dependency-explorer/components-by-name');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('tipoComponente')).toBe('API');
    expect(request.request.params.get('nombreComponente')).toBe('clientes & socios');
    request.flush({ codigo: 0, msg: 'OK', body: results });
    api.getComponentsByName('SYSTEM', 'cabina').subscribe((value) => {
      expect(value).toEqual(results);
    });
    http.expectOne((req) => req.params.get('tipoComponente') === 'SYSTEM').flush(results);
    http.verify();
  });
});
