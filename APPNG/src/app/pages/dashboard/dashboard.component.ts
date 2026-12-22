import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { DashboardResponse, DashboardService } from './dashboard.service';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dashboard = signal<DashboardResponse | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    this.loadDashboard();
  }

  loadDashboard(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.dashboard.set(null);
    this.dashboardService.getDashboard().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.loading.set(false);
        if (!isDashboardResponse(response)) {
          this.error.set('El dashboard recibió datos inválidos.');
          return;
        }
        this.dashboard.set(response);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('No fue posible cargar el dashboard. Intenta nuevamente.');
      },
    });
  }

  initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
  }
}

function isDashboardResponse(value: unknown): value is DashboardResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const data = value as Record<string, unknown>;
  const metrics = ['sistemas', 'sistemasexternos', 'sistemasinternos', 'sistemascriticos'];
  return metrics.every((key) => typeof data[key] === 'string' && data[key].trim().length > 0)
    && Array.isArray(data['sistemasasociados'])
    && data['sistemasasociados'].every((item: unknown) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const system = item as Record<string, unknown>;
      return typeof system['nombre'] === 'string' && typeof system['alias'] === 'string'
        && typeof system['criticidad'] === 'string';
    });
}
