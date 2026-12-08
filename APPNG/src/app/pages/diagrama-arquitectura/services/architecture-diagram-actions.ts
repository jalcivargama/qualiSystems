import { Injectable } from '@angular/core';

/**
 * Acciones de la vista Diagrama de Arquitectura inyectables en templates de nodo.
 * Scoped al provider del page (junto a provideNgDiagram).
 */
@Injectable()
export class ArchitectureDiagramActions {
  private collapseHandler: ((groupId: number) => void) | null = null;
  private loadMoreGroupHandler: ((groupId: number) => void) | null = null;
  private loadMoreComponentHandler: ((componentId: number) => void) | null = null;

  bind(handlers: {
    toggleGroupCollapse: (groupId: number) => void;
    loadMoreGroup: (groupId: number) => void;
    loadMoreComponent: (componentId: number) => void;
  }): void {
    this.collapseHandler = handlers.toggleGroupCollapse;
    this.loadMoreGroupHandler = handlers.loadMoreGroup;
    this.loadMoreComponentHandler = handlers.loadMoreComponent;
  }

  toggleGroupCollapse(groupId: number): void {
    this.collapseHandler?.(groupId);
  }

  loadMoreGroup(groupId: number): void {
    this.loadMoreGroupHandler?.(groupId);
  }

  loadMoreComponent(componentId: number): void {
    this.loadMoreComponentHandler?.(componentId);
  }
}
