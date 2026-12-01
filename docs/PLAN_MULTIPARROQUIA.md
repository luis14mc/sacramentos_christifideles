# Plan multiparroquia — instancias independientes, expedientes e interoperabilidad

> **Documento vivo de traspaso.** Cualquier agente IA (Claude, Gemini, MiniMax, etc.)
> que trabaje en esta iniciativa DEBE leerlo antes de empezar y DEBE actualizar la
> sección [Estado](#estado) y la [Bitácora](#bitácora) al terminar su sesión,
> aunque haya dejado el trabajo a medias.

- **PO:** Luis Martinez · **PM/revisor:** Claude
- **Meta de lanzamiento:** noviembre–diciembre 2026
- **Piloto:** Cristo Resucitado de Loarque y Salvador del Mundo de Cerro Grande (Tegucigalpa, municipio `0801`)

## Arquitectura objetivo

```
Railway
├── Instancia "cristo-resucitado"   (este repo)  + PostgreSQL propio
├── Instancia "salvador-del-mundo"  (este repo)  + PostgreSQL propio
└── Hub central (hub/ en este repo)              + PostgreSQL propio
      └── solo registro de parroquias + log de solicitudes (NUNCA datos sacramentales)
```

Capas (de abajo hacia arriba): **Gestor de expedientes** → **Esquema de
interoperabilidad** → **Seguridad**.

## Decisiones tomadas (no re-discutir sin el PO)

| # | Decisión |
|---|----------|
| D1 | **Cada parroquia tiene su BD independiente.** Prohibido compartir BD o conectarse a la BD de otra instancia. |
| D2 | Mismo código para todas las instancias; la identidad sale de variables de entorno (`PARROQUIA_*`). |
| D3 | Se conserva `id_parroquia` en el esquema (evita reescribir tablas). Dentro de cada BD tiene un único valor. |
| D4 | Interoperabilidad **solo de consulta**, vía API y a través del hub. Ninguna instancia escribe en otra. |
| D5 | Las solicitudes entre parroquias se notifican y **se aprueban manualmente** en la parroquia que recibe la solicitud. *(recomendado; pendiente de confirmar por el PO)* |
| D6 | Gestor de expedientes y escaneos: **fuera de v1**, pasa a v2. Almacenamiento a decidir entonces (R2 recomendado). |
| D7 | El centralizador (hub) vive en la **rama `hub`** de este repo; `master` es solo el software de las parroquias (decisión del PO, 2026-10-05). Sincronización del contrato: ver `hub/README.md` en la rama `hub`. |

## Roles (decisión del PO, 2026-09-24)

| Rol | Sacramentos | Consultas entre parroquias |
|-----|-------------|----------------------------|
| **Secretaria** | Registra y **edita**; no borra ni da de baja. En **Personas**: crea y edita (con justificación), no borra | Puede consultar, **no** aprobar |
| **Párroco** | Ve todo y autoriza todo (`fullAccess`, incluidos usuarios y configuración) | Consulta y aprueba |

- **Toda modificación de un sacramento exige justificación** (10 a 500 caracteres), para todos los roles. Se valida en el backend (`src/lib/justificacion.ts`) y queda en `bitacora_crud.new_values.justificacion`. El formulario la pide al guardar (`pedirJustificacion`).

## Estado

Leyenda: ✅ hecho · 🟡 en curso · ⬜ pendiente

### Fase 1 — Instancia por parroquia · rama `feature/fase1-instancia-por-parroquia`
- ✅ `src/lib/instancia-env.ts`: `leerParroquiaDesdeEnv`, `leerCodigoInstancia` (puras, sin Prisma)
- ✅ `src/lib/instancia.ts`: `getInstanciaInfo()`
- ✅ `GET /api/instancia` (pública, sin datos sensibles): `{ codigo, nombre, version }`
- ✅ `prisma/seed.ts` toma la parroquia de `PARROQUIA_*` (fallback: Cristo Resucitado)
- ✅ `tests/instancia.test.ts`
- ✅ Docs: `docs/RAILWAY_DEPLOYMENT.md` §3.1 y `.env.example`
- ✅ `tests/instancia.test.ts` pasa contra la BD de test
- ✅ Tres servicios en Railway (dos parroquias y el hub) creados y conectados (2026-10-05)

### Fase 2 — Sacramentos en el módulo Personas · rama `feature/fase2-sacramentos-en-personas` (apilada sobre fase 1)
- ✅ Resumen por persona sin vista SQL: `_count` de Prisma (`personaSacramentosCount`, `resumenSacramentos`, `whereSacramento` en `src/lib/persona.ts`). No requiere migración. Si con volumen real se vuelve lento, pasar a vista `v_persona_sacramentos`.
- ✅ `GET /api/personas` devuelve `sacramentos: { bautismo, primera_comunion, confirmacion, matrimonio }` y acepta `?sacramento=` / `?sin_sacramento=`
- ✅ Listado de personas: columna con insignias B / PC / C / M, filtro "Con / Sin <sacramento>" y botón al expediente
- ✅ Detalle con línea de tiempo: ya existía en `/personas/[id]/expediente` (`src/lib/expediente.ts`)
- ✅ Tests en `tests/personas.test.ts` (lógica pura validada; los de API siguen pendientes de `TEST_DATABASE_URL`)
- ✅ `/buscar` se eliminó (PR #36); la búsqueda por DNI, libro y registro vive en cada sacramento
- ⬜ Solo cuenta a la persona como sujeto principal (bautizado, comulgante, confirmado, cónyuge), no como padrino ni como padre o madre

### Fase 3 — Gestor de expedientes (escaneos) · **DIFERIDA A v2** (decisión del PO, 2026-09-24)

> La v1 se enfoca en el registro de sacramentos. No implementar esta fase hasta que el PO la reactive.

- ⬜ Confirmar D6 (almacenamiento)
- ⬜ Modelo `Documento` + catálogo `TipoDocumento` + requisitos por sacramento (migración; alinear con `docs/christi_fidelis_bdd_pg_v3.sql`)
- ⬜ Subida (URL firmada), visualización y checklist de requisitos
- ⬜ Auditoría de subida y eliminación

### Fase 4 — Interoperabilidad (hub) · **ENTRA EN v1, es el diferenciador** · rama `feature/fase4-interoperabilidad`

#### Diseño

```
Parroquia A (solicita)          Hub central                 Parroquia B (responde)
──────────────────────          ───────────                 ──────────────────────
1. Usuario crea consulta ──▶ 2. Registra y reenvía ──▶ 3. Aparece en la bandeja
   (DNI + motivo)               (sin datos sacramentales)      de notificaciones
                                                         4. Un usuario aprueba o rechaza
6. Ve la respuesta     ◀── 5. Reenvía la respuesta ◀──     (si aprueba se arma la respuesta)
   (solo lectura)               y NO la guarda
```

- **Hub** (`hub/`, app Next.js mínima con su propio Prisma y Postgres): tabla `instancia` (código, URL, secreto, activa) y tabla `solicitud` (uuid, origen, destino, estado y fechas). **Nunca guarda el DNI en claro ni la respuesta**: guarda el hash SHA-256 del DNI, solo para auditoría.
- **Instancia** (esta app): tabla `solicitud_interop` con `direccion` `S` (saliente) o `E` (entrante). Endpoints:
  - `POST /api/interop/solicitudes` (usuario): crea la saliente y la envía al hub
  - `GET /api/interop/solicitudes?direccion=` (usuario): bandejas
  - `POST /api/interop/solicitudes/[id]/resolver` (usuario): aprobar o rechazar una entrante
  - `POST /api/interop/entrantes` (solo el hub, firmado): recibe una solicitud
  - `POST /api/interop/respuestas` (solo el hub, firmado): recibe una respuesta
- **Autenticación entre servicios:** HMAC-SHA256 con un secreto compartido entre cada instancia y el hub. Cabeceras `x-interop-instancia`, `x-interop-timestamp` y `x-interop-firma`. La firma cubre `timestamp\nMETHOD\npath\nbody`. Se rechaza un desfase mayor a 5 minutos y la comparación se hace en tiempo constante.
- **Variables de la instancia:** `INTEROP_HUB_URL`, `INTEROP_SECRET` y `PARROQUIA_CODIGO` (Fase 1).
- **Datos que se comparten al aprobar** (ajustable por el PO): nombres, apellidos, fecha de nacimiento y, por cada sacramento como sujeto principal, tipo, fecha, libro, página, registro y folio. **Nunca** teléfono, email, dirección ni datos de padres o padrinos.
- **Estados:** `pendiente` → `aprobada` o `rechazada`. Si falla la entrega: `error_envio`.
- **Auditoría:** cada creación y cada resolución se registra en `bitacora_crud`.

#### Casillas
- ✅ D5 aprobación manual y D7 hub en `hub/` (asumidas con el OK del PO)
- ✅ 4a. `src/lib/interop/firma.ts` (firmar y verificar) + `tests/interop-firma.test.ts` (5/5, pura)
- ✅ 4b. Modelo `SolicitudInterop`, migración `20260925090000_solicitud_interop` (con CHECK de dirección y estado) y alineación con `docs/christi_fidelis_bdd_pg_v3.sql`. Migración generada con `prisma migrate diff`, **sin aplicar todavía a ninguna BD**
- ✅ 4c. Endpoints de la instancia (`src/app/api/interop/*`, `src/lib/interop/{cliente,contrato,respuesta,solicitudes}.ts`) + `tests/interop.test.ts` (13). Permisos nuevos: `canSolicitarInterop` (admin, párroco, clero, secretario) y `canResolverInterop` (admin, párroco, clero; **no** secretario, ajustable por el PO). Las entrantes y respuestas que llegan del hub no generan `bitacora_crud` (no hay usuario); la fila de `solicitud_interop` es la traza
- ✅ 4d. `hub/`: servidor Node mínimo (`node:http` con handlers Request/Response, sin framework) + Prisma propio (`instancia`, `solicitud`), secretos HMAC cifrados con AES-256-GCM (`HUB_CLAVE_MAESTRA`), CLI `pnpm instancia registrar|rotar|activar|desactivar|listar`, `hub/railway.toml` y `hub/tests/hub.test.ts` (10). El hub no guarda motivo, DNI en claro ni respuestas
  - Tests del hub: `cd hub && HUB_TEST_DATABASE_URL=postgresql://postgres:test@localhost:55432/christifideles_hub_test pnpm test` (crear antes la BD y correr `prisma migrate deploy`)
  - ⚠️ Verificar en el primer deploy que Nixpacks respeta `hub/railway.toml` con Root Directory vacío
- ✅ 4e. UI `/consultas`: nueva consulta (con `?dni=` precargado desde el expediente), pestañas "Mis consultas" y "Recibidas", aprobar (el diálogo explica qué se comparte) o rechazar (con motivo), ver la respuesta. Entrada en el menú con contador de pendientes y botón "Consultar en otra parroquia" en el expediente. Los datos remotos se escapan antes de meterlos en HTML
- ✅ **Prueba E2E real** (2026-09-24): hub y dos instancias `next start`, cada una con su Postgres. Flujo A→hub→B→aprobar→hub→A OK. Verificado: el hub no guarda el DNI en claro, B no guarda la respuesta, A no recibe el teléfono, queda bitácora en B y las llamadas con firma falsa dan 401
- ✅ 4f. Runbook en `docs/RAILWAY_DEPLOYMENT.md` §16 (tres servicios, registro, variables, rotación y suspensión) y `.env.example`

## Instrucciones para agentes

1. Lee `AGENTS.md` y este documento. Las reglas de `AGENTS.md` siguen aplicando (DNI obligatorio, sin `id_persona`, auditoría, etc.).
2. Trabaja **una sola casilla o fase por rama**. Ramas: `feature/faseN-<descripcion>`.
   **Cada agente trabaja en su propio `git worktree`** (`git worktree add ../sacramentos-<rama> <rama>`). Nunca cambies de rama, hagas `reset`/`stash` ni commits en la carpeta de otro agente: dos agentes en la misma carpeta se pisan el trabajo (ya pasó el 2026-09-24).
3. **No leas ni modifiques `.env`** ni ningún archivo de secretos. No uses `sudo`, `docker` ni rutas fuera del repo.
4. No toques `prisma/schema.prisma` ni migraciones salvo que la casilla lo pida. Si lo pide, crea una migración versionada (nunca `db push`).
5. Verifica antes de reportar: `pnpm exec tsc --noEmit`, `pnpm lint` y los tests. BD de test desechable:
   ```bash
   docker run -d --name christifideles-test-db -e POSTGRES_PASSWORD=test -e POSTGRES_DB=christifideles_test -p 127.0.0.1:55432:5432 postgres:16-alpine
   export TEST_DATABASE_URL=postgresql://postgres:test@localhost:55432/christifideles_test
   DATABASE_URL=$TEST_DATABASE_URL pnpm exec prisma migrate deploy && pnpm test
   ```
6. **No hagas commits ni push**: el revisor (Claude) revisa el diff y hace el commit.
7. Al terminar, actualiza **Estado** (✅/🟡) y agrega una entrada en **Bitácora**: fecha, agente/modelo, qué hiciste, qué quedó pendiente y cómo verificarlo. Si algo falló, dilo tal cual.
8. Ante una duda que afecte la integridad sacramental, la seguridad o el aislamiento entre parroquias: detente y déjala anotada en la Bitácora para el PO.

## Bitácora

| Fecha | Agente | Qué se hizo | Pendiente / notas |
|-------|--------|-------------|-------------------|
| 2026-09-24 | Claude (Opus 5.5) | Plan y decisiones. Fase 1 implementada: seed por env, `/api/instancia`, tests y docs. | Tests de ruta sin ejecutar en local (falta `TEST_DATABASE_URL`); la lógica pura se validó aparte. Intentos de delegar a Gemini (cuota gratuita sin Pro) y MiniMax M3 (salió del repo: docker/sudo) fallaron sin dejar cambios. Otra sesión opencode en la misma carpeta metió estos archivos en su commit y luego hizo reset; se recuperaron desde `13ecf37` al worktree `../sacramentos_christifideles-fase1`. |
| 2026-09-24 | Claude (Opus 5.5) | Fase 1 rebaseada sobre `master` (PR #31 mergeado). Fase 2: resumen de sacramentos en `GET /api/personas`, filtros e insignias en el listado, acceso al expediente. | Falta correr los tests de API con BD de test y hacer `pnpm build` completo. Pendiente: insignias en `/buscar`. |
| 2026-09-24 | Claude (Opus 5.5) | El PO difiere la Fase 3 (gestor de expedientes) a v2. La v1 es el registro de sacramentos. | Por confirmar: si la Fase 4 (interoperabilidad) entra en v1. |
| 2026-09-24 | Claude (Opus 5.5) | El PO confirma que la interoperabilidad entra en v1. Diseño en el plan. 4a (firma HMAC), 4b (tabla y migración) y 4c (endpoints de la instancia y permisos) hechos. Suite completa: 355/355 contra el Postgres desechable en Docker. | Siguiente: 4d (app `hub/`), luego 4e (UI) y 4f (despliegue). |
| 2026-09-24 | Claude (Opus 5.5) | 4d: hub listo con 10/10 tests. `hub/` queda excluido del tsc de la raíz; el lint de la raíz sí lo revisa (sin warnings nuevos). | Siguiente: 4e (UI de consultas y bandeja). |
| 2026-09-24 | Claude (Opus 5.5) | 4e: UI de consultas. `pnpm build` OK. E2E real con tres servidores y tres BDs OK (detalle en Estado). | UI no revisada visualmente en navegador. Siguiente: 4f (runbook de despliegue). |
| 2026-09-24 | Claude (Opus 5.5) | 4f: runbook de despliegue. **Fase 4 completa.** App 355+ tests y hub 10 tests en verde. | Pendiente del PO: crear los servicios en Railway, revisar la UI en navegador y confirmar los permisos (hoy el secretario puede consultar pero no aprobar). |
| 2026-09-24 | Claude (Opus 5.5) | Roles: la secretaria puede editar sacramentos (sin borrar), el párroco pasa a acceso total y la justificación es obligatoria al editar (backend, UI y auditoría). 358/358 tests. | Por confirmar con el PO: la secretaria sigue sin poder crear ni editar Personas (`canManagePersonas`). |
| 2026-09-24 | Claude (Opus 5.5) | Seed completo por instancia: 18 departamentos y 298 municipios (`prisma/catalogos/honduras.ts`, códigos oficiales DDMM), 9 roles alineados con los permisos (`prisma/catalogos/roles.ts`, con test). Las personas de QA con DNI ficticio quedan solo para dev/test. Se eliminó el asistente `/setup` y `ALLOW_INITIAL_SETUP`: cada instancia se inicializa en su deploy. | Los nombres de municipio van sin tildes (como en la fuente); corregir a mano si el PO lo pide. |
| 2026-09-24 | Claude (Opus 5.5) | Bug en Railway: las instancias con usuarios no recibían el catálogo, porque el seed completo solo corre con la BD vacía (log: "Seed inicial omitido"). Ahora `railway-start` corre `pnpm db:seed:catalogos` (idempotente) en cada arranque, y el seed completo (parroquia y admin) sigue solo para BD vacía. `openssl` agregado al Dockerfile. | Verificar en el próximo deploy que el log muestra "✓ Catálogos aplicados". |
| 2026-09-24 | Claude (Opus 5.5) | La secretaria crea y edita Personas con justificación (permiso nuevo `canDeletePersonas` separado). Fix: la edición de personas mandaba `id_parroquia: 3` fijo y fallaba en toda instancia. Limpieza de seeds, scripts y debug sin uso. Límite de login: 5 fallos en 15 min bloquean ese email 15 min (en memoria; probado en servidor real). 366/366 tests. | El bloqueo se reinicia si la instancia se reinicia (aceptable con una instancia por parroquia). |
| 2026-09-30 | opencode (MiniMax M3) | Reorganización de Configuración y menú (rama `feature/configuracion-reorganizada`): (1) edición de datos de la parroquia (incluye `parroco_nombre` + token `{{parroquia.parroco}}` en constancias y moldes), migración versionada `20260930100000_parroco_nombre`; (2) CRUD de sectores y capillas con 409 si tiene personas asociadas; (4) búsqueda unificada `?q=` en Bautismos / Primeras Comuniones / Confirmaciones / Matrimonios (DNI, libro, registro) sin fuga entre parroquias; (5) retirada de `/buscar`, `/api/busqueda`, `src/lib/busqueda`, `/configuracion/sacerdotes` y entradas de menú de Grupos / Roles / Reportes; (3) fusión de Plantillas y Moldes en `/configuracion/constancias` con pestañas (moldes sigue accesible en `?tab=molde`); (6) `/configuracion` reorganizado: tarjetas en orden Datos → Sectores → Constancias → Órdenes → Rangos, contadores reales y tarjetas como `<Link>`. 401/401 tests (de 366 base), lint sin errores ni warnings nuevos, `pnpm build` OK, script 0 enlaces 404. | Verificación visual pendiente (UI) y decisión del PO sobre cuándo retomar Grupos/Roles (dejan APIs y modelos en sitio). La nueva columna `parroco_nombre` requiere un `prisma migrate deploy` en cada instancia antes del primer arranque con esta versión. |
| 2026-10-01 | Claude (Opus 5.5) | Responsive de todas las vistas: listados como tarjetas en móvil (`.tabla-tarjetas` en `globals.css` + `data-label`), componente `DetalleCampos` para los detalles, encabezados que se apilan, control de numeración automática sin desborde y buscadores con texto corto. Verificado con capturas de 36 rutas en 375/768/1280 px: 0 desbordes (antes 6). 401/401 tests. | Configuración usa tablas con scroll horizontal (aceptable). Modales no capturados automáticamente. |
| 2026-10-01 | Claude (Opus 5.5) | Decisión del PO: constancias **solo por molde**. Un PDF con campos se rellena; un PDF sin campos se usa como **hoja membretada** y el texto se escribe encima (`generarConstanciaMembretada`, columnas `con_campos`, `contenido` y `margen_superior`). Se quitó la pestaña "Texto simple"; sin molde activo se genera una constancia simple con logo. Logo de la parroquia guardado en BD (`parroquia_config.logo_archivo`, PNG/JPG ≤ 1 MB, validado por contenido). Sectores sin "tipo" (se asigna "General"). Personas: filtros simétricos y tabla sin cortes. `form-control` restaurado en `globals.css` (DaisyUI 5 lo eliminó). E2E: constancia membretada y con logo renderizadas y revisadas. 410/410 tests, 0 desbordes en 108 capturas. | `docs/christi_fidelis_bdd_pg_v3.sql` nunca tuvo la tabla `molde_constancia` (faltante anterior): alinear. La tabla `plantilla_constancia` queda sin UI (se conserva por datos). |
| 2026-10-05 | Claude (Opus 5.5) | Admin general `admin@christifideles.org` creado en cada arranque si no existe (`pnpm admin:general`, contraseña en `ADMIN_GENERAL_PASSWORD`); `pnpm admin:crear` para emergencias. Fix seed: reutiliza la parroquia existente (antes creaba una segunda si cambiaba `PARROQUIA_NOMBRE`, caso real en Salvador del Mundo) y ya no pisa datos editados desde la UI (parroquia, alias, sector General). | Salvador del Mundo quedó sembrada con el nombre de Cristo Resucitado: corregirlo en Datos de la parroquia. |
| 2026-10-05 | Claude (Opus 5.5) | Decisión del PO: el centralizador vive en la rama permanente `hub`; se quitó `hub/` de `master`. Railway: el servicio del hub despliega la rama `hub`. Los archivos compartidos (`src/lib/interop/firma.ts`, `contrato.ts`) se sincronizan con `git checkout origin/master -- <archivos>` en `hub`, **nunca** con `git merge master`. | Siguiente: panel web del centralizador (ramas `feature/hub-*` desde `hub`). |
| 2026-10-05 | Claude (Opus 5.5) | Estado general documentado en `docs/archivo/ESTADO_PROYECTO_2026-10-05.md` (reemplazado por `docs/ESTADO_PROYECTO.md`): 3 servicios en producción y comunicación entre parroquias funcionando. Idea de consulta tipo chat con constancia emitida por la parroquia que tiene el libro: **en espera de decisión del PO**. | Ver §5 del documento de estado. |
| 2026-10-16 | Cursor (cloud) | Hardening pre-beta (`fix/hardening-beta`): eliminada la ruta pública de comprobación de NextAuth y su referencia en login; advertencia en `railway-start.mjs` si `NEXTAUTH_SECRET` tiene menos de 32 caracteres (sin detener arranque). Auditoría de logs: sin impresión de secretos/DNI en consola. | Verificar en deploy Railway que el log muestra la advertencia si aplica; login ya no expone metadatos de auth por API pública. |
| 2026-10-16 | Cursor (cloud) | Respaldos automáticos pre-beta: workflow `.github/workflows/respaldos.yml` (cron 02:00 HN, matriz loarque/cerrogrande/hub, pg_dump, verificación de tablas, cifrado age, subida R2), script `scripts/restaurar-prueba.sh` y runbook actualizado. | PO: crear bucket R2 con retención 30 días, cargar secrets en GitHub, primera prueba de restore mensual con llave privada fuera del repo. |
| 2026-10-16 | Cursor (cloud) | Monitoreo pre-beta: workflow `.github/workflows/monitoreo.yml` (cron 15 min, health de 3 URLs vía vars, reintento 30 s, webhook opcional). Ajuste `normalize_url` en `scripts/restaurar-prueba.sh` (sin esquema en comparación). | PO: crear vars `MONITOREO_URL_*`, opcional `ALERTA_WEBHOOK_URL`. |
| 2026-11-10 | Claude (Opus 5.5, PO asistente) | Actualización completa de documentación: README nuevo, `docs/README.md` (índice), `docs/ESTADO_PROYECTO.md` vigente, manual de usuario, guion de prueba piloto, alta de parroquia nueva, privacidad de datos, referencia de API, contrato de interoperabilidad, runbook de incidentes, ADR-002 a ADR-006, `CHANGELOG.md`. SQL v3 alineado (`molde_constancia`). Documentos vencidos movidos a `docs/archivo/`. Solo documentación; sin cambios de código. | PO: revisar y aprobar el PR; cargar secrets de respaldos y registrar la primera restauración en el runbook. |
| 2026-11-27 | Claude (Opus 5.5, PO asistente) | Certificaciones con formato de la Curia (`feature/constancias-formato-curia`, H1–H3 de `docs/ESPEC_CONSTANCIAS_FORMATO_CURIA.md`): tokens nuevos sin migración (padres, padrinos, nacimiento, folio, fechas en letras), texto por defecto de la Curia, tamaño carta, firma de párroco o vicario (migración `vicario_nombre`), endpoint `GET /api/constancias/firmantes`. 26 pruebas nuevas sin BD (`tests/constancias-formato-curia.test.ts`) pasan; las de integración se validan en CI (en la sesión no se pudieron descargar los motores de Prisma). | PO: decidir si los padrinos de boda son los testigos del libro; cargar párroco (y vicario si hay) en cada parroquia **antes** de desplegar, porque sin firmante no se emiten certificaciones. H4 (libro de supletorias) y H5 (aviso de matrimonio) quedan para v1.2. |
| 2026-11-27 | Claude (Opus 5.5, PO asistente) | PR #50 (certificaciones formato Curia): CI en verde. **El PO decide incluirlo en la v1.0.** | Antes del merge: párroco cargado en ambas parroquias. Después: emitir una certificación de cada sacramento en cada parroquia e imprimir una en papel de la Curia. |
| 2026-12-01 | Claude (Opus 5.5, PO asistente) | `feature/constancias-menu`: submenú Constancias (Emitir constancia / Moldes), pantalla `/constancias` que reutiliza `/api/libros` y el botón de certificación (firmante, imprimir, descargar); `getFilteredNavigation` admite submenús; prueba `tests/navigation.test.ts`. | PO: probar en `testing` con la secretaria; luego PR a `master`. |
| 2026-12-01 | Claude (Opus 5.5, PO asistente) | `feature/manual-instalacion`: respaldos con lista dinámica (`vars.BACKUP_BASES` + `secrets[format('BACKUP_DB_URL_{0}', …)]`), monitoreo con `vars.MONITOREO_SERVICIOS` (JSON), ambos compatibles con la configuración anterior; `restaurar-prueba.sh` acepta cualquier carpeta y protege todas las `BACKUP_DB_URL_*`; `docs/MANUAL_INSTALACION.md` con todas las variables. | PO: crear `MONITOREO_SERVICIOS` (tarea 18) y, al sumar parroquias, seguir el manual §6. |
