---
name: QualiSystems
description: Sistema operativo de catálogos de arquitectura de Quálitas.
colors:
  primary: "#902a7d"
  primary-dark: "#702063"
  primary-soft: "#f7eff6"
  secondary: "#00949f"
  secondary-dark: "#00717a"
  secondary-soft: "#eaf6f7"
  header-deep: "#4a164f"
  header-blue: "#315ea8"
  text: "#302934"
  text-muted: "#4f4852"
  surface: "#f7f6f8"
  wash: "#faf9fa"
  line: "#e6e1e8"
  line-soft: "#eeeaf0"
  success: "#16a34a"
  warning: "#d97706"
  danger: "#dc2626"
  info: "#3b82f6"
typography:
  module-title:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "27px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  dialog-title:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0em"
  form-label:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0em"
  table-header:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0em"
rounded:
  row-action: "6px"
  control: "8px"
  surface: "8px"
  header: "10px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  xxl: "24px"
components:
  module-header:
    backgroundColor: "linear-gradient(100deg, #4a164f 0%, #702063 24%, #902a7d 46%, #315ea8 72%, #00949f 100%)"
    textColor: "#ffffff"
    typography: "{typography.module-title}"
    rounded: "{rounded.header}"
    padding: "20px 24px"
    height: "128px"
  header-action:
    backgroundColor: "#ffffff"
    textColor: "{colors.primary}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "36px"
  header-action-hover:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
  catalog-surface:
    backgroundColor: "#ffffff"
    textColor: "{colors.text}"
    rounded: "{rounded.surface}"
  table-header:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.text-muted}"
    typography: "{typography.table-header}"
    padding: "10px 14px"
    height: "46px"
---

## Overview

QualiSystems es una aplicación operativa de catálogos. Áreas es la referencia visual. El degradado corporativo vive solo en el encabezado de módulo. Tablas, formularios, diálogos, botones convencionales y el sidebar permanecen en superficies planas.

Los tokens de este archivo salen de `APPNG/src/styles.css`. La composición reutilizable está en `APPNG/src/app/shared/catalog/`.

## Colors

Magenta `#902a7d` es la acción primaria y el texto del botón blanco del encabezado. `#702063` es el magenta de apoyo. `#f7eff6` es el fondo suave de hover.

Cian `#00949f` es el acento secundario y el extremo derecho del encabezado. No se usa como color de botones secundarios. Limpiar y Cancelar usan el secundario neutro de PrimeNG.

El texto principal es `#302934`. El texto de apoyo es `#4f4852`. La página es `#f7f6f8`; las tablas y los diálogos son blancos.

El degradado del encabezado, de izquierda a derecha, es `#4a164f`, `#702063`, `#902a7d`, `#315ea8` y `#00949f`. El texto blanco permanece sobre el tramo morado y magenta.

Verde, ámbar, rojo y azul comunican éxito, advertencia, error e información. El color nunca es el único indicador.

## Typography

La familia es DM Sans, con Segoe UI como respaldo del sistema. No se carga una fuente nueva sin aprobación.

El título del módulo es blanco, 27 px y peso 700. La descripción del encabezado es 14 px. El contador es 13 px con cifras tabulares. El título del diálogo es 22 px y peso 700. Las etiquetas de formulario son 12 px y peso 600. Las celdas son 14 px. Los controles de formulario usan 13 px. Los encabezados de columna son 12 px y peso 700.

## Layout

El encabezado ocupa el ancho del área de trabajo y mide como mínimo 128 px, con 20 px arriba y abajo y 24 px a los lados. Debajo quedan 12 px antes de la tabla.

La toolbar vive dentro de la superficie blanca. El contador queda a la izquierda. Búsqueda, filtros proyectados y acciones quedan a la derecha, con 8 px entre controles. En menos de 720 px, el encabezado y la toolbar se apilan.

El formulario agrupa campos relacionados en dos columnas. La separación vertical entre campos es 14 px y la horizontal, 20 px. La etiqueta queda a 4 px del control. En menos de 720 px pasa a una columna.

## Elevation & Depth

Las superficies se separan con el borde `#e6e1e8`. No llevan degradado ni sombra decorativa. Los diálogos de PrimeNG conservan la elevación propia del overlay. El foco visible es un contorno de 2 px.

## Shapes

El encabezado usa 10 px. La tabla, los diálogos y el botón primario del encabezado usan 8 px. La acción de fila usa 6 px. No se usan controles en forma de píldora.

## Components

### Encabezado

`app-catalog-header` recibe título, descripción y un contador opcional. `null` oculta el contador durante la carga. El icono se proyecta con `catalogIcon`. Las acciones se proyectan en el espacio restante y reciben el estilo blanco con texto magenta.

```html
<app-catalog-header
  title="Áreas"
  description="Catálogo de áreas organizacionales y su persona de contacto."
  icon="areas"
  [count]="loading() ? null : rows().length"
>
  <button type="button">Nueva área</button>
</app-catalog-header>
```

### Toolbar y tabla

`app-catalog-surface` envuelve la toolbar y `p-table`. La tabla conserva columnas, datos y plantillas en el módulo. `styleClass="catalog-grid"` aplica encabezados de 12 px y filas de 46 px.

`app-catalog-toolbar` enlaza la búsqueda con `[(query)]`. Muestra `2 registros` o `1 de 2 registros`. Limpiar es un botón secundario neutro y queda deshabilitado sin texto ni filtros activos. Los filtros adicionales usan `catalogFilters`; las acciones adicionales, `catalogActions`.

Los filtros `p-select` de toolbar usan altura 32 px (alineada al buscador), ancho al contenido y `panelStyleClass="catalog-filter-panel"` para opciones compactas.

Las tablas muestran datos operativos. No se muestran IDs técnicos de base de datos. Los IDs se conservan en el modelo para operaciones. Si hace falta numeración visual, se usa un contador consecutivo.

La acción de fila usa la clase `catalog-row-action`, con icono y texto. La columna de acciones usa `catalog-col-actions`.

### Formularios y diálogos

El módulo conserva `p-dialog`, los campos y la validación. Las clases compartidas son `catalog-dialog-title`, `catalog-dialog-copy`, `catalog-form`, `catalog-field`, `catalog-field-error`, `catalog-form-actions` y `catalog-form-actions-end`.

Los controles de una línea usan `size="small"` en `p-select` y `p-datepicker`, y `pSize="small"` en `pInputText`. El preset fija esa variante en 13 px, con padding vertical de 6.5 px, para una altura de 32 px. Las etiquetas son 12 px. Los `textarea` conservan `rows` y una altura mínima de 72 px; solo comparten la tipografía pequeña. Las opciones de lista usan el padding compacto del token `list.option`.

Las fechas de formulario usan `app-catalog-date`. La vista es `dd/mm/aaaa`, con icono de calendario, semana que empieza en lunes y textos en español. El valor del formulario y del backend sigue siendo `aaaa-mm-dd`, construido en fecha local. El panel usa `appendTo="body"` para no recortarse dentro del diálogo.

Los selectores con búsqueda usan `p-select` con `filter`, `filterBy`, `filterPlaceholder`, `optionLabel`, `optionValue`, `showClear`, `emptyFilterMessage`, `size="small"`, `fluid` y `appendTo="body"`. `loading` se usa cuando el catálogo llega de forma asíncrona. `p-autocomplete` no sustituye un selector de opciones cerradas. `app-searchable-select` permanece solo en pantallas que todavía no migran al patrón de catálogo.

El envío primario usa el botón sólido de PrimeNG. Cancelar usa `severity="secondary"` y `outlined`. Eliminar usa `severity="danger"` y `outlined`. El error aparece junto al campo después de intentar guardar.

`catalog-add-button` es la acción secundaria magenta outlined (añadir ítems en formularios complejos). Incluye icono de adición. `.is-cancel` vuelve al estilo neutro. Los estados disabled usan opacidad y `cursor: not-allowed` solo cuando el control está realmente deshabilitado.

### Selección múltiple de tecnologías

Clases en `catalog-pattern.css`:

- Seleccionada: `catalog-pill` con fondo `#f7eff6`, texto `#902a7d`, borde magenta sutil e icono de quitar.
- Disponible: `catalog-pill-option` con fondo blanco, texto `#302934`, borde `#e6e1e8` y `cursor: pointer`. No lleva icono de adición.
- Deshabilitada: solo con `:disabled` (opacidad reducida y cursor de deshabilitado).

Hover, focus-visible y active aplican a controles habilitados. No se colorea cada tecnología de forma arbitraria.

### Estados

`app-catalog-state` presenta carga, error, vacío y sin resultados. El módulo escribe el título y el detalle. `[alert]="true"` marca el error para tecnologías de asistencia. Una acción opcional se proyecta dentro del estado.

### Iconografía

Los trazos viven en `APPNG/src/app/shared/icons/nav-icons.ts`. El sidebar (`app-nav-icon`) y `app-catalog-header` con `icon="…"` usan la misma clave. El icono del encabezado mide 28 px y es blanco; el del sidebar, 16 px. No se usa la fuente PrimeIcons ni glifos Unicode como sistema de iconos.

### Interacción

El botón primario del encabezado aclara su fondo al pasar el cursor. La acción de fila usa el magenta suave. Limpiar no responde mientras la búsqueda está vacía y no hay filtros. Los diálogos bloquean cierre y escape mientras una operación está en curso. El movimiento se limita al comportamiento propio de PrimeNG. Ningún control habilitado debe parecer deshabilitado.

## Do's and Don'ts

Usar Áreas como referencia y componer los componentes compartidos. Conservar columnas, filtros, formularios, validaciones y servicios en cada módulo.

No extender el degradado a tablas, formularios, botones convencionales, sidebar ni diálogos. No envolver Table, Dialog o Select en un grid configurable. No migrar un catálogo cambiando sus contratos o sus textos de validación. No introducir datos ficticios ni métricas decorativas.
