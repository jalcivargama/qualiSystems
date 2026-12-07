import { describe, expect, it } from 'vitest';

/** Réplica de la validación del modal de eliminación. */
function canConfirm(params: {
  ready: boolean;
  loading: boolean;
  deleting: boolean;
  groupName: string;
  confirmationName: string;
}): boolean {
  const expected = params.groupName.trim();
  const matches = expected.length > 0 && params.confirmationName.trim() === expected;
  return params.ready && !params.loading && !params.deleting && matches;
}

describe('editor-delete-group-dialog validation', () => {
  const base = {
    ready: true,
    loading: false,
    deleting: false,
    groupName: 'GRUPO MIKE',
    confirmationName: '',
  };

  it('deshabilita con campo vacío', () => {
    expect(canConfirm({ ...base, confirmationName: '' })).toBe(false);
  });

  it('deshabilita con nombre incorrecto o parcial', () => {
    expect(canConfirm({ ...base, confirmationName: 'GRUPO' })).toBe(false);
    expect(canConfirm({ ...base, confirmationName: 'grupo mike' })).toBe(false);
    expect(canConfirm({ ...base, confirmationName: 'GRUPO MIKE ' })).toBe(true);
  });

  it('habilita solo con nombre exacto y estado listo', () => {
    expect(canConfirm({ ...base, confirmationName: 'GRUPO MIKE' })).toBe(true);
  });

  it('deshabilita si la información no está lista o está cargando/eliminando', () => {
    expect(canConfirm({ ...base, ready: false, confirmationName: 'GRUPO MIKE' })).toBe(false);
    expect(canConfirm({ ...base, loading: true, confirmationName: 'GRUPO MIKE' })).toBe(false);
    expect(canConfirm({ ...base, deleting: true, confirmationName: 'GRUPO MIKE' })).toBe(false);
    expect(canConfirm({ ...base, groupName: '', confirmationName: '' })).toBe(false);
  });
});
