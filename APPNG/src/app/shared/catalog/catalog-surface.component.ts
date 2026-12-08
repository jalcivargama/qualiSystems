import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-catalog-surface',
  templateUrl: './catalog-surface.component.html',
  styleUrl: './catalog-surface.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogSurfaceComponent {
  readonly busy = input(false);
}
