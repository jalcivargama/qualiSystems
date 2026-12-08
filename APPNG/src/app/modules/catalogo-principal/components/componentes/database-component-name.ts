/** Prefijo fijo del nombre de componentes tipo BASE DE DATOS. */
export const DATABASE_NAME_PREFIX = 'DB';

/** Sufijos fijos del nombre de componentes tipo BASE DE DATOS. */
export const DATABASE_NAME_SUFFIX = 'MX PRO';

const DATABASE_NAME_AFFIX_PATTERN = /^DB\s+(.+?)\s+MX\s+PRO$/i;

/** Longitud máxima del nombre completo en API. */
export const DATABASE_COMPONENT_NAME_MAX_LENGTH = 200;

/** Espacio reservado por `DB ` + ` MX PRO`. */
export const DATABASE_NAME_AFFIX_OVERHEAD =
  DATABASE_NAME_PREFIX.length + 1 + 1 + DATABASE_NAME_SUFFIX.length;

/** Longitud máxima del tramo central editable. */
export const DATABASE_NAME_CORE_MAX_LENGTH =
  DATABASE_COMPONENT_NAME_MAX_LENGTH - DATABASE_NAME_AFFIX_OVERHEAD;

/**
 * Quita el prefijo `DB` y los sufijos `MX PRO` si ya están presentes,
 * para evitar duplicarlos al editar o al construir el payload.
 */
export function stripDatabaseNameAffixes(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  const match = DATABASE_NAME_AFFIX_PATTERN.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

/**
 * Construye el nombre completo `DB {central} MX PRO`.
 * Si el central ya trae affixes, primero los elimina.
 */
export function buildDatabaseComponentName(coreName: string): string {
  const core = stripDatabaseNameAffixes(coreName);
  if (!core) return '';
  return `${DATABASE_NAME_PREFIX} ${core} ${DATABASE_NAME_SUFFIX}`;
}
