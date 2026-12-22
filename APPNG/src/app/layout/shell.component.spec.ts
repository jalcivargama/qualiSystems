import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { CsrfService } from '../core/csrf.service';
import { AuthService } from '../pages/login/auth.service';
import { NAV_ICONS } from '../shared/icons/nav-icons';
import { ShellComponent } from './shell.component';

describe('ShellComponent navigation', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { displayName: 'Administrador' } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('construye grupos, iconos y enlaces desde el menú recibido', () => {
    const fixture = TestBed.createComponent(ShellComponent);
    http = TestBed.inject(HttpTestingController);
    const shell = fixture.componentInstance;
    shell.collapsed.set(false);
    shell.closedGroups.set(new Set());
    shell.narrow.set(false);
    shell.currentPath.set('/catalogos/person');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Cargando menú');
    const request = http.expectOne(`${environment.apiUrl}/catalogos/me`);
    expect(request.request.method).toBe('GET');
    request.flush([
      { nombre: 'Catálogos', ruta: 'catalogs', items: [
        { nombre: 'Personas', ruta: '/catalogos/person', icono: 'people' },
        { nombre: 'Usuarios', ruta: '/catalogos/user', icono: 'users' },
      ] },
      { nombre: 'Inicio', ruta: 'home', items: [
        { nombre: 'Arquitectura', ruta: '/component-diagram', icono: 'architecture' },
      ] },
    ]);
    fixture.detectChanges();

    expect(shell.navigationGroups()[0]).toEqual({
      label: 'Catálogos', icon: 'catalogs', items: [
        { label: 'Personas', route: '/catalogos/person', icon: 'people' },
        { label: 'Usuarios', route: '/catalogos/user', icon: 'users' },
      ],
    });
    const links = Array.from(fixture.nativeElement.querySelectorAll('.items a')) as HTMLAnchorElement[];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/catalogos/person', '/catalogos/user', '/component-diagram',
    ]);
    expect(shell.activeItem()?.label).toBe('Personas');
    expect(shell.activeGroup()).toBe('Catálogos');
    expect(fixture.nativeElement.querySelector('.group-toggle app-nav-icon path').getAttribute('d'))
      .toBe(NAV_ICONS['catalogs']);
  });

  it('muestra errores, permite reintentar y distingue un menú vacío', () => {
    const fixture = TestBed.createComponent(ShellComponent);
    http = TestBed.inject(HttpTestingController);
    const shell = fixture.componentInstance;
    shell.collapsed.set(false);
    shell.closedGroups.set(new Set());
    shell.narrow.set(false);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/me`).flush('Error', { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('No fue posible cargar el menú');

    const retry: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Reintentar cargar el menú"]');
    retry.click();
    http.expectOne(`${environment.apiUrl}/catalogos/me`).flush([
      { nombre: 'Catálogos', ruta: 'catalogs', items: [{ nombre: 'Personas', ruta: 'personas', icono: 'people' }] },
    ]);
    expect(shell.menuError()).toBeTruthy();
    shell.loadMenu();
    http.expectOne(`${environment.apiUrl}/catalogos/me`).flush([
      { nombre: 'Catálogos', ruta: 'catalogs', items: [{ nombre: 'Personas', ruta: '/catalogos/person', icono: 'people' }] },
    ]);
    fixture.detectChanges();
    expect(shell.menuError()).toBe('');
    expect(fixture.nativeElement.querySelector('.items a').getAttribute('href')).toBe('/catalogos/person');

    shell.loadMenu();
    http.expectOne(`${environment.apiUrl}/catalogos/me`).flush([]);
    fixture.detectChanges();
    expect(shell.menuError()).toBe('');
    expect(fixture.nativeElement.textContent).toContain('No hay opciones disponibles');
    expect(fixture.nativeElement.querySelectorAll('.group').length).toBe(0);
  });

  it('renderiza los grupos con ruta nula y conserva los enlaces e iconos recibidos', () => {
    const fixture = TestBed.createComponent(ShellComponent);
    http = TestBed.inject(HttpTestingController);
    const shell = fixture.componentInstance;
    shell.collapsed.set(false);
    shell.closedGroups.set(new Set());
    shell.narrow.set(false);
    shell.currentPath.set('/catalogos/person');
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/me`).flush([
      { nombre: 'Inicio', ruta: null, items: [
        { nombre: 'Dashboard', ruta: '/dashboard', icono: 'dashboard' },
        { nombre: 'Explorar dependencias', ruta: '/explorador-dependencias', icono: 'explore' },
        { nombre: 'Arquitectura', ruta: '/component-diagram', icono: 'architecture' },
        { nombre: 'Diagrama de Arquitectura', ruta: '/diagrama-arquitectura', icono: 'architecture-diagram' },
        { nombre: 'Buscar componentes', ruta: '/busqueda-componentes', icono: 'search' },
        { nombre: 'Buscar responsables', ruta: '/busqueda-responsables', icono: 'search' },
      ] },
      { nombre: 'Catálogos', ruta: null, items: [
        { nombre: 'Tecnología', ruta: '/catalogos/technology', icono: 'technology' },
        { nombre: 'Tipos de dependencia', ruta: '/catalogos/dependency_type', icono: 'dependency-type' },
        { nombre: 'Personas', ruta: '/catalogos/person', icono: 'people' },
        { nombre: 'Usuarios', ruta: '/catalogos/user', icono: 'users' },
        { nombre: 'Roles de responsabilidad', ruta: '/catalogos/responsibility_role', icono: 'roles' },
        { nombre: 'Áreas', ruta: '/catalogos/area', icono: 'areas' },
      ] },
      { nombre: 'Componentes', ruta: null, items: [
        { nombre: 'Componentes', ruta: '/catalogos/catalog_component', icono: 'components' },
        { nombre: 'Grupos de componentes', ruta: '/catalogos/component-groups', icono: 'component-groups' },
        { nombre: 'Sistemas', ruta: '/catalogos/system_detail', icono: 'systems' },
        { nombre: 'APIs', ruta: '/catalogos/api_detail', icono: 'apis' },
        { nombre: 'Bases de datos', ruta: '/catalogos/database_detail', icono: 'databases' },
        { nombre: 'Infraestructura', ruta: '/catalogos/infrastructure_detail', icono: 'infrastructure' },
        { nombre: 'Stack tecnológico', ruta: '/catalogos/component_technology', icono: 'stack' },
      ] },
      { nombre: 'Dependencias', ruta: null, items: [
        { nombre: 'Dependencias', ruta: '/catalogos/dependency', icono: 'dependencies' },
        { nombre: 'Editor de dependencias', ruta: '/editor-dependencias', icono: 'dependency-editor' },
        { nombre: 'Flujos de datos', ruta: '/catalogos/data_flow', icono: 'flows' },
        { nombre: 'Despliegues', ruta: '/catalogos/system_deployment', icono: 'deployments' },
        { nombre: 'Responsables de sistemas', ruta: '/catalogos/system_responsibility', icono: 'owners' },
      ] },
    ]);
    fixture.detectChanges();

    expect(shell.menuError()).toBe('');
    expect(shell.activeGroup()).toBe('Catálogos');
    expect(fixture.nativeElement.querySelectorAll('.group').length).toBe(4);
    expect(fixture.nativeElement.querySelectorAll('.items a').length).toBe(24);
    expect(shell.navigationGroups().map((group) => group.icon))
      .toEqual(['dashboard', 'technology', 'components', 'dependencies']);
    const person = Array.from(fixture.nativeElement.querySelectorAll('.items a') as NodeListOf<HTMLAnchorElement>)
      .find((link) => link.textContent?.includes('Personas'));
    expect(person?.getAttribute('href')).toBe('/catalogos/person');
    expect(person?.querySelector('path')?.getAttribute('d')).toBe(NAV_ICONS['people']);
  });

  it('usa un icono genérico si el grupo no tiene opciones', () => {
    const fixture = TestBed.createComponent(ShellComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/me`).flush([{ nombre: 'Vacío', ruta: null, items: [] }]);
    expect(fixture.componentInstance.navigationGroups()[0].icon).toBe('components');
  });

  it('muestra el nombre del token en la barra y actualiza la cuenta al cambiarlo', () => {
    const previousToken = sessionStorage.getItem('TOKEN');
    try {
      sessionStorage.removeItem('TOKEN');
      TestBed.overrideProvider(AuthService, {
        useFactory: (client: HttpClient, router: Router, csrf: CsrfService) => new AuthService(client, router, csrf),
        deps: [HttpClient, Router, CsrfService],
      });
      const auth = TestBed.inject(AuthService);
      http = TestBed.inject(HttpTestingController);
      const token = (nombre: string) => `header.${btoa(JSON.stringify({
        NOM_USUARIO: nombre, AP_USUARIO: 'Paterno', AM_USUARIO: 'Materno',
      }))}.signature`;
      auth.setToken(token('Ana'));
      const fixture = TestBed.createComponent(ShellComponent);
      fixture.detectChanges();
      http.expectOne(`${environment.apiUrl}/catalogos/me`).flush([]);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.environment-name').textContent).toBe('Ana Paterno Materno');
      expect(fixture.nativeElement.querySelector('.user-trigger').getAttribute('aria-label'))
        .toBe('Cuenta de Ana Paterno Materno');
      expect(fixture.nativeElement.textContent).not.toContain('DEMO');
      auth.setToken(token('Carlos'));
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.environment-name').textContent).toBe('Carlos Paterno Materno');
      expect(fixture.nativeElement.querySelector('.avatar').textContent).toBe('CA');
    } finally {
      if (previousToken === null) sessionStorage.removeItem('TOKEN');
      else sessionStorage.setItem('TOKEN', previousToken);
    }
  });
});
