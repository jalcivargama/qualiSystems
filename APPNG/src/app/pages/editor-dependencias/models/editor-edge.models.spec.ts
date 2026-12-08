import { describe, expect, it } from 'vitest';
import {
  editorDraftEdgeId,
  parallelEdgeStyle,
  toEditorFlowTipe,
  toFlowTipeOrDefault,
} from './editor-edge.models';

describe('editor-edge.models', () => {
  it('conserva O, I y B y trata el resto como no definido', () => {
    expect(toEditorFlowTipe('O')).toBe('O');
    expect(toEditorFlowTipe('I')).toBe('I');
    expect(toEditorFlowTipe('B')).toBe('B');
    expect(toEditorFlowTipe(null)).toBeNull();
    expect(toEditorFlowTipe(undefined)).toBeNull();
    expect(toEditorFlowTipe('X')).toBeNull();
  });

  it('normaliza flujo con valor por defecto', () => {
    expect(toFlowTipeOrDefault('I')).toBe('I');
    expect(toFlowTipeOrDefault('X')).toBe('O');
    expect(toFlowTipeOrDefault(null, 'B')).toBe('B');
  });

  it('genera ids de borrador únicos', () => {
    expect(editorDraftEdgeId()).not.toBe(editorDraftEdgeId());
    expect(editorDraftEdgeId().startsWith('draft-')).toBe(true);
  });

  it('escalona etiqueta e índice para aristas paralelas', () => {
    const a = parallelEdgeStyle(0);
    const b = parallelEdgeStyle(1);
    expect(a.parallelIndex).toBe(0);
    expect(b.parallelIndex).toBe(1);
    expect(a.labelPosition).not.toBe(b.labelPosition);
  });
});
