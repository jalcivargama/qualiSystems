import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { UppercaseInputDirective } from './uppercase-input.directive';

@Component({
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, UppercaseInputDirective],
  template: `
    <input id="tpl" appUppercase [(ngModel)]="templateValue" />
    <input id="rx" appUppercase [formControl]="control" />
    <input id="plain" [(ngModel)]="plainValue" />
    <input id="pwd" type="password" [(ngModel)]="password" />
  `,
})
class HostComponent {
  templateValue = '';
  plainValue = '';
  password = '';
  readonly control = new FormControl('', { nonNullable: true });
}

describe('UppercaseInputDirective', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  function typeInto(id: string, value: string): HTMLInputElement {
    const input = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    return input;
  }

  it('homologa captura, ngModel y FormControl', () => {
    const template = typeInto('tpl', 'Miguel Ángel');
    const reactive = typeInto('rx', 'dep_01');

    expect(template.value).toBe('MIGUEL ÁNGEL');
    expect(fixture.componentInstance.templateValue).toBe('MIGUEL ÁNGEL');
    expect(reactive.value).toBe('DEP_01');
    expect(fixture.componentInstance.control.value).toBe('DEP_01');
  });

  it('no modifica campos sin la directiva ni contraseñas', () => {
    typeInto('plain', 'correo@qualitas.com.mx');
    typeInto('pwd', 'ClaveSegura');

    expect(fixture.componentInstance.plainValue).toBe('correo@qualitas.com.mx');
    expect(fixture.componentInstance.password).toBe('ClaveSegura');
  });

  it('homologa el texto pegado cuando el navegador dispara input', () => {
    const input = typeInto('tpl', 'Tecnología e Innovación');
    expect(input.value).toBe('TECNOLOGÍA E INNOVACIÓN');
    expect(fixture.componentInstance.templateValue).toBe('TECNOLOGÍA E INNOVACIÓN');
  });
});
