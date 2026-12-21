import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Drawer } from 'primeng/drawer';
import { Popover } from 'primeng/popover';
import { Tooltip } from 'primeng/tooltip';
import { filter } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../pages/login/auth.service';
import { NavIconComponent } from './nav-icon.component';

interface NavigationItem {
  label: string;
  route: string;
  icon: string;
}

interface NavigationGroup {
  label: string;
  icon: string;
  items: NavigationItem[];
}

const COLLAPSED_KEY = 'qualiSystems.nav.collapsed';
const GROUPS_KEY = 'qualiSystems.nav.closedGroups';

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, RouterOutlet, Drawer, Popover, Tooltip, NavIconComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changes = inject(ChangeDetectorRef);

  readonly appVersion = environment.version;
  readonly collapsed = signal(readFlag(COLLAPSED_KEY));
  readonly closedGroups = signal<ReadonlySet<string>>(readGroups());
  readonly narrow = signal(false);
  readonly drawerOpen = signal(false);
  readonly userOpen = signal(false);
  readonly currentPath = signal(pathOf(this.router.url));
  readonly flyoutGroup = signal<NavigationGroup | null>(null);

  readonly navigationGroups: NavigationGroup[] = [
    {
      label: 'Inicio',
      icon: 'home',
      items: [
        { label: 'Dashboard', route: '/dashboard', icon: 'dashboard' },
        { label: 'Explorar dependencias', route: '/explorador-dependencias', icon: 'explore' },
        { label: 'Arquitectura', route: '/component-diagram', icon: 'architecture' },
        { label: 'Diagrama de Arquitectura', route: '/diagrama-arquitectura', icon: 'architecture-diagram' },
        { label: 'Buscar componentes', route: '/busqueda-componentes', icon: 'search' },
        { label: 'Buscar responsables', route: '/busqueda-responsables', icon: 'search' },
      ],
    },
    {
      label: 'Catálogos',
      icon: 'catalogs',
      items: [
        { label: 'Tecnología', route: '/catalogos/technology', icon: 'technology' },
        { label: 'Tipos de dependencia', route: '/catalogos/dependency_type', icon: 'dependency-type' },
        { label: 'Personas', route: '/catalogos/person', icon: 'people' },
        { label: 'Usuarios', route: '/catalogos/user', icon: 'users' },
        { label: 'Roles de responsabilidad', route: '/catalogos/responsibility_role', icon: 'roles' },
        { label: 'Áreas', route: '/catalogos/area', icon: 'areas' },
      ],
    },
    {
      label: 'Componentes',
      icon: 'components',
      items: [
        { label: 'Componentes', route: '/catalogos/catalog_component', icon: 'components' },
        {
          label: 'Grupos de componentes',
          route: '/catalogos/component-groups',
          icon: 'component-groups',
        },
        { label: 'Sistemas', route: '/catalogos/system_detail', icon: 'systems' },
        { label: 'APIs', route: '/catalogos/api_detail', icon: 'apis' },
        { label: 'Bases de datos', route: '/catalogos/database_detail', icon: 'databases' },
        { label: 'Infraestructura', route: '/catalogos/infrastructure_detail', icon: 'infrastructure' },
        { label: 'Stack tecnológico', route: '/catalogos/component_technology', icon: 'stack' },
      ],
    },
    {
      label: 'Dependencias',
      icon: 'dependencies',
      items: [
        { label: 'Dependencias', route: '/catalogos/dependency', icon: 'dependencies' },
        { label: 'Editor de dependencias', route: '/editor-dependencias', icon: 'dependency-editor' },
        { label: 'Flujos de datos', route: '/catalogos/data_flow', icon: 'flows' },
        { label: 'Despliegues', route: '/catalogos/system_deployment', icon: 'deployments' },
        { label: 'Responsables de sistemas', route: '/catalogos/system_responsibility', icon: 'owners' },
      ],
    },
  ];

  readonly activeItem = computed(() => {
    const path = this.currentPath();
    for (const group of this.navigationGroups) {
      const item = group.items.find((entry) => entry.route === path);
      if (item) return item;
    }
    return null;
  });

  readonly activeGroup = computed(() => {
    const path = this.currentPath();
    return this.navigationGroups.find((group) => group.items.some((item) => item.route === path))?.label ?? null;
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
