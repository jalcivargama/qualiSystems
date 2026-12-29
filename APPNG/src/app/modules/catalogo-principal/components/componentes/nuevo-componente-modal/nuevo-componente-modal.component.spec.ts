import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../../environments/environment';
import { NuevoComponenteModalComponent } from './nuevo-componente-modal.component';

describe('NuevoComponenteModalComponent DRP', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NuevoComponenteModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  function flushCatalogs(): void {
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush([]);
    http.expectOne(`${environment.apiUrl}/catalogos/responsibility-roles`).flush([]);
    http.expectOne(`${environment.apiUrl}/catalogos/technologies`).flush([]);
    http.expectOne(`${environment.apiUrl}/catalogos/areas`).flush([]);
  }

  it('envía drp 0 por defecto y 1 cuando el checkbox está marcado', () => {
    const fixture = TestBed.createComponent(NuevoComponenteModalComponent);
    fixture.detectChanges();
    flushCatalogs();

    const component = fixture.componentInstance;
    component.onKindSelected('API');
    const draftId = component.drafts()[0].id;
    component.patchCommonField(draftId, 'name', 'api pagos');
    component.submit();

    const created = http.expectOne(`${environment.apiUrl}/catalogos/componentes`);
    expect(created.request.body).toEqual(
      expect.objectContaining({
        componentType: 'API',
        name: 'API PAGOS',
        drp: 0,
      }),
    );
    created.flush({ componentId: 21, componentType: 'API', name: 'API PAGOS', isActive: 'Y', drp: 0 });
    const apiDetail = http.expectOne(`${environment.apiUrl}/catalogos/api-details`);
    apiDetail.flush({});

    component.onKindSelected('SYSTEM');
    const systemId = component.drafts()[0].id;
    component.patchCommonField(systemId, 'name', 'core');
    component.patchDrp(systemId, true);
    component.submit();

    const createdSystem = http.expectOne(`${environment.apiUrl}/catalogos/componentes`);
    expect(createdSystem.request.body.drp).toBe(1);
    expect(createdSystem.request.body.name).toBe('CORE');
    createdSystem.flush({
      componentId: 22,
      componentType: 'SYSTEM',
      name: 'CORE',
      isActive: 'Y',
      drp: 1,
    });
    http.expectOne(`${environment.apiUrl}/catalogos/system-details`).flush({});
  });
});
