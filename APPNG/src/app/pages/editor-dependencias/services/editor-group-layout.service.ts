import { Injectable, inject } from '@angular/core';
import {
  NgDiagramModelService,
  type Node,
  type Size,
} from 'ng-diagram';
import {
  DIAGRAM_GROUP_PADDING,
  diagramEmptyGroupSize,
  diagramGroupContentTop,
  layoutGroupMembersByType,
  sizeFromMemberBounds,
} from '../../../shared/diagram/layout/group-members-layout';
import type { DiagramLayoutDirection } from '../../../shared/diagram/layout/diagram-layout.config';
import { EditorGroupMembershipService } from './editor-group-membership.service';

/**
 * Layout interno de grupos del Editor (one-shot).
 * No persiste membresía ni dispara HTTP.
 */
@Injectable()
export class EditorGroupLayoutService {
  private readonly modelService = inject(NgDiagramModelService);
  private readonly membership = inject(EditorGroupMembershipService);

  /**
   * Distribuye los hijos del grupo por tipo y ajusta el tamaño al contenido.
   * Respetar customSize si el grupo ya fue redimensionado manualmente.
   */
  async layoutGroupMembers(
    groupNodeId: string,
    direction: DiagramLayoutDirection,
    options: { respectCustomSize?: boolean } = {},
  ): Promise<void> {
    const group = this.modelService.getNodeById(groupNodeId);
    if (!group || !('isGroup' in group) || !group.isGroup) return;
    if (group.data && typeof group.data === 'object' && 'collapsed' in group.data && group.data.collapsed) {
      return;
    }

    const members = this.modelService
      .getChildren(groupNodeId)
      .filter((node) => !node.computedHidden);

    await this.membership.runSuppressed(async () => {
      if (members.length === 0) {
        await this.modelService.updateNode(groupNodeId, {
          size: diagramEmptyGroupSize(),
          autoSize: false,
        });
        return;
      }

      // Solo respetar tamaño si el usuario redimensionó (data.customSize).
      const customSize =
        options.respectCustomSize === true
          ? this.readManualCustomSize(group)
          : null;

      const probe = layoutGroupMembersByType({ members, direction });
      const size = sizeFromMemberBounds(probe.contentSize, customSize);
      const contentTop = diagramGroupContentTop();
      const usefulArea: Size = {
        width: Math.max(0, size.width - DIAGRAM_GROUP_PADDING * 2),
        height: Math.max(0, size.height - contentTop - 16),
      };
      const result = layoutGroupMembersByType({
        members,
        direction,
        usefulArea,
      });

      const origin = group.position;
      const updates = result.nodes.map((placed) => ({
        id: placed.id,
        position: {
          x: origin.x + DIAGRAM_GROUP_PADDING + placed.position.x,
          y: origin.y + contentTop + placed.position.y,
        },
      }));

      if (updates.length > 0) {
        await this.modelService.updateNodes(updates);
      }
      await this.modelService.updateNode(groupNodeId, {
        size,
        autoSize: false,
        resizable: true,
      });
    });
  }

  /** Reflow de todos los grupos expandidos (p. ej. cambio de orientación). */
  async layoutAllExpandedGroups(direction: DiagramLayoutDirection): Promise<void> {
    const groups = this.modelService
      .getModel()
      .getNodes()
      .filter((node) => 'isGroup' in node && node.isGroup && !this.isCollapsed(node));
    for (const group of groups) {
      await this.layoutGroupMembers(group.id, direction, { respectCustomSize: true });
    }
  }

  private isCollapsed(node: Node): boolean {
    return !!(
      node.data &&
      typeof node.data === 'object' &&
      'collapsed' in node.data &&
      (node.data as { collapsed?: boolean }).collapsed
    );
  }

  private readManualCustomSize(group: Node): Size | null {
    const data = group.data as { customSize?: Size } | undefined;
    if (data?.customSize?.width && data?.customSize?.height) {
      return { width: data.customSize.width, height: data.customSize.height };
    }
    return null;
  }

  /** Marca un tamaño manual tras resize del usuario (sin HTTP). */
  async markCustomSize(groupNodeId: string, size: Size): Promise<void> {
    const group = this.modelService.getNodeById(groupNodeId);
    if (!group?.data || typeof group.data !== 'object') return;
    await this.membership.runSuppressed(async () => {
      await this.modelService.updateNode(groupNodeId, {
        data: {
          ...(group.data as Record<string, unknown>),
          customSize: { width: size.width, height: size.height },
          expandedSize: { width: size.width, height: size.height },
        },
      });
    });
  }
}
