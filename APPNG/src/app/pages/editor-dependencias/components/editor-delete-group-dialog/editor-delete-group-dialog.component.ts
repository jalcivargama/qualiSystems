import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';

@Component({
  selector: 'app-editor-delete-group-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Dialog, InputText, Button],
  templateUrl: './editor-delete-group-dialog.component.html',
  styleUrl: './editor-delete-group-dialog.component.css',
})
export class EditorDeleteGroupDialogComponent {
  readonly visible = input(false);
  readonly groupName = input('');
  readonly componentCount = input(0);
  /** true solo cuando nombre y conteo vienen del backend y son utilizables. */
  readonly ready = input(false);
  readonly loading = input(false);
  readonly deleting = input(false);
  readonly error = input('');

  readonly visibleChange = output<boolean>();
  readonly confirm = output<void>();
  readonly cancel = output<void>();

  readonly confirmationName = signal('');

  readonly nameMatches = computed(() => {
    const expected = this.groupName().trim();
    return expected.length > 0 && this.confirmationName().trim() === expected;
  });

  readonly canConfirm = computed(
    () =>
      this.ready()
      && !this.loading()
      && !this.deleting()
      && this.nameMatches(),
  );

  readonly countLabel = computed(() => {
    const count = this.componentCount();
    return count === 1 ? '1 componente' : `${count} componentes`;
  });

  private wasVisible = false;

  constructor() {
    effect(() => {
      const isVisible = this.visible();
      if (isVisible && !this.wasVisible) {
        this.confirmationName.set('');
      }
      if (!isVisible && this.wasVisible) {
        this.confirmationName.set('');
      }
      this.wasVisible = isVisible;
    });
  }

  onVisibleChange(value: boolean): void {
    this.visibleChange.emit(value);
    if (!value) {
      this.cancel.emit();
    }
  }

  onConfirm(): void {
    if (!this.canConfirm()) return;
    this.confirm.emit();
  }

  onCancel(): void {
    this.visibleChange.emit(false);
    this.cancel.emit();
  }
}
