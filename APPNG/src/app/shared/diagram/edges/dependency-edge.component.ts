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
  NgDiagramModelService,
  NgDiagramNodeService,
  type Edge,
  type NgDiagramEdgeTemplate,
} from 'ng-diagram';
import { Tooltip } from 'primeng/tooltip';
import type { DiagramEdgeData, DiagramNodeData } from '../models/diagram.models';
import { resolveRenderedDependencyEdge } from './dependency-edge.render';
import type { ParallelAnchorNode } from './floating-edges.utils';

const STROKE_DEFAULT = '#6b6570';
const STROKE_SELECTED = 'var(--brand-primary)';
const STROKE_DRAFT = 'var(--brand-primary)';
const STROKE_SAVING = 'var(--brand-primary-dark)';
const WIDTH_DEFAULT = 1.5;
const WIDTH_SELECTED = 2;
const WIDTH_DRAFT = 1.75;

/**
 * Arista de dependencia compartida.
 * Soporta floating + offset de paralelas y estados draft/saving del Editor.
 * Con parallelCount <= 1 conserva floating + orthogonal auto nativo (points intactos).
 */
@Component({
  selector: 'app-diagram-dependency-edge',
  imports: [NgDiagramBaseEdgeComponent, NgDiagramBaseEdgeLabelComponent, Tooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dependency-edge.component.html',
  styleUrl: './dependency-edge.component.css',
})
export class DependencyEdgeComponent implements NgDiagramEdgeTemplate<DiagramEdgeData> {
  private readonly nodeService = inject(NgDiagramNodeService);
  private readonly modelService = inject(NgDiagramModelService);

  readonly edge = input.required<Edge<DiagramEdgeData>>();

  readonly selected = computed(() => this.edge().selected === true);
  readonly status = computed(() => this.edge().data?.status ?? 'persisted');
  readonly isDraft = computed(() => this.status() === 'draft');
  readonly isSaving = computed(() => this.status() === 'saving');
  readonly label = computed(() => this.edge().data?.label?.trim() || '');
  /** Descripción de la dependencia específica; vacía ⇒ sin tooltip. */
  readonly descriptionTooltip = computed(
    () => this.edge().data?.description?.trim() || '',
  );
  readonly hasDescriptionTooltip = computed(() => this.descriptionTooltip().length > 0);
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

  /**
   * Path con anclajes separados solo cuando hay aristas paralelas.
   * Las simples deben conservar los points calculados por el routing auto.
   */
  readonly renderedEdge = computed(() => {
    const edge = this.edge();
    const count = edge.data?.parallelCount ?? 1;
    if (count > 1) {
      // Reactividad a resize/move de nodos (además de sourcePosition/targetPosition).
      this.modelService.nodes();
    }
    return resolveRenderedDependencyEdge(edge, {
      sourceNode: this.anchorNode(edge.source),
      targetNode: this.anchorNode(edge.target),
    });
  });

  constructor() {
    effect(() => {
      const edge = this.edge();
      if (edge.selected) {
        void this.nodeService.bringToFront([], [edge.id]);
      }
    });
  }

  private anchorNode(nodeId: string): ParallelAnchorNode | undefined {
    const node = this.modelService.getNodeById<DiagramNodeData>(nodeId);
    if (!node) return undefined;
    return {
      position: node.position,
      size: node.size,
      componentType: node.data?.componentType,
    };
  }
}
