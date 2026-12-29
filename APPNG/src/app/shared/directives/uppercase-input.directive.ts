import { Directive, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import { applyCatalogUpperCaseToInput } from '../functions/input.functions';

/**
 * Convierte a mayúsculas el valor real del control durante la captura.
 * Usa la fase de captura del evento input para que ngModel y los FormControl
 * reciban el valor homologado, incluyendo pegado, autocompletado e IME.
 */
@Directive({
  selector: 'input[appUppercase], textarea[appUppercase]',
})
export class UppercaseInputDirective implements OnInit, OnDestroy {
  private readonly input = inject<ElementRef<HTMLInputElement | HTMLTextAreaElement>>(ElementRef)
    .nativeElement;

  private readonly onInput = (event: Event): void => {
    if ((event as InputEvent).isComposing) return;
    applyCatalogUpperCaseToInput(this.input);
  };

  private readonly onCompositionEnd = (): void => {
    applyCatalogUpperCaseToInput(this.input);
  };

  ngOnInit(): void {
    this.input.addEventListener('input', this.onInput, true);
    this.input.addEventListener('compositionend', this.onCompositionEnd, true);
  }

  ngOnDestroy(): void {
    this.input.removeEventListener('input', this.onInput, true);
    this.input.removeEventListener('compositionend', this.onCompositionEnd, true);
  }
}
