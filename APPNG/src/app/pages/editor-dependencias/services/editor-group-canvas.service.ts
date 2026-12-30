import { Injectable, inject } from '@angular/core';
import {
  NgDiagramGroupsService,
  NgDiagramModelService,
  type GroupNode,
  type Node,
  type Point,
} from 'ng-diagram';
import type { CatalogComponent } from '../../../modules/catalogo-principal/components/componentes/models/component.model';
import type { ComponentGroupMember } from '../../../modules/catalogo-principal/components/component-groups/models/component-group.model';
import {
  diagramEmptyGroupSize,
} from '../../../shared/diagram/layout/group-members-layout';
import type { DiagramLayoutDirection } from '../../../shared/diagram/layout/diagram-layout.config';
import {
  EDITOR_COMPONENT_TYPE_LABELS,
  editorDisplayAcronym,
  editorTypeIcon,
  editorTypeLabel,
  toDiagramComponentType,
} from '../models/editor-component-type';
import {
  EDITOR_GROUP_TYPE,
  editorGroupId,
  type EditorGroupData,
} from '../models/editor-group.models';
import {
  buildEditorNodeData,
  EDITOR_NODE_TYPE,
  editorNodeId,
  editorNodeSizeForType,
  type EditorNodeData,
} from '../models/editor-node.models';
import { EditorCanvasSession } from './editor-canvas-session.service';
import { shouldRetainComponentAfterGroupRemoval } from './editor-group-canvas-removal.logic';
import { EditorGroupLayoutService } from './editor-group-layout.service';
import { EditorGroupMembershipService } from './editor-group-membership.service';
import type { CatalogLookup } from './editor-neighborhood.loader';
import { EditorNeighborhoodLoader } from './editor-neighborhood.loader';

@Injectable()
export class EditorGroupCanvasService {
  private readonly modelService = inject(NgDiagramModelService);
  private readonly groupsService = inject(NgDiagramGroupsService);
  private readonly session = inject(EditorCanvasSession);
  private readonly membership = inject(EditorGroupMembershipService);
  private readonly neighborhoodLoader = inject(EditorNeighborhoodLoader);
  private readonly groupLayout = inject(EditorGroupLayoutService);

  buildEmptyGroupNode(
    groupId: number,
    name: string,
    position: Point,
  ): GroupNode<EditorGroupData> {
    const size = diagramEmptyGroupSize();
    return {
      id: editorGroupId(groupId),
      type: EDITOR_GROUP_TYPE,
      isGroup: true,
      highlighted: false,
      position,
      size: { width: size.width, height: size.height },
      autoSize: false,
      resizable: true,
      rotatable: false,
      data: {
        label: name,
        groupId,
        name,
        collapsed: false,
      },
    };
  }

  async addEmptyGroup(groupId: number, name: string, position: Point): Promise<string> {
    const node = this.buildEmptyGroupNode(groupId, name, position);
    await this.membership.runSuppressed(async () => {
      await this.modelService.addNodes([node], { waitForMeasurements: true });
    });
    this.session.registerGroup(groupId, node.id);
    return node.id;
  }

  /**
   * Incorpora un grupo existente y sus miembros al lienzo.
   * Reutiliza nodos presentes, los reubica con layout por tipo y no hace PUT de asignación.
   */
  async loadExistingGroup(params: {
    groupId: number;
    name: string;
    position: Point;
    members: ComponentGroupMember[];
    catalog: CatalogLookup;
    catalogById: Map<number, CatalogComponent>;
    direction: DiagramLayoutDirection;
  }): Promise<string> {
    const { groupId, name, position, members, catalog, catalogById, direction } = params;
    const groupNodeId = editorGroupId(groupId);

    return this.membership.runSuppressed(async () => {
      if (!this.session.hasGroup(groupId)) {
        await this.modelService.addNodes(
          [this.buildEmptyGroupNode(groupId, name, position)],
          { waitForMeasurements: true },
        );
        this.session.registerGroup(groupId, groupNodeId);
      }

      const memberIds: number[] = [];
      const nodesToAdd: Node<EditorNodeData>[] = [];
      const nodeIdsToJoin: string[] = [];

      const validMembers = members.filter((member) => {
        const id = member.componentId;
        return id != null && Number.isFinite(id);
      });

      for (const member of validMembers) {
        const componentId = member.componentId!;
        memberIds.push(componentId);
        this.session.setPersistedGroupId(componentId, groupId);

        const existingNodeId = this.session.getNodeId(componentId);
        if (existingNodeId) {
          nodeIdsToJoin.push(existingNodeId);
          continue;
        }

        const built = this.buildMemberNode(member, catalogById, position);
        if (!built) continue;
        nodesToAdd.push(built);
        nodeIdsToJoin.push(built.id);
        this.session.registerNode(componentId, built.id);
      }

      if (nodesToAdd.length > 0) {
        await this.modelService.addNodes(nodesToAdd, { waitForMeasurements: true });
      }

      if (nodeIdsToJoin.length > 0) {
        await this.groupsService.addToGroup(groupNodeId, nodeIdsToJoin);
      }

      // Distribución one-shot; reubica también miembros reutilizados.
      await this.groupLayout.layoutGroupMembers(groupNodeId, direction);

      const presentIds = this.session.nodeIds()
        .map((nodeId) => this.session.getComponentIdByNodeId(nodeId))
        .filter((id): id is number => id != null);
      const relationScope = [...new Set([...memberIds, ...presentIds])];
      await this.neighborhoodLoader.loadRelationsAmongPresent(relationScope, catalog);

      return groupNodeId;
    });
  }

  /**
   * Retira un grupo de la sesión visual sin mutar catálogo ni membresía persistida.
   * Conserva componentes con presencia independiente u otro grupo aún visible.
   */
  async removeGroupFromCanvas(groupId: number): Promise<{
    groupNodeId: string | null;
    removedComponentIds: number[];
    retainedComponentIds: number[];
    removedEdgeIds: string[];
    removedNodeIds: string[];
  }> {
    const groupNodeId = this.session.getGroupNodeId(groupId) ?? editorGroupId(groupId);
    const groupNode = this.modelService.getNodeById(groupNodeId);
    if (!this.session.hasGroup(groupId) && !groupNode) {
      return {
        groupNodeId: null,
        removedComponentIds: [],
        retainedComponentIds: [],
        removedEdgeIds: [],
        removedNodeIds: [],
      };
    }

    const remainingGroupIds = new Set(
      this.session.groupIds().filter((id) => id !== groupId),
    );
    const children = this.modelService
      .getChildrenNested(groupNodeId)
      .filter((node) => node.type === EDITOR_NODE_TYPE);

    const removedComponentIds: number[] = [];
    const retainedComponentIds: number[] = [];
    const retainedNodeIds: string[] = [];
    const removedMemberNodeIds: string[] = [];

    for (const child of children) {
      const componentId =
        this.session.getComponentIdByNodeId(child.id)
        ?? (child.data as EditorNodeData | undefined)?.componentId;
      if (componentId == null || !Number.isFinite(componentId)) {
        removedMemberNodeIds.push(child.id);
        continue;
      }

      const retain = shouldRetainComponentAfterGroupRemoval({
        independent: this.session.isCanvasIndependent(componentId),
        persistedGroupId: this.session.getPersistedGroupId(componentId),
        remainingGroupIds,
        removedGroupId: groupId,
      });

      if (retain) {
        retainedComponentIds.push(componentId);
        retainedNodeIds.push(child.id);
      } else {
        removedComponentIds.push(componentId);
        removedMemberNodeIds.push(child.id);
      }
    }

    const removedEdgeIds = new Set<string>();

    await this.membership.runSuppressed(async () => {
      if (retainedNodeIds.length > 0) {
        await this.groupsService.removeFromGroup(groupNodeId, retainedNodeIds);
        await this.modelService.updateNodes(
          retainedNodeIds.map((id) => ({ id, hidden: false })),
        );

        for (const componentId of retainedComponentIds) {
          const persistedGroupId = this.session.getPersistedGroupId(componentId);
          if (
            persistedGroupId == null
            || persistedGroupId === groupId
            || !this.session.hasGroup(persistedGroupId)
          ) {
            continue;
          }
          const remainingGroupNodeId = this.session.getGroupNodeId(persistedGroupId);
          const nodeId = this.session.getNodeId(componentId);
          if (remainingGroupNodeId && nodeId) {
            await this.groupsService.addToGroup(remainingGroupNodeId, [nodeId]);
          }
        }
      }

      for (const componentId of removedComponentIds) {
        for (const edgeId of this.session.unregisterNode(componentId)) {
          removedEdgeIds.add(edgeId);
        }
      }

      this.session.unregisterGroup(groupId);

      if (removedEdgeIds.size > 0) {
        await this.modelService.deleteEdges([...removedEdgeIds]).catch(() => undefined);
      }

      const nodesToDelete = [...new Set([...removedMemberNodeIds, groupNodeId])];
      if (nodesToDelete.length > 0) {
        await this.modelService.deleteNodes(nodesToDelete).catch(() => undefined);
      }
    });

    return {
      groupNodeId,
      removedComponentIds,
      retainedComponentIds,
      removedEdgeIds: [...removedEdgeIds],
      removedNodeIds: [...removedMemberNodeIds, groupNodeId],
    };
  }

  private buildMemberNode(
    member: ComponentGroupMember,
    catalogById: Map<number, CatalogComponent>,
    groupPosition: Point,
  ): Node<EditorNodeData> | null {
    const componentId = member.componentId;
    if (componentId == null) return null;

    const catalogRow = catalogById.get(componentId) ?? member;
    const name = String(catalogRow.name ?? member.name ?? '').trim() || 'Sin nombre';
    const rawType = String(catalogRow.componentType ?? member.componentType ?? '')
      .trim()
      .toUpperCase();
    if (!(rawType in EDITOR_COMPONENT_TYPE_LABELS)) return null;
    const catalogType = rawType as keyof typeof EDITOR_COMPONENT_TYPE_LABELS;
    const componentType = toDiagramComponentType(catalogType);

    const size = editorNodeSizeForType(componentType);
    return {
      id: editorNodeId(componentId),
      type: EDITOR_NODE_TYPE,
      position: { x: groupPosition.x + 24, y: groupPosition.y + 72 },
      size: { width: size.width, height: size.height },
      autoSize: false,
      resizable: false,
      rotatable: false,
      data: buildEditorNodeData({
        componentId,
        name,
        typeLabel: editorTypeLabel(catalogType),
        componentType,
        acronym: editorDisplayAcronym(name, catalogRow.acronym ?? member.acronym),
        icon: editorTypeIcon(catalogType),
      }),
    };
  }
}
