import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button, ButtonDirective, ButtonIcon } from 'primeng/button';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { Tooltip } from 'primeng/tooltip';
import type {
  Criticality,
  DependencyScope,
  FlowTipe,
} from '../../modules/dependencias/components/dependencias/models/dependency.model';
import type { DependencyType } from '../../modules/dependencias/components/tipos-de-dependencia/models/dependency-type.model';

export interface EditorPropertyForm {
  dependencyTypeId: number | null;
  dependencyScope: DependencyScope;
  flowTipe: FlowTipe;
  criticality: Criticality | '';
  description: string;
}

export interface EditorPropertyPanelContext {
  mode: 'create' | 'edit';
  originName: string;
  targetName: string;
  originTypeLabel: string;
  targetTypeLabel: string;
}

@Component({
  selector: 'app-editor-property-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Select, Textarea, Button, ButtonDirective, ButtonIcon, Tooltip],
  template: `
    <aside class="editor-props" aria-label="Propiedades de la dependencia">
      <div class="editor-props-head">
        <h2>{{ heading() }}</h2>
        <p>{{ subheading() }}</p>
      </div>

      <div class="editor-props-body">
        <div class="catalog-field">
          <label>Componente origen</label>
          <div class="editor-props-readonly" data-testid="editor-prop-origin">
            <strong>{{ context().originName }}</strong>
            <span>{{ context().originTypeLabel }}</span>
          </div>
        </div>

        <div class="catalog-field">
          <label>Componente destino</label>
          <div class="editor-props-readonly" data-testid="editor-prop-target">
            <strong>{{ context().targetName }}</strong>
            <span>{{ context().targetTypeLabel }}</span>
          </div>
        </div>

        <div class="catalog-field">
          <label for="editor-prop-type">Tipo de dependencia <abbr title="obligatorio">*</abbr></label>
          <p-select
            size="small"
            [fluid]="true"
            inputId="editor-prop-type"
            name="dependencyTypeId"
            [options]="typeOptions()"
            optionLabel="label"
            optionValue="value"
            [filter]="true"
            filterBy="label,searchText"
            filterPlaceholder="Buscar tipo…"
            emptyFilterMessage="Sin coincidencias"
            placeholder="Selecciona un tipo"
            appendTo="body"
            [showClear]="true"
            [ngModel]="form().dependencyTypeId"
            (ngModelChange)="onTypeChange($event)"
            [disabled]="busy()"
          />
        </div>

        <div class="catalog-field">
          <label for="editor-prop-scope">Alcance <abbr title="obligatorio">*</abbr></label>
          <p-select
            size="small"
            [fluid]="true"
            inputId="editor-prop-scope"
            name="dependencyScope"
            [options]="scopeOptions"
            optionLabel="label"
            optionValue="value"
            appendTo="body"
            [ngModel]="form().dependencyScope"
            (ngModelChange)="onScopeChange($event)"
            [disabled]="busy()"
          />
        </div>

        <div class="catalog-field">
          <span class="editor-props-flow-label" id="editor-prop-flow-label">
            Flujo <abbr title="obligatorio">*</abbr>
          </span>
          <div
            class="editor-flow-toggle"
            role="radiogroup"
            aria-labelledby="editor-prop-flow-label"
            data-testid="editor-prop-flow"
          >
            @for (option of flowOptions; track option.value) {
              <button
                type="button"
                class="editor-flow-option"
                role="radio"
                [attr.aria-checked]="form().flowTipe === option.value"
                [class.editor-flow-option--active]="form().flowTipe === option.value"
                [disabled]="busy()"
                (click)="onFlowChange(option.value)"
              >
                <span class="editor-flow-option__icon" aria-hidden="true">
                  @switch (option.value) {
                    @case ('O') {
                      <svg viewBox="0 0 24 12" width="22" height="12">
                        <path d="M2 6h16M14 2l6 4-6 4" />
                      </svg>
                    }
                    @case ('I') {
                      <svg viewBox="0 0 24 12" width="22" height="12">
                        <path d="M22 6H6M10 2 4 6l6 4" />
                      </svg>
                    }
                    @case ('B') {
                      <svg viewBox="0 0 24 12" width="22" height="12">
                        <path d="M8 2 2 6l6 4M16 2l6 4-6 4M6 6h12" />
                      </svg>
                    }
                  }
                </span>
                <span>{{ option.label }}</span>
              </button>
            }
          </div>
        </div>

        <div class="catalog-field">
          <label for="editor-prop-criticality">Criticidad</label>
          <p-select
            size="small"
            [fluid]="true"
            inputId="editor-prop-criticality"
            name="criticality"
            [options]="criticalityOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sin definir"
            appendTo="body"
            [showClear]="true"
            [ngModel]="form().criticality || null"
            (ngModelChange)="onCriticalityChange($event)"
            [disabled]="busy()"
          />
        </div>

        <div class="catalog-field">
          <label for="editor-prop-description">Descripción</label>
          <textarea
            pTextarea
            pSize="small"
            fluid
            id="editor-prop-description"
            name="description"
            rows="3"
            placeholder="Describe la relación entre origen y destino"
            autocomplete="off"
            [ngModel]="form().description"
            (ngModelChange)="onDescriptionChange($event)"
            [disabled]="busy()"
          ></textarea>
        </div>

        @if (formError()) {
          <p class="catalog-form-error" role="alert" data-testid="editor-prop-error">
            {{ formError() }}
          </p>
        }
      </div>

      <div class="editor-props-actions">
        @if (context().mode === 'edit') {
          <button
            type="button"
            pButton
            severity="danger"
            [outlined]="true"
            size="small"
            class="editor-props-delete"
            [disabled]="busy()"
            [loading]="deleting()"
            pTooltip="Eliminar dependencia"
            tooltipPosition="top"
            aria-label="Eliminar dependencia"
            data-testid="editor-prop-delete"
            (click)="remove.emit()"
          >
            <svg
              pButtonIcon
              viewBox="0 0 16 16"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5.5 6.2v6.2a.8.8 0 0 0 .8.8h3.4a.8.8 0 0 0 .8-.8V6.2" />
              <path d="M4 5.5h8" />
              <path d="M6.6 5.5V4.4a.8.8 0 0 1 .8-.8h1.2a.8.8 0 0 1 .8.8v1.1" />
              <path d="M7.2 7.6v3.2M8.8 7.6v3.2" />
            </svg>
          </button>
        }
        <div class="editor-props-actions-end">
          <p-button
            type="button"
            label="Cancelar"
            severity="secondary"
            [outlined]="true"
            size="small"
            styleClass="editor-props-action-btn"
            [disabled]="busy()"
            (onClick)="cancel.emit()"
          />
          <p-button
            type="button"
            [label]="saveLabel()"
            size="small"
            styleClass="editor-props-action-btn"
            [loading]="saving()"
            [disabled]="busy()"
            (onClick)="save.emit()"
            data-testid="editor-prop-save"
          />
        </div>
      </div>
    </aside>
  `,
  styles: `
    :host {
      display: block;
      min-height: 0;
      height: 100%;
    }

    .editor-props {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
      overflow: hidden;
    }

    .editor-props-head {
      flex: none;
      padding: 12px 12px 8px;
      border-bottom: 1px solid var(--line);
    }

    .editor-props-head h2 {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: var(--text);
    }

    .editor-props-head p {
      margin: 4px 0 0;
      font-size: 12px;
      line-height: 1.4;
      color: var(--text-muted);
    }

    .editor-props-body {
      flex: 1 1 auto;
      min-height: 0;
      overflow: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      scrollbar-width: thin;
    }

    .editor-props-readonly {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-height: 32px;
      padding: 6px 10px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--wash);
    }

    .editor-props-readonly strong {
      font-size: 13px;
      font-weight: 650;
      color: var(--text);
      line-height: 1.3;
    }

    .editor-props-readonly span {
      font-size: 11px;
      color: var(--text-muted);
      line-height: 1.3;
    }

    .editor-props-flow-label {
      display: block;
      margin-bottom: 4px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text);
    }

    .editor-flow-toggle {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
    }

    .editor-flow-option {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-height: 52px;
      padding: 6px 4px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: #fff;
      color: var(--text-muted);
      font: inherit;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }

    .editor-flow-option__icon {
      display: inline-flex;
      color: currentColor;
    }

    .editor-flow-option__icon svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .editor-flow-option:hover:not(:disabled) {
      background: var(--wash);
      color: var(--text);
    }

    .editor-flow-option--active {
      border-color: color-mix(in srgb, var(--brand-primary) 45%, var(--line));
      background: var(--brand-primary-soft);
      color: var(--brand-primary-dark);
    }

    .editor-flow-option:focus-visible {
      outline: 2px solid var(--brand-primary);
      outline-offset: 2px;
    }

    .editor-flow-option:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .editor-props-actions {
      flex: none;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-top: 1px solid var(--line);
      background: #fff;
    }

    .editor-props-actions-end {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 8px;
      margin-left: auto;
      min-width: 0;
    }

    :host ::ng-deep .editor-props-delete.p-button {
      box-sizing: border-box;
      width: 32px;
      min-width: 32px;
      height: 32px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      color: var(--status-danger);
      border-color: var(--status-danger);
      background: #fff;
    }

    :host ::ng-deep .editor-props-delete.p-button:not(:disabled):hover {
      color: var(--status-danger);
      border-color: var(--status-danger);
      background: color-mix(in srgb, var(--status-danger) 8%, #fff);
    }

    :host ::ng-deep .editor-props-delete.p-button:not(:disabled):active {
      background: color-mix(in srgb, var(--status-danger) 12%, #fff);
    }

    :host ::ng-deep .editor-props-delete .p-button-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin: 0;
      width: 20px;
      height: 20px;
      color: inherit;
    }

    :host ::ng-deep .editor-props-delete .p-button-icon svg,
    :host ::ng-deep .editor-props-delete svg.p-button-icon {
      display: block;
      width: 20px;
      height: 20px;
      flex-shrink: 0;
    }

    :host ::ng-deep .editor-props-action-btn.p-button {
      height: 32px;
      flex-shrink: 0;
      white-space: nowrap;
    }

    :host ::ng-deep .editor-props-action-btn .p-button-label {
      white-space: nowrap;
    }

    .catalog-form-error {
      margin: 0;
      padding: 8px 10px;
      border: 1px solid color-mix(in srgb, var(--status-danger, #b42318) 35%, var(--line));
      border-radius: 6px;
      background: color-mix(in srgb, var(--status-danger, #b42318) 8%, #fff);
      color: var(--status-danger, #b42318);
      font-size: 12px;
      line-height: 1.4;
    }
  `,
})
export class EditorPropertyPanelComponent {
  readonly context = input.required<EditorPropertyPanelContext>();
  readonly form = input.required<EditorPropertyForm>();
  readonly dependencyTypes = input.required<DependencyType[]>();
  readonly formError = input('');
  readonly saving = input(false);
  readonly deleting = input(false);

  readonly formChange = output<EditorPropertyForm>();
  readonly flowChange = output<FlowTipe>();
  readonly cancel = output<void>();
  readonly save = output<void>();
  readonly remove = output<void>();

  readonly busy = computed(() => this.saving() || this.deleting());

  readonly scopeOptions: { value: DependencyScope; label: string }[] = [
    { value: 'INTERNAL', label: 'INTERNA' },
    { value: 'EXTERNAL', label: 'EXTERNA' },
  ];

  readonly flowOptions: { value: FlowTipe; label: string }[] = [
    { value: 'O', label: 'Saliente' },
    { value: 'I', label: 'Entrante' },
    { value: 'B', label: 'Bidireccional' },
  ];

  readonly criticalityOptions: { value: Criticality; label: string }[] = [
    { value: 'LOW', label: 'BAJA' },
    { value: 'MEDIUM', label: 'MEDIA' },
    { value: 'HIGH', label: 'ALTA' },
    { value: 'CRITICAL', label: 'CRÍTICA' },
  ];

  readonly heading = computed(() =>
    this.context().mode === 'create' ? 'Nueva dependencia' : 'Editar dependencia',
  );

  readonly subheading = computed(() =>
    this.context().mode === 'create'
      ? 'Completa los datos y guarda para registrar la relación.'
      : 'Modifica los atributos de la dependencia seleccionada.',
  );

  readonly saveLabel = computed(() =>
    this.context().mode === 'create' ? 'Guardar dependencia' : 'Guardar cambios',
  );

  readonly typeOptions = computed(() =>
    this.dependencyTypes()
      .filter((type) => type.dependencyTypeId != null)
      .map((type) => {
        const label = type.typeName || type.typeCode || `Tipo ${type.dependencyTypeId}`;
        return {
          value: Number(type.dependencyTypeId),
          label,
          searchText: `${type.typeCode ?? ''} ${label}`.toLocaleLowerCase(),
        };
      }),
  );

  onTypeChange(value: number | null): void {
    this.emitForm({ ...this.form(), dependencyTypeId: value });
  }

  onScopeChange(value: DependencyScope): void {
    this.emitForm({ ...this.form(), dependencyScope: value });
  }

  onFlowChange(value: FlowTipe): void {
    if (this.busy() || this.form().flowTipe === value) return;
    this.emitForm({ ...this.form(), flowTipe: value });
    this.flowChange.emit(value);
  }

  onCriticalityChange(value: Criticality | null): void {
    this.emitForm({ ...this.form(), criticality: value ?? '' });
  }

  onDescriptionChange(value: string): void {
    this.emitForm({ ...this.form(), description: value ?? '' });
  }

  private emitForm(next: EditorPropertyForm): void {
    this.formChange.emit(next);
  }
}
