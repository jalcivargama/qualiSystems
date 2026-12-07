import type { BasePaletteItemData, NgDiagramPaletteItem, Size } from 'ng-diagram';
import {
  DIAGRAM_GROUP_COLLAPSED_SIZE,
  DIAGRAM_GROUP_SIZE,
  type DiagramGroupCollapseData,
  type ReroutedEdgeInfo,
} from '../../../shared/diagram/groups/group-collapse.models';

/** Clave de plantilla del Group nativo del editor. */
export const EDITOR_GROUP_TYPE = 'qsEditorGroup';

/** Tamaño inicial de un grupo vacío. */
export const EDITOR_GROUP_SIZE = DIAGRAM_GROUP_SIZE;

/** Tamaño del grupo colapsado (barra de encabezado). */
export const EDITOR_GROUP_COLLAPSED_SIZE: Size = DIAGRAM_GROUP_COLLAPSED_SIZE;

/** Marcador de paleta para crear un grupo nuevo (sin id de negocio). */
export const EDITOR_NEW_GROUP_MARKER = -1;

/** Información de un edge re-ruteado temporalmente al colapsar. */
export type EditorReroutedEdgeInfo = ReroutedEdgeInfo;

/** Datos del nodo Group del editor. */
export interface EditorGroupData
  extends BasePaletteItemData, DiagramGroupCollapseData {
  label: string;
  /** Id de negocio del grupo; `EDITOR_NEW_GROUP_MARKER` solo en paleta de "Nuevo grupo". */
  groupId: number;
  name: string;
}

export type EditorGroupPaletteItem = NgDiagramPaletteItem<EditorGroupData> & {
  isGroup: true;
};

export function editorGroupId(groupId: number): string {
  return `group-${groupId}`;
}

export function parseEditorGroupId(nodeId: string): number | null {
  const match = /^group-(\d+)$/.exec(nodeId);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isFinite(id) ? id : null;
}

export function buildEditorGroupPaletteItem(
  data: Omit<EditorGroupData, 'label' | 'collapsed' | 'expandedSize' | 'reroutedEdges'>,
): EditorGroupPaletteItem {
  return {
    type: EDITOR_GROUP_TYPE,
    isGroup: true,
    data: {
      ...data,
      label: data.name,
      collapsed: false,
    },
    size: { width: EDITOR_GROUP_SIZE.width, height: EDITOR_GROUP_SIZE.height },
    autoSize: false,
    resizable: true,
    rotatable: false,
  };
}

export function buildNewGroupPaletteItem(): EditorGroupPaletteItem {
  return buildEditorGroupPaletteItem({
    groupId: EDITOR_NEW_GROUP_MARKER,
    name: 'Nuevo grupo',
  });
}

export function isEditorGroupData(data: unknown): data is EditorGroupData {
  if (!data || typeof data !== 'object') return false;
  const record = data as Record<string, unknown>;
  return typeof record['groupId'] === 'number' && typeof record['name'] === 'string';
}
