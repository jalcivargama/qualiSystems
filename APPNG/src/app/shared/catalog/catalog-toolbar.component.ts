import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { catalogCountLabel } from './catalog-count';

@Component({
  selector: 'app-catalog-toolbar',
  imports: [FormsModule, Button, InputText],
  templateUrl: './catalog-toolbar.component.html',
  styleUrl: './catalog-toolbar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogToolbarComponent {
  readonly shown = input(0);
  readonly total = input(0);
  readonly loading = input(false);
  readonly placeholder = input('Buscar registros…');
  readonly searchLabel = input('Buscar registros');
  readonly query = model('');
  readonly filtersActive = input(false);
  readonly cleared = output<void>();

  readonly hasQuery = computed(() => this.query().trim().length > 0);
  readonly canClear = computed(() => this.hasQuery() || this.filtersActive());
  readonly resultLabel = computed(() => catalogCountLabel(this.shown(), this.total()));

  clear(): void {
    this.query.set('');
    this.cleared.emit();
  }
}
