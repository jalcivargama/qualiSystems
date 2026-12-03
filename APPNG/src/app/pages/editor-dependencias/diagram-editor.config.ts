import {
  configureShortcuts,
  type LinkingConfig,
  type NgDiagramConfig,
} from 'ng-diagram';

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
      return true;
    },
    defaultRelinkable: false,
    ...linkingOverrides,
  };

  const { linking: _ignoredLinking, ...restOverrides } = overrides;

  return {
    hideWatermark: true,
    nodeDraggingEnabled: true,
    viewportPanningEnabled: true,
    resize: { defaultResizable: false },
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
