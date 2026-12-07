import type { Edge, Node, Point, Size } from 'ng-diagram';
import {
  DIAGRAM_GROUP_COLLAPSED_SIZE,
} from '../../../shared/diagram/groups/group-collapse.models';
import {
  resolveElkOptions,
  type DiagramLayoutDirection,
} from '../../../shared/diagram/layout/diagram-layout.config';
import {
  layoutWithElk,
  type DiagramLayoutResult,
} from '../../../shared/diagram/layout/diagram-layout.service';
import type { ArchitectureComponentNodeData } from '../models/architecture-diagram-view.models';

export const ARCH_COMPONENT_SIZE: Size = { width: 160, height: 72 };
export const ARCH_COMPONENT_ROOT_SIZE: Size = { width: 160, height: 90 };
export const ARCH_DATABASE_SIZE: Size = { width: 172, height: 92 };
export const ARCH_DATABASE_ROOT_SIZE: Size = { width: 172, height: 110 };

export const ARCH_GROUP_HEADER = 48;
/** Separación entre el encabezado del grupo y el área de componentes. */
export const ARCH_GROUP_PADDING_TOP = 24;
export const ARCH_GROUP_PADDING = 16;
export const ARCH_GROUP_PADDING_BOTTOM = 16;
export const ARCH_GROUP_MEMBER_GAP = 36;
export const ARCH_GROUP_LAYER_GAP = 48;

/** Offset vertical desde el origen del grupo hasta el área útil de componentes. */
export function architectureGroupContentTop(): number {
  return ARCH_GROUP_HEADER + ARCH_GROUP_PADDING_TOP;
}

const TOP_LEVEL_ELK_OVERRIDES: Record<string, string> = {
  'elk.spacing.nodeNode': '88',
  'elk.spacing.edgeEdge': '36',
  'elk.spacing.edgeNode': '44',
  'elk.layered.spacing.nodeNodeBetweenLayers': '120',
  'elk.layered.spacing.edgeNodeBetweenLayers': '56',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '40',
};

/** Orden visual dentro de grupos: Sistema → API → otros → BD. */
export function architectureHierarchyTier(componentType: string): number {
  switch (componentType) {
    case 'SYSTEM':
      return 0;
    case 'API':
      return 1;
    case 'DATABASE':
      return 3;
    default:
      return 2;
  }
}

export function architectureComponentSize(options: {
  componentType: string;
  isRoot: boolean;
}): Size {
  const isDb = options.componentType === 'DATABASE';
  if (options.isRoot) {
    return isDb ? { ...ARCH_DATABASE_ROOT_SIZE } : { ...ARCH_COMPONENT_ROOT_SIZE };
  }
  return isDb ? { ...ARCH_DATABASE_SIZE } : { ...ARCH_COMPONENT_SIZE };
}

export function architectureCollapsedGroupSize(): Size {
  return { ...DIAGRAM_GROUP_COLLAPSED_SIZE };
}

export function architectureEmptyGroupSize(): Size {
  return {
    width: ARCH_COMPONENT_SIZE.width + ARCH_GROUP_PADDING * 2,
    height:
      architectureGroupContentTop() +
      ARCH_COMPONENT_SIZE.height +
      ARCH_GROUP_PADDING_BOTTOM,
  };
}

/** Tamaño mínimo de grupo a partir del bbox de sus miembros (sin inflar de más). */
export function sizeFromMemberBounds(
  bounds: { width: number; height: number },
  customSize?: Size | null,
): Size {
  const contentTop = architectureGroupContentTop();
  const computed: Size = {
    width: Math.max(
      ARCH_COMPONENT_SIZE.width + ARCH_GROUP_PADDING * 2,
      bounds.width + ARCH_GROUP_PADDING * 2,
    ),
    height: Math.max(
      contentTop + ARCH_COMPONENT_SIZE.height + ARCH_GROUP_PADDING_BOTTOM,
      contentTop + bounds.height + ARCH_GROUP_PADDING_BOTTOM,
    ),
  };
  if (!customSize) return computed;
  return {
    width: Math.max(computed.width, customSize.width),
    height: Math.max(computed.height, customSize.height),
  };
}

export interface GroupMemberLayoutResult {
  nodes: Array<{ id: string; position: Point }>;
  contentSize: Size;
}

/**
 * Distribución por tipo dentro de un grupo, centrada en el área útil.
 * Coordenadas locales: (0,0) = esquina superior-izquierda del área útil
 * (bajo el encabezado, dentro del padding).
 */
export function layoutGroupMembersByType(options: {
  members: Node[];
  direction: DiagramLayoutDirection;
  /** Área útil ya decidida (si hay customSize). Si no, se usa el bbox del contenido. */
  usefulArea?: Size | null;
}): GroupMemberLayoutResult {
  const { members, direction, usefulArea } = options;
  if (members.length === 0) {
    return { nodes: [], contentSize: { width: 0, height: 0 } };
  }

  const tiers = new Map<number, Node[]>();
  for (const member of members) {
    const data = member.data as ArchitectureComponentNodeData;
    const tier = architectureHierarchyTier(data.componentType ?? '');
    const list = tiers.get(tier) ?? [];
    list.push(member);
    tiers.set(tier, list);
  }

  const orderedTiers = [...tiers.keys()].sort((a, b) => a - b);
  const isVertical = direction === 'DOWN';

  type LayerPlan = {
    nodes: Node[];
    sizes: Size[];
    layerMain: number;
    crossTotal: number;
  };

  const layers: LayerPlan[] = [];
  for (const tier of orderedTiers) {
    const layerNodes = tiers.get(tier) ?? [];
    if (layerNodes.length === 0) continue;
    const sizes = layerNodes.map((node) => ({
      width: node.size?.width ?? ARCH_COMPONENT_SIZE.width,
      height: node.size?.height ?? ARCH_COMPONENT_SIZE.height,
    }));
    const layerMain = isVertical
      ? Math.max(...sizes.map((size) => size.height))
      : Math.max(...sizes.map((size) => size.width));
    const crossTotal = sizes.reduce(
      (sum, size, index) =>
        sum +
        (isVertical ? size.width : size.height) +
        (index > 0 ? ARCH_GROUP_MEMBER_GAP : 0),
      0,
    );
    layers.push({ nodes: layerNodes, sizes, layerMain, crossTotal });
  }

  const contentCross = Math.max(...layers.map((layer) => layer.crossTotal), 0);
  const contentMain =
    layers.reduce((sum, layer) => sum + layer.layerMain, 0) +
    Math.max(0, layers.length - 1) * ARCH_GROUP_LAYER_GAP;

  const contentSize: Size = isVertical
    ? { width: contentCross, height: contentMain }
    : { width: contentMain, height: contentCross };

  const areaWidth = Math.max(usefulArea?.width ?? contentSize.width, contentSize.width);
  const areaHeight = Math.max(usefulArea?.height ?? contentSize.height, contentSize.height);

  // Centrar el bloque completo en el área útil.
  const blockOffsetCross = isVertical
    ? (areaWidth - contentSize.width) / 2
    : (areaHeight - contentSize.height) / 2;
  const blockOffsetMain = isVertical
    ? (areaHeight - contentSize.height) / 2
    : (areaWidth - contentSize.width) / 2;

  const placed: Array<{ id: string; position: Point }> = [];
  let mainOffset = blockOffsetMain;

  for (const layer of layers) {
    // Centrar cada nivel dentro del ancho/alto del contenido.
    const layerCrossStart =
      blockOffsetCross + (contentCross - layer.crossTotal) / 2;
    let crossOffset = layerCrossStart;

    layer.nodes.forEach((node, index) => {
      const size = layer.sizes[index];
      const crossAlign = isVertical
        ? (layer.layerMain - size.height) / 2
        : (layer.layerMain - size.width) / 2;
      placed.push({
        id: node.id,
        position: isVertical
          ? { x: crossOffset, y: mainOffset + crossAlign }
          : { x: mainOffset + crossAlign, y: crossOffset },
      });
      crossOffset +=
        (isVertical ? size.width : size.height) + ARCH_GROUP_MEMBER_GAP;
    });

    mainOffset += layer.layerMain + ARCH_GROUP_LAYER_GAP;
  }

  return {
    nodes: placed,
    contentSize: { width: areaWidth, height: areaHeight },
  };
}

/**
 * Layout ELK de unidades top-level (grupos como cajas + componentes libres).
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

/** Empuja una caja para evitar solaparse con ocupados. */
export function resolveBoxCollision(
  position: Point,
  size: Size,
  occupied: Array<{ position: Point; width: number; height: number }>,
): Point {
  let next = { ...position };
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const collides = occupied.some((other) =>
      boxesOverlap(
        next.x,
        next.y,
        size.width,
        size.height,
        other.position.x,
        other.position.y,
        other.width,
        other.height,
        32,
      ),
    );
    if (!collides) return next;
    next = {
      x: next.x + size.width + 48,
      y: next.y + ((attempt % 3) + 1) * 36,
    };
  }
  return next;
}

function boxesOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  gap: number,
): boolean {
  return !(
    ax + aw + gap <= bx ||
    bx + bw + gap <= ax ||
    ay + ah + gap <= by ||
    by + bh + gap <= ay
  );
}
