import type { CatalogComponent } from '../../componentes/models/component.model';

/** Grupo de componentes (GET / PUT). */
export interface ComponentGroup {
  id: number;
  name: string;
}

/** Respuesta mínima del POST de creación de grupos. */
export interface ComponentGroupCreatedResponse {
  id: number;
}

/** Body para crear un grupo vacío. */
export interface ComponentGroupCreateRequest {
  name: string;
}

/** Body para renombrar un grupo. */
export interface ComponentGroupUpdateRequest {
  name: string;
}

/** Body para crear un grupo con componentes iniciales. */
export interface ComponentGroupWithComponentsRequest {
  name: string;
  componentIds: number[];
}

/** Body incremental de administración de miembros. */
export interface ComponentGroupMembersRequest {
  agregarComponentes: number[];
  removerComponentes: number[];
}

/** Respuesta del PUT de administración de miembros. */
export interface ComponentGroupMembersResponse {
  id: number;
  name: string;
  agregados: number[];
  removidos: number[];
  sinCambios: number[];
}

/** Componente perteneciente a un grupo (puede coincidir con CatalogComponent). */
export type ComponentGroupMember = CatalogComponent;
