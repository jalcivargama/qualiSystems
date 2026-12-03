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
} from '../../../../modules/dependencias/components/dependencias/models/dependency.model';
import type { DependencyType } from '../../../../modules/dependencias/components/tipos-de-dependencia/models/dependency-type.model';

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
  templateUrl: './editor-property-panel.component.html',
  styleUrl: './editor-property-panel.component.css',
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
