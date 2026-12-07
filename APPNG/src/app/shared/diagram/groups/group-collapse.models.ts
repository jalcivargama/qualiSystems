import type { Size } from 'ng-diagram';

/** Información de un edge re-ruteado temporalmente al colapsar un grupo. */
export interface ReroutedEdgeInfo {
  edgeId: string;
  endpoint: 'source' | 'target';
  originalNodeId: string;
  originalPortId?: string;
}

/** Tamaño por defecto de un grupo expandido. */
export const DIAGRAM_GROUP_SIZE = { width: 360, height: 220 } as const;

/** Tamaño del grupo colapsado (barra de encabezado). */
export const DIAGRAM_GROUP_COLLAPSED_SIZE: Size = { width: 240, height: 48 };

/** Datos visuales mínimos de un Group colapsable. */
export interface DiagramGroupCollapseData {
  collapsed?: boolean;
  expandedSize?: Size;
  reroutedEdges?: ReroutedEdgeInfo[];
}
