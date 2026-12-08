import type { ComponentType } from '../../../modules/catalogo-principal/components/componentes/models/component.model';
import type { DiagramComponentType } from '../../../shared/diagram/models/diagram.models';

/** Mapea tipos de catálogo a simbología geométrica compartida. */
export function toDiagramComponentType(type: ComponentType | string): DiagramComponentType {
  switch (type) {
    case 'SYSTEM':
    case 'API':
    case 'DATABASE':
    case 'INFRASTRUCTURE':
      return type;
    default:
      return 'GENERIC';
  }
}

export const EDITOR_COMPONENT_TYPE_OPTIONS: { value: ComponentType | ''; label: string }[] = [
  { value: '', label: 'Todos los tipos' },
  { value: 'SYSTEM', label: 'SISTEMA' },
  { value: 'API', label: 'API' },
  { value: 'DATABASE', label: 'BASE DE DATOS' },
  { value: 'INFRASTRUCTURE', label: 'INFRAESTRUCTURA' },
  { value: 'EXTERNAL_SERVICE', label: 'SERVICIO EXTERNO' },
  { value: 'MESSAGING', label: 'MENSAJERÍA' },
];

export const EDITOR_COMPONENT_TYPE_LABELS: Record<ComponentType, string> = {
  SYSTEM: 'SISTEMA',
  API: 'API',
  DATABASE: 'BASE DE DATOS',
  INFRASTRUCTURE: 'INFRAESTRUCTURA',
  EXTERNAL_SERVICE: 'SERVICIO EXTERNO',
  MESSAGING: 'MENSAJERÍA',
};

export const EDITOR_COMPONENT_TYPE_ICONS: Record<ComponentType, string> = {
  SYSTEM: 'systems',
  API: 'apis',
  DATABASE: 'databases',
  INFRASTRUCTURE: 'infrastructure',
  EXTERNAL_SERVICE: 'components',
  MESSAGING: 'flows',
};

export function editorTypeLabel(type: ComponentType): string {
  return EDITOR_COMPONENT_TYPE_LABELS[type];
}

export function editorTypeIcon(type: ComponentType): string {
  return EDITOR_COMPONENT_TYPE_ICONS[type];
}

/** Acrónimo útil cuando existe y no repite el nombre. */
export function editorDisplayAcronym(name: string, acronym: string | null | undefined): string | null {
  const value = acronym?.trim() || null;
  if (!value) return null;
  if (value.localeCompare(name.trim(), 'es', { sensitivity: 'accent' }) === 0) return null;
  return value;
}
