import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import {
  NgDiagramGroupsService,
  NgDiagramModelService,
  type GroupMembershipChangedEvent,
  type Node,
} from 'ng-diagram';
import { firstValueFrom, Subject } from 'rxjs';
import { ToastService } from '../../../core/toast.service';
import { ComponentGroupsService } from '../../../modules/catalogo-principal/components/component-groups/component-groups.service';
import { parseEditorGroupId } from '../models/editor-group.models';
import { EDITOR_NODE_TYPE, type EditorNodeData } from '../models/editor-node.models';
import { EditorCanvasSession } from './editor-canvas-session.service';

export type MembershipChangeKind = 'assign' | 'unassign' | 'reassign' | 'noop';

export interface MembershipIntent {
  componentId: number;
  nodeId: string;
  fromGroupId: number | null;
  toGroupId: number | null;
  kind: MembershipChangeKind;
}

/**
 * Persiste asignación/desasignación/reasignación tras drag-and-drop.
 * Deduplica eventos del mismo gesto y evita PUT en operaciones programáticas.
 */
@Injectable()
export class EditorGroupMembershipService {
  private readonly groupsApi = inject(ComponentGroupsService);
  private readonly groupsService = inject(NgDiagramGroupsService);
  private readonly modelService = inject(NgDiagramModelService);
  private readonly session = inject(EditorCanvasSession);
  private readonly toast = inject(ToastService);

  /** Cuando es > 0, groupMembershipChanged no dispara HTTP. */
  private suppressDepth = 0;
  private readonly inFlight = new Set<number>();
  private readonly pendingByComponent = new Map<number, MembershipIntent>();
  private flushScheduled = false;

  readonly syncing = signal(false);
  /** Emite groupIds afectados tras un PUT exitoso. */
  readonly membershipPersisted$ = new Subject<number[]>();

  beginSuppress(): void {
    this.suppressDepth += 1;
  }

  endSuppress(): void {
    this.suppressDepth = Math.max(0, this.suppressDepth - 1);
  }

  async runSuppressed<T>(fn: () => Promise<T>): Promise<T> {
    this.beginSuppress();
    try {
      return await fn();
    } finally {
      this.endSuppress();
    }
  }

  get isSuppressed(): boolean {
    return this.suppressDepth > 0;
  }

  onMembershipChanged(event: GroupMembershipChangedEvent): void {
    if (this.isSuppressed) return;

    const intents = this.collectIntents(event);
    for (const intent of intents) {
      if (intent.kind === 'noop') continue;
      this.pendingByComponent.set(intent.componentId, intent);
    }

    this.scheduleFlush();
  }

  /**
   * Une un nodo de paleta a un grupo bajo el puntero sin HTTP
   * cuando la pertenencia ya está persistida, o con HTTP si es asignación nueva.
   */
  async joinDroppedComponent(
    nodeId: string,
    componentId: number,
    targetGroupNodeId: string | null,
    options: { persist: boolean; persistedGroupId: number | null } = {
      persist: true,
      persistedGroupId: null,
    },
  ): Promise<void> {
    if (!targetGroupNodeId) return;

    const targetGroupId = parseEditorGroupId(targetGroupNodeId);
    if (targetGroupId == null) return;

    await this.runSuppressed(async () => {
      await this.groupsService.addToGroup(targetGroupNodeId, [nodeId]);
    });

    this.session.setPersistedGroupId(componentId, targetGroupId);

    if (!options.persist) return;
    if (options.persistedGroupId === targetGroupId) return;

    await this.persistIntent({
      componentId,
      nodeId,
      fromGroupId: options.persistedGroupId,
      toGroupId: targetGroupId,
      kind: options.persistedGroupId == null ? 'assign' : 'reassign',
    });
  }

  private collectIntents(event: GroupMembershipChangedEvent): MembershipIntent[] {
    const intents: MembershipIntent[] = [];
    const seen = new Set<string>();

    for (const { targetGroup, nodes } of event.grouped) {
      const toGroupId = parseEditorGroupId(targetGroup.id);
      if (toGroupId == null) continue;

      for (const node of nodes) {
        if (!this.isComponentNode(node)) continue;
        const componentId = (node.data as EditorNodeData).componentId;
        const fromGroupId = this.session.getPersistedGroupId(componentId);
        const kind: MembershipChangeKind =
          fromGroupId == null
            ? 'assign'
            : fromGroupId === toGroupId
              ? 'noop'
              : 'reassign';

        const key = `${componentId}->${toGroupId}`;
        if (seen.has(key)) continue;
        seen.add(key);

        intents.push({
          componentId,
          nodeId: node.id,
          fromGroupId,
          toGroupId,
          kind,
        });
      }
    }

    for (const node of event.ungrouped) {
      if (!this.isComponentNode(node)) continue;
      const componentId = (node.data as EditorNodeData).componentId;
      // Si el mismo gesto también lo agrupó en otro destino, la reasignación gana.
      if (intents.some((intent) => intent.componentId === componentId && intent.toGroupId != null)) {
        continue;
      }

      const fromGroupId = this.session.getPersistedGroupId(componentId);
      if (fromGroupId == null) continue;

      intents.push({
        componentId,
        nodeId: node.id,
        fromGroupId,
        toGroupId: null,
        kind: 'unassign',
      });
    }

    return intents;
  }

  private scheduleFlush(): void {
    if (this.flushScheduled) return;
    this.flushScheduled = true;
    queueMicrotask(() => {
      this.flushScheduled = false;
      void this.flushPending();
    });
  }

  private async flushPending(): Promise<void> {
    if (this.pendingByComponent.size === 0) return;
    const batch = [...this.pendingByComponent.values()];
    this.pendingByComponent.clear();

    for (const intent of batch) {
      await this.persistIntent(intent);
    }
  }

  private async persistIntent(intent: MembershipIntent): Promise<void> {
    if (intent.kind === 'noop') return;
    if (this.inFlight.has(intent.componentId)) return;

    this.inFlight.add(intent.componentId);
    this.syncing.set(true);

    const affectedGroupIds: number[] = [];
    try {
      if (intent.toGroupId != null) {
        // Reasignación y asignación: un solo PUT al destino.
        await firstValueFrom(
          this.groupsApi.updateGroupComponents(intent.toGroupId, {
            agregarComponentes: [intent.componentId],
            removerComponentes: [],
          }),
        );
        this.session.setPersistedGroupId(intent.componentId, intent.toGroupId);
        affectedGroupIds.push(intent.toGroupId);
        if (intent.fromGroupId != null) affectedGroupIds.push(intent.fromGroupId);
      } else if (intent.fromGroupId != null) {
        await firstValueFrom(
          this.groupsApi.updateGroupComponents(intent.fromGroupId, {
            agregarComponentes: [],
            removerComponentes: [intent.componentId],
          }),
        );
        this.session.setPersistedGroupId(intent.componentId, null);
        affectedGroupIds.push(intent.fromGroupId);
      }
      if (affectedGroupIds.length > 0) {
        this.membershipPersisted$.next([...new Set(affectedGroupIds)]);
      }
    } catch (error: unknown) {
      await this.rollbackVisual(intent);
      this.toast.error('No se pudo actualizar la pertenencia del grupo', this.resolveError(error));
    } finally {
      this.inFlight.delete(intent.componentId);
      this.syncing.set(this.inFlight.size > 0);
    }
  }

  private async rollbackVisual(intent: MembershipIntent): Promise<void> {
    await this.runSuppressed(async () => {
      const current = this.modelService.getNodeById(intent.nodeId);
      if (!current) return;

      if (intent.fromGroupId != null) {
        const fromNodeId = this.session.getGroupNodeId(intent.fromGroupId);
        if (fromNodeId) {
          await this.groupsService.addToGroup(fromNodeId, [intent.nodeId]);
          return;
        }
      }

      const currentGroupNodeId = current.groupId;
      if (currentGroupNodeId) {
        await this.groupsService.removeFromGroup(currentGroupNodeId, [intent.nodeId]);
      }
    });
  }

  private isComponentNode(node: Node): node is Node<EditorNodeData> {
    return node.type === EDITOR_NODE_TYPE && typeof (node.data as EditorNodeData)?.componentId === 'number';
  }

  private resolveError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const msg = (error.error as { msg?: string } | null)?.msg;
      if (typeof msg === 'string' && msg.trim()) return msg.trim();
      if (error.status === 0) return 'No fue posible conectar con el servicio.';
      if (error.status === 404) return 'El grupo o el componente ya no existe.';
      if (error.status === 409) return 'Conflicto al actualizar la pertenencia.';
    }
    return 'Intenta de nuevo.';
  }
}
