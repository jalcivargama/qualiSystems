import { ActiveFlag, DrpFlag } from '../../componentes/models/component.model';
import { HostingModel } from './infrastructure-detail.model';

export type { ActiveFlag, DrpFlag, HostingModel };

/** Servicio persistido que regresa el GET individual. */
export interface InfrastructureServiceResponse {
  id: number;
  name: string;
  protocol: string;
  port: number;
}

/**
 * Servicio enviado en alta o edición.
 * El alta no incluye `id`. En edición, `id` solo se envía para conservar
 * un servicio persistido; un identificador local del FRONT nunca viaja aquí.
 */
export interface InfrastructureServiceWriteRequest {
  id?: number;
  name: string;
  protocol: string;
  port: number;
}

/** Cuerpo de POST /catalogos/infraestructuras. */
export interface InfrastructureCreateRequest {
  name: string;
  acronym?: string | null;
  description?: string | null;
  resourceType?: string | null;
  isActive: ActiveFlag;
  drp?: DrpFlag;
  hostname?: string | null;
  ipAddress?: string | null;
  operatingSystem?: string | null;
  hostingModel?: HostingModel | null;
  services: InfrastructureServiceWriteRequest[];
}

/**
 * Cuerpo de PUT /catalogos/infraestructuras/{componentId}.
 * `services` es obligatorio. Si DRP no se modificó, se omite para conservar
 * el valor persistido, incluido un `null` histórico.
 */
export interface InfrastructureUpdateRequest {
  name: string;
  acronym?: string | null;
  description?: string | null;
  resourceType?: string | null;
  isActive: ActiveFlag;
  drp?: DrpFlag;
  hostname?: string | null;
  ipAddress?: string | null;
  operatingSystem?: string | null;
  hostingModel?: HostingModel | null;
  services: InfrastructureServiceWriteRequest[];
}

/** Respuesta 201 del alta unificada. */
export interface CreatedInfrastructureResponse {
  componentId: number;
}

/** Respuesta del GET individual. */
export interface InfrastructureCatalogResponse {
  componentId: number;
  componentType: 'INFRASTRUCTURE';
  name: string;
  acronym: string | null;
  description: string | null;
  resourceType: string | null;
  isActive: ActiveFlag;
  drp: DrpFlag;
  hostname: string | null;
  ipAddress: string | null;
  operatingSystem: string | null;
  hostingModel: HostingModel | null;
  services: InfrastructureServiceResponse[];
}

/** Fila del GET de listado. */
export interface InfrastructureCatalogListResponse {
  componentId: number;
  name: string;
  hostname: string | null;
  ipAddress: string | null;
  operatingSystem: string | null;
  hostingModel: HostingModel | null;
  serviceCount: number;
}

export const INFRASTRUCTURE_PROTOCOL_OPTIONS: readonly string[] = [
  'TCP',
  'UDP',
  'HTTP',
  'HTTPS',
  'FTP',
  'SFTP',
  'SSH',
  'SMTP',
  'SMTPS',
  'DNS',
  'LDAP',
  'LDAPS',
  'SNMP',
  'IMAP',
  'POP3',
  'RDP',
  'SIP',
];

export const INFRASTRUCTURE_HOSTING_MODEL_OPTIONS: { value: HostingModel; label: string }[] = [
  { value: 'CLOUD', label: 'NUBE' },
  { value: 'ON_PREMISE', label: 'ON PREMISE' },
];
