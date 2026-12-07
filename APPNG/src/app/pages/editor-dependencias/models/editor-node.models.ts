import type { BasePaletteItemData, NgDiagramPaletteItem } from 'ng-diagram';
import {
  DIAGRAM_COMPONENT_SIZE,
  DIAGRAM_DATABASE_SIZE,
  diagramComponentSize,
} from '../../../shared/diagram/layout/group-members-layout';
import type { DiagramComponentType, DiagramNodeData } from '../../../shared/diagram/models/diagram.models';

/** Clave de plantilla propia del editor. */
export const EDITOR_NODE_TYPE = 'qsEditorComponent';

/** Tamaño por defecto (Sistema/API/Infra); BD usa DIAGRAM_DATABASE_SIZE. */
export const EDITOR_NODE_SIZE = DIAGRAM_COMPONENT_SIZE;

export interface EditorNodeData extends BasePaletteItemData, DiagramNodeData {
  label: string;
  componentId: number;
  name: string;
  typeLabel: string;
  componentType: DiagramComponentType;
  acronym: string | null;
  icon: string;
  external: boolean;
  hasMore: boolean;
  canRemove: boolean;
  interactivePorts: boolean;
}

export type EditorPaletteItem = NgDiagramPaletteItem<EditorNodeData>;

export function editorNodeSizeForType(componentType: string): { width: number; height: number } {
  return diagramComponentSize({ componentType, isRoot: false });
}

export function buildEditorNodeData(
  data: Omit<
    EditorNodeData,
    'label' | 'external' | 'hasMore' | 'canRemove' | 'interactivePorts' | 'expandLoading' | 'expandError'
  > &
    Partial<
      Pick<EditorNodeData, 'external' | 'hasMore' | 'canRemove' | 'interactivePorts' | 'expandLoading' | 'expandError'>
    >,
): EditorNodeData {
  return {
    ...data,
    label: data.name,
    external: data.external ?? false,
    hasMore: data.hasMore ?? true,
    canRemove: data.canRemove ?? true,
    interactivePorts: data.interactivePorts ?? true,
    expandLoading: data.expandLoading ?? false,
    expandError: data.expandError ?? false,
  };
}

export function buildEditorPaletteItem(
  data: Omit<
    EditorNodeData,
    'label' | 'external' | 'hasMore' | 'canRemove' | 'interactivePorts' | 'expandLoading' | 'expandError'
  >,
): EditorPaletteItem {
  const nodeData = buildEditorNodeData(data);
  const size = editorNodeSizeForType(nodeData.componentType);
  return {
    type: EDITOR_NODE_TYPE,
    data: nodeData,
    size: { width: size.width, height: size.height },
    autoSize: false,
    resizable: false,
    rotatable: false,
  };
}

export function editorNodeId(componentId: number): string {
  return `comp-${componentId}`;
}

export { DIAGRAM_DATABASE_SIZE };
