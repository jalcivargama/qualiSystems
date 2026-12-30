export type ComponentType =
  | 'SYSTEM'
  | 'API'
  | 'DATABASE'
  | 'INFRASTRUCTURE'
  | 'EXTERNAL_SERVICE'
  | 'MESSAGING';

export type ActiveFlag = 'Y' | 'N';

/** Indicador DRP persistido: 0, 1 o null. */
export type DrpFlag = 0 | 1 | null;

export function drpFromCheckbox(checked: boolean): 0 | 1 {
  return checked ? 1 : 0;
}

export function isDrpChecked(drp: DrpFlag | undefined): boolean {
  return drp === 1;
}

export function normalizeDrp(drp: unknown): DrpFlag {
  if (drp === 0 || drp === 1) return drp;
  return null;
}

/** Entidad que regresa la API (GET / POST / PUT) */
export interface CatalogComponent {
  componentId?: number;
  componentType: ComponentType;
  name: string;
  acronym?: string | null;
  description?: string | null;
  resourceType?: string | null;
  isActive: ActiveFlag;
  /** Indicador DRP: 0, 1 o null. */
  drp?: DrpFlag;
  /** Grupo persistido al que pertenece el componente, si aplica. */
  groupId?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Body para CREATE y UPDATE (sin campos de solo lectura) */
export type ComponentRequest = Omit<CatalogComponent, 'componentId' | 'createdAt' | 'updatedAt'>;
