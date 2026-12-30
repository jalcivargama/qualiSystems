import {
  buildInfrastructureCreatePayload,
  buildInfrastructureUpdatePayload,
  draftFromCatalogResponse,
  emptyInfrastructureFormDraft,
  parseServicePort,
  protocolSelectOptions,
  validateInfrastructureForm,
} from './infraestructura-form.logic';
import { InfrastructureCatalogResponse } from '../models/infrastructure-catalog.model';

describe('infraestructura-form.logic', () => {
  const sample: InfrastructureCatalogResponse = {
    componentId: 150,
    componentType: 'INFRASTRUCTURE',
    name: 'host app',
    acronym: 'happ',
    description: 'Servidor mixto',
    resourceType: 'I',
    isActive: 'Y',
    drp: null,
    hostname: 'srv-app-01',
    ipAddress: '10.0.0.15',
    operatingSystem: 'rhel 8',
    hostingModel: 'ON_PREMISE',
    services: [
      { id: 8, name: 'https app', protocol: 'https', port: 443 },
      { id: 9, name: 'custom svc', protocol: 'custom', port: 9000 },
    ],
  };

  it('inicia el alta sin servicios y con valores predeterminados', () => {
    const draft = emptyInfrastructureFormDraft();
    expect(draft.isActive).toBe('Y');
    expect(draft.drpChecked).toBe(false);
    expect(draft.services).toEqual([]);
    expect(validateInfrastructureForm({ ...draft, name: 'HOST' }).valid).toBe(true);
  });

  it('carga edición sin mutar la respuesta original y conserva protocolos personalizados', () => {
    let seq = 0;
    const draft = draftFromCatalogResponse(sample, () => `svc-${++seq}`);
    expect(draft.services[1].protocol).toBe('CUSTOM');
    expect(draft.services[1].persistedId).toBe(9);
    expect(sample.services[1].protocol).toBe('custom');
    expect(protocolSelectOptions('CUSTOM').some((option) => option.value === 'CUSTOM')).toBe(true);
  });

  it('carga un componente sin detalle con campos nulos y sin servicios', () => {
    const draft = draftFromCatalogResponse(
      {
        ...sample,
        hostname: null,
        ipAddress: null,
        operatingSystem: null,
        hostingModel: null,
        services: [],
        drp: null,
      },
      () => 'svc-1',
    );
    expect(draft.hostname).toBe('');
    expect(draft.ipAddress).toBe('');
    expect(draft.operatingSystem).toBe('');
    expect(draft.hostingModel).toBe('');
    expect(draft.services).toEqual([]);
    expect(draft.originalDrp).toBeNull();
    expect(draft.drpChecked).toBe(false);
  });

  it('rechaza puertos vacíos, decimales o fuera de rango y acepta 1 y 65535', () => {
    expect(parseServicePort('')).toBeNull();
    expect(parseServicePort('443.5')).toBeNull();
    expect(parseServicePort('0')).toBeNull();
    expect(parseServicePort('65536')).toBeNull();
    expect(parseServicePort('1')).toBe(1);
    expect(parseServicePort('65535')).toBe(65535);
  });

  it('rechaza duplicados de protocolo y puerto después de homologar', () => {
    const draft = emptyInfrastructureFormDraft();
    draft.name = 'HOST';
    draft.services = [
      { localId: 'a', persistedId: null, name: 'Uno', protocol: 'tcp', port: '8080' },
      { localId: 'b', persistedId: null, name: 'Dos', protocol: 'TCP', port: '8080' },
    ];
    expect(validateInfrastructureForm(draft).valid).toBe(false);

    draft.services[1].protocol = 'UDP';
    expect(validateInfrastructureForm(draft).valid).toBe(true);

    draft.services[1].protocol = 'TCP';
    draft.services[1].port = '8081';
    expect(validateInfrastructureForm(draft).valid).toBe(true);
  });

  it('impide guardar filas incompletas', () => {
    const draft = emptyInfrastructureFormDraft();
    draft.name = 'HOST';
    draft.services = [{ localId: 'a', persistedId: null, name: '  ', protocol: '', port: '' }];
    const result = validateInfrastructureForm(draft);
    expect(result.valid).toBe(false);
    expect(result.serviceErrors['a']?.name).toBeTruthy();
    expect(result.serviceErrors['a']?.protocol).toBeTruthy();
    expect(result.serviceErrors['a']?.port).toBeTruthy();
  });

  it('construye el alta sin IDs y con services vacío', () => {
    const draft = emptyInfrastructureFormDraft();
    draft.name = ' host app ';
    draft.hostname = 'srv-app-01';
    draft.description = 'Servidor mixto';
    const payload = buildInfrastructureCreatePayload(draft);
    expect(payload).toEqual(
      expect.objectContaining({
        name: 'HOST APP',
        hostname: 'srv-app-01',
        description: 'Servidor mixto',
        drp: 0,
        services: [],
      }),
    );
    expect(payload?.services.every((service) => service.id == null)).toBe(true);
    expect(payload).not.toHaveProperty('localId');
    expect(payload).not.toHaveProperty('componentId');
  });

  it('en edición conserva IDs, omite DRP intacto y envía services siempre', () => {
    let seq = 0;
    const draft = draftFromCatalogResponse(sample, () => `svc-${++seq}`);
    draft.services = draft.services.filter((service) => service.persistedId !== 9);
    draft.services.push({
      localId: 'new',
      persistedId: null,
      name: 'ssh',
      protocol: 'ssh',
      port: '22',
    });
    const payload = buildInfrastructureUpdatePayload(draft);
    expect(payload?.services).toEqual([
      { id: 8, name: 'HTTPS APP', protocol: 'HTTPS', port: 443 },
      { name: 'SSH', protocol: 'SSH', port: 22 },
    ]);
    expect(payload).not.toHaveProperty('drp');
    expect(payload?.hostname).toBe('srv-app-01');
    expect(payload?.ipAddress).toBe('10.0.0.15');
    expect(payload?.description).toBe('Servidor mixto');
  });

  it('en edición permite vaciar servicios y modificar DRP explícitamente', () => {
    let seq = 0;
    const draft = draftFromCatalogResponse(sample, () => `svc-${++seq}`);
    draft.services = [];
    draft.drpChecked = true;
    draft.drpTouched = true;
    const payload = buildInfrastructureUpdatePayload(draft);
    expect(payload?.services).toEqual([]);
    expect(payload?.drp).toBe(1);
  });
});
