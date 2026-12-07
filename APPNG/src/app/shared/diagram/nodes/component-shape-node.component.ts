import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import {
  NgDiagramNodeSelectedDirective,
  NgDiagramPortComponent,
  type NgDiagramNodeTemplate,
  type Node,
} from 'ng-diagram';
import { DIAGRAM_NODE_EXPAND_HANDLER } from '../diagram-node-expand.token';
import { DIAGRAM_NODE_REMOVE_HANDLER } from '../diagram-node-remove.token';
import type { DiagramNodeData } from '../models/diagram.models';

/** Nodo geométrico compartido (Sistema / API / BD / Infra / Genérico). */
@Component({
  selector: 'app-component-shape-node',
  imports: [NgDiagramPortComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [{ directive: NgDiagramNodeSelectedDirective, inputs: ['node'] }],
  host: {
    '[class.poc-node]': 'true',
    '[class.poc-node--external]': 'node().data.external',
    '[class.poc-node--root]': 'node().data.isRoot',
    '[class.poc-node--selected]': 'node().selected',
    '[class.poc-node--has-more]': 'showExpand()',
    '[class.poc-node--can-remove]': 'showRemove()',
    '[class.poc-node--interactive-ports]': 'interactivePorts()',
    '[attr.data-type]': 'node().data.componentType',
  },
  templateUrl: './component-shape-node.component.html',
  styleUrl: './component-shape-node.component.css',
})
export class ComponentShapeNodeComponent implements NgDiagramNodeTemplate<DiagramNodeData> {
  private readonly expandHandler = inject(DIAGRAM_NODE_EXPAND_HANDLER, { optional: true });
  private readonly removeHandler = inject(DIAGRAM_NODE_REMOVE_HANDLER, { optional: true });

  readonly node = input.required<Node<DiagramNodeData>>();

  readonly viewBox = computed(() =>
    this.node().data.componentType === 'DATABASE' ? '0 0 172 92' : '0 0 160 72',
  );
  readonly dash = computed(() => (this.node().data.external ? '5 3.5' : null));
  readonly tooltipLines = computed(() => this.node().data.tooltipLines ?? []);
  readonly showExpand = computed(
    () => !!this.expandHandler && this.node().data.hasMore === true,
  );
  readonly showRemove = computed(
    () => !!this.removeHandler && this.node().data.canRemove === true,
  );
  readonly interactivePorts = computed(() => this.node().data.interactivePorts === true);
  readonly expandLoading = computed(() => this.node().data.expandLoading === true);
  readonly expandError = computed(() => this.node().data.expandError === true);
  readonly expandAriaLabel = computed(() => {
    if (this.expandLoading()) return 'Cargando dependencias';
    if (this.expandError()) return 'Reintentar carga de dependencias';
    return 'Cargar más dependencias';
  });
  readonly expandTitle = computed(() =>
    this.expandError() ? 'Reintentar dependencias' : 'Cargar más dependencias',
  );

  onExpand(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.showExpand() || this.expandLoading()) return;
    this.expandHandler?.expandComponent(this.node().data.componentId);
  }

  onRemove(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.showRemove()) return;
    this.removeHandler?.removeComponent(this.node().data.componentId);
  }
}
