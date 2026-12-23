import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { ComponentGroupsService } from './component-groups.service';

describe('ComponentGroupsService', () => {
  let service: ComponentGroupsService;
  let http: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/catalogos/component-groups`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ComponentGroupsService],
    });
    service = TestBed.inject(ComponentGroupsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('crea un grupo y recibe únicamente el identificador', () => {
    service.createGroup({ name: 'qcolision' }).subscribe((created) => {
      expect(created).toEqual({ id: 125 });
    });

    const request = http.expectOne(baseUrl);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'qcolision' });
    request.flush({ id: 125 });
  });

  it('crea un grupo con componentes y recibe únicamente el identificador', () => {
    service
      .createGroupWithComponents({ name: 'qcolision', componentIds: [10, 20] })
      .subscribe((created) => {
        expect(created).toEqual({ id: 88 });
      });

    const request = http.expectOne(`${baseUrl}/with-components`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'qcolision', componentIds: [10, 20] });
    request.flush({ id: 88 });
  });

  it('recupera el grupo persistido por identificador', () => {
    service.getGroup(125).subscribe((group) => {
      expect(group).toEqual({ id: 125, name: 'QCOLISION' });
    });

    const request = http.expectOne(`${baseUrl}/125`);
    expect(request.request.method).toBe('GET');
    request.flush({ id: 125, name: 'QCOLISION' });
  });
});
