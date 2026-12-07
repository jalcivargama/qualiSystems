import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { navIconPath } from '../icons/nav-icons';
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
  /** Clave del icono del sidebar (`NAV_ICONS`) para mantener paridad visual. */
  readonly icon = input<string>('');
  readonly count = input<number | null>(null);
  /** Si se informa, reemplaza el texto por defecto «N registros». */
  readonly countText = input<string | null>(null);
  readonly countLabel = computed(() => {
    const override = this.countText();
    if (override !== null && override !== undefined && override !== '') return override;
    const count = this.count();
    return count === null ? '' : catalogCountLabel(count);
  });
  readonly iconPath = computed(() => navIconPath(this.icon()));
}
