import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { DatePicker } from 'primeng/datepicker';
import { catalogDateToIso, catalogIsoToDate, sameCatalogDate } from './catalog-date';

@Component({
  selector: 'app-catalog-date',
  imports: [FormsModule, DatePicker],
  templateUrl: './catalog-date.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CatalogDateComponent),
      multi: true,
    },
  ],
  host: {
    class: 'catalog-date',
  },
})
export class CatalogDateComponent implements ControlValueAccessor {
  readonly inputId = input('');
  readonly controlName = input('', { alias: 'name' });
  readonly disabledInput = input(false, { alias: 'disabled' });

  readonly dateValue = signal<Date | null>(null);
  readonly disabledState = signal(false);
  readonly isDisabled = computed(() => this.disabledState() || this.disabledInput());

  private stored = '';
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: unknown): void {
    this.stored = typeof value === 'string' ? value : value == null ? '' : String(value);
    this.dateValue.set(catalogIsoToDate(this.stored));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabledState.set(isDisabled);
  }

  onDateChange(value: Date | null): void {
    if (sameCatalogDate(this.stored, value)) return;
    const next = catalogDateToIso(value);
    this.stored = next;
    this.dateValue.set(catalogIsoToDate(next));
    this.onChange(next);
  }

  touch(): void {
    this.onTouched();
  }
}
