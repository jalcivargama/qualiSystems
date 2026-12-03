import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { Tooltip } from 'primeng/tooltip';
import { NgDiagramViewportService } from 'ng-diagram';

/**
 * Controles de viewport reutilizables.
 * Debe vivir bajo el mismo `provideDiagramEngine()` que el `<ng-diagram>`.
 * Acciones extra (p. ej. selector de escenario) vía contenido proyectado.
 */
@Component({
  selector: 'app-diagram-viewport-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, ButtonIcon, ButtonLabel, Tooltip],
  templateUrl: './diagram-viewport-toolbar.component.html',
  styleUrl: './diagram-viewport-toolbar.component.css',
})
export class DiagramViewportToolbarComponent {
  private readonly viewport = inject(NgDiagramViewportService);

  readonly ready = input(false);
  readonly layoutBusy = input(false);

  readonly reset = output<void>();

  readonly zoomPercent = computed(() => Math.round(this.viewport.scale() * 100));

  async zoomIn(): Promise<void> {
    await this.viewport.zoom(1.2);
  }

  async zoomOut(): Promise<void> {
    await this.viewport.zoom(1 / 1.2);
  }

  async zoomToFit(): Promise<void> {
    await this.viewport.zoomToFit({ padding: 48 });
  }

  onReset(): void {
    this.reset.emit();
  }
}
