import type { FlowTipe } from '../../../modules/dependencias/components/dependencias/models/dependency.model';
import type { DiagramFlowTipe } from '../../../shared/diagram/models/diagram.models';

export const EDITOR_EDGE_TYPE = 'qsEditorDependency';

export type EditorEdgeStatus = 'persisted' | 'draft' | 'saving';

export interface EditorEdgeData {
  label: string;
  flowTipe: DiagramFlowTipe;
  labelPosition: number;
  dependencyId: number | null;
  dependencyTypeId: number | null;
  dependencyScope: 'INTERNAL' | 'EXTERNAL' | null;
  criticality: string | null;
  description: string | null;
  status: EditorEdgeStatus;
}

export function editorEdgeId(dependencyId: number): string {
  return `dep-${dependencyId}`;
}

export function editorDraftEdgeId(): string {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Conserva O/I/B; cualquier otro valor histórico se trata como no definido (sin flechas). */
export function toEditorFlowTipe(value: unknown): DiagramFlowTipe {
  if (value === 'O' || value === 'I' || value === 'B') return value;
  return null;
}

export function toFlowTipeOrDefault(value: unknown, fallback: FlowTipe = 'O'): FlowTipe {
  return value === 'O' || value === 'I' || value === 'B' ? value : fallback;
}

const EDITOR_PORTS = ['port-right', 'port-bottom', 'port-left', 'port-top'] as const;

/** Evita superposición total de aristas paralelas rotando puertos y etiqueta. */
export function parallelEdgeStyle(parallelIndex: number): {
  sourcePort: string;
  targetPort: string;
  labelPosition: number;
} {
  const port = EDITOR_PORTS[parallelIndex % EDITOR_PORTS.length];
  const opposite =
    EDITOR_PORTS[(parallelIndex + 2) % EDITOR_PORTS.length] ?? 'port-left';
  return {
    sourcePort: port,
    targetPort: opposite,
    labelPosition: 0.35 + (parallelIndex % 4) * 0.1,
  };
}
