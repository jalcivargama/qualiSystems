/**
 * Contratos HTTP del Diagrama de Arquitectura (carga progresiva con grupos).
 * Endpoints bajo /catalogos/architecture/...
 */

export type ArchitectureRootType = 'GROUP' | 'COMPONENT';
export type ArchitectureExpandScope = 'GLOBAL' | 'GROUP' | 'COMPONENT';

export interface ArchitectureDependencyTypeDto {
  dependencyTypeId: number;
  typeCode: string;
  typeName: string;
}

export interface ArchitectureGraphGroupDto {
  id: number;
  name: string;
  componentCount: number;
  hasMore: boolean;
}

export interface ArchitectureGraphNodeDto {
  componentId: number;
  componentType: string;
  componentTypeLabel?: string | null;
  name: string;
  acronym: string | null;
  isActive: 'Y' | 'N' | string;
  resourceType?: 'I' | 'E' | null;
  groupId: number | null;
  hasMore: boolean;
}

export interface ArchitectureGraphEdgeDto {
  dependencyId: number;
  originComponentId: number;
  targetComponentId: number;
  dependencyType: ArchitectureDependencyTypeDto;
  dependencyScope?: 'INTERNAL' | 'EXTERNAL' | string | null;
  criticality?: string | null;
  description?: string | null;
  /** Contrato histórico del BACK (typo). */
  flowType?: 'I' | 'O' | 'B' | null;
  flowTipe?: 'I' | 'O' | 'B' | null;
  createdAt?: string | null;
}

export interface ArchitectureGraphInitialResponse {
  rootType: ArchitectureRootType;
  rootId: number;
  primaryGroupId: number | null;
  selectedComponentId: number | null;
  groups: ArchitectureGraphGroupDto[];
  nodes: ArchitectureGraphNodeDto[];
  edges: ArchitectureGraphEdgeDto[];
  hasMore: boolean;
  frontierComponentIds: number[];
}

export interface ArchitectureGraphExpandRequest {
  rootType: ArchitectureRootType;
  rootId: number;
  scope: ArchitectureExpandScope;
  targetId: number | null;
  loadedGroupIds: number[];
  loadedComponentIds: number[];
  loadedDependencyIds: number[];
  frontierComponentIds: number[];
}

export interface ArchitectureGroupHasMoreUpdate {
  id: number;
  hasMore: boolean;
}

export interface ArchitectureNodeHasMoreUpdate {
  componentId: number;
  hasMore: boolean;
}

export interface ArchitectureGraphExpandResponse {
  rootType: ArchitectureRootType;
  rootId: number;
  primaryGroupId: number | null;
  addedGroups: ArchitectureGraphGroupDto[];
  addedNodes: ArchitectureGraphNodeDto[];
  addedEdges: ArchitectureGraphEdgeDto[];
  updatedGroups: ArchitectureGroupHasMoreUpdate[];
  updatedNodes: ArchitectureNodeHasMoreUpdate[];
  hasMore: boolean;
  frontierComponentIds: number[];
}

/** Estado de negocio indexado (fuente de verdad independiente de ng-diagram). */
export interface ArchitectureLoadedGroup {
  id: number;
  name: string;
  componentCount: number;
  hasMore: boolean;
}

export interface ArchitectureLoadedNode {
  componentId: number;
  componentType: string;
  componentTypeLabel?: string | null;
  name: string;
  acronym: string | null;
  isActive: string;
  resourceType?: 'I' | 'E' | null;
  groupId: number | null;
  hasMore: boolean;
}

export interface ArchitectureLoadedEdge {
  dependencyId: number;
  originComponentId: number;
  targetComponentId: number;
  dependencyType: ArchitectureDependencyTypeDto;
  dependencyScope?: string | null;
  criticality?: string | null;
  description?: string | null;
  flowType: 'I' | 'O' | 'B' | null;
  createdAt?: string | null;
}

export interface ArchitectureGraphSnapshot {
  rootType: ArchitectureRootType;
  rootId: number;
  primaryGroupId: number | null;
  selectedComponentId: number | null;
  groups: Map<number, ArchitectureLoadedGroup>;
  nodes: Map<number, ArchitectureLoadedNode>;
  edges: Map<number, ArchitectureLoadedEdge>;
  frontierComponentIds: number[];
  hasMore: boolean;
  /** IDs de negocio de grupos visualmente colapsados. */
  collapsedGroupIds: Set<number>;
}

export type ArchitectureSelectorKind = 'group' | 'component';

export interface ArchitectureSelectorValue {
  kind: ArchitectureSelectorKind;
  id: number;
}

export function encodeArchitectureSelectorValue(
  kind: ArchitectureSelectorKind,
  id: number,
): string {
  return kind === 'group' ? `g:${id}` : `c:${id}`;
}

export function parseArchitectureSelectorValue(
  value: string | number | null | undefined,
): ArchitectureSelectorValue | null {
  if (value == null || value === '') return null;
  const raw = String(value);
  const match = /^(g|c):(\d+)$/.exec(raw);
  if (!match) return null;
  const id = Number(match[2]);
  if (!Number.isInteger(id) || id <= 0) return null;
  return { kind: match[1] === 'g' ? 'group' : 'component', id };
}

export function architectureGroupVisualId(groupId: number): string {
  return `group-${groupId}`;
}

export function architectureComponentVisualId(componentId: number): string {
  return `comp-${componentId}`;
}

export function architectureDependencyVisualId(dependencyId: number): string {
  return `dep-${dependencyId}`;
}

export function parseArchitectureGroupVisualId(nodeId: string): number | null {
  const match = /^group-(\d+)$/.exec(nodeId);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isFinite(id) ? id : null;
}

export function parseArchitectureComponentVisualId(nodeId: string): number | null {
  const match = /^comp-(\d+)$/.exec(nodeId);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isFinite(id) ? id : null;
}

export function parseArchitectureDependencyVisualId(edgeId: string): number | null {
  const match = /^dep-(\d+)$/.exec(edgeId);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isFinite(id) ? id : null;
}

export function normalizeArchitectureFlowType(
  edge: Pick<ArchitectureGraphEdgeDto, 'flowType' | 'flowTipe'>,
): 'I' | 'O' | 'B' | null {
  const value = edge.flowType ?? edge.flowTipe ?? null;
  if (value === 'I' || value === 'O' || value === 'B') return value;
  return null;
}
