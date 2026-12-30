import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from 'primeng/api';
import { environment } from '../../../../../../environments/environment';
import { ComponentesComponent } from './componentes.component';
import { InfraestructuraFormComponent } from '../../infraestructura/infraestructura-form/infraestructura-form.component';

function flushCatalogRequests(http: HttpTestingController): void {
  for (const path of [
    '/catalogos/people',
    '/catalogos/responsibility-roles',
    '/catalogos/technologies',
    '/catalogos/areas',
  ]) {
    http.match(`${environment.apiUrl}${path}`).forEach((request) => request.flush([]));
  }
}

describe('ComponentesComponent DRP', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ComponentesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('registra DRP marcado como 1 y desmarcado como 0', () => {
    const fixture = TestBed.createComponent(ComponentesComponent);
    fixture.detectChanges();
    flushCatalogRequests(http);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);

    const component = fixture.componentInstance;
    component.openCreate();
    component.form.name = 'nuevo';
    component.form.drpChecked = true;
    component.save();

    const created = http.expectOne(`${environment.apiUrl}/catalogos/componentes`);
    expect(created.request.body.drp).toBe(1);
    expect(created.request.body.name).toBe('NUEVO');
    created.flush({ componentId: 1, componentType: 'SYSTEM', name: 'NUEVO', isActive: 'Y', drp: 1 });
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);

    component.openCreate();
    component.form.name = 'otro';
    component.save();
    const unmarked = http.expectOne(`${environment.apiUrl}/catalogos/componentes`);
    expect(unmarked.request.body.drp).toBe(0);
    unmarked.flush({ componentId: 2, componentType: 'SYSTEM', name: 'OTRO', isActive: 'Y', drp: 0 });
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);
  });

  it('conserva DRP nulo al editar otros atributos y no convierte el histórico', () => {
    const fixture = TestBed.createComponent(ComponentesComponent);
    fixture.detectChanges();
    flushCatalogRequests(http);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([
      {
        componentId: 9,
        componentType: 'API',
        name: 'API HIST',
        isActive: 'Y',
        drp: null,
      },
    ]);

    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    expect(component.form.drpChecked).toBe(false);
    expect(component.form.originalDrp).toBeNull();
    component.form.description = 'solo descripcion';
    component.save();

    const updated = http.expectOne(`${environment.apiUrl}/catalogos/componentes/9`);
    expect(updated.request.method).toBe('PUT');
    expect(updated.request.body.drp).toBeNull();
    expect(updated.request.body.description).toBe('solo descripcion');
    updated.flush({
      componentId: 9,
      componentType: 'API',
      name: 'API HIST',
      isActive: 'Y',
      drp: null,
    });
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);
  });

  it('cambia DRP solo cuando el usuario interactúa con el checkbox', () => {
    const fixture = TestBed.createComponent(ComponentesComponent);
    fixture.detectChanges();
    flushCatalogRequests(http);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([
      {
        componentId: 4,
        componentType: 'DATABASE',
        name: 'DB_X_DB',
        isActive: 'Y',
        drp: 0,
      },
    ]);

    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    expect(component.form.drpChecked).toBe(false);
    component.onDrpChange(true);
    component.save();

    const updated = http.expectOne(`${environment.apiUrl}/catalogos/componentes/4`);
    expect(updated.request.body.drp).toBe(1);
    updated.flush({
      componentId: 4,
      componentType: 'DATABASE',
      name: 'DB_X_DB',
      isActive: 'Y',
      drp: 1,
    });
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);
  });

  it('reinicia el checkbox al abrir otro componente o un registro nuevo', () => {
    const fixture = TestBed.createComponent(ComponentesComponent);
    fixture.detectChanges();
    flushCatalogRequests(http);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([
      { componentId: 1, componentType: 'SYSTEM', name: 'UNO', isActive: 'Y', drp: 1 },
      { componentId: 2, componentType: 'MESSAGING', name: 'DOS', isActive: 'Y', drp: null },
    ]);

    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    expect(component.form.drpChecked).toBe(true);

    component.openEdit(component.rows()[1]);
    expect(component.form.drpChecked).toBe(false);
    expect(component.form.originalDrp).toBeNull();

    component.openCreate();
    expect(component.form.drpChecked).toBe(false);
    expect(component.form.drpTouched).toBe(false);
  });
});

describe('ComponentesComponent infraestructura', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ComponentesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('edita INFRASTRUCTURE con el contrato unificado y conserva componentes sin detalle', () => {
    const fixture = TestBed.createComponent(ComponentesComponent);
    fixture.detectChanges();
    flushCatalogRequests(http);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([
      {
        componentId: 40,
        componentType: 'INFRASTRUCTURE',
        name: 'HOST SIN DETALLE',
        isActive: 'Y',
        drp: null,
      },
    ]);

    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    expect(component.isInfrastructureEdit()).toBe(true);
    expect(component.loadingInfraDetail()).toBe(true);
    http.expectOne(`${environment.apiUrl}/catalogos/infraestructuras/40`).flush({
      componentId: 40,
      componentType: 'INFRASTRUCTURE',
      name: 'HOST SIN DETALLE',
      acronym: null,
      description: null,
      resourceType: null,
      isActive: 'Y',
      drp: null,
      hostname: null,
      ipAddress: null,
      operatingSystem: null,
      hostingModel: null,
      services: [],
    });
    fixture.detectChanges();

    const form = fixture.debugElement.query(
      (node) => node.componentInstance instanceof InfraestructuraFormComponent,
    ).componentInstance as InfraestructuraFormComponent;
    form.patchField('hostname', 'srv-new');
    component.save();

    const updated = http.expectOne(`${environment.apiUrl}/catalogos/infraestructuras/40`);
    expect(updated.request.method).toBe('PUT');
    expect(updated.request.body.hostname).toBe('srv-new');
    expect(updated.request.body.services).toEqual([]);
    expect(updated.request.body).not.toHaveProperty('drp');
    expect(updated.request.body).not.toHaveProperty('componentType');
    updated.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);
    http.expectNone(`${environment.apiUrl}/catalogos/componentes/40`);
  });

  it('conserva la edición de SYSTEM y no usa el contrato de infraestructura', () => {
    const fixture = TestBed.createComponent(ComponentesComponent);
    fixture.detectChanges();
    flushCatalogRequests(http);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([
      {
        componentId: 7,
        componentType: 'SYSTEM',
        name: 'SISTEMA UNO',
        isActive: 'Y',
        drp: 0,
      },
    ]);

    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    expect(component.isInfrastructureEdit()).toBe(false);
    component.form.description = 'solo sistema';
    component.save();

    const updated = http.expectOne(`${environment.apiUrl}/catalogos/componentes/7`);
    expect(updated.request.method).toBe('PUT');
    expect(updated.request.body.componentType).toBe('SYSTEM');
    updated.flush({
      componentId: 7,
      componentType: 'SYSTEM',
      name: 'SISTEMA UNO',
      isActive: 'Y',
      drp: 0,
    });
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);
    http.expectNone(`${environment.apiUrl}/catalogos/infraestructuras/7`);
  });

  it('cancela la edición INFRASTRUCTURE sin persistir y elimina el componente principal', () => {
    const fixture = TestBed.createComponent(ComponentesComponent);
    fixture.detectChanges();
    flushCatalogRequests(http);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([
      {
        componentId: 40,
        componentType: 'INFRASTRUCTURE',
        name: 'HOST SIN DETALLE',
        isActive: 'Y',
        drp: null,
      },
    ]);

    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    http.expectOne(`${environment.apiUrl}/catalogos/infraestructuras/40`).flush({
      componentId: 40,
      componentType: 'INFRASTRUCTURE',
      name: 'HOST SIN DETALLE',
      acronym: null,
      description: null,
      resourceType: null,
      isActive: 'Y',
      drp: null,
      hostname: null,
      ipAddress: null,
      operatingSystem: null,
      hostingModel: null,
      services: [],
    });
    fixture.detectChanges();
    component.closeModal();
    http.expectNone(`${environment.apiUrl}/catalogos/infraestructuras/40`);

    component.openEdit(component.rows()[0]);
    http.expectOne(`${environment.apiUrl}/catalogos/infraestructuras/40`).flush({
      componentId: 40,
      componentType: 'INFRASTRUCTURE',
      name: 'HOST SIN DETALLE',
      acronym: null,
      description: null,
      resourceType: null,
      isActive: 'Y',
      drp: null,
      hostname: null,
      ipAddress: null,
      operatingSystem: null,
      hostingModel: null,
      services: [],
    });
    fixture.detectChanges();
    const confirmation = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(confirmation, 'confirm').mockImplementation((cfg) => {
      expect(String(cfg.message)).toContain('servicios asociados');
      cfg.accept?.();
      return confirmation;
    });
    component.deleteCurrent();
    const deleted = http.expectOne(`${environment.apiUrl}/catalogos/componentes/40`);
    expect(deleted.request.method).toBe('DELETE');
    deleted.flush(null);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);
    http.expectNone(`${environment.apiUrl}/catalogos/infrastructure-details/40`);
  });

  it('recarga el catálogo después del alta desde el modal', () => {
    const fixture = TestBed.createComponent(ComponentesComponent);
    fixture.detectChanges();
    flushCatalogRequests(http);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);

    fixture.componentInstance.onNuevoComponenteSaved([
      {
        componentId: 90,
        componentType: 'INFRASTRUCTURE',
        name: 'HOST NUEVO',
        isActive: 'Y',
      },
    ]);
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);
    expect(fixture.componentInstance.nuevoComponenteModalOpen()).toBe(false);
  });
});

