import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  NgDiagramGroupHighlightedDirective,
  NgDiagramModelService,
  NgDiagramNodeResizeAdornmentComponent,
  NgDiagramNodeSelectedDirective,
  NgDiagramPortComponent,
  NgDiagramService,
  type GroupNode,
  type NgDiagramGroupNodeTemplate,
} from 'ng-diagram';
import {
  buildRestoreUpdates,
  endpointPatch,
  findBoundaryEdges,
} from '../../../../shared/diagram/groups/group-collapse.utils';
import {
  EDITOR_GROUP_COLLAPSED_SIZE,
  EDITOR_GROUP_SIZE,
  type EditorGroupData,
} from '../../models/editor-group.models';
import { refreshParallelEdgeStyles } from '../../services/editor-parallel-edges';

/**
 * Group nativo del Editor de Dependencias.
 * Colapso/expansión con re-ruteo visual temporal de edges de frontera.
 * Los IDs de negocio de las relaciones no se modifican.
 */
@Component({
  selector: 'app-editor-group-node',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgDiagramNodeResizeAdornmentComponent,
    NgDiagramNodeSelectedDirective,
    NgDiagramGroupHighlightedDirective,
    NgDiagramPortComponent,
  ],
  templateUrl: './editor-group-node.component.html',
  styleUrl: './editor-group-node.component.css',
})
export class EditorGroupNodeComponent implements NgDiagramGroupNodeTemplate<EditorGroupData> {
  private readonly modelService = inject(NgDiagramModelService);
  private readonly diagramService = inject(NgDiagramService);

  readonly node = input.required<GroupNode<EditorGroupData>>();

  readonly collapsed = computed(() => !!this.node().data.collapsed);

  readonly childCount = computed(() => {
    this.modelService.nodes();
    return this.modelService.getChildren(this.node().id).length;
  });

  readonly title = computed(() => this.node().data.name || this.node().data.label);

  toggleCollapse(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.collapsed()) {
      this.expandGroup();
    } else {
      this.collapseGroup();
    }
  }

  private collapseGroup(): void {
    const node = this.node();
    const groupId = node.id;
    const directChildren = this.modelService.getChildren(groupId);
    const nestedChildIds = new Set(
      this.modelService.getChildrenNested(groupId).map((child) => child.id),
    );
    const reroutedEdges = findBoundaryEdges(
      this.modelService.getModel().getEdges(),
      nestedChildIds,
      groupId,
    );

    const internalEdgeIds = this.modelService
      .getModel()
      .getEdges()
      .filter(
        (edge) =>
          nestedChildIds.has(edge.source) && nestedChildIds.has(edge.target),
      )
      .map((edge) => edge.id);

    void this.diagramService
      .transaction(() => {
        void this.modelService.updateNodes(
          directChildren.map(({ id }) => ({ id, hidden: true })),
        );

        if (internalEdgeIds.length > 0) {
          void this.modelService.updateEdges(
            internalEdgeIds.map((id) => ({ id, hidden: true })),
          );
        }

        void this.modelService.updateEdges(
          reroutedEdges.map(({ edgeId, endpoint }) => ({
            id: edgeId,
            routing: 'orthogonal' as const,
            routingMode: 'auto' as const,
            points: undefined,
            ...endpointPatch(endpoint, groupId),
          })),
        );

        void this.modelService.updateNode(groupId, {
          autoSize: false,
          size: { ...EDITOR_GROUP_COLLAPSED_SIZE },
          data: {
            ...node.data,
            collapsed: true,
            expandedSize: node.size ?? { ...EDITOR_GROUP_SIZE },
            reroutedEdges,
          },
        });
      })
      .then(() => refreshParallelEdgeStyles(this.modelService));
  }

  private expandGroup(): void {
    const node = this.node();
    const { expandedSize, reroutedEdges = [], ...data } = node.data;
    const restoreUpdates = buildRestoreUpdates(
      (edgeId) => this.modelService.getEdgeById(edgeId),
      reroutedEdges,
      node.id,
    );
    const directChildren = this.modelService.getChildren(node.id);

    const nestedChildIds = new Set(
      this.modelService.getChildrenNested(node.id).map((child) => child.id),
    );
    const internalEdgeIds = this.modelService
      .getModel()
      .getEdges()
      .filter(
        (edge) =>
          nestedChildIds.has(edge.source) && nestedChildIds.has(edge.target),
      )
      .map((edge) => edge.id);

    void this.diagramService
      .transaction(() => {
        void this.modelService.updateEdges(
          restoreUpdates.map((update) => ({
            ...update,
            routing: 'orthogonal' as const,
            routingMode: 'auto' as const,
            points: undefined,
            sourcePort: undefined,
            targetPort: undefined,
          })),
        );
        if (internalEdgeIds.length > 0) {
          void this.modelService.updateEdges(
            internalEdgeIds.map((id) => ({ id, hidden: false })),
          );
        }
        void this.modelService.updateNodes(
          directChildren.map(({ id }) => ({ id, hidden: false })),
        );
        void this.modelService.updateNode(node.id, {
          autoSize: false,
          size: expandedSize ?? { ...EDITOR_GROUP_SIZE },
          resizable: true,
          data: { ...data, collapsed: false },
        });
      })
      .then(() => refreshParallelEdgeStyles(this.modelService));
  }
}
