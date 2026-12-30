import { Component, OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { concatMap, forkJoin, from, Observable, of, switchMap, throwError, toArray } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { ToastService } from '../../../../../core/toast.service';
import { CatalogDateComponent } from '../../../../../shared/catalog/catalog-date.component';
import { AreasService } from '../../../../areas/components/areas/areas.service';
import { CatalogArea } from '../../../../areas/components/areas/models/catalog-area.model';
import { PeopleService } from '../../../../personas-y-roles/components/personas/people.service';
import { Person } from '../../../../personas-y-roles/components/personas/models/person.model';
import { ResponsibilityRolesService } from '../../../../personas-y-roles/components/roles-de-responsabilidad/responsibility-roles.service';
import { ResponsibilityRole } from '../../../../personas-y-roles/components/roles-de-responsabilidad/models/responsibility-role.model';
import { SystemResponsibilitiesService } from '../../../../personas-y-roles/components/responsables-de-sistemas/system-responsibilities.service';
import { TechnologiesService } from '../../../../tecnologia/components/tecnologias/technologies.service';
import { Technology } from '../../../../tecnologia/components/tecnologias/models/technology.model';
import { ComponentTechnologiesService } from '../../../../tecnologia/components/stack-tecnologico/component-technologies.service';
import { SystemDeploymentsService } from '../../../../operacion/components/despliegues/system-deployments.service';
import { ApisService } from '../../apis/apis.service';
import { ApiDetailRequest } from '../../apis/models/api-detail.model';
import { DatabaseDetailsService } from '../../bases-de-datos/database-details.service';
import { DatabaseDetailRequest } from '../../bases-de-datos/models/database-detail.model';
import { SystemDetailsService } from '../../sistemas/system-details.service';
import { SystemDetailRequest } from '../../sistemas/models/system-detail.model';
import { ComponentsService } from '../components.service';
import { CatalogComponent, ComponentRequest, ComponentType, drpFromCheckbox } from '../models/component.model';
import { InfraestructuraFormComponent } from '../../infraestructura/infraestructura-form/infraestructura-form.component';
import { InfrastructureCatalogService } from '../../infraestructura/infrastructure-catalog.service';
import { resolveInfrastructureCatalogError } from '../../infraestructura/infrastructure-catalog-errors';
import { InfrastructureCreateRequest } from '../../infraestructura/models/infrastructure-catalog.model';
import { emptyInfrastructureFormDraft } from '../../infraestructura/infraestructura-form/infraestructura-form.logic';
import {
  canSelectKind,
  exclusivityError,
  hasInfrastructure,
  INFRASTRUCTURE_EXCLUSIVITY_MESSAGE,
  kindDisabledReason,
} from './nuevo-componente-exclusivity';
import {
  toCatalogUpperCase,
  transformInputToLowerCase,
  transformPasteToLowerCase,
} from '../../../../../shared/functions/input.functions';
import { UppercaseInputDirective } from '../../../../../shared/directives/uppercase-input.directive';
import { TIPOS_AUTENTIFICACION_OPTIONS } from '../../../../../shared/enum/tipos.autentificacion.enum';
import { TIPOS_RECURSOS_OPTIONS } from '../../../../../shared/enum/tipos.recuros.enum';
import { SearchableSelectOption } from '../../../../../shared/ui/searchable-select/searchable-select.models';
import {
  CRITICALITY_OPTIONS,
  DEPLOYMENT_ENVIRONMENTS,
  DeploymentEnvironment,
  ENVIRONMENT_CODES,
  EnvConfig,
  MAX_NUEVO_COMPONENTES,
  NUEVO_COMPONENTE_INFRASTRUCTURE_OPTION,
  NUEVO_COMPONENTE_KIND_OPTIONS,
  NuevoComponenteDraft,
  NuevoComponenteForm,
  NuevoComponenteKind,
  PROTOCOL_OPTIONS,
  SYSTEM_STATUS_OPTIONS,
} from './nuevo-componente-modal.models';
import {
  DATABASE_COMPONENT_NAME_MAX_LENGTH,
  DATABASE_NAME_CORE_MAX_LENGTH,
  DATABASE_NAME_PREFIX,
  DATABASE_NAME_SUFFIX,
  buildDatabaseComponentName,
  stripDatabaseNameAffixes,
} from '../database-component-name';

@Component({
  selector: 'app-nuevo-componente-modal',
  imports: [
    FormsModule,
    Dialog,
    Button,
    InputText,
    Textarea,
    Select,
    CatalogDateComponent,
    UppercaseInputDirective,
    ConfirmDialog,
    InfraestructuraFormComponent,
  ],
  providers: [ConfirmationService],
  templateUrl: './nuevo-componente-modal.component.html',
  styleUrl: './nuevo-componente-modal.component.css',
})
export class NuevoComponenteModalComponent implements OnInit {
  private readonly peopleService = inject(PeopleService);
  private readonly responsibilityRolesService = inject(ResponsibilityRolesService);
  private readonly systemResponsibilitiesService = inject(SystemResponsibilitiesService);
  private readonly technologiesService = inject(TechnologiesService);
  private readonly areasService = inject(AreasService);
  private readonly componentsService = inject(ComponentsService);
  private readonly systemDetailsService = inject(SystemDetailsService);
  private readonly apisService = inject(ApisService);
  private readonly databaseDetailsService = inject(DatabaseDetailsService);
  private readonly systemDeploymentsService = inject(SystemDeploymentsService);
  private readonly componentTechnologiesService = inject(ComponentTechnologiesService);
  private readonly toastService = inject(ToastService);
  private readonly infrastructureCatalogService = inject(InfrastructureCatalogService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly infraForm = viewChild(InfraestructuraFormComponent);

  readonly open = input(false);
  /** `multi` (default) = alta de hasta 3 tipos; `single` = un solo componente. */
  readonly mode = input<'multi' | 'single'>('multi');
  /** Deshabilitado por defecto: el editor de dependencias no registra infraestructura. */
  readonly allowInfrastructure = input(false);
  readonly closed = output<void>();
  readonly saved = output<CatalogComponent[]>();

  readonly people = signal<Person[]>([]);
  readonly roles = signal<ResponsibilityRole[]>([]);
  readonly technologies = signal<Technology[]>([]);
  readonly areas = signal<CatalogArea[]>([]);
  readonly drafts = signal<NuevoComponenteDraft[]>([]);
  readonly loadingCatalogs = signal(false);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly showTypePicker = signal(false);
  readonly pendingKind = signal<NuevoComponenteKind | ''>('');
  readonly singleKind = signal<NuevoComponenteKind | ''>('');
  readonly infraFormEpoch = signal(0);
  readonly infrastructureExclusivityMessage = INFRASTRUCTURE_EXCLUSIVITY_MESSAGE;

  readonly activeFlagOptions = [
    { value: 'Y' as const, label: 'SÍ' },
    { value: 'N' as const, label: 'NO' },
  ];

  readonly kindOptions = computed(() =>
    this.allowInfrastructure()
      ? [...NUEVO_COMPONENTE_KIND_OPTIONS, NUEVO_COMPONENTE_INFRASTRUCTURE_OPTION]
      : NUEVO_COMPONENTE_KIND_OPTIONS,
  );
  readonly protocolOptions = PROTOCOL_OPTIONS;
  readonly protocolSelectOptions = PROTOCOL_OPTIONS.map((protocol) => ({
    value: protocol,
    label: protocol,
  }));
  readonly criticalityOptions = CRITICALITY_OPTIONS;
  readonly systemStatusOptions = SYSTEM_STATUS_OPTIONS;
  readonly deploymentEnvironments = DEPLOYMENT_ENVIRONMENTS;
  readonly resourceTypeOptions = TIPOS_RECURSOS_OPTIONS;
  readonly authenticationMethodOptions = TIPOS_AUTENTIFICACION_OPTIONS;
  readonly databaseNamePrefix = DATABASE_NAME_PREFIX;
  readonly databaseNameSuffix = DATABASE_NAME_SUFFIX;
  readonly databaseNameCoreMaxLength = DATABASE_NAME_CORE_MAX_LENGTH;
  readonly maxComponents = MAX_NUEVO_COMPONENTES;
  readonly transformToLowerCase = transformInputToLowerCase;
  readonly transformPasteToLower = transformPasteToLowerCase;

  private seq = 0;

  readonly availablePeople = computed(() =>
    this.people().filter(
      (person) =>
        person.personId != null && String(person.isActive ?? 'Y').toUpperCase() === 'Y',
    ),
  );

  readonly availableRoles = computed(() =>
    this.roles().filter((role) => role.roleId != null),
  );

  readonly peopleOptions = computed<SearchableSelectOption[]>(() =>
    this.availablePeople().map((person) => ({
      value: Number(person.personId),
      label: person.fullName?.trim() || String(person.personId),
      searchText: person.email?.trim() || '',
    })),
  );

  readonly roleOptions = computed<SearchableSelectOption[]>(() =>
    this.availableRoles().map((role) => ({
      value: Number(role.roleId),
      label: role.roleName?.trim() || String(role.roleId),
      searchText: role.roleCode?.trim() || '',
    })),
  );

  readonly areaOptions = computed<SearchableSelectOption[]>(() =>
    this.areas().map((area) => ({
      value: area.areaName,
      label: area.areaName?.trim() || area.areaName,
      searchText: [area.acronym, area.description].filter(Boolean).join(' '),
    })),
  );

  readonly databaseEngineOptions = computed<SearchableSelectOption[]>(() =>
    this.technologies()
      .filter(
        (technology) =>
          String(technology.category ?? '')
            .trim()
            .toUpperCase() === 'DATABASE' && !!technology.name?.trim(),
      )
      .map((technology) => ({
        value: technology.name.trim(),
        label: technology.name.trim(),
        searchText: String(technology.technologyId ?? ''),
      })),
  );

  readonly isSingleMode = computed(() => this.mode() === 'single');

  readonly selectedKinds = computed(() => this.drafts().map((draft) => draft.kind));

  readonly hasInfrastructureDraft = computed(() => hasInfrastructure(this.selectedKinds()));

  readonly availableKindOptions = computed(() => {
    const selected = this.selectedKinds();
    return this.kindOptions().map((option) => ({
      ...option,
      disabled: this.isSingleMode() ? false : !canSelectKind(option.value, selected),
    }));
  });

  readonly canAddMore = computed(() => {
    if (this.isSingleMode()) {
      return this.drafts().length === 0;
    }
    if (this.hasInfrastructureDraft()) return false;
    return (
      this.drafts().length < this.maxComponents &&
      this.availableKindOptions().some((option) => !option.disabled)
    );
  });

  ngOnInit(): void {
    this.loadCatalogs();
  }

  onVisibleChange(open: boolean): void {
    if (!open) this.close();
  }

  close(): void {
    if (this.saving()) return;
    this.reset();
    this.closed.emit();
  }

  reset(): void {
    this.drafts.set([]);
    this.formError.set('');
    this.saving.set(false);
    this.showTypePicker.set(false);
    this.pendingKind.set('');
    this.singleKind.set('');
    this.infraFormEpoch.update((value) => value + 1);
  }

  kindLabel(kind: NuevoComponenteKind): string {
    return this.kindOptions().find((option) => option.value === kind)?.label ?? kind;
  }

  toggleTypePicker(): void {
    if (this.isSingleMode()) return;
    if (!this.canAddMore() && !this.showTypePicker()) return;
    this.showTypePicker.update((open) => !open);
    this.pendingKind.set('');
  }

  onKindSelected(kind: NuevoComponenteKind | ''): void {
    if (!kind || this.saving()) return;
    if (kind === 'INFRASTRUCTURE' && !this.allowInfrastructure()) {
      this.formError.set('El tipo seleccionado no está disponible.');
      return;
    }

    if (this.isSingleMode()) {
      this.requestSingleKindChange(kind);
      return;
    }

    const blocked = kindDisabledReason(kind, this.selectedKinds());
    if (blocked) {
      this.formError.set(blocked);
      return;
    }

    this.drafts.update((list) => [...list, this.createDraft(kind)]);
    if (kind === 'INFRASTRUCTURE') {
      this.infraFormEpoch.update((value) => value + 1);
    }
    this.pendingKind.set('');
    this.showTypePicker.set(false);
    this.formError.set('');
  }

  onSingleKindChange(kind: NuevoComponenteKind | ''): void {
    if (this.saving() || !this.isSingleMode()) return;
    if (!kind) {
      this.singleKind.set('');
      this.drafts.set([]);
      this.formError.set('');
      return;
    }
    this.requestSingleKindChange(kind);
  }

  changeDraftKind(draftId: string, kind: NuevoComponenteKind | ''): void {
    if (this.saving() || !kind) return;
    const current = this.drafts().find((draft) => draft.id === draftId);
    if (!current || current.kind === kind) return;
    if (!this.allowInfrastructure() && kind === 'INFRASTRUCTURE') {
      this.formError.set('El tipo seleccionado no está disponible.');
      return;
    }

    const others = this.selectedKinds().filter((_, index) => this.drafts()[index]?.id !== draftId);
    const blocked = kindDisabledReason(kind, others);
    if (blocked) {
      this.formError.set(blocked);
      return;
    }

    const apply = () => this.replaceDraftKind(draftId, kind);
    if (this.draftHasCapturedData(current)) {
      this.confirmation.confirm({
        header: 'Cambiar tipo de componente',
        message:
          'El borrador contiene información capturada. Si cambias el tipo, se perderán esos datos.',
        acceptLabel: 'Cambiar tipo',
        rejectLabel: 'Cancelar',
        rejectButtonStyleClass: 'p-button-outlined',
        defaultFocus: 'reject',
        accept: apply,
      });
      return;
    }
    apply();
  }

  removeDraft(draftId: string): void {
    if (this.saving() || this.isSingleMode()) return;
    const current = this.drafts().find((draft) => draft.id === draftId);
    this.drafts.update((list) => list.filter((draft) => draft.id !== draftId));
    if (current?.kind === 'INFRASTRUCTURE') {
      this.infraFormEpoch.update((value) => value + 1);
    }
    this.formError.set('');
  }

  patchCommonField(
    draftId: string,
    field: 'name' | 'acronym' | 'resourceType' | 'description' | 'isActive',
    value: string,
  ): void {
    this.drafts.update((list) =>
      list.map((draft) => {
        if (draft.id !== draftId) return draft;
        if (field === 'name' && draft.kind === 'DATABASE') {
          return { ...draft, name: toCatalogUpperCase(stripDatabaseNameAffixes(value)) };
        }
        if (field === 'name' || field === 'acronym') {
          return { ...draft, [field]: toCatalogUpperCase(value) };
        }
        return { ...draft, [field]: value };
      }),
    );
  }

  patchDrp(draftId: string, checked: boolean): void {
    this.drafts.update((list) =>
      list.map((draft) => (draft.id === draftId ? { ...draft, drp: checked } : draft)),
    );
  }

  setResponsible(draftId: string, personId: number | string | null): void {
    const id = this.toId(personId);
    this.drafts.update((list) =>
      list.map((draft) =>
        draft.id === draftId ? { ...draft, responsiblePersonId: id } : draft,
      ),
    );
  }

  setResponsibleRole(draftId: string, roleId: number | string | null): void {
    const id = this.toId(roleId);
    this.drafts.update((list) =>
      list.map((draft) =>
        draft.id === draftId ? { ...draft, responsibleRoleId: id } : draft,
      ),
    );
  }

  patchSystemField(
    draftId: string,
    field: 'ownerArea' | 'criticality' | 'systemStatus' | 'goLiveDate' | 'endOfLifeDate',
    value: string | number | null,
  ): void {
    const normalized = value == null ? '' : String(value);
    this.drafts.update((list) =>
      list.map((draft) =>
        draft.id === draftId
          ? { ...draft, system: { ...draft.system, [field]: normalized } }
          : draft,
      ),
    );
  }

  patchApiField(
    draftId: string,
    field:
      | 'apiVersion'
      | 'url'
      | 'urlDoc'
      | 'certificateValidity'
      | 'protocol'
      | 'authenticationMethod'
      | 'slaDescription',
    value: string,
  ): void {
    this.drafts.update((list) =>
      list.map((draft) =>
        draft.id === draftId
          ? {
              ...draft,
              api: {
                ...draft.api,
                [field]: field === 'apiVersion' ? toCatalogUpperCase(value) : value,
              },
            }
          : draft,
      ),
    );
  }

  patchDatabaseField(
    draftId: string,
    field: 'engine' | 'engineVersion' | 'instanceName' | 'schemaName',
    value: string | number | null,
  ): void {
    const raw = value == null ? '' : String(value);
    const normalized =
      field === 'engineVersion' || field === 'schemaName' ? toCatalogUpperCase(raw) : raw;
    this.drafts.update((list) =>
      list.map((draft) =>
        draft.id === draftId
          ? { ...draft, database: { ...draft.database, [field]: normalized } }
          : draft,
      ),
    );
  }

  updateDeploymentUrl(draftId: string, index: number, url: string): void {
    this.drafts.update((list) =>
      list.map((draft) => {
        if (draft.id !== draftId) return draft;
        const deployments = draft.deployments.map((deployment, depIndex) =>
          depIndex === index ? { ...deployment, url } : deployment,
        );
        return { ...draft, deployments };
      }),
    );
  }

  toggleTechnology(draftId: string, technologyId: number): void {
    this.drafts.update((list) =>
      list.map((draft) => {
        if (draft.id !== draftId) return draft;
        const selected = draft.technologyIds.includes(technologyId);
        return {
          ...draft,
          technologyIds: selected
            ? draft.technologyIds.filter((id) => id !== technologyId)
            : [...draft.technologyIds, technologyId],
        };
      }),
    );
  }

  removeTechnology(draftId: string, technologyId: number): void {
    this.drafts.update((list) =>
      list.map((draft) =>
        draft.id === draftId
          ? {
              ...draft,
              technologyIds: draft.technologyIds.filter((id) => id !== technologyId),
            }
          : draft,
      ),
    );
  }

  selectedTechnologies(draft: NuevoComponenteDraft): Technology[] {
    const selected = new Set(draft.technologyIds);
    return this.technologies().filter(
      (tech) => tech.technologyId != null && selected.has(tech.technologyId),
    );
  }

  availableTechnologies(draft: NuevoComponenteDraft): Technology[] {
    const selected = new Set(draft.technologyIds);
    return this.technologies().filter(
      (tech) => tech.technologyId != null && !selected.has(tech.technologyId),
    );
  }

  personLabel(person: Person): string {
    const name = person.fullName?.trim() || String(person.personId ?? '—');
    const email = person.email?.trim();
    return email ? `${name} (${email})` : name;
  }

  roleLabel(role: ResponsibilityRole): string {
    const name = role.roleName?.trim() || String(role.roleId ?? '—');
    const code = role.roleCode?.trim();
    return code ? `${name} (${code})` : name;
  }

  deploymentLabel(environment: DeploymentEnvironment): string {
    return (
      this.deploymentEnvironments.find((option) => option.value === environment)?.label ??
      environment
    );
  }

  submit(): void {
    if (this.saving()) return;

    const drafts = this.drafts();
    if (this.isSingleMode()) {
      if (drafts.length !== 1) {
        this.formError.set('Selecciona el tipo y completa un solo componente.');
        return;
      }
    } else if (drafts.length === 0) {
      this.formError.set('Agrega al menos un componente.');
      return;
    }

    const kinds = drafts.map((draft) => draft.kind);
    const combinationError = exclusivityError(kinds);
    if (combinationError) {
      this.formError.set(combinationError);
      return;
    }
    if (hasInfrastructure(kinds) && !this.allowInfrastructure()) {
      this.formError.set('El tipo seleccionado no está disponible.');
      return;
    }

    if (drafts.length === 1 && drafts[0].kind === 'INFRASTRUCTURE') {
      this.saveInfrastructure();
      return;
    }

    for (const draft of drafts) {
      const error = this.validateDraft(draft);
      if (error) {
        this.formError.set(
          this.isSingleMode() ? error : `${this.kindLabel(draft.kind)}: ${error}`,
        );
        return;
      }
    }

    const payloads = drafts.map((draft) => this.toPayload(draft));
    this.formError.set('');
    this.saving.set(true);

    from(payloads)
      .pipe(
        concatMap((payload) => this.saveOne(payload)),
        toArray(),
      )
      .subscribe({
        next: (created) => {
          const count = created.length;
          this.toastService.success(
            count === 1
              ? 'Componente creado correctamente'
              : `${count} componentes creados correctamente`,
          );
          this.saved.emit(created);
          this.reset();
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastService.error(this.resolveSaveError(error));
        },
      });
  }

  private validateDraft(draft: NuevoComponenteDraft): string | null {
    const name = this.resolveDraftName(draft);
    if (!name) return 'El nombre es obligatorio.';
    if (name.length > DATABASE_COMPONENT_NAME_MAX_LENGTH) {
      return 'El nombre no puede superar 200 caracteres.';
    }
    if (!draft.isActive) return 'Selecciona si el componente está activo.';

    if (draft.kind === 'SYSTEM') {
      if (!draft.system.systemStatus) return 'Selecciona el estado del sistema.';


      const goLiveDate = draft.system.goLiveDate.trim();
      const endOfLifeDate = draft.system.endOfLifeDate.trim();
      if (goLiveDate && endOfLifeDate && endOfLifeDate < goLiveDate) {
        return 'La fecha de fin de vida no puede ser anterior a la puesta en producción.';
      }

      const hasPerson = draft.responsiblePersonId != null;
      const hasRole = draft.responsibleRoleId != null;
      if (hasPerson !== hasRole) {
        return 'Para asignar responsable debes seleccionar persona y rol.';
      }

      if (draft.deployments.some((deployment) => deployment.url.trim().length > 2000)) {
        return 'La URL de despliegue no puede superar 2000 caracteres.';
      }
    }

    if (draft.kind === 'API') {
      if (draft.api.apiVersion.trim().length > 50) {
        return 'La versión de API no puede superar 50 caracteres.';
      }
      if (draft.api.url.trim().length > 2000) {
        return 'La URL Estado del API no puede superar 2000 caracteres.';
      }
      if (draft.api.urlDoc.trim().length > 2000) {
        return 'La URL Documentación del API no puede superar 2000 caracteres.';
      }
      const certificateValidity = draft.api.certificateValidity.trim();
      if (certificateValidity && !/^\d{4}-\d{2}-\d{2}$/.test(certificateValidity)) {
        return 'La validez del certificado debe tener formato YYYY-MM-DD.';
      }
      if (draft.api.protocol.trim().length > 30) {
        return 'El protocolo no puede superar 30 caracteres.';
      }
      if (draft.deployments.some((deployment) => deployment.url.trim().length > 2000)) {
        return 'La URL de despliegue no puede superar 2000 caracteres.';
      }
    }

    if (draft.kind === 'DATABASE') {
      const engine = draft.database.engine.trim();
      if (!engine) return 'El motor de base de datos es obligatorio.';
      if (draft.database.engineVersion.trim().length > 100) {
        return 'La versión no puede superar 100 caracteres.';
      }
      if (draft.database.instanceName.trim().length > 200) {
        return 'La instancia no puede superar 200 caracteres.';
      }
      if (draft.database.schemaName.trim().length > 200) {
        return 'El esquema no puede superar 200 caracteres.';
      }
    }

    return null;
  }

  private toPayload(draft: NuevoComponenteDraft): NuevoComponenteForm {
    const { id: _id, ...rest } = draft;
    return {
      ...structuredClone(rest),
      name: this.resolveDraftName(draft),
      acronym: toCatalogUpperCase(draft.acronym).trim(),
      resourceType: draft.resourceType.trim(),
      description: draft.description.trim(),
      api: {
        ...rest.api,
        apiVersion: toCatalogUpperCase(rest.api.apiVersion).trim(),
      },
      database: {
        ...rest.database,
        engineVersion: toCatalogUpperCase(rest.database.engineVersion).trim(),
        schemaName: toCatalogUpperCase(rest.database.schemaName).trim(),
      },
      responsiblePersonId: draft.kind === 'SYSTEM' ? draft.responsiblePersonId : null,
      responsibleRoleId: draft.kind === 'SYSTEM' ? draft.responsibleRoleId : null,
      technologyIds: [...draft.technologyIds],
    };
  }

  private resolveDraftName(draft: NuevoComponenteDraft): string {
    const raw = toCatalogUpperCase(draft.name).trim();
    if (!raw) return '';
    if (draft.kind === 'DATABASE') {
      return buildDatabaseComponentName(raw);
    }
    return raw;
  }

  private requestSingleKindChange(kind: NuevoComponenteKind): void {
    if (!this.allowInfrastructure() && kind === 'INFRASTRUCTURE') {
      this.formError.set('El tipo seleccionado no está disponible.');
      return;
    }
    const current = this.drafts()[0];
    if (current?.kind === kind && this.drafts().length === 1) {
      this.singleKind.set(kind);
      return;
    }
    const apply = () => this.applySingleKind(kind);
    const involvesInfrastructure =
      current?.kind === 'INFRASTRUCTURE' || kind === 'INFRASTRUCTURE';
    if (current && involvesInfrastructure && this.draftHasCapturedData(current) && current.kind !== kind) {
      this.confirmation.confirm({
        header: 'Cambiar tipo de componente',
        message:
          'El borrador contiene información capturada. Si cambias el tipo, se perderán esos datos.',
        acceptLabel: 'Cambiar tipo',
        rejectLabel: 'Cancelar',
        rejectButtonStyleClass: 'p-button-outlined',
        defaultFocus: 'reject',
        accept: apply,
        reject: () => this.singleKind.set(current.kind),
      });
      return;
    }
    apply();
  }

  private applySingleKind(kind: NuevoComponenteKind): void {
    this.singleKind.set(kind);
    this.drafts.set([this.createDraft(kind)]);
    this.infraFormEpoch.update((value) => value + 1);
    this.formError.set('');
  }

  private replaceDraftKind(draftId: string, kind: NuevoComponenteKind): void {
    this.drafts.update((list) =>
      list.map((draft) => (draft.id === draftId ? { ...this.createDraft(kind), id: draftId } : draft)),
    );
    this.infraFormEpoch.update((value) => value + 1);
    this.formError.set('');
  }

  private saveInfrastructure(): void {
    const form = this.infraForm();
    const payload = form?.buildPayload() ?? null;
    if (!payload) {
      this.formError.set(form?.validation().formError || 'Revisa el formulario de infraestructura.');
      return;
    }

    this.formError.set('');
    this.saving.set(true);
    this.infrastructureCatalogService.create(payload as InfrastructureCreateRequest).subscribe({
      next: (created) => {
        this.toastService.success('Componente creado correctamente');
        this.saved.emit([
          {
            componentId: created.componentId,
            componentType: 'INFRASTRUCTURE',
            name: payload.name,
            isActive: payload.isActive,
          },
        ]);
        this.reset();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toastService.error(resolveInfrastructureCatalogError(error, 'create'));
      },
    });
  }

  private draftHasCapturedData(draft: NuevoComponenteDraft): boolean {
    if (draft.kind === 'INFRASTRUCTURE') {
      const state = this.infraForm()?.getState() ?? emptyInfrastructureFormDraft();
      const empty = emptyInfrastructureFormDraft();
      return JSON.stringify({ ...state, services: state.services.map(stripServiceIds) }) !==
        JSON.stringify({ ...empty, services: [] });
    }

    if (
      draft.name.trim() ||
      draft.acronym.trim() ||
      draft.resourceType.trim() ||
      draft.description.trim() ||
      draft.drp ||
      draft.responsiblePersonId != null ||
      draft.responsibleRoleId != null ||
      draft.technologyIds.length > 0
    ) {
      return true;
    }
    if (draft.kind === 'SYSTEM') {
      return Boolean(
        draft.system.ownerArea.trim() ||
          draft.system.criticality ||
          draft.system.goLiveDate.trim() ||
          draft.system.endOfLifeDate.trim() ||
          draft.system.systemStatus !== 'ACTIVE' ||
          draft.deployments.some((deployment) => deployment.url.trim()),
      );
    }
    if (draft.kind === 'API') {
      return Boolean(
        draft.api.apiVersion.trim() ||
          draft.api.url.trim() ||
          draft.api.urlDoc.trim() ||
          draft.api.certificateValidity.trim() ||
          draft.api.protocol.trim() ||
          draft.api.authenticationMethod.trim() ||
          draft.api.slaDescription.trim() ||
          draft.deployments.some((deployment) => deployment.url.trim()),
      );
    }
    if (draft.kind === 'DATABASE') {
      return Boolean(
        draft.database.engine.trim() ||
          draft.database.engineVersion.trim() ||
          draft.database.instanceName.trim() ||
          draft.database.schemaName.trim(),
      );
    }
    return false;
  }

  private saveOne(payload: NuevoComponenteForm): Observable<CatalogComponent> {
    if (payload.kind === 'INFRASTRUCTURE') {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            statusText: INFRASTRUCTURE_EXCLUSIVITY_MESSAGE,
          }),
      );
    }
    const componentType = this.mapKindToComponentType(payload.kind);
    if (!componentType) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            statusText: 'Tipo de componente no soportado.',
          }),
      );
    }

    const componentBody: ComponentRequest = {
      componentType,
      name: payload.name,
      isActive: payload.isActive,
      drp: drpFromCheckbox(payload.drp),
    };
    if (payload.acronym) componentBody.acronym = payload.acronym;
    if (payload.resourceType) componentBody.resourceType = payload.resourceType;
    if (payload.description) componentBody.description = payload.description;

    return this.componentsService.createNewComponent(componentBody).pipe(
      switchMap((created) =>
        this.afterComponentCreated(created, payload).pipe(
          switchMap((componentId) => this.saveDeployments(componentId, payload)),
          switchMap((componentId) => this.saveSystemResponsibility(componentId, payload)),
          switchMap((componentId) =>
            this.saveTechnologyStack(componentId, payload.technologyIds),
          ),
          switchMap(() => of(created)),
        ),
      ),
    );
  }

  private afterComponentCreated(
    created: CatalogComponent,
    payload: NuevoComponenteForm,
  ): Observable<number> {
    const componentId = Number(created.componentId);
    if (!Number.isFinite(componentId)) {
      return throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            statusText: 'El componente se creó sin identificador.',
          }),
      );
    }

    if (payload.kind === 'SYSTEM') {
      return this.saveSystemDetail(componentId, payload);
    }

    if (payload.kind === 'API') {
      return this.saveApiDetail(componentId, payload);
    }

    if (payload.kind === 'DATABASE') {
      return this.saveDatabaseDetail(componentId, payload);
    }

    return of(componentId);
  }

  private saveSystemDetail(
    componentId: number,
    payload: NuevoComponenteForm,
  ): Observable<number> {
    const ownerArea = payload.system.ownerArea.trim();
    const goLiveDate = payload.system.goLiveDate.trim();
    const endOfLifeDate = payload.system.endOfLifeDate.trim();
    const businessObjective = payload.description.trim();

    const systemBody: SystemDetailRequest = {
      componentId,
      systemStatus: payload.system.systemStatus,
      goLiveDate: goLiveDate || null,
      endOfLifeDate: endOfLifeDate || null,
    };
    if (businessObjective) systemBody.businessObjective = businessObjective;
    if (ownerArea) systemBody.ownerArea = ownerArea;
    if (payload.system.criticality) systemBody.criticality = payload.system.criticality;

    return this.systemDetailsService
      .createSystemDetail(systemBody)
      .pipe(switchMap(() => of(componentId)));
  }

  private saveApiDetail(
    componentId: number,
    payload: NuevoComponenteForm,
  ): Observable<number> {
    const apiVersion = payload.api.apiVersion.trim();
    const url = payload.api.url.trim();
    const urlDoc = payload.api.urlDoc.trim();
    const certificateValidity = payload.api.certificateValidity.trim();
    const protocol = payload.api.protocol.trim();
    const authenticationMethod = payload.api.authenticationMethod.trim();
    const slaDescription = payload.api.slaDescription.trim();

    const apiBody: ApiDetailRequest = { componentId };
    if (apiVersion) apiBody.apiVersion = apiVersion;
    if (url) apiBody.url = url;
    if (urlDoc) apiBody.urlDoc = urlDoc;
    if (certificateValidity) apiBody.certificateValidity = certificateValidity;
    if (protocol) apiBody.protocol = protocol;
    if (authenticationMethod) apiBody.authenticationMethod = authenticationMethod;
    if (slaDescription) apiBody.slaDescription = slaDescription;

    return this.apisService.createApiDetail(apiBody).pipe(switchMap(() => of(componentId)));
  }

  private saveDatabaseDetail(
    componentId: number,
    payload: NuevoComponenteForm,
  ): Observable<number> {
    const engine = payload.database.engine.trim();
    const engineVersion = payload.database.engineVersion.trim();
    const instanceName = payload.database.instanceName.trim().toLowerCase();
    const schemaName = payload.database.schemaName.trim();

    const databaseBody: DatabaseDetailRequest = { componentId, engine };
    if (engineVersion) databaseBody.engineVersion = engineVersion;
    if (instanceName) databaseBody.instanceName = instanceName;
    if (schemaName) databaseBody.schemaName = schemaName;

    return this.databaseDetailsService
      .createDatabaseDetail(databaseBody)
      .pipe(switchMap(() => of(componentId)));
  }

  private saveDeployments(
    componentId: number,
    payload: NuevoComponenteForm,
  ): Observable<number> {
    if (payload.kind !== 'SYSTEM' && payload.kind !== 'API') {
      return of(componentId);
    }

    const toCreate = payload.deployments
      .map((deployment) => ({
        environment: deployment.environment,
        url: deployment.url.trim(),
      }))
      .filter((deployment) => deployment.url.length > 0);

    if (toCreate.length === 0) {
      return of(componentId);
    }

    return forkJoin(
      toCreate.map((deployment) =>
        this.systemDeploymentsService.createSystemDeployment({
          componentId,
          environment: deployment.environment,
          url: deployment.url,
        }),
      ),
    ).pipe(switchMap(() => of(componentId)));
  }

  private saveSystemResponsibility(
    componentId: number,
    payload: NuevoComponenteForm,
  ): Observable<number> {
    if (
      payload.kind !== 'SYSTEM' ||
      payload.responsiblePersonId == null ||
      payload.responsibleRoleId == null
    ) {
      return of(componentId);
    }

    return this.systemResponsibilitiesService
      .createSystemResponsibility({
        componentId,
        personId: payload.responsiblePersonId,
        roleId: payload.responsibleRoleId,
      })
      .pipe(switchMap(() => of(componentId)));
  }

  private saveTechnologyStack(componentId: number, technologyIds: number[]): Observable<number> {
    if (technologyIds.length === 0) {
      return of(componentId);
    }

    return this.componentTechnologiesService
      .createComponentTechnologiesBatch({
        componentId,
        technologies: technologyIds,
        version: '',
        isPrimary: 'N',
      })
      .pipe(switchMap(() => of(componentId)));
  }

  private mapKindToComponentType(kind: NuevoComponenteKind): ComponentType | null {
    switch (kind) {
      case 'SYSTEM':
        return 'SYSTEM';
      case 'API':
        return 'API';
      case 'DATABASE':
        return 'DATABASE';
      case 'INFRASTRUCTURE':
        return 'INFRASTRUCTURE';
      default:
        return null;
    }
  }

  private createDraft(kind: NuevoComponenteKind): NuevoComponenteDraft {
    return {
      id: `cmp-${++this.seq}`,
      kind,
      parentComponentId: null,
      isActive: 'Y',
      name: '',
      acronym: '',
      resourceType: '',
      description: '',
      drp: false,
      responsiblePersonId: null,
      responsibleRoleId: null,
      technologyIds: [],
      system: {
        ownerArea: '',
        criticality: '',
        systemStatus: 'ACTIVE',
        goLiveDate: '',
        endOfLifeDate: '',
      },
      deployments: DEPLOYMENT_ENVIRONMENTS.map((option) => ({
        environment: option.value,
        url: '',
      })),
      frontend: { environments: this.emptyEnvironments() },
      api: {
        apiVersion: '',
        url: '',
        urlDoc: '',
        certificateValidity: '',
        protocol: '',
        authenticationMethod: '',
        slaDescription: '',
      },
      database: {
        engine: '',
        engineVersion: '',
        instanceName: '',
        schemaName: '',
      },
    };
  }

  private emptyEnvironments(): EnvConfig[] {
    return ENVIRONMENT_CODES.map((env) => ({ env, version: '', url: '' }));
  }

  private toId(value: number | string | null | undefined): number | null {
    if (value == null || value === '') return null;
    const id = Number(value);
    return Number.isFinite(id) ? id : null;
  }

  private loadCatalogs(): void {
    this.loadingCatalogs.set(true);

    this.peopleService.getPeople().subscribe({
      next: (people) => this.people.set(people ?? []),
      error: (error: HttpErrorResponse) => {
        this.people.set([]);
        this.toastService.error(this.resolveCatalogError(error, 'personas'));
      },
    });

    this.responsibilityRolesService.getAllResponsibilityRoles().subscribe({
      next: (roles) => this.roles.set(roles ?? []),
      error: (error: HttpErrorResponse) => {
        this.roles.set([]);
        this.toastService.error(this.resolveCatalogError(error, 'roles'));
      },
    });

    this.technologiesService.getAllTechnologies().subscribe({
      next: (technologies) => {
        this.technologies.set(technologies ?? []);
        this.loadingCatalogs.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.technologies.set([]);
        this.loadingCatalogs.set(false);
        this.toastService.error(this.resolveCatalogError(error, 'tecnologías'));
      },
    });

    this.areasService.getAllAreas().subscribe({
      next: (areas) => this.areas.set(areas ?? []),
      error: (error: HttpErrorResponse) => {
        this.areas.set([]);
        this.toastService.error(this.resolveCatalogError(error, 'áreas'));
      },
    });
  }

  private resolveCatalogError(error: HttpErrorResponse, catalog: string): string {
    if (error.status === 401) return 'Sesión inválida o expirada. Vuelve a iniciar sesión.';
    if (error.status === 403) return `No tienes autorización para consultar ${catalog}.`;
    return `No fue posible cargar el catálogo de ${catalog}.`;
  }

  private resolveSaveError(error: HttpErrorResponse): string {
    const body = error.error;
    if (body && typeof body === 'object' && typeof body.msg === 'string' && body.msg.trim()) {
      return body.msg;
    }
    if (typeof body === 'string' && body.trim()) return body;
    if (error.statusText && error.status === 500 && error.statusText.includes('identificador')) {
      return error.statusText;
    }
    if (error.status === 401) return 'Sesión inválida o expirada. Vuelve a iniciar sesión.';
    if (error.status === 403) return 'No tienes autorización para esta operación.';
    if (error.status === 409) {
      return 'Conflicto al guardar: el componente, detalle o stack ya existe.';
    }
    if (error.status === 400) return 'Datos inválidos. Revisa el formulario.';
    return 'No fue posible completar el alta del componente.';
  }
}

function stripServiceIds(service: { name: string; protocol: string; port: string }) {
  return { name: service.name, protocol: service.protocol, port: service.port };
}
