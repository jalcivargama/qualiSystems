import { describe, expect, it } from 'vitest';
import type {
  ArchitectureGraphComponentDto,
  ArchitectureGraphResponse,
} from '../explorador-dependencias/models/architecture-graph-response.model';
import {
  mapArchitectureComponentType,
  mapArchitectureGraphResponse,
  toArchitectureNodeInput,
} from './architecture-graph.builder';

describe('architecture-graph.builder', () => {
  const component = (
    id: number,
    componentType: string,
    overrides: Partial<ArchitectureGraphComponentDto> = {},
  ): ArchitectureGraphComponentDto => ({
    componentId: id,
    componentType,
    componentTypeLabel: componentType,
    resourceType: id === 1 ? 'I' : 'E',
    name: `Componente ${id}`,
    acronym: `C${id}`,
    isActive: 'Y',
    ...overrides,
  });

  const dependency = (
    dependencyId: number,
    originComponentId: number,
    targetComponentId: number,
    flowTipe: 'O' | 'I' | 'B' | null = 'O',
    typeCode = 'REST_API',
  ) => ({
    dependencyId,
    originComponentId,
    targetComponentId,
    flowTipe,
    dependencyType: {
      dependencyTypeId: 1,
      typeCode,
      typeName: typeCode,
    },
    dependencyScope: 'INTERNAL' as const,
    criticality: null,
    description: null,
    createdAt: null,
  });

  it('maps geometric types and keeps EXTERNAL_SERVICE as GENERIC', () => {
    expect(mapArchitectureComponentType('SYSTEM')).toBe('SYSTEM');
    expect(mapArchitectureComponentType('API')).toBe('API');
    expect(mapArchitectureComponentType('DATABASE')).toBe('DATABASE');
    expect(mapArchitectureComponentType('INFRASTRUCTURE')).toBe('INFRASTRUCTURE');
    expect(mapArchitectureComponentType('INFRAESTRUCTURE')).toBe('INFRASTRUCTURE');
    expect(mapArchitectureComponentType('EXTERNAL_SERVICE')).toBe('GENERIC');
    expect(mapArchitectureComponentType('MESSAGING')).toBe('GENERIC');
  });

  it('prefers acronym as label and builds tooltip without technical ids', () => {
    const node = toArchitectureNodeInput(
      component(10, 'SYSTEM', { name: 'Qcolisión', acronym: 'QCOL', resourceType: 'I' }),
    );
    expect(node.componentId).toBe('10');
    expect(node.label).toBe('QCOL');
    expect(node.external).toBe(false);
    expect(node.tooltipLines?.join(' ')).toContain('Qcolisión');
    expect(node.tooltipLines?.join(' ')).toContain('Recurso interno');
    expect(node.tooltipLines?.join(' ')).not.toContain('10');
  });

  it('maps consolidated /graph payload with unique nodes and cyclic edges', () => {
    const response: ArchitectureGraphResponse = {
      rootComponentId: 1,
      components: [
        component(1, 'SYSTEM', { resourceType: 'I' }),
        component(2, 'DATABASE'),
        component(3, 'API'),
        component(4, 'INFRASTRUCTURE'),
        component(5, 'EXTERNAL_SERVICE', { resourceType: 'E' }),
      ],
      dependencies: [
        dependency(1, 1, 2, 'O'),
        dependency(2, 1, 3, 'B'),
        dependency(3, 1, 4, 'I'),
        dependency(4, 1, 5, null),
        dependency(5, 2, 3, 'O'),
        dependency(6, 3, 1, 'O'),
      ],
    };

    const graph = mapArchitectureGraphResponse(response);

    expect(graph.nodes.map((node) => node.componentId)).toEqual(['1', '2', '3', '4', '5']);
    expect(graph.nodes.find((node) => node.componentId === '1')?.isRoot).toBe(true);
    expect(graph.nodes.filter((node) => node.isRoot)).toHaveLength(1);
    expect(new Set(graph.nodes.map((node) => node.componentId)).size).toBe(5);
    expect(graph.edges).toHaveLength(6);
    expect(graph.edges.map((edge) => edge.id).sort()).toEqual([
      'dep-1',
      'dep-2',
      'dep-3',
      'dep-4',
      'dep-5',
      'dep-6',
    ]);

    const cycle = graph.edges.find((edge) => edge.id === 'dep-6');
    expect(cycle).toEqual(
      expect.objectContaining({ sourceId: '3', targetId: '1', flowTipe: 'O' }),
    );

    const converging = graph.edges.filter(
      (edge) => edge.targetId === '3' && (edge.sourceId === '1' || edge.sourceId === '2'),
    );
    expect(converging).toHaveLength(2);

    expect(graph.nodes.find((node) => node.componentId === '5')?.componentType).toBe('GENERIC');
    expect(graph.nodes.find((node) => node.componentId === '5')?.external).toBe(true);
    expect(graph.nodes.find((node) => node.componentId === '2')?.componentType).toBe('DATABASE');
    expect(graph.edges.find((edge) => edge.id === 'dep-2')?.flowTipe).toBe('B');
    expect(graph.edges.find((edge) => edge.id === 'dep-3')?.flowTipe).toBe('I');
    expect(graph.edges.find((edge) => edge.id === 'dep-4')?.flowTipe).toBeNull();
  });

  it('keeps multiple dependencies between the same pair with distinct ids', () => {
    const response: ArchitectureGraphResponse = {
      rootComponentId: 1,
      components: [component(1, 'SYSTEM', { resourceType: 'I' }), component(2, 'API')],
      dependencies: [
        dependency(10, 1, 2, 'O', 'REST_API'),
        dependency(11, 1, 2, 'I', 'DB_LINK'),
      ],
    };

    const graph = mapArchitectureGraphResponse(response);
    expect(graph.nodes).toHaveLength(2);
    expect(graph.edges).toHaveLength(2);
    expect(graph.edges.map((edge) => edge.sourceId)).toEqual(['1', '1']);
    expect(graph.edges.map((edge) => edge.targetId)).toEqual(['2', '2']);
    expect(graph.edges.map((edge) => edge.label).sort()).toEqual(['DB_LINK', 'REST_API']);
    expect(graph.edges.every((edge) => typeof edge.labelPosition === 'number')).toBe(true);
  });

  it('renders a lone root when there are no dependencies', () => {
    const response: ArchitectureGraphResponse = {
      rootComponentId: 7,
      components: [component(7, 'SYSTEM', { acronym: '', name: 'Solo', resourceType: 'I' })],
      dependencies: [],
    };
    const graph = mapArchitectureGraphResponse(response);
    expect(graph.nodes).toHaveLength(1);
    expect(graph.edges).toHaveLength(0);
    expect(graph.nodes[0].label).toBe('Solo');
  });
});
