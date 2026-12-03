import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import {
  NgDiagramBaseEdgeComponent,
  NgDiagramBaseEdgeLabelComponent,
  NgDiagramNodeService,
  type Edge,
  type NgDiagramEdgeTemplate,
} from 'ng-diagram';
import type { DiagramEdgeData } from '../models/diagram.models';

const STROKE_DEFAULT = '#6b6570';
const STROKE_SELECTED = 'var(--brand-primary)';
const WIDTH_DEFAULT = 1.15;
const WIDTH_SELECTED = 2.25;

/**
 * Arista de dependencia compartida.
 * Selección y resaltado nativos (edge.selected). Sin edición interactiva de trayectoria:
 * ng-diagram 1.4.0 no expone editor nativo de waypoints/segmentos.
 */
@Component({
  selector: 'app-diagram-dependency-edge',
  imports: [NgDiagramBaseEdgeComponent, NgDiagramBaseEdgeLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-diagram-base-edge
      [edge]="edge()"
      [stroke]="stroke()"
      [strokeWidth]="strokeWidth()"
      [sourceArrowhead]="edge().sourceArrowhead"
      [targetArrowhead]="edge().targetArrowhead"
    >
      @if (label(); as text) {
        <ng-diagram-base-edge-label [id]="labelId()" [positionOnEdge]="labelPosition()">
          <span
            class="diagram-edge-label"
            [class.diagram-edge-label--selected]="selected()"
            >{{ text }}</span
          >
        </ng-diagram-base-edge-label>
      }
    </ng-diagram-base-edge>
  `,
  styles: `
    :host {
      display: contents;
    }

    ng-diagram-base-edge.selected {
      --edge-stroke: var(--brand-primary);
      --edge-stroke-width: 2.25;
    }

    .diagram-edge-label {
      display: inline-block;
      padding: 2px 6px;
      border: 1px solid var(--line);
      border-radius: 3px;
      background: #ffffff;
      color: var(--text);
      font-size: 10px;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: 0.03em;
      white-space: nowrap;
      box-shadow: 0 0 0 2px #ffffff;
    }

    .diagram-edge-label--selected {
      border-color: color-mix(in srgb, var(--brand-primary) 55%, var(--line));
      background: var(--brand-primary-soft);
      color: var(--brand-primary-dark);
      font-weight: 700;
      box-shadow: 0 0 0 2px var(--brand-primary-soft);
    }
  `,
})
export class DependencyEdgeComponent implements NgDiagramEdgeTemplate<DiagramEdgeData> {
  private readonly nodeService = inject(NgDiagramNodeService);

  readonly edge = input.required<Edge<DiagramEdgeData>>();

  readonly selected = computed(() => this.edge().selected === true);
  readonly label = computed(() => this.edge().data.label?.trim() || '');
  readonly labelId = computed(() => `${this.edge().id}-label`);
  readonly labelPosition = computed(() => {
    const value = this.edge().data.labelPosition;
    return typeof value === 'number' && value > 0 && value < 1 ? value : 0.5;
  });
  readonly stroke = computed(() => (this.selected() ? STROKE_SELECTED : STROKE_DEFAULT));
  readonly strokeWidth = computed(() => (this.selected() ? WIDTH_SELECTED : WIDTH_DEFAULT));

  constructor() {
    effect(() => {
      const edge = this.edge();
      if (edge.selected) {
        void this.nodeService.bringToFront([], [edge.id]);
      }
    });
  }
}
