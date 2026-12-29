export interface GroupRemovalRetentionInput {
  independent: boolean;
  persistedGroupId: number | null;
  remainingGroupIds: ReadonlySet<number>;
  removedGroupId: number;
}

/**
 * Un componente permanece si su presencia no depende solo del grupo retirado:
 * se incorporó de forma independiente o pertenece a otro grupo aún visible.
 */
export function shouldRetainComponentAfterGroupRemoval(
  input: GroupRemovalRetentionInput,
): boolean {
  if (input.independent) return true;

  const persistedGroupId = input.persistedGroupId;
  if (persistedGroupId == null || persistedGroupId === input.removedGroupId) {
    return false;
  }

  return input.remainingGroupIds.has(persistedGroupId);
}
