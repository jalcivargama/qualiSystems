import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { InfrastructureCatalogService } from './infrastructure-catalog.service';
import {
  InfrastructureCreateRequest,
  InfrastructureUpdateRequest,
} from './models/infrastructure-catalog.model';

describe('InfrastructureCatalogService', () => {
  let service: InfrastructureCatalogService;
  let http: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/catalogos/infraestructuras`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), InfrastructureCatalogService],
    });
    service = TestBed.inject(InfrastructureCatalogService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('consulta el listado unificado', () => {
    service.list().subscribe((rows) => {
      expect(rows).toEqual([
        {
          componentId: 150,
          name: 'SERVIDOR DE APLICACIONES',
          hostname: 'srv-app-01',
          ipAddress: '192.168.1.10',
          operatingSystem: 'ORACLE LINUX 8',
          hostingModel: 'ON_PREMISE',
          serviceCount: 3,
        },
      ]);
    });

    const request = http.expectOne(baseUrl);
    expect(request.request.method).toBe('GET');
    request.flush([
      {
        componentId: 150,
        name: 'SERVIDOR DE APLICACIONES',
        hostname: 'srv-app-01',
        ipAddress: '192.168.1.10',
        operatingSystem: 'ORACLE LINUX 8',
        hostingModel: 'ON_PREMISE',
        serviceCount: 3,
      },
    ]);
  });

  it('consulta el detalle individual', () => {
    service.get(150).subscribe((row) => {
      expect(row.componentId).toBe(150);
      expect(row.services).toHaveLength(1);
    });

    const request = http.expectOne(`${baseUrl}/150`);
    expect(request.request.method).toBe('GET');
    request.flush({
      componentId: 150,
      componentType: 'INFRASTRUCTURE',
      name: 'HOST APP',
      acronym: null,
      description: null,
      resourceType: null,
      isActive: 'Y',
      drp: null,
      hostname: 'srv-app-01',
      ipAddress: null,
      operatingSystem: null,
      hostingModel: null,
      services: [{ id: 8, name: 'HTTPS APP', protocol: 'HTTPS', port: 443 }],
    });
  });

  it('crea infraestructura y lee componentId de la respuesta 201', () => {
    const body: InfrastructureCreateRequest = {
      name: 'HOST APP',
      isActive: 'Y',
      drp: 0,
      services: [],
    };
    service.create(body).subscribe((created) => {
      expect(created).toEqual({ componentId: 150 });
    });

    const request = http.expectOne(baseUrl);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush({ componentId: 150 }, { status: 201, statusText: 'Created' });
  });

  it('actualiza infraestructura e interpreta 204 sin cuerpo', () => {
    const body: InfrastructureUpdateRequest = {
      name: 'HOST APP',
      isActive: 'Y',
      hostname: 'srv-app-01',
      services: [{ id: 8, name: 'HTTPS APP', protocol: 'HTTPS', port: 443 }],
    };
    let completed = false;
    service.update(150, body).subscribe({
      next: (value) => {
        expect(value).toBeNull();
        completed = true;
      },
    });

    const request = http.expectOne(`${baseUrl}/150`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(body);
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(completed).toBe(true);
  });
});
