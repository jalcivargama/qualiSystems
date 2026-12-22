import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Drawer } from 'primeng/drawer';
import { Popover } from 'primeng/popover';
import { Tooltip } from 'primeng/tooltip';
import { filter } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../pages/login/auth.service';
import { NavIconComponent } from './nav-icon.component';
import { NavigationGroup, NavigationService } from './navigation.service';

const COLLAPSED_KEY = 'qualiSystems.nav.collapsed';
const GROUPS_KEY = 'qualiSystems.nav.closedGroups';

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, RouterOutlet, Drawer, Popover, Tooltip, NavIconComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
})
export class ShellComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly navigationService = inject(NavigationService);

  readonly appVersion = environment.version;
  readonly collapsed = signal(readFlag(COLLAPSED_KEY));
  readonly closedGroups = signal<ReadonlySet<string>>(readGroups());
  readonly narrow = signal(false);
  readonly drawerOpen = signal(false);
  readonly userOpen = signal(false);
  readonly currentPath = signal(pathOf(this.router.url));
  readonly flyoutGroup = signal<NavigationGroup | null>(null);

  readonly navigationGroups = signal<NavigationGroup[]>([]);
  readonly loadingMenu = signal(false);
  readonly menuError = signal('');

  readonly activeItem = computed(() => {
    const path = this.currentPath();
    for (const group of this.navigationGroups()) {
      const item = group.items.find((entry) => entry.route === path);
      if (item) return item;
    }
    return null;
  });

  readonly activeGroup = computed(() => {
    const path = this.currentPath();
    return this.navigationGroups().find((group) => group.items.some((item) => item.route === path))?.label ?? null;
  });

  readonly rail = computed(() => this.collapsed() && !this.narrow());
  readonly initials = computed(() => this.auth.displayName.trim().slice(0, 2).toUpperCase());

  constructor() {
    if (typeof window.matchMedia === 'function') {
      const media = window.matchMedia('(max-width: 1099px)');
      this.narrow.set(media.matches);
      const onChange = (event: MediaQueryListEvent) => {
        this.narrow.set(event.matches);
        if (event.matches) this.drawerOpen.set(false);
      };
      media.addEventListener('change', onChange);
      this.destroyRef.onDestroy(() => media.removeEventListener('change', onChange));
    }

    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.currentPath.set(pathOf(this.router.url));
        this.drawerOpen.set(false);
      });
  }

  ngOnInit(): void {
    this.loadMenu();
  }

  loadMenu(): void {
    if (this.loadingMenu()) return;
    this.loadingMenu.set(true);
    this.menuError.set('');
    this.navigationService.getMenu().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (groups) => {
        this.navigationGroups.set(groups);
        this.loadingMenu.set(false);
      },
      error: () => {
        this.loadingMenu.set(false);
        this.menuError.set('No fue posible cargar el menú. Intenta nuevamente.');
      },
    });
  }

  isOpen(label: string): boolean {
    return this.activeGroup() === label || !this.closedGroups().has(label);
  }

  toggleCollapsed(): void {
    this.collapsed.update((value) => {
      const next = !value;
      writeFlag(COLLAPSED_KEY, next);
      return next;
    });
  }

  toggleGroup(group: NavigationGroup, flyout: Popover, event: Event): void {
    if (this.rail()) {
      this.flyoutGroup.set(group);
      this.changes.detectChanges();
      flyout.show(event);
      return;
    }
    if (this.activeGroup() === group.label) return;
    this.closedGroups.update((current) => {
      const next = new Set(current);
      if (next.has(group.label)) next.delete(group.label);
      else next.add(group.label);
      writeGroups(next);
      return next;
    });
  }

  closeFlyout(flyout: Popover): void {
    flyout.hide();
  }
}

function pathOf(url: string): string {
  return url.split('?')[0].split('#')[0];
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    /* La preferencia no se conserva si el almacenamiento está bloqueado. */
  }
}

function readGroups(): ReadonlySet<string> {
  try {
    const raw = localStorage.getItem(GROUPS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

function writeGroups(groups: ReadonlySet<string>): void {
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify([...groups]));
  } catch {
    /* La preferencia no se conserva si el almacenamiento está bloqueado. */
  }
}
