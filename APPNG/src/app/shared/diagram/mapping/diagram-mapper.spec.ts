import {
  arrowheadsForFlowTipe,
  buildDiagramModel,
  resolveVisualNodeId,
} from './diagram-mapper';
import { DIAGRAM_ARROW, DIAGRAM_EDGE_TYPE, DIAGRAM_NODE_TYPE } from '../models/diagram.models';

describe('diagram-mapper', () => {
  describe('resolveVisualNodeId', () => {
    it('usa id visual explícito distinto del componentId', () => {
      expect(
        resolveVisualNodeId({
          id: 'branch-a/42',
          componentId: '42',
          label: 'API',
          typeLabel: 'API',
          componentType: 'API',
        })
      ).toBe('branch-a/42');
    });

    it('usa componentId cuando no hay id visual', () => {
      expect(
        resolveVisualNodeId({
          componentId: 'qcolision',
          label: 'Qcolisión',
          typeLabel: 'Sistema',
          componentType: 'SYSTEM',
        })
      ).toBe('qcolision');
    });
  });

  describe('arrowheadsForFlowTipe', () => {
    it('mapea O / I / B / null sin alterar la topología', () => {
      expect(arrowheadsForFlowTipe('O')).toEqual({ targetArrowhead: DIAGRAM_ARROW });
      expect(arrowheadsForFlowTipe('I')).toEqual({ sourceArrowhead: DIAGRAM_ARROW });
      expect(arrowheadsForFlowTipe('B')).toEqual({
        sourceArrowhead: DIAGRAM_ARROW,
        targetArrowhead: DIAGRAM_ARROW,
      });
      expect(arrowheadsForFlowTipe(null)).toEqual({});
    });
  });

  describe('buildDiagramModel', () => {
    it('separa Node.id (visual) de data.componentId (negocio)', () => {
      const { nodes, edges } = buildDiagramModel({
        nodes: [
          {
            id: 'path/1',
            componentId: '1',
            label: 'A',
            typeLabel: 'Sistema',
            componentType: 'SYSTEM',
          },
          {
            id: 'path/1-dup',
            componentId: '1',
            label: 'A',
            typeLabel: 'Sistema',
            componentType: 'SYSTEM',
          },
        ],
        edges: [
          {
            id: 'e1',
            sourceId: 'path/1',
            targetId: 'path/1-dup',
            label: 'REST',
            flowTipe: 'O',
          },
        ],
      });

      expect(nodes).toHaveLength(2);
      expect(nodes.map((n) => n.id)).toEqual(['path/1', 'path/1-dup']);
      expect(nodes.every((n) => n.data.componentId === '1')).toBe(true);
      expect(nodes[0]?.type).toBe(DIAGRAM_NODE_TYPE);
      expect(edges[0]?.type).toBe(DIAGRAM_EDGE_TYPE);
      expect(edges[0]?.source).toBe('path/1');
      expect(edges[0]?.target).toBe('path/1-dup');
      expect(edges[0]?.targetArrowhead).toBe(DIAGRAM_ARROW);
      expect(edges[0]?.sourceArrowhead).toBeUndefined();
    });

    it('rechaza ids visuales duplicados', () => {
      expect(() =>
        buildDiagramModel({
          nodes: [
            {
              componentId: 'a',
              label: 'A',
              typeLabel: 'API',
              componentType: 'API',
            },
            {
              id: 'a',
              componentId: 'b',
              label: 'B',
              typeLabel: 'API',
              componentType: 'API',
            },
          ],
          edges: [],
        })
      ).toThrow(/únicos/);
    });

    it('rechaza aristas hacia ids visuales inexistentes', () => {
      expect(() =>
        buildDiagramModel({
          nodes: [
            {
              componentId: 'a',
              label: 'A',
              typeLabel: 'API',
              componentType: 'API',
            },
          ],
          edges: [{ id: 'e1', sourceId: 'a', targetId: 'missing', label: 'REST' }],
        })
      ).toThrow(/sourceId\/targetId/);
    });

    it('propaga description de la dependencia cuando viene informada', () => {
      const { edges } = buildDiagramModel({
        nodes: [
          {
            componentId: 'a',
            label: 'A',
            typeLabel: 'API',
            componentType: 'API',
          },
          {
            componentId: 'b',
            label: 'B',
            typeLabel: 'API',
            componentType: 'API',
          },
        ],
        edges: [
          {
            id: 'e1',
            sourceId: 'a',
            targetId: 'b',
            label: 'REST_API',
            description: 'Consulta de pólizas',
          },
        ],
      });

      expect(edges[0]?.data.description).toBe('Consulta de pólizas');
    });
  });
});
