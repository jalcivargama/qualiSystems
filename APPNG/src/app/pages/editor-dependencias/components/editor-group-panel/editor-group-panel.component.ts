import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { ButtonDirective, ButtonIcon } from 'primeng/button';
import { Tooltip } from 'primeng/tooltip';
import { NavIconComponent } from '../../../../layout/nav-icon.component';
import type { ComponentType } from '../../../../modules/catalogo-principal/components/componentes/models/component.model';

export interface EditorGroupPanelMember {
  componentId: number;
  name: string;
  typeLabel: string;
  componentType: ComponentType;
  icon: string;
  acronym: string | null;
}

export interface EditorGroupPanelContext {
  groupId: number;
  name: string;
  members: EditorGroupPanelMember[];
}

@Component({
  selector: 'app-editor-group-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, ButtonIcon, Tooltip, NavIconComponent],
  templateUrl: './editor-group-panel.component.html',
  styleUrl: './editor-group-panel.component.css',
})
export class EditorGroupPanelComponent {
  readonly context = input.required<EditorGroupPanelContext>();
  readonly deleting = input(false);
  readonly removing = input(false);
  readonly loadingMembers = input(false);

  readonly remove = output<void>();
  readonly removeFromCanvas = output<void>();

  readonly memberCount = computed(() => this.context().members.length);
  readonly busy = computed(() => this.deleting() || this.removing());

  readonly countLabel = computed(() => {
    const count = this.memberCount();
    return count === 1 ? '1 componente' : `${count} componentes`;
  });

  onRemoveFromCanvas(): void {
    if (this.busy()) return;
    this.removeFromCanvas.emit();
  }

  onRemove(): void {
    if (this.busy()) return;
    this.remove.emit();
  }
}
