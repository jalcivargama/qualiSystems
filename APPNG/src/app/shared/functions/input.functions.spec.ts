import {
  applyCatalogUpperCaseToInput,
  toCatalogUpperCase,
  toCatalogUpperCaseOrNull,
} from './input.functions';

describe('catalog uppercase helpers', () => {
  it('homologa minúsculas, formato mixto y mayúsculas', () => {
    expect(toCatalogUpperCase('dependencia funcional')).toBe('DEPENDENCIA FUNCIONAL');
    expect(toCatalogUpperCase('Tecnología e Innovación')).toBe('TECNOLOGÍA E INNOVACIÓN');
    expect(toCatalogUpperCase('DEPENDENCIA FUNCIONAL')).toBe('DEPENDENCIA FUNCIONAL');
    expect(toCatalogUpperCase('dep_01')).toBe('DEP_01');
  });

  it('conserva acentos, ñ y caracteres especiales', () => {
    expect(toCatalogUpperCase('Miguel Ángel')).toBe('MIGUEL ÁNGEL');
    expect(toCatalogUpperCase('Muñoz')).toBe('MUÑOZ');
    expect(toCatalogUpperCase('área-01 / ti')).toBe('ÁREA-01 / TI');
  });

  it('trata nulos y vacíos en campos opcionales', () => {
    expect(toCatalogUpperCase(null)).toBe('');
    expect(toCatalogUpperCase(undefined)).toBe('');
    expect(toCatalogUpperCaseOrNull(null)).toBeNull();
    expect(toCatalogUpperCaseOrNull(undefined)).toBeNull();
    expect(toCatalogUpperCaseOrNull('   ')).toBeNull();
    expect(toCatalogUpperCaseOrNull(' materno ')).toBe('MATERNO');
  });

  it('reescribe el input y conserva el cursor', () => {
    const input = document.createElement('input');
    input.value = 'Muñoz';
    input.setSelectionRange(2, 2);

    expect(applyCatalogUpperCaseToInput(input)).toBe(true);
    expect(input.value).toBe('MUÑOZ');
    expect(input.selectionStart).toBe(2);
    expect(input.selectionEnd).toBe(2);
  });

  it('no altera controles deshabilitados', () => {
    const input = document.createElement('input');
    input.value = 'demo';
    input.disabled = true;

    expect(applyCatalogUpperCaseToInput(input)).toBe(false);
    expect(input.value).toBe('demo');
  });
});
