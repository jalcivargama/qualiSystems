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
