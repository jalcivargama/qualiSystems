import { definePreset, palette } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * Aura recortado a la marca Quálitas.
 * El 500 de `palette()` es el color de origen; el resto son tintes y sombras.
 * Los mismos hex viven en `:root` de styles.css para el CSS propio.
 */
export const QualitasPreset = definePreset(Aura, {
  semantic: {
    primary: palette('#902a7d'),
  },
});
