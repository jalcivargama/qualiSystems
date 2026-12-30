import { TestBed } from '@angular/core/testing';
import { InfraestructuraFormComponent } from './infraestructura-form.component';
import { InfrastructureCatalogResponse } from '../models/infrastructure-catalog.model';

describe('InfraestructuraFormComponent', () => {
  const existing: InfrastructureCatalogResponse = {
    componentId: 150,
    componentType: 'INFRASTRUCTURE',
    name: 'HOST APP',
    acronym: 'HAPP',
    description: 'Servidor de aplicación',
    resourceType: 'I',
    isActive: 'Y',
    drp: null,
    hostname: 'srv-app-01',
    ipAddress: '10.0.0.15',
    operatingSystem: 'RHEL 8',
    hostingModel: 'ON_PREMISE',
    services: [
      { id: 8, name: 'HTTPS APP', protocol: 'HTTPS', port: 443 },
      { id: 9, name: 'CUSTOM SVC', protocol: 'CUSTOM', port: 9000 },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InfraestructuraFormComponent],
    }).compileComponents();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('inicia el alta con valores predeterminados y sin servicios', () => {
    const fixture = TestBed.createComponent(InfraestructuraFormComponent);
    fixture.detectChanges();
    const form = fixture.componentInstance;
    expect(form.getState().isActive).toBe('Y');
    expect(form.getState().services).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No hay servicios registrados');
    expect(fixture.nativeElement.querySelector('[name="infraFormName"]')).toBeTruthy();
  });

  it('carga edición con servicios, nulos y protocolo personalizado', () => {
    const fixture = TestBed.createComponent(InfraestructuraFormComponent);
    fixture.componentRef.setInput('mode', 'edit');
    fixture.componentRef.setInput('initial', existing);
    fixture.detectChanges();
    const state = fixture.componentInstance.getState();
    expect(state.services).toHaveLength(2);
    expect(state.services[1].protocol).toBe('CUSTOM');
    expect(state.services[1].persistedId).toBe(9);
    expect(state.originalDrp).toBeNull();
    expect(state.drpChecked).toBe(false);
  });

  it('carga un componente sin detalle', () => {
    const fixture = TestBed.createComponent(InfraestructuraFormComponent);
    fixture.componentRef.setInput('mode', 'edit');
    fixture.componentRef.setInput('initial', {
      ...existing,
      hostname: null,
      ipAddress: null,
      operatingSystem: null,
      hostingModel: null,
      services: [],
    });
    fixture.detectChanges();
    const state = fixture.componentInstance.getState();
    expect(state.hostname).toBe('');
    expect(state.services).toEqual([]);
  });

  it('agrega, modifica y quita servicios conservando IDs persistidos', () => {
    const fixture = TestBed.createComponent(InfraestructuraFormComponent);
    fixture.componentRef.setInput('mode', 'edit');
    fixture.componentRef.setInput('initial', existing);
    fixture.detectChanges();
    const form = fixture.componentInstance;

    form.addService();
    const created = form.getState().services.at(-1)!;
    expect(created.persistedId).toBeNull();
    form.patchService(created.localId, 'name', 'ssh');
    form.patchService(created.localId, 'protocol', 'ssh');
    form.patchService(created.localId, 'port', '22');

    const https = form.getState().services[0];
    form.patchService(https.localId, 'name', 'https app');
    expect(form.getState().services[0].persistedId).toBe(8);
    expect(form.getState().services[0].name).toBe('HTTPS APP');

    form.removeService(form.getState().services[1].localId);
    form.patchField('name', 'HOST APP');
    const payload = form.buildPayload();
    expect(payload?.services).toEqual([
      { id: 8, name: 'HTTPS APP', protocol: 'HTTPS', port: 443 },
      { name: 'SSH', protocol: 'SSH', port: 22 },
    ]);
  });

  it('omite DRP histórico nulo si no se modifica y lo envía al cambiarlo', () => {
    const fixture = TestBed.createComponent(InfraestructuraFormComponent);
    fixture.componentRef.setInput('mode', 'edit');
    fixture.componentRef.setInput('initial', existing);
    fixture.detectChanges();
    const form = fixture.componentInstance;
    expect(form.buildPayload()).not.toHaveProperty('drp');

    form.onDrpChange(true);
    expect(form.buildPayload()?.drp).toBe(1);
  });

  it('reinicia el formulario de alta y no muta el objeto inicial', () => {
    const fixture = TestBed.createComponent(InfraestructuraFormComponent);
    const snapshot = structuredClone(existing);
    fixture.componentRef.setInput('mode', 'edit');
    fixture.componentRef.setInput('initial', existing);
    fixture.detectChanges();
    const form = fixture.componentInstance;
    form.patchField('name', 'OTRO');
    form.removeService(form.getState().services[0].localId);
    form.reset();
    expect(form.getState().name).toBe('HOST APP');
    expect(form.getState().services).toHaveLength(2);
    expect(existing).toEqual(snapshot);
  });

  it('no incluye identificadores locales en el payload de alta', () => {
    const fixture = TestBed.createComponent(InfraestructuraFormComponent);
    fixture.detectChanges();
    const form = fixture.componentInstance;
    form.patchField('name', 'host nuevo');
    form.addService();
    const row = form.getState().services[0];
    form.patchService(row.localId, 'name', 'dns');
    form.patchService(row.localId, 'protocol', 'dns');
    form.patchService(row.localId, 'port', '53');
    const payload = form.buildPayload();
    expect(payload?.name).toBe('HOST NUEVO');
    expect(payload?.services).toEqual([{ name: 'DNS', protocol: 'DNS', port: 53 }]);
    expect(JSON.stringify(payload)).not.toContain(row.localId);
  });
});
