import type {
  DiagramComponentType,
  DiagramEdgeInput,
  DiagramFlowTipe,
  DiagramGraphInput,
  DiagramNodeInput,
} from '../../shared/diagram/models/diagram.models';
import type {
  ArchitectureGraphComponentDto,
  ArchitectureGraphDependencyDto,
  ArchitectureGraphResponse,
} from '../explorador-dependencias/models/architecture-graph-response.model';

const TYPE_LABELS: Record<string, string> = {
  SYSTEM: 'Sistema',
  API: 'API',
  DATABASE: 'Base de datos',
  INFRASTRUCTURE: 'Infraestructura',
  EXTERNAL_SERVICE: 'Servicio externo',
  MESSAGING: 'Mensajería',
};

/**
 * Adapta la respuesta consolidada `/graph` al modelo interno del motor.
 * Reglas: un nodo por componentId; aristas por dependencyId; flowTipe sin invertir source/target.
 */
export function mapArchitectureGraphResponse(
  response: ArchitectureGraphResponse,
): DiagramGraphInput {
  const rootComponentId = String(response.rootComponentId);
  const nodesById = new Map<string, DiagramNodeInput>();
  const edges: DiagramEdgeInput[] = [];
  const seenEdgeIds = new Set<string>();

  for (const component of response.components ?? []) {
    const id = String(component.componentId);
    nodesById.set(id, toArchitectureNodeInput(component));
  }

  for (const dependency of response.dependencies ?? []) {
    ensureDependencyEndpoints(nodesById, dependency);
    const edgeId = `dep-${dependency.dependencyId}`;
    if (seenEdgeIds.has(edgeId)) {
      continue;
    }
    seenEdgeIds.add(edgeId);
    edges.push({
      id: edgeId,
      sourceId: String(dependency.originComponentId),
      targetId: String(dependency.targetComponentId),
      label:
        dependency.dependencyType?.typeCode?.trim() ||
        dependency.dependencyType?.typeName?.trim() ||
        'Dependencia',
      flowTipe: normalizeFlowTipe(dependency.flowTipe),
    });
  }

  for (const node of nodesById.values()) {
    node.isRoot = node.componentId === rootComponentId;
  }

  staggerEdgeLabels(edges);

  const nodes = [...nodesById.values()];
  nodes.sort((a, b) => {
    if (a.componentId === rootComponentId) return -1;
    if (b.componentId === rootComponentId) return 1;
    return a.componentId.localeCompare(b.componentId, undefined, { numeric: true });
  });

  return { nodes, edges };
}

export function toArchitectureNodeInput(
  component: ArchitectureGraphComponentDto,
): DiagramNodeInput {
  const acronym = component.acronym?.trim() ?? '';
  const name = component.name?.trim() || 'Sin nombre';
  return {
    componentId: String(component.componentId),
    label: acronym || name,
    typeLabel: resolveTypeLabel(component),
    componentType: mapArchitectureComponentType(component.componentType),
    external: component.resourceType === 'E',
    tooltipLines: buildTooltipLines(component),
  };
}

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

export function resolveTypeLabel(component: {
  componentType: string;
  componentTypeLabel?: string | null;
}): string {
  const apiLabel = component.componentTypeLabel?.trim();
  if (apiLabel) {
    return apiLabel;
  }
  return TYPE_LABELS[component.componentType] ?? readableToken(component.componentType);
}

function ensureDependencyEndpoints(
  nodesById: Map<string, DiagramNodeInput>,
  dependency: ArchitectureGraphDependencyDto,
): void {
  const originId = String(dependency.originComponentId);
  const targetId = String(dependency.targetComponentId);
  if (!nodesById.has(originId)) {
    nodesById.set(
      originId,
      toArchitectureNodeInput({
        componentId: dependency.originComponentId,
        componentType: 'GENERIC',
        name: originId,
        acronym: null,
        isActive: 'Y',
      }),
    );
  }
  if (!nodesById.has(targetId)) {
    nodesById.set(
      targetId,
      toArchitectureNodeInput({
        componentId: dependency.targetComponentId,
        componentType: 'GENERIC',
        name: targetId,
        acronym: null,
        isActive: 'Y',
      }),
    );
  }
}

function buildTooltipLines(component: ArchitectureGraphComponentDto): string[] {
  const lines = [
    `Nombre: ${component.name?.trim() || '—'}`,
    `Tipo: ${resolveTypeLabel(component)}`,
    `Estatus: ${component.isActive === 'N' ? 'Inactivo' : 'Activo'}`,
  ];
  if (component.resourceType === 'I') {
    lines.push('Recurso: Recurso interno');
  } else if (component.resourceType === 'E') {
    lines.push('Recurso: Proveedor');
  }
  return lines;
}

function normalizeFlowTipe(flowTipe: ArchitectureGraphDependencyDto['flowTipe']): DiagramFlowTipe {
  if (flowTipe === 'O' || flowTipe === 'I' || flowTipe === 'B') {
    return flowTipe;
  }
  return null;
}

function staggerEdgeLabels(edges: DiagramEdgeInput[]): void {
  const groups = new Map<string, DiagramEdgeInput[]>();
  for (const edge of edges) {
    const key = `${edge.sourceId}->${edge.targetId}`;
    const group = groups.get(key);
    if (group) {
      group.push(edge);
    } else {
      groups.set(key, [edge]);
    }
  }

  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }
    group.forEach((edge, index) => {
      edge.labelPosition = 0.28 + (index / (group.length - 1)) * 0.44;
    });
  }
}

function readableToken(value: string): string {
  return value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
