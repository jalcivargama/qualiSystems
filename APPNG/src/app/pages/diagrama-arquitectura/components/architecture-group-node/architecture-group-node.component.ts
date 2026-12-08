import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  NgDiagramGroupHighlightedDirective,
  NgDiagramNodeResizeAdornmentComponent,
  NgDiagramNodeSelectedDirective,
  NgDiagramPortComponent,
  type GroupNode,
  type NgDiagramGroupNodeTemplate,
} from 'ng-diagram';
import { Tooltip } from 'primeng/tooltip';
import type { ArchitectureGroupNodeData } from '../../models/architecture-diagram-view.models';
import { ArchitectureDiagramActions } from '../../services/architecture-diagram-actions';

@Component({
  selector: 'app-architecture-group-node',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgDiagramNodeResizeAdornmentComponent,
    NgDiagramNodeSelectedDirective,
    NgDiagramGroupHighlightedDirective,
    NgDiagramPortComponent,
    Tooltip,
  ],
  templateUrl: './architecture-group-node.component.html',
  styleUrl: './architecture-group-node.component.css',
})
export class ArchitectureGroupNodeComponent
  implements NgDiagramGroupNodeTemplate<ArchitectureGroupNodeData>
{
  private readonly actions = inject(ArchitectureDiagramActions);

  readonly node = input.required<GroupNode<ArchitectureGroupNodeData>>();

  readonly collapsed = computed(() => !!this.node().data.collapsed);
  readonly title = computed(() => this.node().data.name || this.node().data.label);
  readonly count = computed(() => this.node().data.componentCount);
  readonly hasMore = computed(() => this.node().data.hasMore === true);
  readonly loading = computed(() => this.node().data.loadMoreLoading === true);
  readonly isPrimary = computed(() => this.node().data.isPrimary === true);

  toggleCollapse(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.actions.toggleGroupCollapse(this.node().data.groupId);
  }

  loadMore(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.hasMore() || this.loading()) return;
    this.actions.loadMoreGroup(this.node().data.groupId);
  }
}
