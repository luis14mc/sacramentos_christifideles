# Manual de instalación de ChristiFideles

Guía completa para instalar ChristiFideles en una parroquia nueva, con **todas** las variables, secrets y pasos. Cada parroquia tiene su propio servicio y su propia base de datos ([ADR-002](adr/ADR-002-instancia-por-parroquia.md)); el centralizador, los respaldos y el monitoreo se configuran una sola vez y sirven para todas.

- **Tiempo por parroquia:** unas 2 horas, más la capacitación.
- **Configuración única (§2):** solo la primera vez, o si se cambia de cuenta.
- **Lista para imprimir y llenar:** [Anexo · Hoja de registro](#anexo--hoja-de-registro-de-la-parroquia).

---

## 1. Dónde vive cada cosa

| Lugar | Qué se guarda | Quién lo ve |
|---|---|---|
| **Railway → servicio → Variables** | Configuración de cada parroquia (§4) | Quien administra Railway |
| **GitHub → Settings → Secrets and variables → Actions → Secrets** | Datos sensibles de respaldos y alertas (§2.4, §6) | Nadie: no se pueden volver a leer |
| **GitHub → … → Actions → Variables** | Listas no sensibles: bases a respaldar, servicios a vigilar (§6) | Quien administra el repositorio |
| **Gestor de contraseñas del PO** (Bitwarden, 1Password) **+ copia offline** | Llave privada age, `HUB_CLAVE_MAESTRA`, contraseñas de admin, `INTEROP_SECRET` | Solo el PO |

> **Regla:** ningún secreto en el repositorio, en chats ni en capturas. Si un valor sensible se expone, se rota.

---

## 2. Configuración única (una sola vez para toda la red)

### 2.1 Cuentas
- [ ] **Railway** (plan Pro): un proyecto por parroquia más el del centralizador.
- [ ] **Cloudflare** con R2 activado (pide método de pago; el nivel gratuito de 10 GB alcanza).
- [ ] **GitHub**: acceso de administración al repositorio `luis14mc/sacramentos_christifideles`.

### 2.2 Bucket de respaldos (Cloudflare R2)
1. R2 → **Create bucket** → `christifideles-backups`.
2. Bucket → **Settings → Object lifecycle rules → Add rule** `borrar-30-dias`: sin prefijo, *Delete uploaded objects after* **30 días** y *Abort incomplete multipart uploads after* **1 día**.
3. R2 → **Manage R2 API Tokens → Create API token**: permiso **Object Read & Write**, aplicado solo a ese bucket. Copiar en ese momento *Access Key ID*, *Secret Access Key* y el *Endpoint* (`https://<cuenta>.r2.cloudflarestorage.com`, sin el bucket).

### 2.3 Llaves de cifrado (age)
En la computadora del PO, nunca en Railway ni en GitHub:

```bash
winget install FiloSottile.age     # Windows · Mac: brew install age
age-keygen -o christifideles-backup.txt
```

- `# public key: age1…` → secret `BACKUP_AGE_PUBLIC_KEY` (§2.4).
- `AGE-SECRET-KEY-1…` → **gestor de contraseñas + USB guardada aparte**. Sin esta llave los respaldos no se pueden abrir. Borrar el archivo de la computadora al terminar.

### 2.4 Secrets comunes en GitHub (Actions → Secrets)

| Secret | Valor |
|---|---|
| `BACKUP_AGE_PUBLIC_KEY` | `age1…` (llave pública) |
| `BACKUP_S3_ENDPOINT` | Endpoint de R2 |
| `BACKUP_S3_BUCKET` | `christifideles-backups` |
| `BACKUP_S3_ACCESS_KEY` | Access Key ID de R2 |
| `BACKUP_S3_SECRET_KEY` | Secret Access Key de R2 |
| `ALERTA_WEBHOOK_URL` *(opcional)* | Webhook de Slack, Teams o Google Chat para avisar caídas |

### 2.5 Centralizador (hub)
Servicio de Railway desde la rama **`hub`**, Root Directory vacío, con **su propio Postgres** ([RAILWAY_DEPLOYMENT.md §16](RAILWAY_DEPLOYMENT.md)).

| Variable (Railway) | Obligatoria | Valor |
|---|---|---|
| `DATABASE_URL` | Sí | `${{Postgres.DATABASE_URL}}` |
| `HUB_CLAVE_MAESTRA` | Sí | Clave aleatoria (ver §4.2). **Guardarla en el gestor**: si se pierde hay que volver a registrar todas las parroquias. |
| `HUB_ADMIN_PASSWORD` | Sí | Contraseña del panel `/panel`, 12 caracteres o más |
| `HUB_ADMIN_USUARIO` | No | Usuario del panel (por defecto `admin@christifideles.org`) |

Comprobar: `https://<hub>/api/health` → `{"status":"ok"}`. Agregar el hub a respaldos y monitoreo (§6) con el código `HUB`.

---

## 3. Datos a pedir a la parroquia

- [ ] Nombre oficial, dirección, teléfono y correo.
- [ ] Municipio: código de 4 dígitos (Distrito Central = `0801`).
- [ ] Nombre del **párroco** y, si hay, del **vicario parroquial** (firman las certificaciones).
- [ ] Logo (PNG o JPG, 1 MB máx.) y, si la usan, la hoja membretada en PDF.
- [ ] Dominio deseado (por ejemplo `christifideles.<parroquia>.org`) y quién administra su DNS.
- [ ] Usuarios: nombre, correo y rol de cada uno.

Definir el **código** de la parroquia: minúsculas, dígitos y guiones, estable para siempre. Ejemplo: `san-jose-obrero`. De él salen los demás nombres:

| Uso | Formato | Ejemplo |
|---|---|---|
| `PARROQUIA_CODIGO` y registro en el hub | minúsculas con guiones | `san-jose-obrero` |
| Código de respaldo (§6) | MAYÚSCULAS con guion bajo | `SAN_JOSE_OBRERO` |
| Carpeta en R2 | igual que el código | `san-jose-obrero/` |

---

## 4. Railway: servicio y variables de la parroquia

### 4.1 Crear el servicio
- [ ] Proyecto nuevo en Railway → **PostgreSQL** propio (nunca compartir base).
- [ ] Servicio web desde el repositorio, **rama `master`**, Root Directory vacío (usa `railway.toml`).
- [ ] Postgres → **Settings → Networking → TCP Proxy** activado (lo necesitan los respaldos, §6).

### 4.2 Variables del servicio web (todas)

Generar cada valor aleatorio con:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

| Variable | Obligatoria | Valor / ejemplo | Para qué sirve |
|---|---|---|---|
| `DATABASE_URL` | **Sí** | `${{Postgres.DATABASE_URL}}` | Conexión de la app a su base. Escribir la referencia con el nombre exacto del servicio Postgres del proyecto. |
| `DIRECT_URL` | **Sí** | `${{Postgres.DATABASE_URL}}` (la misma) | Migraciones de Prisma. **Sin ella el servicio no arranca** (error P1012). |
| `NEXTAUTH_URL` | **Sí** | `https://christifideles.sanjose.org` | Dirección pública exacta: **con `https://`** y **sin `/` final**. Si no coincide, el login no pasa al dashboard. |
| `NEXTAUTH_SECRET` | **Sí** | Aleatorio, 32+ caracteres | Firma de las sesiones. **Uno nuevo por parroquia**, nunca reutilizado. |
| `SEED_SUPERADMIN_EMAIL` | **Sí** (primer deploy) | `admin@sanjose.org` | Primer administrador de la parroquia. Solo se usa si la base no tiene usuarios. |
| `SEED_SUPERADMIN_PASSWORD` | **Sí** (primer deploy) | 10+ caracteres | Contraseña de ese administrador. Cambiarla después desde la app. |
| `ADMIN_GENERAL_PASSWORD` | Recomendada | 10+ caracteres | Crea el admin general de soporte (`admin@christifideles.org`) si no existe. Si ya existe, no lo modifica. |
| `ADMIN_GENERAL_EMAIL` | No | `soporte@cronossoftware.hn` | Cambia el correo del admin general. |
| `PARROQUIA_CODIGO` | **Sí** | `san-jose-obrero` | Identidad de la instancia; debe coincidir con el registro en el hub. |
| `PARROQUIA_NOMBRE` | **Sí** | `San José Obrero` | Nombre de la parroquia. **Sin esta variable el sistema usa los datos de Cristo Resucitado.** |
| `PARROQUIA_UBICACION` | **Sí** | `0801` | Código de municipio de 4 dígitos. |
| `PARROQUIA_DIRECCION` | Recomendada | `Col. Kennedy, Tegucigalpa` | Aparece en las constancias. |
| `PARROQUIA_TELEFONO` | Recomendada | `+504 2222-3333` | Aparece en las constancias. |
| `PARROQUIA_EMAIL` | No | `secretaria@sanjose.org` | Correo de contacto. |
| `INTEROP_HUB_URL` | Para consultas entre parroquias | `https://<hub>` | Dirección del centralizador (§5.2). |
| `INTEROP_SECRET` | Para consultas entre parroquias | Lo imprime el hub | Firma de las consultas. Se muestra **una sola vez** al registrar (§5.2). |

**No definir:** `PORT` y `NODE_ENV` (los pone Railway). Ninguna variable de §8.

### 4.3 Primer despliegue
- [ ] En el log aparecen las migraciones, "✓ Catálogos aplicados", el seed inicial y "Ready".
- [ ] `https://<dominio>/api/health` → `{"status":"ok","database":"ok"}`.
- [ ] `https://<dominio>/api/instancia` → código y nombre correctos.
- [ ] En el log **no** aparece "⚠ NEXTAUTH_SECRET tiene menos de 32 caracteres".

---

## 5. Dominio y centralizador

### 5.1 Dominio
- [ ] Railway → servicio → **Settings → Networking → Custom Domain** y registro **CNAME** en el DNS de la parroquia.
- [ ] Actualizar `NEXTAUTH_URL` con el dominio final (`https://…`) y esperar el redespliegue.
- [ ] Entrar con el admin del seed en una ventana de incógnito.

### 5.2 Registrar la parroquia en el centralizador
En la shell del servicio hub (`railway ssh`):

```bash
cd hub && pnpm instancia registrar san-jose-obrero "San José Obrero" https://christifideles.sanjose.org
```

- [ ] Copiar el `INTEROP_SECRET` impreso (aparece **una sola vez**) a las variables de la parroquia, junto con `INTEROP_HUB_URL`. Guardarlo también en el gestor.
- [ ] El semáforo del panel `/panel` del hub queda en verde.
- [ ] Hacer una consulta de prueba de ida y vuelta con otra parroquia.

---

## 6. Respaldos y monitoreo

Desde diciembre de 2026 las listas viven en **variables de GitHub**: dar de alta una parroquia **no requiere cambiar código**.

### 6.1 Respaldos diarios (02:00 Honduras)
1. Copiar `DATABASE_PUBLIC_URL` del Postgres de la parroquia (Railway → Postgres → Variables). Debe decir `…proxy.rlwy.net:…`, **no** `postgres.railway.internal`.
2. GitHub → Actions → **Secrets** → nuevo secret **`BACKUP_DB_URL_<CODIGO>`** con esa URL. Ejemplo: `BACKUP_DB_URL_SAN_JOSE_OBRERO`.
3. GitHub → Actions → **Variables** → editar **`BACKUP_BASES`** y agregar el código:

   ```json
   ["LOARQUE","CERROGRANDE","HUB","SAN_JOSE_OBRERO"]
   ```

   Si la variable no existe, el workflow respalda solo `LOARQUE`, `CERROGRANDE` y `HUB`.
4. **Actions → Respaldos automáticos PostgreSQL → Run workflow** (rama `master`). La parroquia nueva debe salir en verde y en R2 debe aparecer la carpeta `san-jose-obrero/` con un archivo `.dump.age`.
5. Probar la restauración en una base vacía ([BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md)) y anotarla en su registro.

| Código | Secret | Carpeta en R2 |
|---|---|---|
| `LOARQUE` | `BACKUP_DB_URL_LOARQUE` | `loarque/` |
| `CERROGRANDE` | `BACKUP_DB_URL_CERROGRANDE` | `cerrogrande/` |
| `HUB` | `BACKUP_DB_URL_HUB` | `hub/` |
| *nueva* | `BACKUP_DB_URL_<CODIGO>` | `<codigo-en-minúsculas>/` |

Los códigos de las dos primeras parroquias (`LOARQUE`, `CERROGRANDE`) son anteriores a esta convención y se mantienen para no mover sus respaldos.

### 6.2 Monitoreo cada 15 minutos
GitHub → Actions → **Variables** → **`MONITOREO_SERVICIOS`** (JSON) con todos los servicios, el hub incluido:

```json
[
  {"nombre": "Cristo Resucitado", "url": "https://christifideles.cristoresucitado.org", "tipo": "parroquia"},
  {"nombre": "Salvador del Mundo", "url": "https://christifideles.elsalvadordelmundo.org", "tipo": "parroquia"},
  {"nombre": "San José Obrero", "url": "https://christifideles.sanjose.org", "tipo": "parroquia"},
  {"nombre": "Centralizador", "url": "https://sacramentoschristifideles-production.up.railway.app", "tipo": "hub"}
]
```

- `tipo`: `parroquia` (revisa la app y su base) o `hub`.
- La `url` va sin `/api/health` y sin `/` final.
- Probar con **Actions → Monitoreo de salud → Run workflow**: debe decir "Los N servicios respondieron bien".
- Si `MONITOREO_SERVICIOS` no existe, se usan las variables antiguas `MONITOREO_URL_LOARQUE`, `MONITOREO_URL_CERROGRANDE` y `MONITOREO_URL_HUB`.

---

## 7. Configuración en la app y arranque

Con el párroco, entrando como administrador:

- [ ] **Configuración → Datos de la parroquia:** nombre (que no quede el de otra), **párroco** y **vicario**, logo. Sin párroco no se emiten certificaciones.
- [ ] Sectores y capillas.
- [ ] Sacerdotes y obispos que celebran.
- [ ] **Constancias → Moldes:** molde u hoja membretada por sacramento, si la parroquia los usa.
- [ ] **Constancias → Emitir constancia:** una de prueba por sacramento; imprimir una **sobre el papel sellado de la Curia** (carta, escala 100 %).
- [ ] Usuarios con su rol; cambiar la contraseña del admin del seed.
- [ ] Capacitación con el [manual de usuario](MANUAL_USUARIO.md) y [guion de prueba piloto](GUION_PRUEBA_PILOTO.md) aprobado.
- [ ] Agregar la parroquia a la tabla §2 de [ESTADO_PROYECTO.md](ESTADO_PROYECTO.md) y a la Bitácora.
- [ ] Guardar en el gestor de contraseñas todo lo de la [hoja de registro](#anexo--hoja-de-registro-de-la-parroquia).

---

## 8. Variables que NUNCA van en producción

| Variable | Para qué existe | Dónde se usa |
|---|---|---|
| `ALLOW_DB_RESET` | Habilita el borrado total de la base | Solo desarrollo local |
| `ALLOW_DEMO_SEED`, `DEMO_*_PASSWORD` | Datos de demostración | Solo demo |
| `ALLOW_TESTING_SEED`, `TESTING_PASSWORD` | Datos de prueba en volumen | Solo el servicio de testing, por comando |
| `TEST_DATABASE_URL` | Base para `pnpm test` | Desarrollo y CI |
| `QA_ADMIN_*`, `BASE_URL` | Pruebas de humo | Desarrollo y CI |
| `RESTORE_DATABASE_URL`, `AGE_PRIVATE_KEY` | Restauración de prueba | Solo en la terminal del PO, durante la prueba |

### Servicio de testing (rama `testing`)
Igual que §4.2, con estas diferencias:

- **Su propio Postgres**: nunca la base de una parroquia.
- `NEXTAUTH_URL` con su dirección de Railway, por ejemplo `https://christifideles-demo-production.up.railway.app`.
- `NEXTAUTH_SECRET` distinto al de las parroquias.
- `PARROQUIA_NOMBRE` claramente de prueba, por ejemplo "Parroquia de Pruebas".
- Datos de prueba: `ALLOW_TESTING_SEED=true TESTING_PASSWORD='…' pnpm db:seed:testing` por `railway ssh` ([RAMA_TESTING.md](RAMA_TESTING.md)), **sin dejar esas variables guardadas en Railway**.

---

## 9. Problemas comunes

| Síntoma | Causa | Solución |
|---|---|---|
| El servicio se reinicia en bucle con `Environment variable not found: DIRECT_URL` | Falta `DIRECT_URL` | Agregarla con la misma referencia que `DATABASE_URL` |
| El login acepta la clave pero no pasa al dashboard | `NEXTAUTH_URL` sin `https://` o con otra dirección | Corregirla, esperar el redeploy y entrar en incógnito |
| `JWT_SESSION_ERROR … decryption operation failed` en el log | Cookie de otro entorno o cambió `NEXTAUTH_SECRET` | Borrar cookies o usar incógnito; no es un error del servidor |
| La app muestra el nombre de otra parroquia | Falta `PARROQUIA_NOMBRE` | Definirla; corregir el nombre en Datos de la parroquia |
| `ADMIN_GENERAL_PASSWORD es obligatoria…` en el log | Falta o tiene menos de 10 caracteres | Definirla (la app arranca igual) |
| No se emiten certificaciones (botón desactivado) | No hay párroco configurado | Configuración → Datos de la parroquia |
| El respaldo falla con `Faltan secrets: BACKUP_DB_URL_<CODIGO>` | Secret con otro nombre o vacío | Revisar que coincida exactamente con el código de `BACKUP_BASES` |
| El respaldo no conecta a la base | Se usó la URL interna | Usar `DATABASE_PUBLIC_URL` (`proxy.rlwy.net`) y activar TCP Proxy |
| Las consultas entre parroquias responden 401 | `INTEROP_SECRET` desactualizado | `pnpm instancia rotar <codigo>` en el hub y actualizar la variable |
| Contraseña de admin olvidada | — | `railway ssh` → `ADMIN_EMAIL='…' ADMIN_PASSWORD='…' pnpm admin:crear` |

---

## Anexo · Hoja de registro de la parroquia

Copiar en el gestor de contraseñas, una entrada por parroquia. **No** guardar esta hoja llena en el repositorio.

```
Parroquia:                    ____________________________
Código (PARROQUIA_CODIGO):    ____________________________
Código de respaldo:           ____________________________   (MAYÚSCULAS_CON_GUION_BAJO)
Dominio (NEXTAUTH_URL):       https://____________________
Proyecto Railway:             ____________________________
Fecha de instalación:         ____ / ____ / ________

[Gestor] NEXTAUTH_SECRET
[Gestor] SEED_SUPERADMIN_EMAIL / SEED_SUPERADMIN_PASSWORD
[Gestor] ADMIN_GENERAL_PASSWORD
[Gestor] INTEROP_SECRET

[ ] Variables de Railway completas (§4.2)
[ ] Dominio y NEXTAUTH_URL definitivos (§5.1)
[ ] Registrada en el hub; semáforo verde (§5.2)
[ ] Secret BACKUP_DB_URL_<CODIGO> y BACKUP_BASES actualizados; respaldo en verde (§6.1)
[ ] Restauración de prueba anotada en el runbook (§6.1)
[ ] Agregada a MONITOREO_SERVICIOS; monitoreo en verde (§6.2)
[ ] Párroco, vicario, logo y moldes configurados (§7)
[ ] Certificación impresa en papel de la Curia y revisada (§7)
[ ] Capacitación hecha; guion piloto aprobado (§7)
```
