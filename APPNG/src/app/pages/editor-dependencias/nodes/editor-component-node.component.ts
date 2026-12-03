import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import {
  NgDiagramNodeSelectedDirective,
  NgDiagramPortComponent,
  type NgDiagramNodeTemplate,
  type Node,
} from 'ng-diagram';
import { Tooltip } from 'primeng/tooltip';
import { NavIconComponent } from '../../../layout/nav-icon.component';
import { EditorCanvasSession } from '../editor-canvas-session.service';
import type { EditorNodeData } from '../editor-node.models';

/**
 * Plantilla de nodo exclusiva del Editor de Dependencias.
 * No sustituye ComponentShapeNodeComponent del Diagrama de Arquitectura.
 */
@Component({
  selector: 'app-editor-component-node',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NavIconComponent, NgDiagramPortComponent, Tooltip],
  hostDirectives: [{ directive: NgDiagramNodeSelectedDirective, inputs: ['node'] }],
  host: {
    '[class.editor-node]': 'true',
    '[class.editor-node--selected]': 'node().selected',
    '[class.editor-node--loading]': 'status() === "loading"',
    '[class.editor-node--error]': 'status() === "error"',
    '[attr.data-type]': 'node().data.componentType',
    '[attr.data-component-id]': 'node().data.componentId',
  },
  template: `
    <span class="editor-node__icon" [attr.data-type]="node().data.componentType" aria-hidden="true">
      <app-nav-icon [name]="node().data.icon" />
    </span>
    <span class="editor-node__copy">
      <span class="editor-node__name">{{ node().data.name }}</span>
      <span class="editor-node__meta">
        {{ node().data.typeLabel }}
        @if (node().data.acronym) {
          <span aria-hidden="true">·</span>
          <span>{{ node().data.acronym }}</span>
        }
        @if (status() === 'loading') {
          <span class="editor-node__status">Cargando…</span>
        }
        @if (status() === 'error') {
          <span class="editor-node__status editor-node__status--error">Error</span>
        }
      </span>
    </span>
    <button
      class="editor-node__action"
      type="button"
      data-no-drag="true"
      data-no-pan="true"
      [disabled]="status() === 'loading'"
      [attr.aria-label]="expandLabel()"
      pTooltip="Ver más dependencias"
      tooltipPosition="top"
      (click)="onExpand($event)"
      (pointerdown)="$event.stopPropagation()"
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        @if (status() === 'error') {
          <path d="M8 3.2v5.2M8 11.2h.01M8 2.8a5.2 5.2 0 1 0 .01 0" />
        } @else {
          <path d="M3.2 8h9.6M8 3.2v9.6" />
        }
      </svg>
    </button>
    <button
      class="editor-node__action editor-node__action--danger"
      type="button"
      data-no-drag="true"
      data-no-pan="true"
      [attr.aria-label]="'Quitar ' + node().data.name + ' del lienzo'"
      title="Quitar del lienzo"
      (click)="onRemove($event)"
      (pointerdown)="$event.stopPropagation()"
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8" />
      </svg>
    </button>

    <ng-diagram-port id="port-top" type="both" side="top" />
    <ng-diagram-port id="port-right" type="both" side="right" />
    <ng-diagram-port id="port-bottom" type="both" side="bottom" />
    <ng-diagram-port id="port-left" type="both" side="left" />
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 6px;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      padding: 8px 6px 8px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
      color: var(--text);
      box-shadow: 0 1px 2px color-mix(in srgb, var(--text) 6%, transparent);
    }

    :host.editor-node--selected,
    :host.ng-diagram-node-selected {
      border-color: color-mix(in srgb, var(--brand-primary) 55%, var(--line));
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand-primary) 18%, transparent);
    }

    :host.editor-node--loading {
      border-color: color-mix(in srgb, var(--brand-secondary) 40%, var(--line));
    }

    :host.editor-node--error {
      border-color: color-mix(in srgb, var(--status-danger, #b42318) 40%, var(--line));
    }

    .editor-node__icon {
      flex: none;
      width: 28px;
      height: 28px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--wash);
      color: var(--text-muted);
    }

    .editor-node__icon[data-type='SYSTEM'] {
      background: var(--brand-primary-soft);
      border-color: color-mix(in srgb, var(--brand-primary) 35%, var(--line));
      color: var(--brand-primary-dark);
    }

    .editor-node__icon[data-type='API'] {
      background: var(--brand-secondary-soft);
      border-color: color-mix(in srgb, var(--brand-secondary) 40%, var(--line));
      color: var(--brand-secondary-dark);
    }

    .editor-node__icon[data-type='DATABASE'] {
      background: color-mix(in srgb, var(--status-info) 12%, #fff);
      border-color: color-mix(in srgb, var(--status-info) 35%, var(--line));
      color: color-mix(in srgb, var(--status-info) 70%, var(--text));
    }

    .editor-node__icon[data-type='INFRASTRUCTURE'] {
      background: color-mix(in srgb, var(--line-soft) 70%, #fff);
      border-color: var(--line);
      color: var(--text-muted);
    }

    .editor-node__copy {
      min-width: 0;
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .editor-node__name {
      font-size: 13px;
      font-weight: 650;
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .editor-node__meta {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      line-height: 1.25;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .editor-node__status {
      color: var(--brand-secondary-dark);
      font-weight: 650;
    }

    .editor-node__status--error {
      color: var(--status-danger, #b42318);
    }

    .editor-node__action {
      flex: none;
      width: 26px;
      height: 26px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--text-muted);
      cursor: pointer;
    }

    .editor-node__action svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .editor-node__action:hover:not(:disabled) {
      background: var(--wash);
      border-color: var(--line);
      color: var(--text);
    }

    .editor-node__action:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .editor-node__action:focus-visible {
      outline: 2px solid var(--brand-primary);
      outline-offset: 1px;
    }

    .editor-node__action--danger:hover:not(:disabled) {
      color: var(--status-danger, #b42318);
      border-color: color-mix(in srgb, var(--status-danger, #b42318) 30%, var(--line));
    }
  `,
})
export class EditorComponentNodeComponent implements NgDiagramNodeTemplate<EditorNodeData> {
  private readonly session = inject(EditorCanvasSession);

  readonly node = input.required<Node<EditorNodeData>>();

  readonly status = computed(() => {
    const map = this.session.neighborhoodStatusMap();
    return map.get(this.node().data.componentId) ?? 'idle';
  });

  readonly expandLabel = computed(() => {
    const name = this.node().data.name;
    return this.status() === 'error'
      ? `Reintentar dependencias de ${name}`
      : 'Ver más dependencias';
  });

  onExpand(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.session.requestExpand(this.node().data.componentId);
  }

  onRemove(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.session.requestRemove(this.node().data.componentId);
  }
}
