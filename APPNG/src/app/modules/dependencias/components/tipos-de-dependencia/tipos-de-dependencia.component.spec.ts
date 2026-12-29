import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { TiposDeDependenciaComponent } from './tipos-de-dependencia.component';

describe('TiposDeDependenciaComponent', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TiposDeDependenciaComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('envía código y nombre en mayúsculas al crear', () => {
    const fixture = TestBed.createComponent(TiposDeDependenciaComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/dependency-types`).flush([]);

    const component = fixture.componentInstance;
    component.openCreate();
    component.form.typeCode = ' dep_01 ';
    component.form.typeName = 'Dependencia funcional';
    component.save();

    const request = http.expectOne(`${environment.apiUrl}/catalogos/dependency-types`);
    expect(request.request.body).toEqual({
      typeCode: 'DEP_01',
      typeName: 'DEPENDENCIA FUNCIONAL',
    });
    request.flush(null);
    http.expectOne(`${environment.apiUrl}/catalogos/dependency-types`).flush([]);
  });

  it('homologa el formulario al editar y conserva acentos en el payload', () => {
    const fixture = TestBed.createComponent(TiposDeDependenciaComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/dependency-types`).flush([
      { dependencyTypeId: 4, typeCode: 'api', typeName: 'Tecnología e Innovación' },
    ]);

    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    expect(component.form.typeCode).toBe('API');
    expect(component.form.typeName).toBe('TECNOLOGÍA E INNOVACIÓN');
    component.save();

    const request = http.expectOne(`${environment.apiUrl}/catalogos/dependency-types/4`);
    expect(request.request.body).toEqual({
      typeCode: 'API',
      typeName: 'TECNOLOGÍA E INNOVACIÓN',
    });
    request.flush({ dependencyTypeId: 4, typeCode: 'API', typeName: 'TECNOLOGÍA E INNOVACIÓN' });
    http.expectOne(`${environment.apiUrl}/catalogos/dependency-types`).flush([]);
  });
});
