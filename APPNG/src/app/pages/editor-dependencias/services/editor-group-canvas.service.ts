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
  EDITOR_COMPONENT_TYPE_LABELS,
  editorDisplayAcronym,
  editorTypeIcon,
  editorTypeLabel,
} from '../models/editor-component-type';
import {
  EDITOR_GROUP_SIZE,
  EDITOR_GROUP_TYPE,
  editorGroupId,
  type EditorGroupData,
} from '../models/editor-group.models';
import {
  EDITOR_NODE_SIZE,
  EDITOR_NODE_TYPE,
  editorNodeId,
  type EditorNodeData,
} from '../models/editor-node.models';
import { EditorCanvasSession } from './editor-canvas-session.service';
import { EditorGroupMembershipService } from './editor-group-membership.service';
import type { CatalogLookup } from './editor-neighborhood.loader';
import { EditorNeighborhoodLoader } from './editor-neighborhood.loader';

const MEMBER_GAP_X = 24;
const MEMBER_GAP_Y = 20;
const GROUP_PADDING = 24;
const HEADER_OFFSET = 56;

@Injectable()
export class EditorGroupCanvasService {
  private readonly modelService = inject(NgDiagramModelService);
  private readonly groupsService = inject(NgDiagramGroupsService);
  private readonly session = inject(EditorCanvasSession);
  private readonly membership = inject(EditorGroupMembershipService);
  private readonly neighborhoodLoader = inject(EditorNeighborhoodLoader);

  buildEmptyGroupNode(
    groupId: number,
    name: string,
    position: Point,
  ): GroupNode<EditorGroupData> {
    return {
      id: editorGroupId(groupId),
      type: EDITOR_GROUP_TYPE,
      isGroup: true,
      highlighted: false,
      position,
      size: { width: EDITOR_GROUP_SIZE.width, height: EDITOR_GROUP_SIZE.height },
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
   * Reutiliza nodos presentes; no hace PUT de asignación.
   */
  async loadExistingGroup(params: {
    groupId: number;
    name: string;
    position: Point;
    members: ComponentGroupMember[];
    catalog: CatalogLookup;
    catalogById: Map<number, CatalogComponent>;
  }): Promise<string> {
    const { groupId, name, position, members, catalog, catalogById } = params;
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

      for (const [index, member] of validMembers.entries()) {
        const componentId = member.componentId!;
        memberIds.push(componentId);
        this.session.setPersistedGroupId(componentId, groupId);

        const existingNodeId = this.session.getNodeId(componentId);
        if (existingNodeId) {
          nodeIdsToJoin.push(existingNodeId);
          continue;
        }

        const built = this.buildMemberNode(member, catalogById, position, index, validMembers.length);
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

      await this.fitGroupToChildren(groupNodeId);

      // Relaciones entre miembros y cualquier otro componente ya presente.
      const presentIds = this.session.nodeIds()
        .map((nodeId) => this.session.getComponentIdByNodeId(nodeId))
        .filter((id): id is number => id != null);
      const relationScope = [...new Set([...memberIds, ...presentIds])];
      await this.neighborhoodLoader.loadRelationsAmongPresent(relationScope, catalog);

      return groupNodeId;
    });
  }

  async fitGroupToChildren(groupNodeId: string, padding = GROUP_PADDING): Promise<void> {
    const children = this.modelService
      .getChildren(groupNodeId)
      .filter((node) => !node.computedHidden && node.measuredBounds);
    if (children.length === 0) return;

    const bounds = this.modelService.computePartsBounds(children, []);
    await this.modelService.updateNode(groupNodeId, {
      position: {
        x: bounds.x - padding,
        y: bounds.y - padding - 8,
      },
      size: {
        width: Math.max(EDITOR_GROUP_SIZE.width, bounds.width + 2 * padding),
        height: Math.max(EDITOR_GROUP_SIZE.height, bounds.height + 2 * padding + 16),
      },
      autoSize: false,
    });
  }

  private buildMemberNode(
    member: ComponentGroupMember,
    catalogById: Map<number, CatalogComponent>,
    groupPosition: Point,
    index: number,
    total: number,
  ): Node<EditorNodeData> | null {
    const componentId = member.componentId;
    if (componentId == null) return null;

    const catalogRow = catalogById.get(componentId) ?? member;
    const name = String(catalogRow.name ?? member.name ?? '').trim() || 'Sin nombre';
    const componentType = String(catalogRow.componentType ?? member.componentType ?? '')
      .trim()
      .toUpperCase() as EditorNodeData['componentType'];
    if (!(componentType in EDITOR_COMPONENT_TYPE_LABELS)) return null;

    const cols = Math.max(1, Math.ceil(Math.sqrt(total)));
    const col = index % cols;
    const row = Math.floor(index / cols);

    return {
      id: editorNodeId(componentId),
      type: EDITOR_NODE_TYPE,
      position: {
        x: groupPosition.x + GROUP_PADDING + col * (EDITOR_NODE_SIZE.width + MEMBER_GAP_X),
        y: groupPosition.y + HEADER_OFFSET + row * (EDITOR_NODE_SIZE.height + MEMBER_GAP_Y),
      },
      size: { width: EDITOR_NODE_SIZE.width, height: EDITOR_NODE_SIZE.height },
      autoSize: false,
      resizable: false,
      rotatable: false,
      data: {
        label: name,
        componentId,
        name,
        typeLabel: editorTypeLabel(componentType),
        componentType,
        acronym: editorDisplayAcronym(name, catalogRow.acronym ?? member.acronym),
        icon: editorTypeIcon(componentType),
      },
    };
  }
}
