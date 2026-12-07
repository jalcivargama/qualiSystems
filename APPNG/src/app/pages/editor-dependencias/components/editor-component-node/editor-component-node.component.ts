import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import {
  NgDiagramNodeSelectedDirective,
  NgDiagramPortComponent,
  type NgDiagramNodeTemplate,
  type Node,
} from 'ng-diagram';
import { Tooltip } from 'primeng/tooltip';
import { NavIconComponent } from '../../../../layout/nav-icon.component';
import type { EditorNodeData } from '../../models/editor-node.models';
import { EditorCanvasSession } from '../../services/editor-canvas-session.service';

/**
 * Plantilla de nodo exclusiva del Editor de Dependencias.
 * No sustituye ComponentShapeNodeComponent del Diagrama de Arquitectura.
 */
@Component({
  selector: 'app-editor-component-node',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NavIconComponent, NgDiagramPortComponent, Tooltip],
  hostDirectives: [{ directive: NgDiagramNodeSelectedDirective, inputs: ['node'] }],
  host: {
    '[class.editor-node]': 'true',
    '[class.editor-node--selected]': 'node().selected',
    '[class.editor-node--loading]': 'status() === "loading"',
    '[class.editor-node--error]': 'status() === "error"',
    '[attr.data-type]': 'node().data.componentType',
    '[attr.data-component-id]': 'node().data.componentId',
  },
  templateUrl: './editor-component-node.component.html',
  styleUrl: './editor-component-node.component.css',
})
export class EditorComponentNodeComponent implements NgDiagramNodeTemplate<EditorNodeData> {
  private readonly session = inject(EditorCanvasSession);

  readonly node = input.required<Node<EditorNodeData>>();

  readonly status = computed(() => {
    const map = this.session.neighborhoodStatusMap();
    return map.get(this.node().data.componentId) ?? 'idle';
  });

  readonly expandLabel = computed(() => {
    const name = this.node().data.name;
    return this.status() === 'error'
      ? `Reintentar dependencias de ${name}`
      : 'Ver más dependencias';
  });

  onExpand(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.session.requestExpand(this.node().data.componentId);
  }

  onRemove(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.session.requestRemove(this.node().data.componentId);
  }
}
