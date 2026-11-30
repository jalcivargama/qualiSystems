# Línea base — fase 0

Fecha: 2026-11-30. App en `http://localhost:4200` (el puerto ya estaba ocupado por un `ng serve` previo). Sesión real con el usuario de demostración que muestra la pantalla de acceso. API `http://localhost:8080/sysapi` respondió al login.

## Build de producción

Comando: `npm run build:prod` en `APPNG`. Exit code 0. No hubo errores.

Warnings ya existentes, antes de cualquier cambio de la fase 1:

- Bundle inicial 961.46 kB. Supera el aviso de 500 kB por 461.46 kB. El error está en 1 MB, así que el build no falla. `main` 955.48 kB, `styles` 5.98 kB.
- `explorador-dependencias.component.css` 9.57 kB. Supera el aviso de 9.50 kB por 70 bytes. El error está en 10 kB.
- `crypto-js` importado desde `src/app/config/crypto.ts` es CommonJS y Angular avisa de un bailout de optimización.

`npm warn Unknown env config "devdir"` sale del entorno de npm, no del código de la app.

## Consola del navegador

Tras login y dashboard: 0 errores y 0 warnings. Solo el aviso de Angular en modo desarrollo.

## Capturas

Escritorio 1440×900, salvo donde se indica.

- `login-desktop.png` — acceso, antes de enviar el formulario.
- `dashboard-desktop.png` — conteos vivos (2 sistemas, 3 dependencias, 1 API, 0 críticas) junto al mapa y la salud fijos.
- `areas-list-desktop.png` — catálogo de Áreas con 2 registros (PEEO, SINIESTROS).
- `areas-desktop.png` — el mismo listado con el diálogo de alta abierto. La captura salió con el diálogo porque se abrió en el mismo momento.
- `areas-modal-desktop.png` — el diálogo a 390 px de ancho, no a 1440. El nombre del archivo no describe el viewport.
- `explorador-desktop.png` — explorador vacío, pidiendo un componente inicial.
- `explorador-narrow.png` — el mismo explorador a 390×844. La barra superior sigue visible y el cierre de sesión no cabe; queda fuera del primer pantallazo.

## Qué no se recorrió

No se guardó, editó ni eliminó ningún registro. No se abrieron el resto de catálogos. El explorador no se expandió con un componente.
