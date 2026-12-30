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
import { UppercaseInputDirective } from '../../../../shared/directives/uppercase-input.directive';
import { toCatalogUpperCase } from '../../../../shared/functions/input.functions';

const MAX_NAME_LENGTH = 200;

@Component({
  selector: 'app-editor-create-group-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Dialog, InputText, Button, UppercaseInputDirective],
  templateUrl: './editor-create-group-dialog.component.html',
  styleUrl: './editor-create-group-dialog.component.css',
})
export class EditorCreateGroupDialogComponent {
  readonly visible = input(false);
  readonly saving = input(false);
  readonly error = input('');

  readonly visibleChange = output<boolean>();
  readonly confirm = output<string>();
  readonly cancel = output<void>();

  readonly name = signal('');

  readonly canSubmit = computed(() => {
    const trimmed = toCatalogUpperCase(this.name()).trim();
    return trimmed.length > 0 && trimmed.length <= MAX_NAME_LENGTH && !this.saving();
  });

  readonly maxLength = MAX_NAME_LENGTH;

  private wasVisible = false;

  constructor() {
    // Cada apertura reinicia el formulario. Si la creación falla, visible
    // permanece true y el nombre se conserva para reintentar.
    effect(() => {
      const isVisible = this.visible();
      if (isVisible && !this.wasVisible) {
        this.name.set('');
      }
      if (!isVisible && this.wasVisible) {
        this.name.set('');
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

  onNameChange(value: string): void {
    this.name.set(toCatalogUpperCase(value));
  }

  onSubmit(): void {
    if (!this.canSubmit()) return;
    const name = toCatalogUpperCase(this.name()).trim();
    this.name.set(name);
    this.confirm.emit(name);
  }

  onCancel(): void {
    this.visibleChange.emit(false);
    this.cancel.emit();
  }
}
