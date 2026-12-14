# Qualitas Systems — catálogo de arquitectura

Prototipo navegable creado con Angular 21 standalone. Incluye inicio de sesión de demostración, un dashboard y operaciones CRUD mock para cada una de las 14 tablas definidas en [`..\oracle_catalogo_sistemas_dependencias.sql`](../oracle_catalogo_sistemas_dependencias.sql).

## Ejecutar en local

Requiere Node.js compatible con Angular 21. Se recomienda Node.js 24 LTS y npm 11.19.0.
Consultar la [guía de instalación y despliegue](../GUIA_INSTALACION_DESPLIEGUE.md)
para más detalle de requisitos y despliegue.

```powershell
npm install
npm start
```

La aplicación estará disponible en `http://localhost:4200` (`baseHref` de desarrollo: `/`).

## Generar WAR (WebLogic)

Requiere Node.js/npm y Maven. El POM ejecuta `npm install` y `npm run build` en
`generate-resources`, y empaqueta el resultado con `maven-war-plugin`.

```powershell
npm install
mvn clean package
```

Salida:

```text
deployments/qualiSystems.war
```

URL esperada tras el despliegue:

```text
https://host/qualiSystems/
```

Perfiles Maven:

| Comando | Configuration Angular | Environment |
| --- | --- | --- |
| `mvn clean package` o `mvn clean package -Pprod` | `production` | `environment.prod.ts` |
| `mvn clean package -Pqa` | `qa` | `environment.qa.ts` |

El `context-root`, `artifactId`, `finalName`, `baseHref` y el nombre del WAR
coinciden: `qualiSystems`.

## Acceso de demostración

- Usuario: `DEMO`
- Contraseña: `demo!`

El login es solamente una simulación del prototipo, no un control de acceso seguro. La sesión y los cambios CRUD se guardan en `localStorage`; no existe conexión a Oracle ni a un backend. Los datos pueden restablecerse eliminando las claves `appng.mock.*` y `appng.mock.session` del almacenamiento local del navegador.

## Catálogos incluidos

`CATALOG_COMPONENT`, `SYSTEM_DETAIL`, `API_DETAIL`, `DATABASE_DETAIL`, `INFRASTRUCTURE_DETAIL`, `SYSTEM_DEPLOYMENT`, `PERSON`, `RESPONSIBILITY_ROLE`, `SYSTEM_RESPONSIBILITY`, `TECHNOLOGY`, `COMPONENT_TECHNOLOGY`, `DEPENDENCY_TYPE`, `DEPENDENCY` y `DATA_FLOW`.

En **Catálogos → Usuarios**, el listado se consulta mediante `GET /user/getusers`
del backend configurado. Seleccionar un registro consulta su detalle antes de
editarlo en un modal; el alta utiliza `POST /user/adduser`. Utiliza HTTPS para
proteger las contraseñas en tránsito. La edición permite cambiar nombre y apellidos;
el botón «Cambiar contraseña» solicita la contraseña actual y la nueva con confirmación.
El backend actual recibe los apellidos como `apaternoUsuario` y `amaternoUsuario`.
Las rutas de usuarios
requieren controles de autorización efectivos en el servidor antes de producción.
La persona es opcional y se selecciona del catálogo `GET /catalogos/people`;
su identificador se envía como texto. Los perfiles disponibles son Administrador
y Consulta; los perfiles anteriores se conservan hasta que se modifiquen.
La edición del perfil requiere la versión del
backend que acepta `idPerfil` en `PUT /user/updateuser/{id}`. El estatus `I`
de una baja lógica se conserva si no se modifica el estatus en el formulario.

Las relaciones del prototipo utilizan identificadores de muestra; no validan las claves foráneas de Oracle. Los formularios, búsqueda, altas, edición y eliminación permiten recorrer los flujos de interfaz con datos de demostración.

El menú **Inicio → Explorar dependencias** abre un árbol navegable desde cualquier componente. Las relaciones se recorren desde el origen hacia el destino; cada tarjeta presenta el detalle de subtipo disponible, responsables y roles, stack y despliegues. Los ciclos se identifican y se detienen para evitar recursión infinita.

**Inicio → Arquitectura** abre una versión resumida del mismo árbol, con imágenes por tipo de componente y sin detalles. Selecciona una tarjeta para expandir o contraer sus dependencias; utiliza las mismas API que el explorador.
