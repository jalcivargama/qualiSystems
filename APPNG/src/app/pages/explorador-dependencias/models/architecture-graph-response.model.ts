/**
 * Contrato HTTP del grafo consolidado de Arquitectura.
 * Endpoint: GET /catalogos/dependency-explorer/components/{id}/graph
 */

export interface ArchitectureGraphComponentDto {
  componentId: number;
  componentType: string;
  componentTypeLabel?: string | null;
  name: string;
  acronym: string | null;
  isActive: 'Y' | 'N' | string;
  resourceType?: 'I' | 'E' | null;
}

export interface ArchitectureGraphDependencyTypeDto {
  dependencyTypeId: number;
  typeCode: string;
  typeName: string;
}

export interface ArchitectureGraphDependencyDto {
  dependencyId: number;
  originComponentId: number;
  targetComponentId: number;
  dependencyType: ArchitectureGraphDependencyTypeDto;
  dependencyScope?: 'INTERNAL' | 'EXTERNAL' | string | null;
  criticality?: string | null;
  description?: string | null;
  /** Nombre exacto del atributo en el contrato (typo histórico del backend). */
  flowTipe?: 'I' | 'O' | 'B' | null;
  createdAt?: string | null;
}

export interface ArchitectureGraphResponse {
  rootComponentId: number;
  components: ArchitectureGraphComponentDto[];
  dependencies: ArchitectureGraphDependencyDto[];
}
