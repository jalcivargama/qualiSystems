import type { Edge, Node } from 'ng-diagram';
import { buildDiagramModel } from '../../shared/diagram/mapping/diagram-mapper';
import type {
  DiagramEdgeData,
  DiagramEdgeInput,
  DiagramNodeData,
  DiagramNodeInput,
} from '../../shared/diagram/models/diagram.models';

export type PocScenario = 'normal' | 'complex';

export interface PocScenarioOption {
  label: string;
  value: PocScenario;
}

export const POC_SCENARIO_OPTIONS: PocScenarioOption[] = [
  { label: 'Grafo normal', value: 'normal' },
  { label: 'Grafo complejo', value: 'complex' },
];

/** Id visual y de negocio de la raíz del grafo de prueba. */
export const POC_ROOT_ID = 'qcolision';

const POC_NODES: DiagramNodeInput[] = [
  {
    componentId: POC_ROOT_ID,
    label: 'Qcolisión',
    typeLabel: 'Sistema',
    componentType: 'SYSTEM',
  },
  {
    componentId: 'qcolapi',
    label: 'QcolAPI',
    typeLabel: 'API',
    componentType: 'API',
  },
  {
    componentId: 'qcoldb',
    label: 'QcolDB',
    typeLabel: 'Base de datos',
    componentType: 'DATABASE',
  },
  {
    componentId: 'qualibus',
    label: 'QUALIBUS',
    typeLabel: 'API',
    componentType: 'API',
  },
  {
    componentId: 'teknik',
    label: 'TEKNIK',
    typeLabel: 'API',
    componentType: 'API',
    external: true,
  },
  {
    componentId: 'pmqdb',
    label: 'PMQDB',
    typeLabel: 'Base de datos',
    componentType: 'DATABASE',
  },
  {
    componentId: 'sacdb',
    label: 'SACDB.QUALITAS',
    typeLabel: 'Base de datos',
    componentType: 'DATABASE',
  },
];

/** Relaciones originales sin ciclos adicionales ni bidireccionalidad forzada. */
const NORMAL_EDGES: DiagramEdgeInput[] = [
  { id: 'e1', sourceId: POC_ROOT_ID, targetId: 'qcolapi', label: 'REST', flowTipe: 'O', labelPosition: 0.42 },
  { id: 'e2', sourceId: 'qcolapi', targetId: 'qcoldb', label: 'JNDI', flowTipe: 'O', labelPosition: 0.38 },
  { id: 'e3', sourceId: 'qcolapi', targetId: 'qualibus', label: 'REST', flowTipe: 'O', labelPosition: 0.56 },
  { id: 'e4', sourceId: 'qcolapi', targetId: 'teknik', label: 'REST', flowTipe: 'O', labelPosition: 0.64 },
  { id: 'e5', sourceId: 'qcoldb', targetId: 'pmqdb', label: 'DBLINK', flowTipe: 'O', labelPosition: 0.4 },
  { id: 'e6', sourceId: 'qcoldb', targetId: 'sacdb', label: 'DBLINK', flowTipe: 'O', labelPosition: 0.32 },
  { id: 'e7', sourceId: 'qualibus', targetId: 'sacdb', label: 'JNDI', flowTipe: 'O', labelPosition: 0.68 },
];

/**
 * Grafo complejo: mismas relaciones base + convergencia, ciclo y bidireccionalidad.
 */
const COMPLEX_EDGES: DiagramEdgeInput[] = [
  ...NORMAL_EDGES.map((edge) =>
    edge.id === 'e4' ? { ...edge, flowTipe: 'B' as const, labelPosition: 0.52 } : edge
  ),
  { id: 'e8', sourceId: 'teknik', targetId: POC_ROOT_ID, label: 'REST', flowTipe: 'O', labelPosition: 0.72 },
  { id: 'e9', sourceId: 'pmqdb', targetId: 'qcoldb', label: 'SYNC', flowTipe: 'I', labelPosition: 0.28 },
];

/**
 * Grafo estático exclusivo del PoC, construido con el mapper compartido.
 * En este escenario id visual === componentId (nodos únicos).
 */
export function createPocDiagramModel(
  scenario: PocScenario = 'normal'
): { nodes: Node<DiagramNodeData>[]; edges: Edge<DiagramEdgeData>[] } {
  return buildDiagramModel({
    nodes: POC_NODES,
    edges: scenario === 'complex' ? COMPLEX_EDGES : NORMAL_EDGES,
  });
}
