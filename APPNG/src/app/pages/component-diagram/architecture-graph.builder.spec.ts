import { describe, expect, it } from 'vitest';
import type { ComponentType } from '../../modules/catalogo-principal/components/componentes/models/component.model';
import type {
  DependencyExplorerComponent,
  DependencyExplorerResponse,
} from '../explorador-dependencias/models/dependency-explorer-option.model';
import {
  buildArchitectureGraph,
  mapArchitectureComponentType,
  toArchitectureNodeInput,
} from './architecture-graph.builder';

describe('architecture-graph.builder', () => {
  const component = (
    id: number,
    componentType: ComponentType,
    overrides: Partial<DependencyExplorerComponent> = {},
  ): DependencyExplorerComponent => ({
    componentId: id,
    componentType,
    componentTypeLabel: componentType,
    resourceType: id === 1 ? 'I' : 'E',
    name: `Componente ${id}`,
    acronym: `C${id}`,
    isActive: 'Y',
    description: 'Descripción',
    subtype: null,
    responsibilities: [],
    technologies: [],
    deployments: [],
    ...overrides,
  });

  const dependency = (
    dependencyId: number,
    target: DependencyExplorerComponent,
    flowTipe: 'O' | 'I' | 'B' | null = 'O',
  ) => ({
    dependencyId,
    flowTipe,
    dependencyType: {
      dependencyTypeId: 1,
      typeCode: 'REST_API',
      typeName: 'API REST',
    },
    dependencyScope: 'INTERNAL' as const,
    criticality: null,
    description: null,
    createdAt: null,
    targetComponent: target,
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

  it('builds unique nodes while retaining converging and cyclic edges', () => {
    const root = component(1, 'SYSTEM');
    const db = component(2, 'DATABASE');
    const api = component(3, 'API');
    const infra = component(4, 'INFRASTRUCTURE');
    const external = component(5, 'EXTERNAL_SERVICE');

    const responses = new Map<string, DependencyExplorerResponse>([
      [
        '1',
        {
          component: root,
          outgoingDependencies: [
            dependency(1, db, 'O'),
            dependency(2, api, 'B'),
            dependency(3, infra, 'I'),
            dependency(4, external, null),
          ],
        },
      ],
      [
        '2',
        {
          component: db,
          outgoingDependencies: [dependency(5, api, 'O')],
        },
      ],
      [
        '3',
        {
          component: api,
          outgoingDependencies: [dependency(6, root, 'O')],
        },
      ],
      ['4', { component: infra, outgoingDependencies: [] }],
      ['5', { component: external, outgoingDependencies: [] }],
    ]);

    const graph = buildArchitectureGraph('1', responses);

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
    const root = component(1, 'SYSTEM');
    const api = component(2, 'API');
    const responses = new Map<string, DependencyExplorerResponse>([
      [
        '1',
        {
          component: root,
          outgoingDependencies: [
            dependency(10, api, 'O'),
            {
              ...dependency(11, api, 'I'),
              dependencyType: {
                dependencyTypeId: 2,
                typeCode: 'DB_LINK',
                typeName: 'Enlace BD',
              },
            },
          ],
        },
      ],
      ['2', { component: api, outgoingDependencies: [] }],
    ]);

    const graph = buildArchitectureGraph('1', responses);
    expect(graph.nodes).toHaveLength(1 + 1);
    expect(graph.edges).toHaveLength(2);
    expect(graph.edges.map((edge) => edge.sourceId)).toEqual(['1', '1']);
    expect(graph.edges.map((edge) => edge.targetId)).toEqual(['2', '2']);
    expect(graph.edges.map((edge) => edge.label).sort()).toEqual(['DB_LINK', 'REST_API']);
    expect(graph.edges.every((edge) => typeof edge.labelPosition === 'number')).toBe(true);
  });

  it('renders a lone root when there are no outgoing dependencies', () => {
    const root = component(7, 'SYSTEM', { acronym: '', name: 'Solo' });
    const graph = buildArchitectureGraph(
      '7',
      new Map([['7', { component: root, outgoingDependencies: [] }]]),
    );
    expect(graph.nodes).toHaveLength(1);
    expect(graph.edges).toHaveLength(0);
    expect(graph.nodes[0].label).toBe('Solo');
  });
});
