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
  type Edge,
  type GroupNode,
  type NgDiagramGroupNodeTemplate,
} from 'ng-diagram';
import {
  EDITOR_GROUP_COLLAPSED_SIZE,
  EDITOR_GROUP_SIZE,
  type EditorGroupData,
  type EditorReroutedEdgeInfo,
} from '../../models/editor-group.models';

type EdgeUpdate = Pick<Edge, 'id'> & Partial<Edge>;

function endpointPatch(
  endpoint: 'source' | 'target',
  nodeId: string,
  portId?: string,
): Partial<Edge> {
  return endpoint === 'source'
    ? { source: nodeId, sourcePort: portId }
    : { target: nodeId, targetPort: portId };
}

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
    const reroutedEdges = this.findBoundaryEdges(nestedChildIds, groupId);

    void this.diagramService.transaction(() => {
      void this.modelService.updateNodes(
        directChildren.map(({ id }) => ({ id, hidden: true })),
      );

      void this.modelService.updateEdges(
        reroutedEdges.map(({ edgeId, endpoint }) => ({
          id: edgeId,
          ...endpointPatch(endpoint, groupId),
        })),
      );

      void this.modelService.updateNode(groupId, {
        autoSize: false,
        size: EDITOR_GROUP_COLLAPSED_SIZE,
        data: {
          ...node.data,
          collapsed: true,
          expandedSize: node.size ?? { ...EDITOR_GROUP_SIZE },
          reroutedEdges,
        },
      });
    });
  }

  private expandGroup(): void {
    const node = this.node();
    const { expandedSize, reroutedEdges = [], ...data } = node.data;
    const restoreUpdates = this.buildRestoreUpdates(reroutedEdges, node.id);
    const directChildren = this.modelService.getChildren(node.id);

    void this.diagramService.transaction(() => {
      void this.modelService.updateEdges(restoreUpdates);
      void this.modelService.updateNodes(
        directChildren.map(({ id }) => ({ id, hidden: false })),
      );
      void this.modelService.updateNode(node.id, {
        autoSize: false,
        size: expandedSize ?? { ...EDITOR_GROUP_SIZE },
        data: { ...data, collapsed: false },
      });
    });
  }

  /**
   * Edges con exactamente un extremo dentro del grupo.
   * Soporta externos↔grupo, grupo↔grupo colapsados y múltiples edges paralelos.
   * Las relaciones internas se ocultan con los hijos (sin re-ruteo).
   */
  private findBoundaryEdges(
    childIdSet: Set<string>,
    groupId: string,
  ): EditorReroutedEdgeInfo[] {
    const reroutedEdges: EditorReroutedEdgeInfo[] = [];

    for (const edge of this.modelService.getModel().getEdges()) {
      const sourceIsChild = childIdSet.has(edge.source);
      const targetIsChild = childIdSet.has(edge.target);
      if (sourceIsChild === targetIsChild) continue;
      if (edge.source === groupId || edge.target === groupId) continue;

      reroutedEdges.push(
        sourceIsChild
          ? {
              edgeId: edge.id,
              endpoint: 'source',
              originalNodeId: edge.source,
              originalPortId: edge.sourcePort,
            }
          : {
              edgeId: edge.id,
              endpoint: 'target',
              originalNodeId: edge.target,
              originalPortId: edge.targetPort,
            },
      );
    }

    return reroutedEdges;
  }

  /**
   * Restaura endpoints solo si aún apuntan a este grupo
   * (permite expandir grupos en cualquier orden).
   */
  private buildRestoreUpdates(
    reroutedEdges: EditorReroutedEdgeInfo[],
    groupId: string,
  ): EdgeUpdate[] {
    const updates: EdgeUpdate[] = [];

    for (const {
      edgeId,
      endpoint,
      originalNodeId,
      originalPortId,
    } of reroutedEdges) {
      const edge = this.modelService.getEdgeById(edgeId);
      if (edge?.[endpoint] !== groupId) continue;

      updates.push({
        id: edgeId,
        ...endpointPatch(endpoint, originalNodeId, originalPortId),
      });
    }

    return updates;
  }
}
