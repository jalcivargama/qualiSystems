import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from 'primeng/api';
import { environment } from '../../../../../environments/environment';
import { InfraestructuraComponent } from './infraestructura.component';
import { InfraestructuraFormComponent } from './infraestructura-form/infraestructura-form.component';

describe('InfraestructuraComponent', () => {
  let http: HttpTestingController;
  const listUrl = `${environment.apiUrl}/catalogos/infraestructuras`;

  const listed = [
    {
      componentId: 150,
      name: 'SERVIDOR DE APLICACIONES',
      hostname: 'srv-app-01',
      ipAddress: '192.168.1.10',
      operatingSystem: 'ORACLE LINUX 8',
      hostingModel: 'ON_PREMISE',
      serviceCount: 3,
    },
    {
      componentId: 151,
      name: 'SERVIDOR DE RESPALDO',
      hostname: null,
      ipAddress: null,
      operatingSystem: null,
      hostingModel: null,
      serviceCount: 0,
    },
  ];

  const detail = {
    componentId: 150,
    componentType: 'INFRASTRUCTURE' as const,
    name: 'SERVIDOR DE APLICACIONES',
    acronym: 'APP',
    description: 'Host principal',
    resourceType: 'I',
    isActive: 'Y' as const,
    drp: null,
    hostname: 'srv-app-01',
    ipAddress: '192.168.1.10',
    operatingSystem: 'ORACLE LINUX 8',
    hostingModel: 'ON_PREMISE' as const,
    services: [{ id: 8, name: 'HTTPS APP', protocol: 'HTTPS', port: 443 }],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InfraestructuraComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  function createLoaded(rows = listed) {
    const fixture = TestBed.createComponent(InfraestructuraComponent);
    fixture.detectChanges();
    http.expectOne(listUrl).flush(rows);
    fixture.detectChanges();
    return fixture;
  }

  it('carga el listado unificado sin consultar componentes y muestra serviceCount', () => {
    const fixture = createLoaded();
    const component = fixture.componentInstance;
    expect(component.rows()).toHaveLength(2);
    expect(component.rows()[0].name).toBe('SERVIDOR DE APLICACIONES');
    expect(component.rows()[0].serviceCount).toBe(3);
    expect(component.rows()[1].serviceCount).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Servicios');
    http.expectNone(`${environment.apiUrl}/catalogos/componentes`);
    http.expectNone(`${environment.apiUrl}/catalogos/infrastructure-details`);
  });

  it('muestra el estado vacío cuando el API retorna []', () => {
    const fixture = createLoaded([]);
    expect(fixture.componentInstance.rows()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('Sin registros');
  });

  it('conserva la búsqueda sobre el listado unificado', () => {
    const fixture = createLoaded();
    const component = fixture.componentInstance;
    component.searchTerm.set('respaldo');
    expect(component.filteredRows()).toHaveLength(1);
    expect(component.filteredRows()[0].componentId).toBe(151);
  });

  it('abre el alta con el formulario compartido y no persiste al cancelar', () => {
    const fixture = createLoaded([]);
    const component = fixture.componentInstance;
    component.openCreate();
    fixture.detectChanges();
    expect(component.modalOpen()).toBe(true);
    expect(fixture.nativeElement.textContent + document.body.textContent).toContain('Nueva infraestructura');
    component.closeModal();
    expect(component.modalOpen()).toBe(false);
  });

  it('rechaza un alta inválida y no envía POST', () => {
    const fixture = createLoaded([]);
    const component = fixture.componentInstance;
    component.openCreate();
    fixture.detectChanges();
    component.save();
    http.expectNone(listUrl);
    expect(component.modalOpen()).toBe(true);
  });

  it('crea infraestructura con una sola petición POST y recarga el listado', () => {
    const fixture = createLoaded([]);
    const component = fixture.componentInstance;
    component.openCreate();
    fixture.detectChanges();
    const form = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    form.patchField('name', 'host nuevo');
    form.addService();
    const row = form.getState().services[0];
    form.patchService(row.localId, 'name', 'https');
    form.patchService(row.localId, 'protocol', 'https');
    form.patchService(row.localId, 'port', '443');
    component.save();
    component.save();

    const created = http.expectOne(listUrl);
    expect(created.request.method).toBe('POST');
    expect(created.request.body.services).toEqual([{ name: 'HTTPS', protocol: 'HTTPS', port: 443 }]);
    created.flush({ componentId: 180 }, { status: 201, statusText: 'Created' });
    http.expectOne(listUrl).flush([
      {
        componentId: 180,
        name: 'HOST NUEVO',
        hostname: null,
        ipAddress: null,
        operatingSystem: null,
        hostingModel: null,
        serviceCount: 1,
      },
    ]);
    expect(component.modalOpen()).toBe(false);
    expect(component.rows()[0].serviceCount).toBe(1);
  });

  it('conserva el borrador si el alta falla', () => {
    const fixture = createLoaded([]);
    const component = fixture.componentInstance;
    component.openCreate();
    fixture.detectChanges();
    const form = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    form.patchField('name', 'host error');
    component.save();
    http.expectOne(listUrl).flush(
      { message: 'Ya existe un componente de infraestructura con el mismo nombre' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(component.modalOpen()).toBe(true);
    expect(form.getState().name).toBe('HOST ERROR');
    expect(component.saving()).toBe(false);
  });

  it('edita consultando el GET individual y guarda con un solo PUT', () => {
    const fixture = createLoaded();
    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    fixture.detectChanges();
    expect(component.loadingDetail()).toBe(true);
    http.expectOne(`${listUrl}/150`).flush(detail);
    fixture.detectChanges();

    const form = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    form.patchField('hostname', 'srv-app-02');
    form.addService();
    const created = form.getState().services.at(-1)!;
    form.patchService(created.localId, 'name', 'ssh');
    form.patchService(created.localId, 'protocol', 'ssh');
    form.patchService(created.localId, 'port', '22');
    component.save();

    const updated = http.expectOne(`${listUrl}/150`);
    expect(updated.request.method).toBe('PUT');
    expect(updated.request.body.services).toEqual([
      { id: 8, name: 'HTTPS APP', protocol: 'HTTPS', port: 443 },
      { name: 'SSH', protocol: 'SSH', port: 22 },
    ]);
    expect(updated.request.body).not.toHaveProperty('drp');
    updated.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(listUrl).flush([
      { ...listed[0], hostname: 'srv-app-02', serviceCount: 2 },
      listed[1],
    ]);
    expect(component.rows()[0].serviceCount).toBe(2);
  });

  it('crea infraestructura sin servicios con una sola petición POST', () => {
    const fixture = createLoaded([]);
    const component = fixture.componentInstance;
    component.openCreate();
    fixture.detectChanges();
    const form = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    form.patchField('name', 'host vacio');
    component.save();

    const created = http.expectOne(listUrl);
    expect(created.request.method).toBe('POST');
    expect(created.request.body.services).toEqual([]);
    created.flush({ componentId: 181 }, { status: 201, statusText: 'Created' });
    http.expectOne(listUrl).flush([
      {
        componentId: 181,
        name: 'HOST VACIO',
        hostname: null,
        ipAddress: null,
        operatingSystem: null,
        hostingModel: null,
        serviceCount: 0,
      },
    ]);
    expect(component.rows()[0].serviceCount).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('0');
  });

  it('cancela el alta sin persistir y no arrastra datos al reabrir', () => {
    const fixture = createLoaded([]);
    const component = fixture.componentInstance;
    component.openCreate();
    fixture.detectChanges();
    const form = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    form.patchField('name', 'borrador');
    component.closeModal();
    fixture.detectChanges();
    http.expectNone(listUrl);

    component.openCreate();
    fixture.detectChanges();
    const reopened = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    expect(reopened.getState().name).toBe('');
    expect(reopened.getState().services).toEqual([]);
  });

  it('modifica y elimina servicios conservando IDs y permite quitarlos todos', () => {
    const fixture = createLoaded();
    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    http.expectOne(`${listUrl}/150`).flush({
      ...detail,
      services: [
        { id: 8, name: 'HTTPS APP', protocol: 'HTTPS', port: 443 },
        { id: 9, name: 'SSH', protocol: 'SSH', port: 22 },
      ],
    });
    fixture.detectChanges();
    const form = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    const https = form.getState().services[0];
    form.patchService(https.localId, 'name', 'https interno');
    form.removeService(form.getState().services[1].localId);
    component.save();

    const updated = http.expectOne(`${listUrl}/150`);
    expect(updated.request.method).toBe('PUT');
    expect(updated.request.body.services).toEqual([
      { id: 8, name: 'HTTPS INTERNO', protocol: 'HTTPS', port: 443 },
    ]);
    updated.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(listUrl).flush(listed);

    component.openEdit(component.rows()[0]);
    http.expectOne(`${listUrl}/150`).flush({
      ...detail,
      services: [{ id: 8, name: 'HTTPS APP', protocol: 'HTTPS', port: 443 }],
    });
    fixture.detectChanges();
    const formAgain = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    formAgain.removeService(formAgain.getState().services[0].localId);
    component.save();
    const cleared = http.expectOne(`${listUrl}/150`);
    expect(cleared.request.body.services).toEqual([]);
    cleared.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(listUrl).flush([{ ...listed[0], serviceCount: 0 }, listed[1]]);
    expect(component.rows()[0].serviceCount).toBe(0);
  });

  it('conserva el borrador si la edición falla y cancela sin persistir', () => {
    const fixture = createLoaded();
    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    http.expectOne(`${listUrl}/150`).flush(detail);
    fixture.detectChanges();
    const form = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    form.patchField('hostname', 'srv-draft');
    component.save();
    http.expectOne(`${listUrl}/150`).flush(
      { message: 'Ya existe un servicio con el mismo protocolo y puerto.' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(component.modalOpen()).toBe(true);
    expect(form.getState().hostname).toBe('srv-draft');
    expect(form.getState().services[0].persistedId).toBe(8);

    component.closeModal();
    http.expectNone(`${listUrl}/150`);
  });

  it('muestra campos opcionales nulos y conserva la acción Editar', () => {
    const fixture = createLoaded();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('—');
    expect(text).toContain('0');
    expect(fixture.nativeElement.querySelector('[aria-label="Editar SERVIDOR DE APLICACIONES"]')).toBeTruthy();
  });

  it('cancela la confirmación de eliminación y mantiene el diálogo ante error', () => {
    const fixture = createLoaded();
    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    http.expectOne(`${listUrl}/150`).flush(detail);
    fixture.detectChanges();
    const confirmation = fixture.debugElement.injector.get(ConfirmationService);
    const confirmSpy = vi.spyOn(confirmation, 'confirm').mockImplementation(() => confirmation);
    component.deleteCurrent();
    expect(confirmSpy).toHaveBeenCalled();
    http.expectNone(`${environment.apiUrl}/catalogos/infrastructure-details/150`);

    confirmSpy.mockImplementation((cfg) => {
      cfg.accept?.();
      return confirmation;
    });
    component.deleteCurrent();
    http.expectOne(`${environment.apiUrl}/catalogos/infrastructure-details/150`).flush(
      { message: 'No fue posible eliminar el detalle de infraestructura.' },
      { status: 500, statusText: 'Server Error' },
    );
    expect(component.modalOpen()).toBe(true);
    expect(component.deleting()).toBe(false);
  });

  it('elimina el detalle y no el componente principal', () => {
    const fixture = createLoaded();
    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    http.expectOne(`${listUrl}/150`).flush(detail);
    fixture.detectChanges();
    const confirmation = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(confirmation, 'confirm').mockImplementation((cfg) => {
      cfg.accept?.();
      return confirmation;
    });
    component.deleteCurrent();
    const deleted = http.expectOne(`${environment.apiUrl}/catalogos/infrastructure-details/150`);
    expect(deleted.request.method).toBe('DELETE');
    deleted.flush(null);
    http.expectOne(listUrl).flush([listed[1]]);
    expect(component.rows()).toHaveLength(1);
    http.expectNone(`${environment.apiUrl}/catalogos/componentes/150`);
  });
});
