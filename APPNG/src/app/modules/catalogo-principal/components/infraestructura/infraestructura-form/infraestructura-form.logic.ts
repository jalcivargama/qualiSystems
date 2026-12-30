import {
  drpFromCheckbox,
  isDrpChecked,
  normalizeDrp,
} from '../../componentes/models/component.model';
import { toCatalogUpperCase, toCatalogUpperCaseOrNull } from '../../../../../shared/functions/input.functions';
import {
  INFRASTRUCTURE_PROTOCOL_OPTIONS,
  InfrastructureCatalogResponse,
  InfrastructureCreateRequest,
  InfrastructureServiceWriteRequest,
  InfrastructureUpdateRequest,
} from '../models/infrastructure-catalog.model';
import { HostingModel } from '../models/infrastructure-detail.model';
import {
  InfrastructureFormDraft,
  InfrastructureFormMode,
  InfrastructureFormValidation,
  InfrastructureServiceDraft,
  InfrastructureServiceFieldErrors,
} from './infraestructura-form.models';

const NAME_MAX = 200;
const ACRONYM_MAX = 50;
const RESOURCE_TYPE_MAX = 10;
const HOSTNAME_MAX = 255;
const IP_MAX = 45;
const OS_MAX = 200;
const SERVICE_NAME_MAX = 200;
const PROTOCOL_MAX = 20;
const PORT_MIN = 1;
const PORT_MAX = 65535;

export function emptyInfrastructureFormDraft(): InfrastructureFormDraft {
  return {
    name: '',
    acronym: '',
    resourceType: '',
    description: '',
    isActive: 'Y',
    drpChecked: false,
    originalDrp: null,
    drpTouched: false,
    hostname: '',
    ipAddress: '',
    operatingSystem: '',
    hostingModel: '',
    services: [],
  };
}

export function draftFromCatalogResponse(
  response: InfrastructureCatalogResponse,
  nextLocalId: () => string,
): InfrastructureFormDraft {
  const snapshot = structuredClone(response);
  return {
    name: toCatalogUpperCase(snapshot.name ?? ''),
    acronym: toCatalogUpperCase(snapshot.acronym ?? ''),
    resourceType: snapshot.resourceType ?? '',
    description: snapshot.description ?? '',
    isActive: snapshot.isActive === 'N' ? 'N' : 'Y',
    drpChecked: isDrpChecked(snapshot.drp),
    originalDrp: normalizeDrp(snapshot.drp),
    drpTouched: false,
    hostname: snapshot.hostname ?? '',
    ipAddress: snapshot.ipAddress ?? '',
    operatingSystem: toCatalogUpperCase(snapshot.operatingSystem ?? ''),
    hostingModel: snapshot.hostingModel ?? '',
    services: (snapshot.services ?? []).map((service) => ({
      localId: nextLocalId(),
      persistedId: Number.isFinite(service.id) ? service.id : null,
      name: toCatalogUpperCase(service.name ?? ''),
      protocol: toCatalogUpperCase(service.protocol ?? ''),
      port: service.port == null ? '' : String(service.port),
    })),
  };
}

export function cloneInfrastructureFormDraft(draft: InfrastructureFormDraft): InfrastructureFormDraft {
  return structuredClone(draft);
}

export function protocolSelectOptions(currentProtocol: string): { value: string; label: string }[] {
  const options = INFRASTRUCTURE_PROTOCOL_OPTIONS.map((protocol) => ({
    value: protocol,
    label: protocol,
  }));
  const current = toCatalogUpperCase(currentProtocol).trim();
  if (current && !INFRASTRUCTURE_PROTOCOL_OPTIONS.includes(current)) {
    options.push({ value: current, label: current });
  }
  return options;
}

export function parseServicePort(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < PORT_MIN || value > PORT_MAX) return null;
  return value;
}

export function validateInfrastructureForm(draft: InfrastructureFormDraft): InfrastructureFormValidation {
  const fieldErrors: Record<string, string> = {};
  const serviceErrors: Record<string, InfrastructureServiceFieldErrors> = {};

  const name = toCatalogUpperCase(draft.name).trim();
  if (!name) fieldErrors['name'] = 'El nombre es obligatorio.';
  else if (name.length > NAME_MAX) fieldErrors['name'] = 'El nombre no puede superar 200 caracteres.';

  const acronym = toCatalogUpperCase(draft.acronym).trim();
  if (acronym.length > ACRONYM_MAX) {
    fieldErrors['acronym'] = 'El acrónimo no puede superar 50 caracteres.';
  }

  if (!draft.isActive) fieldErrors['isActive'] = 'Selecciona si el componente está activo.';

  const resourceType = draft.resourceType.trim();
  if (resourceType.length > RESOURCE_TYPE_MAX) {
    fieldErrors['resourceType'] = 'El tipo de recurso no puede superar 10 caracteres.';
  }

  const hostname = draft.hostname.trim();
  if (hostname.length > HOSTNAME_MAX) {
    fieldErrors['hostname'] = 'El hostname no puede superar 255 caracteres.';
  }

  const ipAddress = draft.ipAddress.trim();
  if (ipAddress.length > IP_MAX) {
    fieldErrors['ipAddress'] = 'La dirección IP no puede superar 45 caracteres.';
  }

  const operatingSystem = toCatalogUpperCase(draft.operatingSystem).trim();
  if (operatingSystem.length > OS_MAX) {
    fieldErrors['operatingSystem'] = 'El sistema operativo no puede superar 200 caracteres.';
  }

  const seen = new Map<string, string>();
  for (const service of draft.services) {
    const errors: InfrastructureServiceFieldErrors = {};
    const serviceName = toCatalogUpperCase(service.name).trim();
    if (!serviceName) errors.name = 'El nombre del servicio es obligatorio.';
    else if (serviceName.length > SERVICE_NAME_MAX) {
      errors.name = 'El nombre del servicio no puede superar 200 caracteres.';
    }

    const protocol = toCatalogUpperCase(service.protocol).trim();
    if (!protocol) errors.protocol = 'El protocolo es obligatorio.';
    else if (protocol.length > PROTOCOL_MAX) {
      errors.protocol = 'El protocolo no puede superar 20 caracteres.';
    }

    if (!service.port.trim()) {
      errors.port = 'El puerto es obligatorio.';
    } else if (parseServicePort(service.port) == null) {
      errors.port = 'El puerto debe ser un entero entre 1 y 65535.';
    }

    const port = parseServicePort(service.port);
    if (protocol && port != null) {
      const key = `${protocol}:${port}`;
      const previous = seen.get(key);
      if (previous) {
        errors.port = 'Ya existe un servicio con el mismo protocolo y puerto.';
        const previousErrors = serviceErrors[previous] ?? {};
        previousErrors.port = 'Ya existe un servicio con el mismo protocolo y puerto.';
        serviceErrors[previous] = previousErrors;
      } else {
        seen.set(key, service.localId);
      }
    }

    if (errors.name || errors.protocol || errors.port) {
      serviceErrors[service.localId] = { ...serviceErrors[service.localId], ...errors };
    }
  }

  const firstFieldError = Object.values(fieldErrors)[0];
  const firstServiceError = Object.values(serviceErrors)
    .flatMap((errors) => [errors.name, errors.protocol, errors.port])
    .find((message) => !!message);
  const formError = firstFieldError ?? firstServiceError ?? '';

  return {
    valid: !formError,
    formError,
    fieldErrors,
    serviceErrors,
  };
}

export function buildInfrastructureCreatePayload(
  draft: InfrastructureFormDraft,
): InfrastructureCreateRequest | null {
  if (!validateInfrastructureForm(draft).valid) return null;
  return {
    ...commonWriteFields(draft),
    drp: drpFromCheckbox(draft.drpChecked),
    services: draft.services.map((service) => toWriteService(service, false)),
  };
}

export function buildInfrastructureUpdatePayload(
  draft: InfrastructureFormDraft,
): InfrastructureUpdateRequest | null {
  if (!validateInfrastructureForm(draft).valid) return null;
  const payload: InfrastructureUpdateRequest = {
    ...commonWriteFields(draft),
    services: draft.services.map((service) => toWriteService(service, true)),
  };
  if (draft.drpTouched) {
    payload.drp = drpFromCheckbox(draft.drpChecked);
  }
  return payload;
}

export function buildInfrastructurePayload(
  mode: InfrastructureFormMode,
  draft: InfrastructureFormDraft,
): InfrastructureCreateRequest | InfrastructureUpdateRequest | null {
  return mode === 'edit'
    ? buildInfrastructureUpdatePayload(draft)
    : buildInfrastructureCreatePayload(draft);
}

function commonWriteFields(draft: InfrastructureFormDraft): Omit<InfrastructureCreateRequest, 'drp' | 'services'> {
  return {
    name: toCatalogUpperCase(draft.name).trim(),
    acronym: toCatalogUpperCaseOrNull(draft.acronym),
    description: emptyToNull(draft.description),
    resourceType: emptyToNull(draft.resourceType),
    isActive: draft.isActive === 'N' ? 'N' : 'Y',
    hostname: emptyToNull(draft.hostname),
    ipAddress: emptyToNull(draft.ipAddress),
    operatingSystem: toCatalogUpperCaseOrNull(draft.operatingSystem),
    hostingModel: hostingModelOrNull(draft.hostingModel),
  };
}

function toWriteService(
  service: InfrastructureServiceDraft,
  includePersistedId: boolean,
): InfrastructureServiceWriteRequest {
  const payload: InfrastructureServiceWriteRequest = {
    name: toCatalogUpperCase(service.name).trim(),
    protocol: toCatalogUpperCase(service.protocol).trim(),
    port: parseServicePort(service.port) as number,
  };
  if (includePersistedId && service.persistedId != null && service.persistedId > 0) {
    payload.id = service.persistedId;
  }
  return payload;
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function hostingModelOrNull(value: HostingModel | ''): HostingModel | null {
  return value === 'CLOUD' || value === 'ON_PREMISE' ? value : null;
}
