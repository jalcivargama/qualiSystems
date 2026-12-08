import type { FlowTipe } from '../../../modules/dependencias/components/dependencias/models/dependency.model';
import {
  parallelEdgeStyle as sharedParallelEdgeStyle,
} from '../../../shared/diagram/edges/floating-edges.utils';
import type { DiagramEdgeData, DiagramFlowTipe } from '../../../shared/diagram/models/diagram.models';

export const EDITOR_EDGE_TYPE = 'qsEditorDependency';

export type EditorEdgeStatus = 'persisted' | 'draft' | 'saving';

export interface EditorEdgeData extends DiagramEdgeData {
  label: string;
  flowTipe: DiagramFlowTipe;
  labelPosition: number;
  dependencyId: number | null;
  dependencyTypeId: number | null;
  dependencyScope: 'INTERNAL' | 'EXTERNAL' | null;
  criticality: string | null;
  description: string | null;
  status: EditorEdgeStatus;
  parallelIndex?: number;
  parallelCount?: number;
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

/** Estilo visual para aristas paralelas (floating + offset de path). */
export function parallelEdgeStyle(parallelIndex: number): {
  labelPosition: number;
  parallelIndex: number;
} {
  return sharedParallelEdgeStyle(parallelIndex);
}
