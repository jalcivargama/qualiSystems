import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { catalogCountLabel } from './catalog-count';

@Component({
  selector: 'app-catalog-header',
  templateUrl: './catalog-header.component.html',
  styleUrl: './catalog-header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogHeaderComponent {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly count = input<number | null>(null);
  readonly countLabel = computed(() => {
    const count = this.count();
    return count === null ? '' : catalogCountLabel(count);
  });
}
