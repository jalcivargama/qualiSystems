import { configureShortcuts, type NgDiagramConfig } from 'ng-diagram';

/**
 * Configuración propia del Editor de Dependencias.
 * Independiente de `createDiagramViewerConfig` (Diagrama de Arquitectura).
 * En esta fase el lienzo es solo visual: sin linking ni borrado.
 */
export function createDiagramEditorConfig(overrides: NgDiagramConfig = {}): NgDiagramConfig {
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
    linking: {
      validateConnection: () => false,
      defaultRelinkable: false,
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
    ...overrides,
  };
}
