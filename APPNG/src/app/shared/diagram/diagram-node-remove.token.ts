import { InjectionToken } from '@angular/core';

/** Handler opcional para quitar un componente del lienzo (Editor). */
export interface DiagramNodeRemoveHandler {
  removeComponent(componentId: string | number): void;
}

export const DIAGRAM_NODE_REMOVE_HANDLER = new InjectionToken<DiagramNodeRemoveHandler>(
  'DIAGRAM_NODE_REMOVE_HANDLER',
);
