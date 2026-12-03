import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  NgDiagramBaseEdgeComponent,
  NgDiagramBaseEdgeLabelComponent,
  type Edge,
  type NgDiagramEdgeTemplate,
} from 'ng-diagram';
import type { DiagramEdgeData } from '../models/diagram.models';

@Component({
  selector: 'app-diagram-dependency-edge',
  imports: [NgDiagramBaseEdgeComponent, NgDiagramBaseEdgeLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-diagram-base-edge
      [edge]="edge()"
      stroke="#6b6570"
      [strokeWidth]="1.15"
      [sourceArrowhead]="edge().sourceArrowhead"
      [targetArrowhead]="edge().targetArrowhead"
    >
      @if (label(); as text) {
        <ng-diagram-base-edge-label [id]="labelId()" [positionOnEdge]="labelPosition()">
          <span class="diagram-edge-label">{{ text }}</span>
        </ng-diagram-base-edge-label>
      }
    </ng-diagram-base-edge>
  `,
  styles: `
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
  `,
})
export class DependencyEdgeComponent implements NgDiagramEdgeTemplate<DiagramEdgeData> {
  readonly edge = input.required<Edge<DiagramEdgeData>>();

  readonly label = computed(() => this.edge().data.label?.trim() || '');
  readonly labelId = computed(() => `${this.edge().id}-label`);
  readonly labelPosition = computed(() => {
    const value = this.edge().data.labelPosition;
    return typeof value === 'number' && value > 0 && value < 1 ? value : 0.5;
  });
}
