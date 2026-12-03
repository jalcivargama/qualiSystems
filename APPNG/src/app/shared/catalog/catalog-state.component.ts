import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-catalog-state',
  templateUrl: './catalog-state.component.html',
  styleUrl: './catalog-state.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogStateComponent {
  readonly heading = input.required<string>();
  readonly detail = input<string | null>(null);
  readonly alert = input(false);
}
