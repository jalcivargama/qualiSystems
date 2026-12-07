import { describe, expect, it } from 'vitest';
import type { Node } from 'ng-diagram';
import {
  architectureCollapsedGroupSize,
  architectureHierarchyTier,
  layoutGroupMembersByType,
  resolveBoxCollision,
  sizeFromMemberBounds,
} from './architecture-graph-layout';

function member(
  id: string,
  componentType: string,
  size = { width: 160, height: 72 },
): Node {
  return {
    id,
    position: { x: 0, y: 0 },
    size,
    data: { componentType, label: id, componentId: id },
  };
}

describe('architecture-graph-layout', () => {
  it('sizeFromMemberBounds respeta customSize y amplía si el contenido lo exige', () => {
    const computed = sizeFromMemberBounds({ width: 100, height: 80 });
    // Ancho mínimo de un componente; alto crece con el bbox real.
    expect(computed.width).toBe(160 + 16 * 2);
    // Encabezado 48 + padding superior 24 + contenido + padding inferior 16.
    expect(computed.height).toBe(48 + 24 + 80 + 16);

    const withCustom = sizeFromMemberBounds(
      { width: 100, height: 80 },
      { width: 900, height: 700 },
    );
    expect(withCustom).toEqual({ width: 900, height: 700 });

    const contentWins = sizeFromMemberBounds(
      { width: 800, height: 600 },
      { width: 300, height: 200 },
    );
    expect(contentWins.width).toBeGreaterThan(300);
    expect(contentWins.height).toBeGreaterThan(200);
  });

  it('architectureHierarchyTier ordena Sistema → API → otros → BD', () => {
    expect(architectureHierarchyTier('SYSTEM')).toBe(0);
    expect(architectureHierarchyTier('API')).toBe(1);
    expect(architectureHierarchyTier('INFRASTRUCTURE')).toBe(2);
    expect(architectureHierarchyTier('DATABASE')).toBe(3);
  });

  it('layoutGroupMembersByType apila Sistema arriba y BD abajo en vertical', () => {
    const result = layoutGroupMembersByType({
      direction: 'DOWN',
      members: [
        member('db', 'DATABASE'),
        member('api', 'API'),
        member('sys', 'SYSTEM'),
      ],
    });
    const byId = Object.fromEntries(result.nodes.map((node) => [node.id, node.position]));
    expect(byId['sys'].y).toBeLessThan(byId['api'].y);
    expect(byId['api'].y).toBeLessThan(byId['db'].y);
  });

  it('layoutGroupMembersByType no reserva capa vacía si falta un tipo', () => {
    const result = layoutGroupMembersByType({
      direction: 'DOWN',
      members: [member('sys', 'SYSTEM'), member('db', 'DATABASE')],
    });
    expect(result.nodes).toHaveLength(2);
    const byId = Object.fromEntries(result.nodes.map((node) => [node.id, node.position]));
    expect(byId['sys'].y).toBeLessThan(byId['db'].y);
  });

  it('layoutGroupMembersByType alinea Sistema a la izquierda en horizontal', () => {
    const result = layoutGroupMembersByType({
      direction: 'RIGHT',
      members: [
        member('db', 'DATABASE'),
        member('api', 'API'),
        member('sys', 'SYSTEM'),
      ],
    });
    const byId = Object.fromEntries(result.nodes.map((node) => [node.id, node.position]));
    expect(byId['sys'].x).toBeLessThan(byId['api'].x);
    expect(byId['api'].x).toBeLessThan(byId['db'].x);
  });

  it('layoutGroupMembersByType centra horizontalmente en vertical con usefulArea', () => {
    const usefulArea = { width: 500, height: 400 };
    const result = layoutGroupMembersByType({
      direction: 'DOWN',
      usefulArea,
      members: [member('sys', 'SYSTEM'), member('api', 'API')],
    });
    const byId = Object.fromEntries(result.nodes.map((node) => [node.id, node.position]));
    // Un solo nodo por nivel: centrado en el ancho útil.
    expect(byId['sys'].x).toBeCloseTo((usefulArea.width - 160) / 2, 5);
    expect(byId['api'].x).toBeCloseTo((usefulArea.width - 160) / 2, 5);
    // Bloque centrado también en el eje principal.
    expect(byId['sys'].y).toBeGreaterThan(0);
  });

  it('layoutGroupMembersByType centra verticalmente en horizontal con usefulArea', () => {
    const usefulArea = { width: 600, height: 360 };
    const result = layoutGroupMembersByType({
      direction: 'RIGHT',
      usefulArea,
      members: [member('sys', 'SYSTEM'), member('api', 'API')],
    });
    const byId = Object.fromEntries(result.nodes.map((node) => [node.id, node.position]));
    expect(byId['sys'].y).toBeCloseTo((usefulArea.height - 72) / 2, 5);
    expect(byId['api'].y).toBeCloseTo((usefulArea.height - 72) / 2, 5);
  });

  it('layoutGroupMembersByType centra el conjunto de un mismo tipo', () => {
    const usefulArea = { width: 600, height: 300 };
    const result = layoutGroupMembersByType({
      direction: 'DOWN',
      usefulArea,
      members: [
        member('a', 'API'),
        member('b', 'API'),
        member('c', 'API'),
      ],
    });
    const xs = result.nodes.map((node) => node.position.x).sort((a, b) => a - b);
    const leftmost = xs[0];
    const rightmost = xs[xs.length - 1] + 160;
    const mid = (leftmost + rightmost) / 2;
    expect(mid).toBeCloseTo(usefulArea.width / 2, 5);
  });

  it('resolveBoxCollision evita solapes con gap', () => {
    const occupied = [{ position: { x: 0, y: 0 }, width: 200, height: 100 }];
    const next = resolveBoxCollision(
      { x: 10, y: 10 },
      architectureCollapsedGroupSize(),
      occupied,
    );
    expect(next.x).toBeGreaterThan(200);
  });
});
