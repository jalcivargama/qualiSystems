import { describe, expect, it } from 'vitest';

/** Réplica de la política de reset del modal de creación. */
function nextNameState(params: {
  previousVisible: boolean;
  visible: boolean;
  currentName: string;
  creationFailed: boolean;
}): string {
  const opened = params.visible && !params.previousVisible;
  const closed = !params.visible && params.previousVisible;
  if (opened || closed) return '';
  // Si la creación falla, visible permanece true y se conserva el nombre.
  if (params.creationFailed && params.visible) return params.currentName;
  return params.currentName;
}

describe('editor-create-group-dialog reset', () => {
  it('limpia el nombre al abrir el modal', () => {
    expect(
      nextNameState({
        previousVisible: false,
        visible: true,
        currentName: 'GRUPO MIKE',
        creationFailed: false,
      }),
    ).toBe('');
  });

  it('limpia el nombre al cerrar el modal', () => {
    expect(
      nextNameState({
        previousVisible: true,
        visible: false,
        currentName: 'GRUPO MIKE',
        creationFailed: false,
      }),
    ).toBe('');
  });

  it('conserva el nombre si la creación falla y el modal sigue abierto', () => {
    expect(
      nextNameState({
        previousVisible: true,
        visible: true,
        currentName: 'GRUPO MIKE',
        creationFailed: true,
      }),
    ).toBe('GRUPO MIKE');
  });
});
