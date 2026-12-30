import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { PersonasComponent } from './personas.component';

describe('PersonasComponent', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PersonasComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('homologa el nombre y deja el correo sin cambios de caja', () => {
    const fixture = TestBed.createComponent(PersonasComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush([]);

    const component = fixture.componentInstance;
    component.openCreate();
    component.form.fullName = 'Miguel Ángel';
    component.form.email = 'miguel.angel@qualitas.com.mx';
    component.form.organization = 'Proveedor Mixto';
    component.save();

    const request = http.expectOne(`${environment.apiUrl}/catalogos/people`);
    expect(request.request.body.fullName).toBe('MIGUEL ÁNGEL');
    expect(request.request.body.email).toBe('miguel.angel@qualitas.com.mx');
    expect(request.request.body.organization).toBe('Proveedor Mixto');
    request.flush({ personId: 1, fullName: 'MIGUEL ÁNGEL', email: 'miguel.angel@qualitas.com.mx', isActive: 'Y' });
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush([]);
  });
});
