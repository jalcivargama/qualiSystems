import { NuevoComponenteKind } from './nuevo-componente-modal.models';

export const INFRASTRUCTURE_EXCLUSIVITY_MESSAGE =
  'Infraestructura debe registrarse de manera independiente.';

export const STANDARD_KIND_LIMIT_MESSAGE =
  'Solo puedes agregar hasta 3 componentes, uno de cada tipo.';

export function hasInfrastructure(kinds: readonly NuevoComponenteKind[]): boolean {
  return kinds.includes('INFRASTRUCTURE');
}

export function exclusivityError(kinds: readonly NuevoComponenteKind[]): string | null {
  if (kinds.length === 0) return null;
  if (new Set(kinds).size !== kinds.length) {
    return 'Solo se permite un componente de cada tipo.';
  }
  if (hasInfrastructure(kinds) && kinds.length > 1) {
    return INFRASTRUCTURE_EXCLUSIVITY_MESSAGE;
  }
  const standardCount = kinds.filter((kind) => kind !== 'INFRASTRUCTURE').length;
  if (standardCount > 3) {
    return STANDARD_KIND_LIMIT_MESSAGE;
  }
  return null;
}

export function canSelectKind(
  kind: NuevoComponenteKind,
  selected: readonly NuevoComponenteKind[],
): boolean {
  if (selected.includes(kind)) return false;
  if (kind === 'INFRASTRUCTURE') return selected.length === 0;
  if (hasInfrastructure(selected)) return false;
  return selected.filter((item) => item !== 'INFRASTRUCTURE').length < 3;
}

export function kindDisabledReason(
  kind: NuevoComponenteKind,
  selected: readonly NuevoComponenteKind[],
): string | null {
  if (canSelectKind(kind, selected)) return null;
  if (selected.includes(kind)) return 'Ya agregaste un componente de ese tipo.';
  if (kind === 'INFRASTRUCTURE' || hasInfrastructure(selected)) {
    return INFRASTRUCTURE_EXCLUSIVITY_MESSAGE;
  }
  return STANDARD_KIND_LIMIT_MESSAGE;
}
