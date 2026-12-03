const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** Interpreta la fecha civil yyyy-MM-dd en horario local. No usa UTC. */
export function catalogIsoToDate(value: unknown): Date | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  if (typeof value !== 'string') return null;
  const match = ISO_DATE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

/** Devuelve yyyy-MM-dd, el formato que ya envían los formularios. */
export function catalogDateToIso(value: unknown): string {
  const date = catalogIsoToDate(value);
  if (!date) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function sameCatalogDate(left: unknown, right: unknown): boolean {
  const a = catalogIsoToDate(left);
  const b = catalogIsoToDate(right);
  if (!a || !b) return !a && !b;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
