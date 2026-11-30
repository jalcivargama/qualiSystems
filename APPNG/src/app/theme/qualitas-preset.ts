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
    formField: {
      sm: {
        fontSize: '0.8125rem',
        paddingX: '0.625rem',
        paddingY: '0.40625rem',
      },
    },
    list: {
      option: {
        padding: '0.3125rem 0.5rem',
      },
    },
  },
});
