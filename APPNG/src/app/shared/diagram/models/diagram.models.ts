/**
 * Modelos internos del motor de diagramación QSistemas.
 * Independientes de DTOs HTTP / backend.
 */

/** Tipos de componente para simbología geométrica. */
export type DiagramComponentType =
  | 'SYSTEM'
  | 'API'
  | 'DATABASE'
  | 'INFRASTRUCTURE'
  | 'GENERIC';

/**
 * Dirección visual de flechas (mismo significado que `flowTipe` del explorador).
 * No define la topología origin→target: solo los marcadores de la arista.
 * O = flecha al destino, I = flecha al origen, B = ambas, null = sin flechas.
 */
export type DiagramFlowTipe = 'O' | 'I' | 'B' | null;

/** Datos de negocio/visual asociados a un nodo ng-diagram. */
export interface DiagramNodeData {
  /** Identificador de negocio del componente (string en Arquitectura; number en Editor). */
  componentId: string | number;
  label: string;
  typeLabel: string;
  componentType: DiagramComponentType;
  /** Indicador visual adicional; no cambia la forma geométrica. */
  external: boolean;
  /** Marca el componente inicial del recorrido (Arquitectura). Distinto de selected. */
  isRoot?: boolean;
  /** Detalle opcional para tooltip (p. ej. Arquitectura). No se muestra el id técnico. */
  tooltipLines?: string[];
  /** Hay más dependencias por cargar (Arquitectura progresiva / Editor). */
  hasMore?: boolean;
  /** Carga de expansión en curso. */
  expandLoading?: boolean;
  /** Error al expandir vecindad (Editor). */
  expandError?: boolean;
  /** Mostrar acción de quitar del lienzo (Editor). */
  canRemove?: boolean;
  /** Puertos interactivos para crear relaciones (Editor). */
  interactivePorts?: boolean;
}

/** Datos asociados a una arista de dependencia. */
export interface DiagramEdgeData {
  label: string;
  flowTipe: DiagramFlowTipe;
  /** Posición relativa de la etiqueta sobre la arista (0–1). */
  labelPosition: number;
  /**
   * Descripción de la dependencia específica (no del tipo).
   * Vacía/null: sin tooltip en la etiqueta.
   */
  description?: string | null;
  /** Índice entre aristas paralelas del mismo par (0-based). */
  parallelIndex?: number;
  /** Total de aristas paralelas del mismo par. */
  parallelCount?: number;
  /** Estado de edición (solo Editor). */
  status?: 'persisted' | 'draft' | 'saving';
}

/** Entrada de nodo antes del mapeo a ng-diagram. */
export interface DiagramNodeInput {
  /**
   * Identificador visual único en el canvas (`Node.id`).
   * Si se omite, se usa `componentId` (nodos únicos, modo Arquitectura).
   */
  id?: string;
  componentId: string;
  label: string;
  typeLabel: string;
  componentType: DiagramComponentType;
  external?: boolean;
  isRoot?: boolean;
  tooltipLines?: string[];
  hasMore?: boolean;
}

/** Entrada de arista; `sourceId`/`targetId` son ids visuales de nodo. */
export interface DiagramEdgeInput {
  id: string;
  sourceId: string;
  targetId: string;
  label: string;
  flowTipe?: DiagramFlowTipe;
  labelPosition?: number;
  /** Descripción de la dependencia específica (tooltip de etiqueta). */
  description?: string | null;
}

export interface DiagramGraphInput {
  nodes: DiagramNodeInput[];
  edges: DiagramEdgeInput[];
  /** Tipo de template de nodo ng-diagram. */
  nodeType?: string;
  /** Tipo de template de arista ng-diagram. */
  edgeType?: string;
  /** Puertos por defecto (según orientación Vertical/Horizontal). */
  defaultPorts?: {
    sourcePort: string;
    targetPort: string;
  };
}

export const DIAGRAM_NODE_TYPE = 'qsComponent';
export const DIAGRAM_EDGE_TYPE = 'qsDependency';
export const DIAGRAM_ARROW = 'ng-diagram-arrow';
