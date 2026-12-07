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
import { parallelOrthogonalPoints } from './floating-edges.utils';

const STROKE_DEFAULT = '#6b6570';
const STROKE_SELECTED = 'var(--brand-primary)';
const STROKE_DRAFT = 'var(--brand-primary)';
const STROKE_SAVING = 'var(--brand-primary-dark)';
const WIDTH_DEFAULT = 1.15;
const WIDTH_SELECTED = 2.25;
const WIDTH_DRAFT = 1.75;

/**
 * Arista de dependencia compartida.
 * Soporta floating + offset de paralelas y estados draft/saving del Editor.
 */
@Component({
  selector: 'app-diagram-dependency-edge',
  imports: [NgDiagramBaseEdgeComponent, NgDiagramBaseEdgeLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dependency-edge.component.html',
  styleUrl: './dependency-edge.component.css',
})
export class DependencyEdgeComponent implements NgDiagramEdgeTemplate<DiagramEdgeData> {
  private readonly nodeService = inject(NgDiagramNodeService);

  readonly edge = input.required<Edge<DiagramEdgeData>>();

  readonly selected = computed(() => this.edge().selected === true);
  readonly status = computed(() => this.edge().data?.status ?? 'persisted');
  readonly isDraft = computed(() => this.status() === 'draft');
  readonly isSaving = computed(() => this.status() === 'saving');
  readonly label = computed(() => this.edge().data?.label?.trim() || '');
  readonly labelId = computed(() => `${this.edge().id}-label`);
  readonly labelPosition = computed(() => {
    const value = this.edge().data?.labelPosition;
    return typeof value === 'number' && value > 0 && value < 1 ? value : 0.5;
  });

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
    if (this.isSaving()) return '3 3';
    if (this.isDraft()) return '6 4';
    return undefined;
  });

  readonly strokeOpacity = computed(() => (this.isSaving() ? 0.7 : 1));

  /** Path con separación lateral cuando hay aristas paralelas. */
  readonly renderedEdge = computed(() => {
    const edge = this.edge();
    const index = edge.data?.parallelIndex ?? 0;
    const count = edge.data?.parallelCount ?? 1;
    const source = edge.sourcePosition;
    const target = edge.targetPosition;
    if (count <= 1 || !source || !target) {
      return {
        ...edge,
        routing: edge.routing ?? 'orthogonal',
        routingMode: edge.routingMode ?? 'auto',
      };
    }
    return {
      ...edge,
      routing: 'orthogonal' as const,
      routingMode: 'manual' as const,
      points: parallelOrthogonalPoints(source, target, index, count),
    };
  });

  constructor() {
    effect(() => {
      const edge = this.edge();
      if (edge.selected) {
        void this.nodeService.bringToFront([], [edge.id]);
      }
    });
  }
}
