import { inject, Injectable } from '@angular/core';
import ELK, { type ElkExtendedEdge, type ElkNode } from 'elkjs/lib/elk.bundled.js';
import {
  NgDiagramModelService,
  NgDiagramService,
  NgDiagramViewportService,
  type Edge,
  type Node,
  type Point,
  type SelectionMovedEvent,
} from 'ng-diagram';
import {
  resolveElkOptions,
  type DiagramLayoutSettings,
} from './diagram-layout.config';

const elk = new ELK();

export interface DiagramLayoutResult {
  nodes: { id: string; position: Point }[];
  edges: {
    id: string;
    routingMode: 'manual' | 'auto';
    routing: 'orthogonal';
    points?: Point[];
  }[];
}

function portKey(nodeId: string, portId: string): string {
  return `${nodeId}:${portId}`;
}

/** Layout ELK: posiciones + rutas ortogonales (manual) para evitar atravesar nodos. */
export async function layoutWithElk(
  nodes: Node[],
  edges: Edge[],
  options: {
    elkOptions: Record<string, string>;
    rootNodeId?: string | null;
  }
): Promise<DiagramLayoutResult> {
  const ports = new Set<string>();
  const rootNodeId = options.rootNodeId ?? null;

  const children: ElkNode[] = nodes.map((node) => {
    const isRoot = rootNodeId != null && node.id === rootNodeId;
    return {
      id: node.id,
      width: node.size?.width ?? 0,
      height: node.size?.height ?? 0,
      layoutOptions: {
        portConstraints: 'FIXED_POS',
        ...(isRoot ? { 'elk.layered.layering.layerConstraint': 'FIRST' } : {}),
      },
      ports: (node.measuredPorts ?? []).map((port) => {
        ports.add(portKey(node.id, port.id));
        return {
          id: portKey(node.id, port.id),
          x: port.position?.x ?? 0,
          y: port.position?.y ?? 0,
          width: port.size?.width ?? 0,
          height: port.size?.height ?? 0,
        };
      }),
    };
  });

  const end = (nodeId: string, portId?: string) =>
    portId && ports.has(portKey(nodeId, portId)) ? portKey(nodeId, portId) : nodeId;

  const graph: ElkNode = {
    id: 'diagram-root',
    layoutOptions: options.elkOptions,
    children,
    edges: edges.map(
      (edge): ElkExtendedEdge => ({
        id: edge.id,
        sources: [end(edge.source, edge.sourcePort)],
        targets: [end(edge.target, edge.targetPort)],
      })
    ),
  };

  const result = await elk.layout(graph);
  const placed = new Map((result.children ?? []).map((child) => [child.id, child]));
  const routed = new Map((result.edges ?? []).map((edge) => [edge.id, edge]));

  return {
    nodes: nodes.map(({ id, position }) => ({
      id,
      position: {
        x: placed.get(id)?.x ?? position.x,
        y: placed.get(id)?.y ?? position.y,
      },
    })),
    edges: edges.map(({ id }) => {
      const section = routed.get(id)?.sections?.[0];
      if (!section) {
        return { id, routingMode: 'auto' as const, routing: 'orthogonal' as const };
      }
      return {
        id,
        routingMode: 'manual' as const,
        routing: 'orthogonal' as const,
        points: [section.startPoint, ...(section.bendPoints ?? []), section.endPoint],
      };
    }),
  };
}

/**
 * Layout scoped al diagrama (`providers` junto a `provideNgDiagram()`).
 * No usar `providedIn: 'root'`.
 */
@Injectable()
export class DiagramLayoutService {
  private readonly diagram = inject(NgDiagramService);
  private readonly modelService = inject(NgDiagramModelService);
  private readonly viewport = inject(NgDiagramViewportService);

  private busy = false;
  private rerun = false;
  private fitRequested = false;
  private generation = 0;
  private rootNodeId: string | null = null;
  private fitPadding = 48;
  private elkOptions = resolveElkOptions();

  /** Ajusta estrategia / raíz sin cambiar la base ELK aprobada salvo overrides explícitos. */
  configure(settings: DiagramLayoutSettings): void {
    this.rootNodeId = settings.rootNodeId ?? null;
    this.fitPadding = settings.fitPadding ?? 48;
    this.elkOptions = resolveElkOptions(settings);
  }

  /** Invalida layouts en curso (p. ej. al cambiar de modelo). */
  invalidate(): void {
    this.generation += 1;
    this.busy = false;
    this.rerun = false;
    this.fitRequested = false;
  }

  /** Distribuye nodos visibles. Si ya hay un layout en curso, fusiona en una reejecución. */
  async layout(fit = false): Promise<void> {
    this.fitRequested ||= fit;
    if (this.busy) {
      this.rerun = true;
      return;
    }
    this.busy = true;
    const gen = ++this.generation;
    try {
      do {
        this.rerun = false;
        await this.applyLayout();
        if (gen !== this.generation) {
          return;
        }
      } while (this.rerun);
      if (this.fitRequested && gen === this.generation) {
        this.fitRequested = false;
        await this.viewport.zoomToFit({ padding: this.fitPadding });
      }
    } finally {
      if (gen === this.generation) {
        this.busy = false;
      }
    }
  }

  /**
   * Tras arrastrar nodos, las aristas manuales de ELK quedan fijas.
   * Se liberan a routing auto para que sigan a los nodos.
   */
  releaseManualEdges(event: SelectionMovedEvent): void {
    const toAuto = new Map<string, { id: string; routingMode: 'auto' }>();
    for (const node of event.nodes) {
      for (const edge of this.modelService.getConnectedEdges(node.id)) {
        if (edge.routingMode === 'manual') {
          toAuto.set(edge.id, { id: edge.id, routingMode: 'auto' });
        }
      }
    }
    if (toAuto.size > 0) {
      void this.modelService.updateEdges([...toAuto.values()]);
    }
  }

  private async applyLayout(): Promise<void> {
    const model = this.modelService.getModel();
    const rootId = this.rootNodeId;
    const nodes = model
      .getNodes()
      .filter((node) => !node.computedHidden && !node.groupId)
      .sort((a, b) => {
        if (rootId == null) return 0;
        if (a.id === rootId) return -1;
        if (b.id === rootId) return 1;
        return 0;
      });
    const ids = new Set(nodes.map((node) => node.id));
    const edges = model.getEdges().filter((edge) => ids.has(edge.source) && ids.has(edge.target));

    const result = await layoutWithElk(nodes, edges, {
      elkOptions: this.elkOptions,
      rootNodeId: rootId,
    });

    await this.diagram.transaction(async () => {
      await this.modelService.updateNodes(result.nodes);
      await this.modelService.updateEdges(result.edges);
    });
  }
}
