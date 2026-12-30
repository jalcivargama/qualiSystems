import { ActiveFlag, DrpFlag } from '../models/infrastructure-catalog.model';
import { HostingModel } from '../models/infrastructure-detail.model';

export type InfrastructureFormMode = 'create' | 'edit';

/** Fila editable. `localId` es solo de UI; `persistedId` es el ID del API. */
export type InfrastructureServiceDraft = {
  localId: string;
  persistedId: number | null;
  name: string;
  protocol: string;
  port: string;
};

export type InfrastructureFormDraft = {
  name: string;
  acronym: string;
  resourceType: string;
  description: string;
  isActive: ActiveFlag;
  drpChecked: boolean;
  originalDrp: DrpFlag;
  drpTouched: boolean;
  hostname: string;
  ipAddress: string;
  operatingSystem: string;
  hostingModel: HostingModel | '';
  services: InfrastructureServiceDraft[];
};

export type InfrastructureServiceFieldErrors = {
  name?: string;
  protocol?: string;
  port?: string;
};

export type InfrastructureFormValidation = {
  valid: boolean;
  formError: string;
  fieldErrors: Record<string, string>;
  serviceErrors: Record<string, InfrastructureServiceFieldErrors>;
};
