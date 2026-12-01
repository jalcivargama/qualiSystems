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
      shadow: 'none',
      sm: {
        fontSize: '0.8125rem',
        paddingX: '0.625rem',
        paddingY: '0.40625rem',
      },
    },
    list: {
      option: {
        padding: '0.3125rem 0.5rem',
        selectedBackground: '{primary.50}',
        selectedColor: '{primary.700}',
        selectedFocusBackground: '{primary.100}',
        selectedFocusColor: '{primary.800}',
      },
    },
    overlay: {
      select: {
        shadow: '0 4px 14px rgba(48, 41, 52, 0.08)',
      },
    },
  },
  components: {
    chip: {
      root: {
        borderRadius: '6px',
        paddingX: '0.5rem',
        paddingY: '0.125rem',
        gap: '0.375rem',
      },
      removeIcon: {
        size: '0.75rem',
      },
      colorScheme: {
        light: {
          root: {
            background: '#f7eff6',
            color: '#902a7d',
          },
          icon: {
            color: '#902a7d',
          },
          removeIcon: {
            color: '#902a7d',
          },
        },
      },
    },
    multiselect: {
      root: {
        shadow: 'none',
      },
      chip: {
        borderRadius: '6px',
      },
    },
  },
});
