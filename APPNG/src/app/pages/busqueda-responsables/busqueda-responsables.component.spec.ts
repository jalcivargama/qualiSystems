import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { ToastService } from '../../core/toast.service';
import { Person } from '../../modules/personas-y-roles/components/personas/models/person.model';
import { BusquedaComponentesComponent } from '../busqueda-componentes/busqueda-componentes.component';
import { ComponentSearchResult } from '../busqueda-componentes/models/component-search.model';
import { BusquedaResponsablesComponent } from './busqueda-responsables.component';

describe('BusquedaResponsablesComponent', () => {
  const people: Person[] = [
    { personId: 1, fullName: 'Ana', email: ' Ana@example.com ', isActive: 'Y' },
    { personId: 2, fullName: 'Luis', email: 'ana@EXAMPLE.com', isActive: 'Y' },
    { personId: 3, fullName: 'Eva', email: 'eva@example.com', isActive: 'Y' },
  ];
  const result: ComponentSearchResult = {
    componentId: 10, componentType: 'API', componentTypeLabel: 'API',
    name: 'Portal', acronym: 'PT', description: 'Portal de consulta',
    isActive: 'Y', technologies: [],
    responsibilities: [
      { personId: 1, fullName: 'Ana', roleName: 'Soporte' },
      { personId: 2, fullName: 'Luis', roleName: 'Supervisor' },
      { personId: 3, fullName: 'Eva', roleName: 'Editor' },
    ],
  };
  const searchUrl = `${environment.apiUrl}/catalogos/dependency-explorer/search`;
  const peopleUrl = `${environment.apiUrl}/catalogos/people`;
  const mailUrl = `${environment.apiUrl}/catalogos/enviar-correos`;
  let fixture: ComponentFixture<BusquedaResponsablesComponent>;
  let component: BusquedaResponsablesComponent;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BusquedaResponsablesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(BusquedaResponsablesComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/technologies`).flush([]);
    http.expectOne(peopleUrl).flush(people);
    await fixture.whenStable();
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.inject(ToastService).clear();
      TestBed.resetTestingModule();
      vi.restoreAllMocks();
    }
  });

  function openMail(): void {
    component.selectedResults = [result, { ...result, componentId: 20 }];
    component.openMail();
    http.expectOne(peopleUrl).flush(people);
    component.asunto = ' Aviso ';
    component.cuerpoCorreo = 'Primera línea\nSegunda línea';
  }

  function fileInput(files: File[]): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'file';
    Object.defineProperty(input, 'files', { value: files });
    return input;
  }

  it('reutiliza los filtros y permite seleccionar todos, desmarcar y reiniciar la selección', async () => {
    const search = fixture.debugElement.query(By.directive(BusquedaComponentesComponent))
      .componentInstance as BusquedaComponentesComponent;
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('#search-types')).toBeNull();
    expect(element.querySelector('#search-name')).not.toBeNull();
    expect(element.querySelector('#search-acronym')).not.toBeNull();
    expect(element.querySelector('#search-tech')).not.toBeNull();
    expect(element.querySelector('#search-people')).not.toBeNull();
    search.form.componentTypes = ['API'];
    search.form.name = 'Portal';
    search.form.personIds = [1];
    search.search();
    const request = http.expectOne(searchUrl);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      componentTypes: [], name: 'Portal', acronym: null, technologyIds: [], personIds: [1],
    });
    request.flush([result, { ...result, componentId: 20 }]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('h1')?.textContent).toBe('Búsqueda de responsables');
    expect(Array.from(element.querySelectorAll('th')).map((header) => header.textContent?.trim()))
      .toEqual(['', 'Nombre', 'Acrónimo', 'Descripción', 'Responsables']);
    const sendButton = Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Enviar correos'));
    expect(sendButton?.disabled).toBe(true);

    expect(element.querySelectorAll('tbody tr').length).toBe(2);
    const selectAll = element.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!;
    expect(selectAll.disabled).toBe(false);
    selectAll.click();
    fixture.detectChanges();
    expect(component.selectedResults.length).toBe(2);
    expect(sendButton?.disabled).toBe(false);
    element.querySelector<HTMLInputElement>('tbody input[type="checkbox"]')!.click();
    fixture.detectChanges();
    expect(component.selectedResults.map((item) => item.componentId)).toEqual([20]);

    sendButton!.click();
    http.expectOne(peopleUrl).flush(people);
    fixture.detectChanges();
    expect(document.body.querySelector('#mail-subject')).not.toBeNull();
    expect(document.body.querySelector('textarea#mail-message')).not.toBeNull();
    expect(document.body.querySelector<HTMLInputElement>('#mail-attachments')?.multiple).toBe(true);
    component.modalOpen = false;
    search.search();
    expect(component.selectedResults).toEqual([]);
    http.expectOne(searchUrl).flush([result]);
    search.onSelectionChange([result]);
    search.clear();
    expect(component.selectedResults).toEqual([]);
    expect(search.results).toEqual([]);
  });

  it('conserva las columnas y la navegación de la búsqueda original', () => {
    const original = TestBed.createComponent(BusquedaComponentesComponent);
    original.detectChanges();
    http.expectOne(`${environment.apiUrl}/catalogos/technologies`).flush([]);
    http.expectOne(peopleUrl).flush(people);
    original.componentInstance.form.name = 'Portal';
    original.componentInstance.form.componentTypes = ['API'];
    original.componentInstance.search();
    const request = http.expectOne(searchUrl);
    expect(request.request.body.componentTypes).toEqual(['API']);
    request.flush([result]);
    original.detectChanges();
    const element: HTMLElement = original.nativeElement;
    expect(element.querySelector('#search-types')).not.toBeNull();
    expect(Array.from(element.querySelectorAll('th')).map((header) => header.textContent?.trim()))
      .toEqual(['Tipo', 'Nombre', 'Acrónimo', 'Descripción', 'Tecnologías', 'Responsables', 'Estatus', 'Acciones']);
    expect(element.querySelector('input[type="checkbox"]')).toBeNull();
    expect(element.querySelector('[aria-label="Abrir Portal en el explorador"]')).not.toBeNull();
  });

  it('envía imágenes y PDF en Base64, deduplica todos los responsables y acepta 201', async () => {
    openMail();
    await component.selectFiles(fileInput([
      new File(['pdf'], 'aviso.pdf', { type: 'application/pdf' }),
      new File(['image'], 'imagen.png', { type: 'image/png' }),
    ]));
    component.send();
    const request = http.expectOne(mailUrl);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      adjuntos: [
        { nombreArchivo: 'aviso.pdf', adjuntoB64: 'cGRm' },
        { nombreArchivo: 'imagen.png', adjuntoB64: 'aW1hZ2U=' },
      ],
      asunto: 'Aviso',
      cuerpoCorreo: 'Primera línea\nSegunda línea',
      destinatarios: ['ana@example.com', 'eva@example.com'],
    });
    component.send();
    http.expectNone(mailUrl);
    request.flush({ body: {}, codigo: '201', msg: 'OK' }, { status: 201, statusText: 'Created' });
    expect(component.modalOpen).toBe(false);
    expect(component.sending).toBe(false);
    expect(component.adjuntos).toEqual([]);
    expect(TestBed.inject(ToastService).toasts().some((toast) => toast.type === 'success')).toBe(true);
  });

  it('conserva el formulario ante 401 y permite reintentar sin adjuntos', () => {
    openMail();
    component.send();
    http.expectOne(mailUrl).flush(
      { msg: 'No autorizado' }, { status: 401, statusText: 'Unauthorized' },
    );
    expect(component.modalOpen).toBe(true);
    expect(component.formError).toContain('No autorizado');
    expect(component.cuerpoCorreo).toBe('Primera línea\nSegunda línea');
    expect(component.sending).toBe(false);
    component.send();
    const retry = http.expectOne(mailUrl);
    expect(retry.request.body.adjuntos).toEqual([]);
    retry.flush({ body: {}, codigo: '201', msg: 'OK' }, { status: 201, statusText: 'Created' });
  });

  it('bloquea un envío parcial si falta un correo o es inválido', () => {
    component.selectedResults = [result];
    component.openMail();
    http.expectOne(peopleUrl).flush([people[0], { ...people[1], email: 'invalido' }]);
    component.asunto = 'Aviso';
    component.cuerpoCorreo = 'Mensaje';
    expect(component.recipientError).toContain('Luis');
    expect(component.recipientError).toContain('Eva');
    component.send();
    http.expectNone(mailUrl);
    expect(component.canSend).toBe(false);
  });

  it('informa registros sin responsables y errores al consultar destinatarios', () => {
    component.openMail();
    expect(component.modalOpen).toBe(false);
    component.selectedResults = [{ ...result, responsibilities: [] }];
    component.openMail();
    expect(component.recipientError).toContain('sin responsables');
    http.expectNone(peopleUrl);
    component.modalOpen = false;
    component.selectedResults = [result];
    component.openMail();
    http.expectOne(peopleUrl).flush(
      { msg: 'No se pudieron consultar las personas' },
      { status: 500, statusText: 'Server Error' },
    );
    expect(component.recipientError).toContain('No se pudieron consultar las personas');
    expect(component.loadingRecipients).toBe(false);
    expect(component.canSend).toBe(false);
    http.expectNone(mailUrl);
  });

  it('rechaza archivos no permitidos y fallos de lectura sin agregar adjuntos parciales', async () => {
    openMail();
    await component.selectFiles(fileInput([new File(['texto'], 'archivo.txt', { type: 'text/plain' })]));
    expect(component.formError).toContain('Solo se permiten');
    expect(component.adjuntos).toEqual([]);
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
      this.dispatchEvent(new ProgressEvent('error'));
    });
    await component.selectFiles(fileInput([new File(['pdf'], 'aviso.pdf', { type: 'application/pdf' })]));
    expect(component.formError).toContain('No se pudo leer el archivo aviso.pdf');
    expect(component.readingFiles).toBe(false);
    expect(component.adjuntos).toEqual([]);
  });

  it('valida asunto y mensaje, y permite quitar adjuntos antes de enviar', async () => {
    openMail();
    component.asunto = ' ';
    component.send();
    http.expectNone(mailUrl);
    component.asunto = 'Aviso';
    component.cuerpoCorreo = '\n ';
    component.send();
    http.expectNone(mailUrl);
    component.cuerpoCorreo = 'Mensaje';
    const reading = component.selectFiles(fileInput([
      new File(['pdf'], 'aviso.pdf', { type: 'application/pdf' }),
    ]));
    expect(component.canSend).toBe(false);
    await reading;
    component.removeAttachment(0);
    expect(component.adjuntos).toEqual([]);
    expect(component.canSend).toBe(true);
  });
});
