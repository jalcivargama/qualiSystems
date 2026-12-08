export type SearchableSelectValue = string | number | null;

export type SearchableSelectOption = {
  value: string | number;
  label: string;
  /** Texto extra para búsqueda (p. ej. email, código). */
  searchText?: string;
  /** Agrupación secundaria (p. ej. tipo de componente). Ordena primero por group, luego por label. */
  group?: string;
  /** Icono opcional del catálogo `NAV_ICONS` (retrocompatible). */
  icon?: string;
  /**
   * Prioridad de ordenamiento (menor = primero).
   * Útil para listar categorías preferentes (p. ej. grupos antes que componentes).
   */
  priority?: number;
};
