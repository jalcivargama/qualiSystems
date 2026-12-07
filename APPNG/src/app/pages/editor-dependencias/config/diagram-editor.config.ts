import {
  configureShortcuts,
  type GroupingConfig,
  type LinkingConfig,
  type NgDiagramConfig,
  type ResizeConfig,
} from 'ng-diagram';
import { EDITOR_GROUP_TYPE } from '../models/editor-group.models';
import { EDITOR_NODE_TYPE } from '../models/editor-node.models';

/**
 * Configuración propia del Editor de Dependencias.
 * Independiente de `createDiagramViewerConfig` (Diagrama de Arquitectura).
 */
export function createDiagramEditorConfig(
  overrides: NgDiagramConfig = {},
  linkingOverrides: Partial<LinkingConfig> = {},
): NgDiagramConfig {
  const linking: Partial<LinkingConfig> = {
    validateConnection: (source, _sourcePort, target) => {
      if (!source || !target) return false;
      if (source.id === target.id) return false;
      // No permitir dependencias con origen/destino de grupo.
      if ('isGroup' in source && source.isGroup) return false;
      if ('isGroup' in target && target.isGroup) return false;
      if (source.type === EDITOR_GROUP_TYPE || target.type === EDITOR_GROUP_TYPE) return false;
      return true;
    },
    defaultRelinkable: false,
    ...linkingOverrides,
  };

  const grouping: Partial<GroupingConfig> = {
    canGroup: (node, group) => {
      if (!('isGroup' in group) || !group.isGroup) return false;
      if (group.type !== EDITOR_GROUP_TYPE) return false;
      // Sin grupos anidados.
      if ('isGroup' in node && node.isGroup) return false;
      return node.type === EDITOR_NODE_TYPE;
    },
  };

  const resize: Partial<ResizeConfig> = {
    defaultResizable: false,
    allowResizeBelowChildrenBounds: false,
    getMinNodeSize: (node) => {
      if ('isGroup' in node && node.isGroup) {
        const collapsed =
          node.data
          && typeof node.data === 'object'
          && 'collapsed' in node.data
          && !!(node.data as { collapsed?: boolean }).collapsed;
        return collapsed ? { width: 200, height: 48 } : { width: 192, height: 160 };
      }
      return { width: 160, height: 72 };
    },
  };

  const { linking: _ignoredLinking, ...restOverrides } = overrides;

  return {
    hideWatermark: true,
    nodeDraggingEnabled: true,
    viewportPanningEnabled: true,
    resize,
    grouping,
    nodeRotation: { defaultRotatable: false },
    edgeRouting: {
      defaultRouting: 'orthogonal',
      orthogonal: {
        firstLastSegmentLength: 28,
        maxCornerRadius: 6,
      },
    },
    shortcuts: configureShortcuts([
      { actionName: 'deleteSelection', bindings: [] },
      { actionName: 'cut', bindings: [] },
      { actionName: 'paste', bindings: [] },
      { actionName: 'copy', bindings: [] },
    ]),
    zoom: {
      min: 0.25,
      max: 2.5,
      zoomToFit: { onInit: false, padding: 48 },
    },
    ...restOverrides,
    linking,
  };
}
