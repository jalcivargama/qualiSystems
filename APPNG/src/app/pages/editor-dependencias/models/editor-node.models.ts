import type { BasePaletteItemData, NgDiagramPaletteItem } from 'ng-diagram';
import type { ComponentType } from '../../../modules/catalogo-principal/components/componentes/models/component.model';

/** Clave de plantilla propia del editor (no reutiliza el visor de arquitectura). */
export const EDITOR_NODE_TYPE = 'qsEditorComponent';

export const EDITOR_NODE_SIZE = { width: 248, height: 64 } as const;

/** Datos del nodo / ítem de paleta. `label` cumple el contrato de ng-diagram. */
export interface EditorNodeData extends BasePaletteItemData {
  label: string;
  componentId: number;
  name: string;
  typeLabel: string;
  componentType: ComponentType;
  acronym: string | null;
  icon: string;
}

export type EditorPaletteItem = NgDiagramPaletteItem<EditorNodeData>;

export function buildEditorPaletteItem(data: Omit<EditorNodeData, 'label'>): EditorPaletteItem {
  return {
    type: EDITOR_NODE_TYPE,
    data: {
      ...data,
      label: data.name,
    },
    size: { width: EDITOR_NODE_SIZE.width, height: EDITOR_NODE_SIZE.height },
    autoSize: false,
    resizable: false,
    rotatable: false,
  };
}

export function editorNodeId(componentId: number): string {
  return `comp-${componentId}`;
}
