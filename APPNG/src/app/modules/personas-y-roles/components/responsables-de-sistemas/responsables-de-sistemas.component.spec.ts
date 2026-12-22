import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from 'primeng/api';
import { vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { ToastService } from '../../../../core/toast.service';
import { ResponsablesDeSistemasComponent } from './responsables-de-sistemas.component';

describe('ResponsablesDeSistemasComponent', () => {
  const url = `${environment.apiUrl}/catalogos/system-responsibilities`;
  const assignment = { componentId: 1, personId: 2, roleId: 3, notes: 'Notas' };
  let http: HttpTestingController;

  function flushCatalogs(): void {
    http.expectOne(`${environment.apiUrl}/catalogos/componentes`).flush([]);
    http.expectOne(`${environment.apiUrl}/catalogos/people`).flush([]);
    http.expectOne(`${environment.apiUrl}/catalogos/responsibility-roles`).flush([]);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResponsablesDeSistemasComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.inject(ToastService).clear();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('finaliza el alta y permite eliminar después de recibir respuestas 201', () => {
    const fixture = TestBed.createComponent(ResponsablesDeSistemasComponent);
    fixture.detectChanges();
    http.expectOne(url).flush([]);
    flushCatalogs();
    const component = fixture.componentInstance;

    component.openCreate();
    flushCatalogs();
    component.onComponentIdChange(1);
    component.onPersonIdChange(2);
    component.onRoleIdChange(3);
    component.form.notes = 'Notas';
    component.save();
    expect(component.saving()).toBe(true);
    expect(component.modalOpen()).toBe(true);
    const create = http.expectOne(url);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(assignment);
    create.flush(assignment, { status: 201, statusText: 'Created' });
    expect(component.saving()).toBe(false);
    expect(component.modalOpen()).toBe(false);
    expect(component.loading()).toBe(true);
    http.expectOne(url).flush([assignment]);
    expect(component.loading()).toBe(false);
    expect(component.rows()).toHaveLength(1);

    component.openEdit(component.rows()[0]);
    flushCatalogs();
    const confirmation = fixture.debugElement.injector.get(ConfirmationService);
    const confirm = vi.spyOn(confirmation, 'confirm').mockReturnValue(confirmation);
    component.deleteCurrent();
    confirm.mock.calls[0][0].accept?.();
    expect(component.deleting()).toBe(true);
    const remove = http.expectOne(`${url}/1/2/3`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null, { status: 201, statusText: 'Created' });
    expect(component.deleting()).toBe(false);
    expect(component.modalOpen()).toBe(false);
    expect(component.loading()).toBe(true);
    http.expectOne(url).flush([]);
    expect(component.loading()).toBe(false);
    expect(component.rows()).toHaveLength(0);
  });

  it('finaliza la edición después de guardar correctamente', () => {
    const fixture = TestBed.createComponent(ResponsablesDeSistemasComponent);
    fixture.detectChanges();
    http.expectOne(url).flush([assignment]);
    flushCatalogs();
    const component = fixture.componentInstance;
    component.openEdit(component.rows()[0]);
    flushCatalogs();
    component.form.notes = 'Actualizada';
    component.save();
    expect(component.saving()).toBe(true);
    const update = http.expectOne(`${url}/1/2/3`);
    expect(update.request.method).toBe('PUT');
    update.flush({ ...assignment, notes: 'Actualizada' }, { status: 201, statusText: 'Created' });
    expect(component.saving()).toBe(false);
    expect(component.modalOpen()).toBe(false);
    http.expectOne(url).flush([{ ...assignment, notes: 'Actualizada' }]);
    expect(component.loading()).toBe(false);
    expect(component.rows()[0].notes).toBe('Actualizada');
  });

  it('desbloquea el formulario si falla el alta', () => {
    const fixture = TestBed.createComponent(ResponsablesDeSistemasComponent);
    fixture.detectChanges();
    http.expectOne(url).flush([]);
    flushCatalogs();
    const component = fixture.componentInstance;
    component.openCreate();
    flushCatalogs();
    component.onComponentIdChange(1);
    component.onPersonIdChange(2);
    component.onRoleIdChange(3);
    component.save();
    http.expectOne(url).flush({ msg: 'Sin autorización' }, { status: 403, statusText: 'Forbidden' });
    expect(component.saving()).toBe(false);
    expect(component.modalOpen()).toBe(true);
    http.expectNone(url);
  });

  it('detiene el indicador e informa si la lista recibida es inválida', () => {
    const fixture = TestBed.createComponent(ResponsablesDeSistemasComponent);
    fixture.detectChanges();
    http.expectOne(url).flush({ mensaje: 'Respuesta inesperada' });
    flushCatalogs();
    expect(fixture.componentInstance.loading()).toBe(false);
    expect(fixture.componentInstance.loadError()).toContain('datos inválidos');
    expect(fixture.componentInstance.rows()).toEqual([]);
  });
});
