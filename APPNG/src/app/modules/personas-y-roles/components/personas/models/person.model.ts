export type ActiveFlag = 'Y' | 'N';

/** Códigos de resourceType en /catalogos/people */
export type PersonResourceType = 'INTERNAL' | 'EXTERNAL';

export const PERSON_RESOURCE_TYPE_OPTIONS: {
  value: PersonResourceType;
  label: string;
}[] = [
  { value: 'INTERNAL', label: 'Interno' },
  { value: 'EXTERNAL', label: 'Externo' },
];

/** Entidad que regresa la API */
export interface Person {
  personId?: number;
  fullName: string;
  email?: string | null;
  organization?: string | null;
  isActive: ActiveFlag;
  resourceType?: PersonResourceType | null;
}

/** Body para CREATE (sin personId) */
export type PersonRequest = Omit<Person, 'personId'>;
