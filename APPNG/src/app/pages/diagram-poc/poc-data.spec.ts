import { createPocDiagramModel, POC_ROOT_ID } from './poc-data';

describe('createPocDiagramModel', () => {
  it('escenario normal: Qcolisión es raíz y no hay ciclo de retorno', () => {
    const { nodes, edges } = createPocDiagramModel('normal');

    expect(nodes[0]?.id).toBe(POC_ROOT_ID);
    expect(nodes[0]?.data.componentId).toBe(POC_ROOT_ID);
    expect(edges.some((edge) => edge.source === POC_ROOT_ID && edge.target === 'qcolapi')).toBe(true);
    expect(edges.some((edge) => edge.source === 'teknik' && edge.target === POC_ROOT_ID)).toBe(false);
    expect(edges.every((edge) => edge.data.flowTipe === 'O')).toBe(true);
  });

  it('mantiene SACDB.QUALITAS como nodo único con aristas convergentes', () => {
    for (const scenario of ['normal', 'complex'] as const) {
      const { nodes, edges } = createPocDiagramModel(scenario);
      const sacdbNodes = nodes.filter((node) => node.id === 'sacdb');
      const intoSacdb = edges.filter((edge) => edge.target === 'sacdb');

      expect(sacdbNodes).toHaveLength(1);
      expect(sacdbNodes[0]?.data.label).toBe('SACDB.QUALITAS');
      expect(sacdbNodes[0]?.data.componentId).toBe('sacdb');
      expect(intoSacdb.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('escenario complejo: incluye flowTipe O/I/B y un ciclo', () => {
    const { edges } = createPocDiagramModel('complex');
    const flows = new Set(edges.map((edge) => edge.data.flowTipe));

    expect(flows.has('O')).toBe(true);
    expect(flows.has('I')).toBe(true);
    expect(flows.has('B')).toBe(true);
    expect(edges.some((edge) => edge.source === 'teknik' && edge.target === POC_ROOT_ID)).toBe(true);
  });

  it('asigna arrowheads según flowTipe en el escenario complejo', () => {
    const { edges } = createPocDiagramModel('complex');
    const outgoing = edges.find((edge) => edge.data.flowTipe === 'O');
    const incoming = edges.find((edge) => edge.data.flowTipe === 'I');
    const both = edges.find((edge) => edge.data.flowTipe === 'B');

    expect(outgoing?.targetArrowhead).toBe('ng-diagram-arrow');
    expect(outgoing?.sourceArrowhead).toBeUndefined();
    expect(incoming?.sourceArrowhead).toBe('ng-diagram-arrow');
    expect(incoming?.targetArrowhead).toBeUndefined();
    expect(both?.sourceArrowhead).toBe('ng-diagram-arrow');
    expect(both?.targetArrowhead).toBe('ng-diagram-arrow');
  });
});
