import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { DependenciesService } from './dependencies.service';

describe('DependenciesService', () => {
  let service: DependenciesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), DependenciesService],
    });
    service = TestBed.inject(DependenciesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('consulta dependencias directas con componentId', () => {
    service.getDependenciesByComponentId(42).subscribe((rows) => {
      expect(rows).toEqual([]);
    });

    const request = http.expectOne(
      `${environment.apiUrl}/catalogos/dependencies?componentId=42`,
    );
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('conserva getAllDependencies sin query', () => {
    service.getAllDependencies().subscribe();
    const request = http.expectOne(`${environment.apiUrl}/catalogos/dependencies`);
    expect(request.request.params.keys().length).toBe(0);
    request.flush([]);
  });
});
