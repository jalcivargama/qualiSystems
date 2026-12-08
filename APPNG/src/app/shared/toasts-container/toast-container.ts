import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ToastService, ToastType } from '../../core/toast.service';
import { environment } from '../../../environments/environment';
import { NAV_ICONS, TOAST_ICONS } from '../icons/nav-icons';

@Component({
  selector: 'app-toast-container',
  imports: [],
  templateUrl: './toast-container.html',
  styleUrl: './toast-container.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.below-topbar]': 'belowTopbar()',
  },
})
export class ToastContainer {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly toastService = inject(ToastService);
  readonly icons = TOAST_ICONS;
  readonly closeIcon = NAV_ICONS['close'];
  readonly belowTopbar = signal(false);

  constructor() {
    if (!environment.production) {
      (globalThis as typeof globalThis & { __qsToast?: ToastService }).__qsToast =
        this.toastService;
    }

    afterNextRender(() => this.syncTopbarOffset());

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => queueMicrotask(() => this.syncTopbarOffset()));
  }

  iconPath(type: ToastType): string {
    return this.icons[type];
  }

  private syncTopbarOffset(): void {
    this.belowTopbar.set(!!document.querySelector('.topbar'));
  }
}
