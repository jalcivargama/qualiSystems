import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/catalogos/dashboard`;
  const response = {
    sistemas: '2',
    sistemasexternos: '4',
    sistemasinternos: '6',
    sistemascriticos: '8',
    sistemasasociados: [
      { nombre: 'Portal Clientes', alias: 'PC', criticidad: 'CRÍTICA' },
      { nombre: 'Sistema Interno', alias: 'SI', criticidad: 'BAJA' },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('muestra las cuatro métricas y los sistemas devueltos por el endpoint', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Cargando dashboard');
    const request = http.expectOne(url);
    expect(request.request.method).toBe('GET');
    request.flush(response);
    fixture.detectChanges();

    const cards = Array.from(fixture.nativeElement.querySelectorAll('.metric-card')) as HTMLElement[];
    expect(cards.map((card) => card.querySelector('.metric-label')?.textContent?.trim())).toEqual([
      'Sistemas registrados', 'Sistemas externos', 'Sistemas internos', 'Sistemas críticos',
    ]);
    expect(cards.map((card) => card.querySelector('strong')?.textContent?.trim())).toEqual(['2', '4', '6', '8']);
    const rows = Array.from(fixture.nativeElement.querySelectorAll('tbody tr')) as HTMLElement[];
    expect(rows.length).toBe(2);
    const firstCells = rows[0].querySelectorAll('td');
    expect(firstCells[0].textContent).toContain('Portal Clientes');
    expect(firstCells[1].textContent?.trim()).toBe('PC');
    expect(firstCells[2].textContent?.trim()).toBe('CRÍTICA');
    const secondCells = rows[1].querySelectorAll('td');
    expect(secondCells[0].textContent).toContain('Sistema Interno');
    expect(secondCells[1].textContent?.trim()).toBe('SI');
    expect(secondCells[2].textContent?.trim()).toBe('BAJA');
    expect(fixture.nativeElement.textContent).not.toContain('Mapa de dependencias');
    expect(fixture.nativeElement.textContent).not.toContain('Salud del catálogo');
    expect(fixture.nativeElement.textContent).not.toContain('Datos de demostración');
  });

  it('muestra el error y vuelve a cargar al reintentar', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    http.expectOne(url).flush('Error', { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('No fue posible cargar');
    expect(fixture.nativeElement.querySelectorAll('.metric-card').length).toBe(0);

    fixture.nativeElement.querySelector('.dashboard-error button').click();
    http.expectOne(url).flush({ ...response, sistemasasociados: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No hay sistemas asociados para mostrar.');
    expect(fixture.nativeElement.querySelectorAll('.metric-card').length).toBe(4);
  });

  it('informa una respuesta inválida sin mostrar cifras ni sistemas parciales', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    http.expectOne(url).flush({ ...response, sistemasasociados: [{ nombre: 'Portal', alias: null, criticidad: 'ALTA' }] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('datos inválidos');
    expect(fixture.nativeElement.querySelectorAll('.metric-card').length).toBe(0);
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(0);
  });
});
