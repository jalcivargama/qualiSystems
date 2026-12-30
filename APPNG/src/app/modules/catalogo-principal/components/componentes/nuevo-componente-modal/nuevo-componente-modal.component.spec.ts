import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from 'primeng/api';
import { environment } from '../../../../../../environments/environment';
import { InfraestructuraFormComponent } from '../../infraestructura/infraestructura-form/infraestructura-form.component';
import { NuevoComponenteModalComponent } from './nuevo-componente-modal.component';
import { INFRASTRUCTURE_EXCLUSIVITY_MESSAGE } from './nuevo-componente-exclusivity';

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

describe('NuevoComponenteModalComponent infraestructura', () => {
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

  function createModal(allowInfrastructure = true, mode: 'multi' | 'single' = 'multi') {
    const fixture = TestBed.createComponent(NuevoComponenteModalComponent);
    fixture.componentRef.setInput('allowInfrastructure', allowInfrastructure);
    fixture.componentRef.setInput('mode', mode);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    flushCatalogs();
    fixture.detectChanges();
    return fixture;
  }

  function infraForm(fixture: ReturnType<typeof createModal>): InfraestructuraFormComponent {
    return fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
  }

  it('ofrece INFRASTRUCTURE solo cuando el modal lo permite', () => {
    const enabled = createModal(true);
    expect(enabled.componentInstance.kindOptions().map((option) => option.value)).toEqual([
      'SYSTEM',
      'API',
      'DATABASE',
      'INFRASTRUCTURE',
    ]);

    const disabled = createModal(false, 'single');
    expect(disabled.componentInstance.kindOptions().map((option) => option.value)).toEqual([
      'SYSTEM',
      'API',
      'DATABASE',
    ]);
    disabled.componentInstance.onSingleKindChange('INFRASTRUCTURE');
    expect(disabled.componentInstance.drafts()).toEqual([]);
  });

  it('aplica exclusividad en ambas direcciones y restaura opciones al retirar', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;

    component.onKindSelected('SYSTEM');
    expect(component.availableKindOptions().find((option) => option.value === 'INFRASTRUCTURE')?.disabled).toBe(
      true,
    );
    component.onKindSelected('INFRASTRUCTURE');
    expect(component.drafts().map((draft) => draft.kind)).toEqual(['SYSTEM']);
    expect(component.formError()).toBe(INFRASTRUCTURE_EXCLUSIVITY_MESSAGE);

    component.removeDraft(component.drafts()[0].id);
    component.onKindSelected('INFRASTRUCTURE');
    fixture.detectChanges();
    expect(component.drafts()).toHaveLength(1);
    expect(component.availableKindOptions().every((option) => option.value === 'INFRASTRUCTURE' || option.disabled)).toBe(
      true,
    );
    component.onKindSelected('API');
    expect(component.drafts().map((draft) => draft.kind)).toEqual(['INFRASTRUCTURE']);

    component.removeDraft(component.drafts()[0].id);
    expect(component.availableKindOptions().every((option) => !option.disabled)).toBe(true);
  });

  it('rechaza tipos repetidos y combinaciones SYSTEM API DATABASE siguen permitidas', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;
    component.onKindSelected('SYSTEM');
    component.onKindSelected('SYSTEM');
    expect(component.formError()).toContain('Ya agregaste');
    component.onKindSelected('API');
    component.onKindSelected('DATABASE');
    expect(component.drafts().map((draft) => draft.kind)).toEqual(['SYSTEM', 'API', 'DATABASE']);
  });

  it('impide guardar una combinación inválida sin peticiones HTTP', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;
    component.onKindSelected('SYSTEM');
    component.drafts.update((list) => [
      ...list,
      { ...list[0], id: 'forced-infra', kind: 'INFRASTRUCTURE' },
    ]);
    component.submit();
    expect(component.formError()).toBe(INFRASTRUCTURE_EXCLUSIVITY_MESSAGE);
    http.expectNone(`${environment.apiUrl}/catalogos/componentes`);
    http.expectNone(`${environment.apiUrl}/catalogos/infraestructuras`);
  });

  it('inicializa el formulario compartido y crea infraestructura sin servicios con un solo POST', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;
    component.onKindSelected('INFRASTRUCTURE');
    fixture.detectChanges();
    const form = infraForm(fixture);
    expect(form.mode()).toBe('create');
    form.patchField('name', 'host nuevo');
    component.submit();
    component.submit();

    const created = http.expectOne(`${environment.apiUrl}/catalogos/infraestructuras`);
    expect(created.request.method).toBe('POST');
    expect(created.request.body).toEqual(
      expect.objectContaining({
        name: 'HOST NUEVO',
        isActive: 'Y',
        drp: 0,
        services: [],
      }),
    );
    created.flush({ componentId: 90 }, { status: 201, statusText: 'Created' });
    http.expectNone(`${environment.apiUrl}/catalogos/componentes`);
    http.expectNone(`${environment.apiUrl}/catalogos/infrastructure-details`);
    expect(component.drafts()).toEqual([]);
  });

  it('crea infraestructura con varios servicios, DRP y homologación', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;
    component.onKindSelected('INFRASTRUCTURE');
    fixture.detectChanges();
    const form = infraForm(fixture);
    form.patchField('name', 'host app');
    form.onDrpChange(true);
    form.addService();
    const first = form.getState().services[0];
    form.patchService(first.localId, 'name', 'https app');
    form.patchService(first.localId, 'protocol', 'https');
    form.patchService(first.localId, 'port', '443');
    form.addService();
    const second = form.getState().services[1];
    form.patchService(second.localId, 'name', 'ssh');
    form.patchService(second.localId, 'protocol', 'ssh');
    form.patchService(second.localId, 'port', '22');
    component.submit();

    const created = http.expectOne(`${environment.apiUrl}/catalogos/infraestructuras`);
    expect(created.request.body.drp).toBe(1);
    expect(created.request.body.services).toEqual([
      { name: 'HTTPS APP', protocol: 'HTTPS', port: 443 },
      { name: 'SSH', protocol: 'SSH', port: 22 },
    ]);
    created.flush({ componentId: 91 }, { status: 201, statusText: 'Created' });
  });

  it('rechaza filas incompletas, puertos inválidos y duplicados protocolo/puerto', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;
    component.onKindSelected('INFRASTRUCTURE');
    fixture.detectChanges();
    const form = infraForm(fixture);
    form.patchField('name', 'host');
    form.addService();
    component.submit();
    http.expectNone(`${environment.apiUrl}/catalogos/infraestructuras`);

    const row = form.getState().services[0];
    form.patchService(row.localId, 'name', 'https');
    form.patchService(row.localId, 'protocol', 'https');
    form.patchService(row.localId, 'port', '70000');
    component.submit();
    http.expectNone(`${environment.apiUrl}/catalogos/infraestructuras`);

    form.patchService(row.localId, 'port', '443');
    form.addService();
    const dup = form.getState().services[1];
    form.patchService(dup.localId, 'name', 'https 2');
    form.patchService(dup.localId, 'protocol', 'HTTPS');
    form.patchService(dup.localId, 'port', '443');
    component.submit();
    http.expectNone(`${environment.apiUrl}/catalogos/infraestructuras`);
  });

  it('conserva el borrador y los servicios si el alta falla y cancela sin persistir', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;
    component.onKindSelected('INFRASTRUCTURE');
    fixture.detectChanges();
    const form = infraForm(fixture);
    form.patchField('name', 'host error');
    form.addService();
    const row = form.getState().services[0];
    form.patchService(row.localId, 'name', 'dns');
    form.patchService(row.localId, 'protocol', 'dns');
    form.patchService(row.localId, 'port', '53');
    component.submit();
    http.expectOne(`${environment.apiUrl}/catalogos/infraestructuras`).flush(
      { message: 'Ya existe un componente de infraestructura con el mismo nombre' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(component.saving()).toBe(false);
    expect(form.getState().name).toBe('HOST ERROR');
    expect(form.getState().services).toHaveLength(1);

    component.close();
    http.expectNone(`${environment.apiUrl}/catalogos/infraestructuras`);
    expect(component.drafts()).toEqual([]);
  });

  it('confirma el cambio de tipo solo si hay datos y conserva servicios al cancelar', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;
    component.onKindSelected('INFRASTRUCTURE');
    fixture.detectChanges();
    const form = infraForm(fixture);
    const draftId = component.drafts()[0].id;

    component.changeDraftKind(draftId, 'SYSTEM');
    fixture.detectChanges();
    expect(component.drafts()[0].kind).toBe('SYSTEM');

    component.changeDraftKind(draftId, 'INFRASTRUCTURE');
    fixture.detectChanges();
    const infra = infraForm(fixture);
    infra.patchField('name', 'host draft');
    infra.addService();
    const confirmation = fixture.debugElement.injector.get(ConfirmationService);
    const confirmSpy = vi.spyOn(confirmation, 'confirm').mockImplementation(() => confirmation);
    component.changeDraftKind(draftId, 'API');
    expect(confirmSpy).toHaveBeenCalled();
    expect(component.drafts()[0].kind).toBe('INFRASTRUCTURE');
    expect(infra.getState().services).toHaveLength(1);

    confirmSpy.mockImplementation((cfg) => {
      cfg.accept?.();
      return confirmation;
    });
    component.changeDraftKind(draftId, 'API');
    fixture.detectChanges();
    expect(component.drafts()[0].kind).toBe('API');
    expect(component.drafts()[0].name).toBe('');
  });

  it('reinicia infraestructura al retirarla y no deja datos al reabrir', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;
    component.onKindSelected('INFRASTRUCTURE');
    fixture.detectChanges();
    infraForm(fixture).patchField('name', 'temporal');
    component.removeDraft(component.drafts()[0].id);
    fixture.detectChanges();
    component.onKindSelected('INFRASTRUCTURE');
    fixture.detectChanges();
    expect(infraForm(fixture).getState().name).toBe('');

    component.close();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    expect(component.drafts()).toEqual([]);
  });

  it('conserva el alta individual de DATABASE', () => {
    const fixture = createModal(false);
    const component = fixture.componentInstance;
    component.onKindSelected('DATABASE');
    const draftId = component.drafts()[0].id;
    component.patchCommonField(draftId, 'name', 'core');
    component.patchDatabaseField(draftId, 'engine', 'Oracle');
    component.submit();
    const created = http.expectOne(`${environment.apiUrl}/catalogos/componentes`);
    expect(created.request.body.componentType).toBe('DATABASE');
    expect(created.request.body.name).toBe('DB CORE MX PRO');
    created.flush({
      componentId: 33,
      componentType: 'DATABASE',
      name: 'DB CORE MX PRO',
      isActive: 'Y',
      drp: 0,
    });
    http.expectOne(`${environment.apiUrl}/catalogos/database-details`).flush({});
  });

  it('crea infraestructura con un servicio y conserva el formulario ante HTTP 400 a 500', () => {
    const fixture = createModal();
    const component = fixture.componentInstance;
    component.onKindSelected('INFRASTRUCTURE');
    fixture.detectChanges();
    const form = infraForm(fixture);
    form.patchField('name', 'host uno');
    form.addService();
    const row = form.getState().services[0];
    form.patchService(row.localId, 'name', 'https');
    form.patchService(row.localId, 'protocol', 'https');
    form.patchService(row.localId, 'port', '443');
    component.submit();
    http.expectOne(`${environment.apiUrl}/catalogos/infraestructuras`).flush(
      { message: 'Datos inválidos' },
      { status: 400, statusText: 'Bad Request' },
    );
    expect(form.getState().name).toBe('HOST UNO');
    expect(form.getState().services).toHaveLength(1);

    const statuses: Array<{ status: number; statusText: string }> = [
      { status: 401, statusText: 'Unauthorized' },
      { status: 403, statusText: 'Forbidden' },
      { status: 404, statusText: 'Not Found' },
      { status: 500, statusText: 'Server Error' },
    ];
    for (const response of statuses) {
      component.submit();
      http.expectOne(`${environment.apiUrl}/catalogos/infraestructuras`).flush(
        { message: 'ORA-00001 constraint hibernate' },
        response,
      );
      expect(component.saving()).toBe(false);
      expect(form.getState().services[0].port).toBe('443');
    }
  });

  it('conserva el alta múltiple de SYSTEM, API y DATABASE', () => {
    const fixture = createModal(false);
    const component = fixture.componentInstance;
    component.onKindSelected('SYSTEM');
    component.onKindSelected('API');
    component.onKindSelected('DATABASE');
    component.patchCommonField(component.drafts()[0].id, 'name', 'core');
    component.patchCommonField(component.drafts()[1].id, 'name', 'api pagos');
    component.patchCommonField(component.drafts()[2].id, 'name', 'core');
    component.patchDatabaseField(component.drafts()[2].id, 'engine', 'Oracle');
    component.submit();

    const system = http.expectOne(`${environment.apiUrl}/catalogos/componentes`);
    expect(system.request.body).toEqual(
      expect.objectContaining({ componentType: 'SYSTEM', name: 'CORE', drp: 0 }),
    );
    system.flush({ componentId: 41, componentType: 'SYSTEM', name: 'CORE', isActive: 'Y', drp: 0 });
    http.expectOne(`${environment.apiUrl}/catalogos/system-details`).flush({});

    const api = http.expectOne(`${environment.apiUrl}/catalogos/componentes`);
    expect(api.request.body).toEqual(
      expect.objectContaining({ componentType: 'API', name: 'API PAGOS', drp: 0 }),
    );
    api.flush({ componentId: 42, componentType: 'API', name: 'API PAGOS', isActive: 'Y', drp: 0 });
    http.expectOne(`${environment.apiUrl}/catalogos/api-details`).flush({});

    const database = http.expectOne(`${environment.apiUrl}/catalogos/componentes`);
    expect(database.request.body).toEqual(
      expect.objectContaining({ componentType: 'DATABASE', name: 'DB CORE MX PRO', drp: 0 }),
    );
    database.flush({
      componentId: 43,
      componentType: 'DATABASE',
      name: 'DB CORE MX PRO',
      isActive: 'Y',
      drp: 0,
    });
    http.expectOne(`${environment.apiUrl}/catalogos/database-details`).flush({});
    http.expectNone(`${environment.apiUrl}/catalogos/infraestructuras`);
  });
});

