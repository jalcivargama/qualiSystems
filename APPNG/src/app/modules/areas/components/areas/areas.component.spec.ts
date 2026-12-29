import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { AreasComponent } from './areas.component';

describe('AreasComponent', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AreasComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('crea el nombre en mayúsculas y no altera la descripción', () => {
    const fixture = TestBed.createComponent(AreasComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/areas`).flush([]);
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush([]);

    const component = fixture.componentInstance;
    component.openCreate();
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush([]);
    component.form.areaName = 'tecnología';
    component.form.description = 'Área mixta';
    component.form.acronym = 'tec';
    component.save();

    const request = http.expectOne(`${environment.apiUrl}/catalogos/areas`);
    expect(request.request.body).toEqual({
      areaName: 'TECNOLOGÍA',
      description: 'Área mixta',
      acronym: 'TEC',
    });
    request.flush(null);
    http.expectOne(`${environment.apiUrl}/catalogos/areas`).flush([]);
  });
});
