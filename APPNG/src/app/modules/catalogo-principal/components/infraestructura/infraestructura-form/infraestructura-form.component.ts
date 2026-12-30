import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { UppercaseInputDirective } from '../../../../../shared/directives/uppercase-input.directive';
import { toCatalogUpperCase } from '../../../../../shared/functions/input.functions';
import { TIPOS_RECURSOS_OPTIONS } from '../../../../../shared/enum/tipos.recuros.enum';
import {
  INFRASTRUCTURE_HOSTING_MODEL_OPTIONS,
  InfrastructureCatalogResponse,
  InfrastructureCreateRequest,
  InfrastructureUpdateRequest,
} from '../models/infrastructure-catalog.model';
import { HostingModel } from '../models/infrastructure-detail.model';
import {
  buildInfrastructurePayload,
  cloneInfrastructureFormDraft,
  draftFromCatalogResponse,
  emptyInfrastructureFormDraft,
  protocolSelectOptions,
  validateInfrastructureForm,
} from './infraestructura-form.logic';
import {
  InfrastructureFormDraft,
  InfrastructureFormMode,
  InfrastructureFormValidation,
  InfrastructureServiceDraft,
} from './infraestructura-form.models';

@Component({
  selector: 'app-infraestructura-form',
  imports: [FormsModule, Button, InputText, Textarea, Select, UppercaseInputDirective],
  templateUrl: './infraestructura-form.component.html',
  styleUrl: './infraestructura-form.component.css',
})
export class InfraestructuraFormComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly mode = input<InfrastructureFormMode>('create');
  readonly initial = input<InfrastructureCatalogResponse | null>(null);
  readonly disabled = input(false);
  readonly validityChange = output<boolean>();

  readonly draft = signal<InfrastructureFormDraft>(emptyInfrastructureFormDraft());
  readonly submitted = signal(false);
  readonly validation = signal<InfrastructureFormValidation>(
    validateInfrastructureForm(emptyInfrastructureFormDraft()),
  );

  readonly activeFlagOptions = [
    { value: 'Y' as const, label: 'SÍ' },
    { value: 'N' as const, label: 'NO' },
  ];
  readonly resourceTypeOptions = TIPOS_RECURSOS_OPTIONS;
  readonly hostingModelOptions = INFRASTRUCTURE_HOSTING_MODEL_OPTIONS;

  readonly services = computed(() => this.draft().services);
  readonly isEmptyServices = computed(() => this.draft().services.length === 0);

  private seq = 0;
  private lastHydrationKey = '';

  constructor() {
    effect(() => {
      const mode = this.mode();
      const initial = this.initial();
      const key = `${mode}:${initial?.componentId ?? 'new'}:${initial ? 'data' : 'empty'}`;
      if (key === this.lastHydrationKey) return;
      this.lastHydrationKey = key;
      this.hydrate(mode, initial);
    });
  }

  initialize(mode: InfrastructureFormMode, initial: InfrastructureCatalogResponse | null = null): void {
    this.lastHydrationKey = `${mode}:${initial?.componentId ?? 'new'}:${initial ? 'data' : 'empty'}`;
    this.hydrate(mode, initial);
  }

  reset(): void {
    this.initialize(this.mode(), this.mode() === 'edit' ? this.initial() : null);
  }

  getState(): InfrastructureFormDraft {
    return cloneInfrastructureFormDraft(this.draft());
  }

  validate(): boolean {
    this.submitted.set(true);
    const result = validateInfrastructureForm(this.draft());
    this.validation.set(result);
    this.validityChange.emit(result.valid);
    return result.valid;
  }

  isValid(): boolean {
    return validateInfrastructureForm(this.draft()).valid;
  }

  buildPayload(): InfrastructureCreateRequest | InfrastructureUpdateRequest | null {
    if (!this.validate()) return null;
    return buildInfrastructurePayload(this.mode(), this.draft());
  }

  patchField<K extends keyof InfrastructureFormDraft>(field: K, value: InfrastructureFormDraft[K]): void {
    if (this.disabled()) return;
    this.draft.update((current) => {
      const next = { ...current, [field]: value };
      if (field === 'name' || field === 'acronym' || field === 'operatingSystem') {
        next[field] = toCatalogUpperCase(String(value ?? '')) as InfrastructureFormDraft[K];
      }
      return next;
    });
    this.emitValidity();
  }

  onDrpChange(checked: boolean): void {
    if (this.disabled()) return;
    this.draft.update((current) => ({
      ...current,
      drpChecked: checked,
      drpTouched: true,
    }));
    this.emitValidity();
  }

  onHostingModelChange(value: HostingModel | string | null): void {
    this.patchField('hostingModel', value === 'CLOUD' || value === 'ON_PREMISE' ? value : '');
  }

  addService(): void {
    if (this.disabled()) return;
    const localId = this.nextLocalId();
    this.draft.update((current) => ({
      ...current,
      services: [
        ...current.services,
        { localId, persistedId: null, name: '', protocol: '', port: '' },
      ],
    }));
    this.emitValidity();
    queueMicrotask(() => this.focusServiceField(localId, 'name'));
  }

  removeService(localId: string): void {
    if (this.disabled()) return;
    const remaining = this.draft().services.filter((service) => service.localId !== localId);
    this.draft.update((current) => ({
      ...current,
      services: current.services.filter((service) => service.localId !== localId),
    }));
    this.emitValidity();
    queueMicrotask(() => {
      if (remaining.length === 0) {
        (this.host.nativeElement.querySelector('[data-infra-add-service]') as HTMLButtonElement | null)?.focus();
        return;
      }
      this.focusServiceField(remaining[remaining.length - 1].localId, 'name');
    });
  }

  patchService(localId: string, field: 'name' | 'protocol' | 'port', value: string): void {
    if (this.disabled()) return;
    this.draft.update((current) => ({
      ...current,
      services: current.services.map((service) => {
        if (service.localId !== localId) return service;
        if (field === 'name' || field === 'protocol') {
          return { ...service, [field]: toCatalogUpperCase(value) };
        }
        return { ...service, port: value };
      }),
    }));
    this.emitValidity();
  }

  protocolOptions(service: InfrastructureServiceDraft): { value: string; label: string }[] {
    return protocolSelectOptions(service.protocol);
  }

  fieldError(field: string): string {
    return this.submitted() ? this.validation().fieldErrors[field] ?? '' : '';
  }

  serviceError(localId: string, field: 'name' | 'protocol' | 'port'): string {
    return this.submitted() ? this.validation().serviceErrors[localId]?.[field] ?? '' : '';
  }

  private hydrate(mode: InfrastructureFormMode, initial: InfrastructureCatalogResponse | null): void {
    const next =
      mode === 'edit' && initial
        ? draftFromCatalogResponse(initial, () => this.nextLocalId())
        : emptyInfrastructureFormDraft();
    this.draft.set(next);
    this.submitted.set(false);
    this.validation.set(validateInfrastructureForm(next));
    this.validityChange.emit(this.validation().valid);
  }

  private emitValidity(): void {
    const result = validateInfrastructureForm(this.draft());
    this.validation.set(result);
    this.validityChange.emit(result.valid);
  }

  private nextLocalId(): string {
    return `svc-${++this.seq}`;
  }

  private focusServiceField(localId: string, field: 'name' | 'protocol' | 'port'): void {
    const selector = `[data-infra-service="${localId}"][data-infra-field="${field}"]`;
    (this.host.nativeElement.querySelector(selector) as HTMLElement | null)?.focus();
  }
}
