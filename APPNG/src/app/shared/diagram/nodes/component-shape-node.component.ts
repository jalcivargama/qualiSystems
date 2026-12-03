import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  NgDiagramNodeSelectedDirective,
  NgDiagramPortComponent,
  type NgDiagramNodeTemplate,
  type Node,
} from 'ng-diagram';
import type { DiagramNodeData } from '../models/diagram.models';

/** Nodo geométrico compartido (Sistema / API / BD / Infra / Genérico). */
@Component({
  selector: 'app-component-shape-node',
  imports: [NgDiagramPortComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [{ directive: NgDiagramNodeSelectedDirective, inputs: ['node'] }],
  host: {
    '[class.poc-node]': 'true',
    '[class.poc-node--external]': 'node().data.external',
    '[class.poc-node--selected]': 'node().selected',
    '[attr.data-type]': 'node().data.componentType',
  },
  template: `
    <svg class="poc-node__shape" [attr.viewBox]="viewBox()" aria-hidden="true" focusable="false">
      @switch (node().data.componentType) {
        @case ('SYSTEM') {
          <rect
            class="poc-node__fill"
            [attr.stroke-dasharray]="dash()"
            x="1.5"
            y="1.5"
            width="157"
            height="69"
            rx="8"
            ry="8"
          />
        }
        @case ('API') {
          <!-- Hexágono con caras planas arriba/abajo para anclar puertos -->
          <polygon
            class="poc-node__fill"
            [attr.stroke-dasharray]="dash()"
            points="24,2 136,2 158,36 136,70 24,70 2,36"
          />
        }
        @case ('DATABASE') {
          <!-- Cilindro más alto; solo elipse superior (sin banda media que cruza el texto) -->
          <path
            class="poc-node__fill"
            [attr.stroke-dasharray]="dash()"
            d="M14 18 v48 c0 10 31.4 18 72 18 s72-8 72-18 V18
               C158 8 125.4 2 86 2 S14 8 14 18 Z"
          />
          <ellipse class="poc-node__rim" cx="86" cy="18" rx="72" ry="14" />
        }
        @case ('INFRASTRUCTURE') {
          <rect
            class="poc-node__fill"
            [attr.stroke-dasharray]="dash()"
            x="1.5"
            y="1.5"
            width="157"
            height="69"
            rx="4"
            ry="4"
          />
          <line class="poc-node__rack" x1="14" y1="24" x2="146" y2="24" />
          <line class="poc-node__rack" x1="14" y1="40" x2="146" y2="40" />
          <line class="poc-node__rack" x1="14" y1="56" x2="146" y2="56" />
          <circle class="poc-node__led" cx="24" cy="16" r="2.5" />
          <circle class="poc-node__led" cx="24" cy="32" r="2.5" />
          <circle class="poc-node__led" cx="24" cy="48" r="2.5" />
        }
        @default {
          <rect
            class="poc-node__fill"
            [attr.stroke-dasharray]="dash()"
            x="1.5"
            y="1.5"
            width="157"
            height="69"
            rx="2"
            ry="2"
          />
        }
      }
    </svg>

    <div class="poc-node__content">
      <span class="poc-node__type">{{ node().data.typeLabel }}</span>
      <span class="poc-node__label">{{ node().data.label }}</span>
      @if (node().data.external) {
        <span class="poc-node__external">Externo</span>
      }
    </div>

    <ng-diagram-port id="port-top" type="both" side="top" />
    <ng-diagram-port id="port-right" type="both" side="right" />
    <ng-diagram-port id="port-bottom" type="both" side="bottom" />
    <ng-diagram-port id="port-left" type="both" side="left" />
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      width: 160px;
      height: 72px;
      background: transparent;
      border: none;
      box-shadow: none;
      color: var(--text);
      user-select: none;
    }

    :host([data-type='DATABASE']) {
      width: 172px;
      height: 92px;
    }

    :host.poc-node--selected,
    :host.ng-diagram-node-selected {
      outline: 2px solid color-mix(in srgb, var(--brand-primary) 35%, transparent);
      outline-offset: 3px;
      border-radius: 4px;
    }

    .poc-node__shape {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
      pointer-events: none;
    }

    .poc-node__fill {
      fill: var(--brand-primary-soft);
      stroke: var(--brand-primary);
      stroke-width: 1.75;
    }

    .poc-node__rim {
      fill: none;
      stroke: var(--brand-primary);
      stroke-width: 1.5;
    }

    .poc-node__rack {
      stroke: color-mix(in srgb, var(--brand-primary) 55%, var(--line));
      stroke-width: 1.25;
    }

    .poc-node__led {
      fill: var(--brand-primary);
      stroke: none;
    }

    :host([data-type='API']) .poc-node__fill {
      fill: color-mix(in srgb, var(--brand-secondary-soft) 85%, #fff);
      stroke: var(--brand-secondary-dark);
    }

    :host([data-type='DATABASE']) .poc-node__fill,
    :host([data-type='DATABASE']) .poc-node__rim {
      fill: color-mix(in srgb, var(--status-info) 10%, #fff);
      stroke: color-mix(in srgb, var(--status-info) 65%, var(--text));
    }

    :host([data-type='DATABASE']) .poc-node__rim {
      fill: none;
    }

    :host([data-type='GENERIC']) .poc-node__fill {
      fill: var(--wash);
      stroke: var(--text-muted);
    }

    :host([data-type='INFRASTRUCTURE']) .poc-node__fill {
      fill: color-mix(in srgb, var(--line-soft) 70%, #fff);
      stroke: var(--text-muted);
    }

    .poc-node__content {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      padding: 10px 22px 8px;
      text-align: center;
      pointer-events: none;
    }

    :host([data-type='DATABASE']) .poc-node__content {
      justify-content: center;
      padding: 22px 18px 12px;
    }

    .poc-node__type {
      font-size: 10px;
      font-weight: 500;
      line-height: 1.15;
      letter-spacing: 0.02em;
      color: var(--text-muted);
    }

    .poc-node__label {
      max-width: 100%;
      font-size: 12.5px;
      font-weight: 650;
      line-height: 1.2;
      color: var(--text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    :host([data-type='DATABASE']) .poc-node__label {
      font-size: 11.5px;
      line-height: 1.15;
      white-space: normal;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
    }

    .poc-node__external {
      margin-top: 1px;
      padding: 0 5px;
      border: 1px solid var(--brand-secondary);
      border-radius: 3px;
      font-size: 9px;
      font-weight: 600;
      line-height: 1.35;
      color: var(--brand-secondary-dark);
      background: color-mix(in srgb, var(--brand-secondary-soft) 80%, #fff);
    }

    :host ::ng-deep ng-diagram-port {
      opacity: 0;
      pointer-events: none;
    }
  `,
})
export class ComponentShapeNodeComponent implements NgDiagramNodeTemplate<DiagramNodeData> {
  readonly node = input.required<Node<DiagramNodeData>>();

  readonly viewBox = computed(() =>
    this.node().data.componentType === 'DATABASE' ? '0 0 172 92' : '0 0 160 72'
  );
  readonly dash = computed(() => (this.node().data.external ? '5 3.5' : null));
}
