import { describe, expect, it } from 'vitest';
import { shouldRetainComponentAfterGroupRemoval } from './editor-group-canvas-removal.logic';

describe('shouldRetainComponentAfterGroupRemoval', () => {
  it('conserva un componente incorporado de forma independiente', () => {
    expect(
      shouldRetainComponentAfterGroupRemoval({
        independent: true,
        persistedGroupId: 4,
        remainingGroupIds: new Set(),
        removedGroupId: 4,
      }),
    ).toBe(true);
  });

  it('conserva un miembro cuyo grupo persistido sigue en el lienzo', () => {
    expect(
      shouldRetainComponentAfterGroupRemoval({
        independent: false,
        persistedGroupId: 8,
        remainingGroupIds: new Set([8]),
        removedGroupId: 4,
      }),
    ).toBe(true);
  });

  it('retira un miembro que solo pertenece al grupo removido', () => {
    expect(
      shouldRetainComponentAfterGroupRemoval({
        independent: false,
        persistedGroupId: 4,
        remainingGroupIds: new Set([8]),
        removedGroupId: 4,
      }),
    ).toBe(false);
  });

  it('retira un miembro sin grupo persistido ni presencia independiente', () => {
    expect(
      shouldRetainComponentAfterGroupRemoval({
        independent: false,
        persistedGroupId: null,
        remainingGroupIds: new Set([8]),
        removedGroupId: 4,
      }),
    ).toBe(false);
  });
});
