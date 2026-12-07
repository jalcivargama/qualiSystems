import { InjectionToken } from '@angular/core';

/** Handler opcional para cargar más dependencias desde un nodo de componente. */
export interface DiagramNodeExpandHandler {
  expandComponent(componentId: string | number): void;
}

export const DIAGRAM_NODE_EXPAND_HANDLER = new InjectionToken<DiagramNodeExpandHandler>(
  'DIAGRAM_NODE_EXPAND_HANDLER',
);
