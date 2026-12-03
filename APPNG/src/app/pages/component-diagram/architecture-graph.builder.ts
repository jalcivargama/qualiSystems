import type {
  DiagramComponentType,
  DiagramEdgeInput,
  DiagramFlowTipe,
  DiagramGraphInput,
  DiagramNodeInput,
} from '../../shared/diagram/models/diagram.models';
import type {
  DependencyExplorerComponent,
  DependencyExplorerResponse,
} from '../explorador-dependencias/models/dependency-explorer-option.model';

const TYPE_LABELS: Record<string, string> = {
  SYSTEM: 'Sistema',
  API: 'API',
  DATABASE: 'Base de datos',
  INFRASTRUCTURE: 'Infraestructura',
  EXTERNAL_SERVICE: 'Servicio externo',
  MESSAGING: 'Mensajería',
};

/**
 * Construye el grafo de Arquitectura a partir de respuestas ya cargadas.
 * Reglas: un nodo por componentId; todas las aristas válidas (convergentes/cíclicas);
 * identidad de dependencia por dependencyId; flowTipe sin invertir source/target.
 */
export function buildArchitectureGraph(
  rootComponentId: string,
  responses: ReadonlyMap<string, DependencyExplorerResponse>,
): DiagramGraphInput {
  const nodesById = new Map<string, DiagramNodeInput>();
  const edges: DiagramEdgeInput[] = [];
  const seenEdgeIds = new Set<string>();

  const upsertNode = (component: DependencyExplorerComponent): void => {
    const id = String(component.componentId);
    nodesById.set(id, toArchitectureNodeInput(component));
  };

  for (const response of responses.values()) {
    upsertNode(response.component);
    const originId = String(response.component.componentId);

    for (const dependency of response.outgoingDependencies) {
      upsertNode(dependency.targetComponent);
      const edgeId = `dep-${dependency.dependencyId}`;
      if (seenEdgeIds.has(edgeId)) {
        continue;
      }
      seenEdgeIds.add(edgeId);
      edges.push({
        id: edgeId,
        sourceId: originId,
        targetId: String(dependency.targetComponent.componentId),
        label:
          dependency.dependencyType.typeCode?.trim() ||
          dependency.dependencyType.typeName?.trim() ||
          'Dependencia',
        flowTipe: normalizeFlowTipe(dependency.flowTipe),
      });
    }
  }

  if (!nodesById.has(rootComponentId) && responses.has(rootComponentId)) {
    upsertNode(responses.get(rootComponentId)!.component);
  }

  for (const node of nodesById.values()) {
    node.isRoot = node.componentId === rootComponentId;
  }

  staggerEdgeLabels(edges);

  const nodes = [...nodesById.values()];
  // Raíz primero para favorecer anclaje ELK / MODEL_ORDER.
  nodes.sort((a, b) => {
    if (a.componentId === rootComponentId) return -1;
    if (b.componentId === rootComponentId) return 1;
    return a.componentId.localeCompare(b.componentId, undefined, { numeric: true });
  });

  return { nodes, edges };
}

export function toArchitectureNodeInput(
  component: DependencyExplorerComponent,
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

function buildTooltipLines(component: DependencyExplorerComponent): string[] {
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

function normalizeFlowTipe(
  flowTipe: DependencyExplorerResponse['outgoingDependencies'][number]['flowTipe'],
): DiagramFlowTipe {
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
      // Separación más amplia para etiquetas de aristas paralelas.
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
