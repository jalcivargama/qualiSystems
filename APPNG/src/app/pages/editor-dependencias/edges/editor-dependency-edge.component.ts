import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  NgDiagramBaseEdgeComponent,
  NgDiagramBaseEdgeLabelComponent,
  type Edge,
  type NgDiagramEdgeTemplate,
} from 'ng-diagram';
import type { EditorEdgeData } from '../editor-edge.models';

const STROKE_DEFAULT = '#6b6570';
const STROKE_SELECTED = 'var(--brand-primary)';
const STROKE_DRAFT = 'var(--brand-primary)';
const STROKE_SAVING = 'var(--brand-primary-dark)';
const WIDTH_DEFAULT = 1.15;
const WIDTH_SELECTED = 2.25;
const WIDTH_DRAFT = 1.75;
const DASH_DRAFT = '6 4';
const DASH_SAVING = '3 3';

/** Plantilla de arista exclusiva del Editor de Dependencias. */
@Component({
  selector: 'app-editor-dependency-edge',
  imports: [NgDiagramBaseEdgeComponent, NgDiagramBaseEdgeLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-diagram-base-edge
      [edge]="edge()"
      [stroke]="stroke()"
      [strokeWidth]="strokeWidth()"
      [strokeDasharray]="strokeDasharray()"
      [strokeOpacity]="strokeOpacity()"
      [sourceArrowhead]="edge().sourceArrowhead"
      [targetArrowhead]="edge().targetArrowhead"
    >
      @if (label(); as text) {
        <ng-diagram-base-edge-label [id]="labelId()" [positionOnEdge]="labelPosition()">
          <span
            class="editor-edge-label"
            [class.editor-edge-label--selected]="selected()"
            [class.editor-edge-label--draft]="isDraft()"
            [class.editor-edge-label--saving]="isSaving()"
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

    .editor-edge-label {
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

    .editor-edge-label--selected {
      border-color: color-mix(in srgb, var(--brand-primary) 55%, var(--line));
      background: var(--brand-primary-soft);
      color: var(--brand-primary-dark);
      font-weight: 700;
    }

    .editor-edge-label--draft {
      border-style: dashed;
      border-color: color-mix(in srgb, var(--brand-primary) 50%, var(--line));
      background: var(--brand-primary-soft);
      color: var(--brand-primary-dark);
    }

    .editor-edge-label--saving {
      opacity: 0.85;
    }
  `,
})
export class EditorDependencyEdgeComponent implements NgDiagramEdgeTemplate<EditorEdgeData> {
  readonly edge = input.required<Edge<EditorEdgeData>>();

  readonly selected = computed(() => this.edge().selected === true);
  readonly status = computed(() => this.edge().data?.status ?? 'persisted');
  readonly isDraft = computed(() => this.status() === 'draft');
  readonly isSaving = computed(() => this.status() === 'saving');

  readonly stroke = computed(() => {
    if (this.isSaving()) return STROKE_SAVING;
    if (this.isDraft()) return STROKE_DRAFT;
    return this.selected() ? STROKE_SELECTED : STROKE_DEFAULT;
  });

  readonly strokeWidth = computed(() => {
    if (this.isDraft() || this.isSaving()) return WIDTH_DRAFT;
    return this.selected() ? WIDTH_SELECTED : WIDTH_DEFAULT;
  });

  readonly strokeDasharray = computed(() => {
    if (this.isSaving()) return DASH_SAVING;
    if (this.isDraft()) return DASH_DRAFT;
    return undefined;
  });

  readonly strokeOpacity = computed(() => (this.isSaving() ? 0.7 : 1));

  readonly label = computed(() => this.edge().data?.label?.trim() || null);
  readonly labelId = computed(() => `${this.edge().id}-label`);
  readonly labelPosition = computed(() => {
    const value = this.edge().data?.labelPosition;
    return typeof value === 'number' && value > 0 && value < 1 ? value : 0.5;
  });
}
