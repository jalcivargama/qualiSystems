import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Select } from 'primeng/select';
import {
  initializeModel,
  NgDiagramBackgroundComponent,
  NgDiagramComponent,
  NgDiagramEdgeTemplateMap,
  NgDiagramNodeTemplateMap,
  NgDiagramSelectionService,
  type SelectionMovedEvent,
} from 'ng-diagram';
import { createDiagramViewerConfig } from '../../shared/diagram/diagram-viewer.config';
import { provideDiagramEngine } from '../../shared/diagram/diagram.providers';
import { DependencyEdgeComponent } from '../../shared/diagram/edges/dependency-edge.component';
import { DiagramLayoutService } from '../../shared/diagram/layout/diagram-layout.service';
import {
  DIAGRAM_EDGE_TYPE,
  DIAGRAM_NODE_TYPE,
} from '../../shared/diagram/models/diagram.models';
import { ComponentShapeNodeComponent } from '../../shared/diagram/nodes/component-shape-node.component';
import { DiagramViewportToolbarComponent } from '../../shared/diagram/toolbar/diagram-viewport-toolbar.component';
import {
  createPocDiagramModel,
  POC_ROOT_ID,
  POC_SCENARIO_OPTIONS,
  type PocScenario,
} from './poc-data';

@Component({
  selector: 'app-diagram-poc',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NgDiagramComponent,
    NgDiagramBackgroundComponent,
    DiagramViewportToolbarComponent,
    Select,
  ],
  providers: [provideDiagramEngine()],
  templateUrl: './diagram-poc.component.html',
  styleUrl: './diagram-poc.component.css',
})
export class DiagramPocComponent {
  private readonly layoutService = inject(DiagramLayoutService);
  private readonly selection = inject(NgDiagramSelectionService);
  private readonly injector = inject(Injector);

  readonly ready = signal(false);
  readonly layoutBusy = signal(false);
  readonly scenario = signal<PocScenario>('normal');
  readonly scenarioOptions = POC_SCENARIO_OPTIONS;

  readonly nodeTemplateMap = new NgDiagramNodeTemplateMap([
    [DIAGRAM_NODE_TYPE, ComponentShapeNodeComponent],
  ]);

  readonly edgeTemplateMap = new NgDiagramEdgeTemplateMap([
    [DIAGRAM_EDGE_TYPE, DependencyEdgeComponent],
  ]);

  readonly model = signal(initializeModel(createPocDiagramModel('normal'), this.injector));
  readonly config = createDiagramViewerConfig();

  readonly selectedSummary = computed(() => {
    const { nodes, edges } = this.selection.selection();
    if (nodes.length === 0 && edges.length === 0) {
      return 'Sin selección';
    }
    const parts: string[] = [];
    if (nodes.length) {
      parts.push(`${nodes.length} nodo${nodes.length === 1 ? '' : 's'}`);
    }
    if (edges.length) {
      parts.push(`${edges.length} arista${edges.length === 1 ? '' : 's'}`);
    }
    return parts.join(' · ');
  });

  constructor() {
    this.layoutService.configure({
      strategy: 'layered-down',
      rootNodeId: POC_ROOT_ID,
      fitPadding: 48,
    });
  }

  async onDiagramInit(): Promise<void> {
    this.layoutBusy.set(true);
    try {
      await this.layoutService.layout(true);
      this.ready.set(true);
    } finally {
      this.layoutBusy.set(false);
    }
  }

  onSelectionMoved(event: SelectionMovedEvent): void {
    this.layoutService.releaseManualEdges(event);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    void this.selection.deselectAll();
  }

  async onScenarioChange(next: PocScenario): Promise<void> {
    if (next === this.scenario()) {
      return;
    }
    this.ready.set(false);
    this.layoutBusy.set(true);
    this.layoutService.invalidate();
    this.scenario.set(next);
    this.model.set(initializeModel(createPocDiagramModel(next), this.injector));
  }

  async resetLayout(): Promise<void> {
    this.layoutBusy.set(true);
    try {
      await this.layoutService.layout(true);
    } finally {
      this.layoutBusy.set(false);
    }
  }
}
