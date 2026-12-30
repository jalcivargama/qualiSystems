import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { RolesDeResponsabilidadComponent } from './roles-de-responsabilidad.component';

describe('RolesDeResponsabilidadComponent', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RolesDeResponsabilidadComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('homologa solo el nombre del rol y conserva el código', () => {
    const fixture = TestBed.createComponent(RolesDeResponsabilidadComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/responsibility-roles`).flush([]);

    const component = fixture.componentInstance;
    component.openCreate();
    component.form.roleCode = 'own_01';
    component.form.roleName = 'Dueño técnico';
    component.save();

    const request = http.expectOne(`${environment.apiUrl}/catalogos/responsibility-roles`);
    expect(request.request.body).toEqual({
      roleCode: 'own_01',
      roleName: 'DUEÑO TÉCNICO',
    });
    request.flush(null);
    http.expectOne(`${environment.apiUrl}/catalogos/responsibility-roles`).flush([]);
  });
});
