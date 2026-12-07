import type {
  DiagramComponentType,
  DiagramFlowTipe,
} from '../../shared/diagram/models/diagram.models';
import type {
  ArchitectureLoadedEdge,
  ArchitectureLoadedNode,
} from './models/architecture-diagram.models';

const TYPE_LABELS: Record<string, string> = {
  SYSTEM: 'Sistema',
  API: 'API',
  DATABASE: 'Base de datos',
  INFRASTRUCTURE: 'Infraestructura',
  EXTERNAL_SERVICE: 'Servicio externo',
  MESSAGING: 'Mensajería',
};

export function mapArchitectureComponentType(
  componentType: string | null | undefined,
): DiagramComponentType {
  switch (componentType) {
    case 'SYSTEM':
      return 'SYSTEM';
    case 'API':
      return 'API';
    case 'DATABASE':
      return 'DATABASE';
    case 'INFRASTRUCTURE':
    case 'INFRAESTRUCTURE':
      return 'INFRASTRUCTURE';
    default:
      return 'GENERIC';
  }
}

export function resolveArchitectureTypeLabel(component: {
  componentType: string;
  componentTypeLabel?: string | null;
}): string {
  const apiLabel = component.componentTypeLabel?.trim();
  if (apiLabel) return apiLabel;
  return TYPE_LABELS[component.componentType] ?? readableToken(component.componentType);
}

export function architectureNodeDisplayLabel(node: ArchitectureLoadedNode): string {
  const acronym = node.acronym?.trim() ?? '';
  return acronym || node.name;
}

export function buildArchitectureTooltipLines(node: ArchitectureLoadedNode): string[] {
  const lines = [
    `Nombre: ${node.name || '—'}`,
    `Tipo: ${resolveArchitectureTypeLabel(node)}`,
    `Estatus: ${node.isActive === 'N' ? 'Inactivo' : 'Activo'}`,
  ];
  if (node.resourceType === 'I') {
    lines.push('Recurso: Recurso interno');
  } else if (node.resourceType === 'E') {
    lines.push('Recurso: Proveedor');
  }
  return lines;
}

export function architectureEdgeLabel(edge: ArchitectureLoadedEdge): string {
  return (
    edge.dependencyType?.typeCode?.trim() ||
    edge.dependencyType?.typeName?.trim() ||
    'Dependencia'
  );
}

export function toDiagramFlowTipe(flowType: 'I' | 'O' | 'B' | null): DiagramFlowTipe {
  return flowType;
}

export function architectureComponentIcon(componentType: string): string {
  switch (componentType) {
    case 'SYSTEM':
      return 'systems';
    case 'API':
      return 'apis';
    case 'DATABASE':
      return 'databases';
    case 'INFRASTRUCTURE':
    case 'INFRAESTRUCTURE':
      return 'infrastructure';
    case 'MESSAGING':
      return 'flows';
    default:
      return 'components';
  }
}

function readableToken(value: string): string {
  return value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
