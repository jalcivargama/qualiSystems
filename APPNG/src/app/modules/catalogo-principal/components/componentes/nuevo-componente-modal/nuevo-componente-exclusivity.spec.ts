import {
  canSelectKind,
  exclusivityError,
  INFRASTRUCTURE_EXCLUSIVITY_MESSAGE,
} from './nuevo-componente-exclusivity';

describe('nuevo componente exclusivity', () => {
  it('permite SYSTEM, API y DATABASE combinados hasta tres', () => {
    expect(exclusivityError(['SYSTEM'])).toBeNull();
    expect(exclusivityError(['API'])).toBeNull();
    expect(exclusivityError(['DATABASE'])).toBeNull();
    expect(exclusivityError(['SYSTEM', 'API'])).toBeNull();
    expect(exclusivityError(['SYSTEM', 'DATABASE'])).toBeNull();
    expect(exclusivityError(['API', 'DATABASE'])).toBeNull();
    expect(exclusivityError(['SYSTEM', 'API', 'DATABASE'])).toBeNull();
    expect(canSelectKind('API', ['SYSTEM'])).toBe(true);
    expect(canSelectKind('DATABASE', ['SYSTEM', 'API'])).toBe(true);
  });

  it('permite INFRASTRUCTURE individual y rechaza coexistencia', () => {
    expect(exclusivityError(['INFRASTRUCTURE'])).toBeNull();
    expect(exclusivityError(['INFRASTRUCTURE', 'SYSTEM'])).toBe(INFRASTRUCTURE_EXCLUSIVITY_MESSAGE);
    expect(exclusivityError(['API', 'INFRASTRUCTURE'])).toBe(INFRASTRUCTURE_EXCLUSIVITY_MESSAGE);
    expect(exclusivityError(['DATABASE', 'INFRASTRUCTURE'])).toBe(INFRASTRUCTURE_EXCLUSIVITY_MESSAGE);
    expect(canSelectKind('INFRASTRUCTURE', ['SYSTEM'])).toBe(false);
    expect(canSelectKind('SYSTEM', ['INFRASTRUCTURE'])).toBe(false);
    expect(canSelectKind('API', ['INFRASTRUCTURE'])).toBe(false);
    expect(canSelectKind('DATABASE', ['INFRASTRUCTURE'])).toBe(false);
  });

  it('rechaza tipos repetidos y restaura disponibilidad al quedar vacío', () => {
    expect(exclusivityError(['SYSTEM', 'SYSTEM'])).toBe('Solo se permite un componente de cada tipo.');
    expect(canSelectKind('SYSTEM', ['SYSTEM'])).toBe(false);
    expect(canSelectKind('INFRASTRUCTURE', [])).toBe(true);
    expect(canSelectKind('SYSTEM', [])).toBe(true);
  });
});
