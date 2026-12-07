/**
 * Compat: los tests canónicos viven en shared/diagram/layout/group-members-layout.spec.ts.
 * Aquí solo se verifica que los alias de Arquitectura siguen exportándose.
 */
import { describe, expect, it } from 'vitest';
import {
  architectureCollapsedGroupSize,
  architectureHierarchyTier,
  layoutGroupMembersByType,
} from './architecture-graph-layout';

describe('architecture-graph-layout aliases', () => {
  it('reexporta helpers compartidos con nombres de Arquitectura', () => {
    expect(architectureHierarchyTier('SYSTEM')).toBe(0);
    expect(architectureCollapsedGroupSize()).toEqual({ width: 240, height: 48 });
    expect(
      layoutGroupMembersByType({
        direction: 'DOWN',
        members: [],
      }).nodes,
    ).toEqual([]);
  });
});
