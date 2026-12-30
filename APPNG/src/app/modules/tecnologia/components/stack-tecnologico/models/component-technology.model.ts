export type ActiveFlag = 'Y' | 'N';

/** Entidad que regresa la API */
export interface ComponentTechnology {
  componentId: number;
  technologyId: number;
  version?: string | null;
  isPrimary: ActiveFlag;
}

/** Body para CREATE por lote (varias tecnologías en un request) */
export interface ComponentTechnologyBatchRequest {
  componentId: number;
  technologies: number[];
  version?: string | null;
  isPrimary: ActiveFlag;
}

/** Body para UPDATE (clave va en la URL) */
export type ComponentTechnologyUpdateRequest = Omit<
  ComponentTechnology,
  'componentId' | 'technologyId'
>;

export interface GroupedTechnology {
  technologyId: number;
  technologyName: string;
}

export interface GroupedComponentTechnology {
  componentId: number;
  componentName: string;
  technologies: GroupedTechnology[];
}

export interface ComponentTechnologySyncRequest {
  technologyIds: number[];
}
