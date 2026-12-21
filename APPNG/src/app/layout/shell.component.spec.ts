import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { routes } from '../app.routes';
import { ResponsablesDeSistemasComponent } from '../modules/personas-y-roles/components/responsables-de-sistemas/responsables-de-sistemas.component';
import { UsuariosComponent } from '../modules/administracion/components/usuarios/usuarios.component';
import { BusquedaResponsablesComponent } from '../pages/busqueda-responsables/busqueda-responsables.component';
import { AuthService } from '../pages/login/auth.service';
import { ShellComponent } from './shell.component';

describe('ShellComponent navigation', () => {
  it('enlaza la búsqueda de responsables desde Inicio', async () => {
    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { displayName: 'Administrador' } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.find((item) => item.textContent?.includes('Buscar responsables'))?.getAttribute('href'))
      .toBe('/busqueda-responsables');
    const shellRoutes = routes.find((route) => route.component === ShellComponent)?.children;
    expect(shellRoutes?.find((route) => route.path === 'busqueda-responsables')?.component)
      .toBe(BusquedaResponsablesComponent);
  });

  it('links Componentes to the system responsibility page', async () => {
    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { displayName: 'Administrador' } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();

    const links = Array.from(fixture.nativeElement.querySelectorAll('a')) as HTMLAnchorElement[];
    const link = links.find((item) => item.textContent?.includes('Responsables de sistemas'));
    expect(link?.getAttribute('href')).toBe('/catalogos/system_responsibility');

    const shellRoutes = routes.find((route) => route.component === ShellComponent)?.children;
    expect(shellRoutes?.find((route) => route.path === 'system_responsibility')?.component)
      .toBe(ResponsablesDeSistemasComponent);
    expect(shellRoutes?.find((route) => route.path === 'catalogos/system_responsibility')?.component)
      .toBe(ResponsablesDeSistemasComponent);
  });

  it('agrega Usuarios al menú Catálogos', async () => {
    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { displayName: 'Administrador' } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();

    const links = Array.from(fixture.nativeElement.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.find((item) => item.textContent?.includes('Usuarios'))?.getAttribute('href'))
      .toBe('/catalogos/user');

    const shellRoutes = routes.find((route) => route.component === ShellComponent)?.children;
    expect(shellRoutes?.find((route) => route.path === 'catalogos/user')?.component)
      .toBe(UsuariosComponent);
  });
});
