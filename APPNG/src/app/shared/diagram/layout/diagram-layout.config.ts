/**
 * Configuración ELK aprobada en la PoC (Fase 2.x).
 * No alterar valores por defecto sin nueva aprobación visual.
 * La dirección puede variar vía `DiagramLayoutSettings.direction`.
 */
export const DIAGRAM_ELK_LAYERED_DOWN: Readonly<Record<string, string>> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.spacing.nodeNode': '80',
  'elk.spacing.edgeEdge': '28',
  'elk.spacing.edgeNode': '36',
  'elk.layered.spacing.nodeNodeBetweenLayers': '110',
  'elk.layered.spacing.edgeNodeBetweenLayers': '48',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '32',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
  'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.thoroughness': '12',
};

export type DiagramLayoutStrategy = 'layered-down';

/** Dirección layered ELK: Vertical = DOWN, Horizontal = RIGHT. */
export type DiagramLayoutDirection = 'DOWN' | 'RIGHT';

export interface DiagramLayoutSettings {
  /** Estrategia de distribución; hoy solo layered-down (PoC). */
  strategy?: DiagramLayoutStrategy;
  /** Dirección del layered layout. Por defecto DOWN (vertical). */
  direction?: DiagramLayoutDirection;
  /** Id visual del nodo raíz (layerConstraint FIRST). */
  rootNodeId?: string | null;
  /** Padding de zoomToFit tras el layout. */
  fitPadding?: number;
  /** Sobrescrituras puntuales de opciones ELK (fusionadas sobre la base). */
  elkOverrides?: Record<string, string>;
}

export function resolveElkOptions(settings?: DiagramLayoutSettings): Record<string, string> {
  const strategy = settings?.strategy ?? 'layered-down';
  const base =
    strategy === 'layered-down'
      ? { ...DIAGRAM_ELK_LAYERED_DOWN }
      : { ...DIAGRAM_ELK_LAYERED_DOWN };
  const direction = settings?.direction ?? 'DOWN';
  return {
    ...base,
    'elk.direction': direction,
    ...(settings?.elkOverrides ?? {}),
  };
}

/** Puertos de anclaje coherentes con la dirección del layout. */
export function portsForLayoutDirection(direction: DiagramLayoutDirection = 'DOWN'): {
  sourcePort: string;
  targetPort: string;
} {
  if (direction === 'RIGHT') {
    return { sourcePort: 'port-right', targetPort: 'port-left' };
  }
  return { sourcePort: 'port-bottom', targetPort: 'port-top' };
}
