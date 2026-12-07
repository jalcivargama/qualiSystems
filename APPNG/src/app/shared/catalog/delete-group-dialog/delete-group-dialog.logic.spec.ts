import { describe, expect, it } from 'vitest';
import { canConfirmDeleteGroup } from './delete-group-dialog.logic';

describe('delete-group-dialog validation', () => {
  const base = {
    ready: true,
    loading: false,
    deleting: false,
    groupName: 'GRUPO MIKE',
    confirmationName: '',
  };

  it('deshabilita con campo vacío', () => {
    expect(canConfirmDeleteGroup({ ...base, confirmationName: '' })).toBe(false);
  });

  it('deshabilita con nombre incorrecto o parcial', () => {
    expect(canConfirmDeleteGroup({ ...base, confirmationName: 'GRUPO' })).toBe(false);
    expect(canConfirmDeleteGroup({ ...base, confirmationName: 'grupo mike' })).toBe(false);
    expect(canConfirmDeleteGroup({ ...base, confirmationName: 'GRUPO MIKE ' })).toBe(true);
  });

  it('habilita solo con nombre exacto y estado listo', () => {
    expect(canConfirmDeleteGroup({ ...base, confirmationName: 'GRUPO MIKE' })).toBe(true);
  });

  it('deshabilita si la información no está lista o está cargando/eliminando', () => {
    expect(canConfirmDeleteGroup({ ...base, ready: false, confirmationName: 'GRUPO MIKE' })).toBe(
      false,
    );
    expect(canConfirmDeleteGroup({ ...base, loading: true, confirmationName: 'GRUPO MIKE' })).toBe(
      false,
    );
    expect(canConfirmDeleteGroup({ ...base, deleting: true, confirmationName: 'GRUPO MIKE' })).toBe(
      false,
    );
    expect(canConfirmDeleteGroup({ ...base, groupName: '', confirmationName: '' })).toBe(false);
  });
});
