import type { Edge, Node } from 'ng-diagram';
import {
  resolveElkOptions,
  type DiagramLayoutDirection,
} from '../../../shared/diagram/layout/diagram-layout.config';
import {
  layoutWithElk,
  type DiagramLayoutResult,
} from '../../../shared/diagram/layout/diagram-layout.service';

export {
  DIAGRAM_COMPONENT_SIZE as ARCH_COMPONENT_SIZE,
  DIAGRAM_COMPONENT_ROOT_SIZE as ARCH_COMPONENT_ROOT_SIZE,
  DIAGRAM_DATABASE_SIZE as ARCH_DATABASE_SIZE,
  DIAGRAM_DATABASE_ROOT_SIZE as ARCH_DATABASE_ROOT_SIZE,
  DIAGRAM_GROUP_HEADER as ARCH_GROUP_HEADER,
  DIAGRAM_GROUP_PADDING_TOP as ARCH_GROUP_PADDING_TOP,
  DIAGRAM_GROUP_PADDING as ARCH_GROUP_PADDING,
  DIAGRAM_GROUP_PADDING_BOTTOM as ARCH_GROUP_PADDING_BOTTOM,
  DIAGRAM_GROUP_MEMBER_GAP as ARCH_GROUP_MEMBER_GAP,
  DIAGRAM_GROUP_LAYER_GAP as ARCH_GROUP_LAYER_GAP,
  diagramGroupContentTop as architectureGroupContentTop,
  diagramHierarchyTier as architectureHierarchyTier,
  diagramComponentSize as architectureComponentSize,
  diagramCollapsedGroupSize as architectureCollapsedGroupSize,
  diagramEmptyGroupSize as architectureEmptyGroupSize,
  sizeFromMemberBounds,
  layoutGroupMembersByType,
  resolveBoxCollision,
  type GroupMemberLayoutResult,
} from '../../../shared/diagram/layout/group-members-layout';

const TOP_LEVEL_ELK_OVERRIDES: Record<string, string> = {
  'elk.spacing.nodeNode': '88',
  'elk.spacing.edgeEdge': '36',
  'elk.spacing.edgeNode': '44',
  'elk.layered.spacing.nodeNodeBetweenLayers': '120',
  'elk.layered.spacing.edgeNodeBetweenLayers': '56',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '40',
};

/**
 * Layout ELK de unidades top-level (grupos como cajas + componentes libres).
 * Específico de Arquitectura; el Editor no lo usa.
 */
export async function layoutTopLevelWithElk(options: {
  units: Node[];
  edges: Edge[];
  direction: DiagramLayoutDirection;
  rootUnitId?: string | null;
}): Promise<DiagramLayoutResult> {
  const { units, edges, direction, rootUnitId } = options;
  if (units.length === 0) {
    return { nodes: [], edges: [] };
  }
  return layoutWithElk(units, edges, {
    elkOptions: resolveElkOptions({
      direction,
      elkOverrides: TOP_LEVEL_ELK_OVERRIDES,
    }),
    rootNodeId: rootUnitId ?? null,
  });
}
