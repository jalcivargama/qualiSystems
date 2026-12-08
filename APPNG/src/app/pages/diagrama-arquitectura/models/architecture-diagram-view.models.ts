import type { Size } from 'ng-diagram';
import type { DiagramGroupCollapseData } from '../../../shared/diagram/groups/group-collapse.models';
import type { DiagramNodeData } from '../../../shared/diagram/models/diagram.models';

export const ARCHITECTURE_GROUP_TYPE = 'qsArchitectureGroup';

export interface ArchitectureGroupNodeData extends DiagramGroupCollapseData {
  label: string;
  groupId: number;
  name: string;
  componentCount: number;
  hasMore: boolean;
  isPrimary?: boolean;
  loadMoreLoading?: boolean;
  /** Tamaño manual de sesión (no se persiste en BACK). */
  customSize?: Size;
}

export interface ArchitectureComponentNodeData extends DiagramNodeData {
  hasMore?: boolean;
  expandLoading?: boolean;
}
