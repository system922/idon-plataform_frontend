# ES-04 — Revocación y refresh de contexto

## Alcance y decisión

Se corrigió la conservación de sucursal/punto de emisión en refresh y se
revalidó el contexto de sucursal en requests autenticados. Las revocaciones se
aplican consultando el estado vigente por request, sin caché entre requests.
No se ejecutó SQL ni se accedió a la base de datos.

## Tarea 1 — Inspección previa y evidencia

### Refresh, selección y JWT

- `src/services/authService.js:1481-1510` genera el refresh token con
  `userId`, `userSource`, `schemaName`, `branchId`, `emissionPointId`,
  `businessId` y `type`. Antes de ES-04 no llevaba `businessId`.
- `src/services/authService.js:1580-1654` verifica el refresh token y reconsulta
  usuarios/membresías activas; las ramas y puntos del payload se copiaban al
  nuevo access token en `:1690-1710` y `:1766-1779` sin revalidarlos.
- `src/services/authService.js:1222-1338` permite seleccionar negocio y crea
  sus tokens. `src/routes/auth.js:179-249` monta `POST /select-business`.
- `src/routes/auth.js:252-399` implementa `POST /select-branch`: antes del
  cambio comprobaba `branches.active` y asignación u owner al seleccionar. No
  comprobaba la membresía activa del usuario en el caso de la asignación.
- `src/routes/auth.js:401-499` implementa
  `POST /select-emission-point`: comprobaba punto y sucursal activos, la
  pertenencia del punto a la sucursal, y rechazaba un punto ocupado por una
  sesión abierta de otro usuario.
- `src/routes/auth.js:46-80` expone refresh. Un refresh inválido termina en
  HTTP 401 y limpia la cookie.

### Validación en requests

- `src/middleware/auth.js:9-36` verifica el JWT y copia `branchId` y
  `emissionPointId` a `req.user`; no obtiene esos valores de headers del
  cliente.
- Antes de ES-04, `branchContextMiddleware` solo requería un `branchId`
  positivo. `src/app.js:163-166` arma `authBusiness` y
  `authBusinessBranch`; las rutas branch-scoped usan la segunda pila en
  `src/app.js:203-249`. `src/routes/waterDistribution.js:32-54` también usa el
  middleware directamente.
- `src/utils/tenantHelper.js:12-76` valida negocio activo y membresía
  `business_users.is_active`; para `schema_employee` admite el fallback a
  usuario tenant activo.
- `src/routes/cashRegister.js:194-209,1391-1408` vuelve a comprobar una
  sucursal activa en algunas operaciones. `src/services/einvoicingService.js:47-76`
  también valida sucursal y punto activos. Esas validaciones específicas no
  cubrían uniformemente los demás requests.

### Modelo de sucursales, asignaciones y caja

- `src/db/functions/provision_business_tenant.sql:430-438` define
  `branches.active`; `:596-608` define `emission_points.branch_id` y
  `emission_points.active`.
- `src/db/functions/provision_business_tenant.sql:623-627` y
  `src/db/migrations/control-plane/00029-user-branch-assignments.sql:14-18`
  definen `user_branch_assignments` con `user_id`, `branch_id`, `created_at` y
  clave primaria compuesta; **no** tiene `active`/`is_active`. La asignación
  existe mientras exista su fila.
- `src/controllers/businessUsersController.js:192-199,335-342` crea
  asignaciones y las revoca/reemplaza borrando las filas y reinsertando las
  seleccionadas.
- `src/controllers/branchesController.js:208-252` desactiva sucursales con
  `active = FALSE`; `:528-542` desactiva puntos con `active = FALSE`.
- `src/db/migrations/tenant/core/00010-cash-register-sessions.sql:1-18`
  modela sesiones con `status` `open`/`closed`. La selección actual considera
  disponible un punto si no existe una sesión abierta de otro usuario; no
  exige que haya una sesión abierta para seleccionar el punto.

### Uso en requests y cliente

- El cliente selecciona sucursal y punto mediante body JSON en
  `src/context/SessionContext.js:508-524,557-575`; el servidor incorpora esos
  valores al JWT en `src/routes/auth.js:359-365,471-479`.
- `branchId` se consume, entre otros, en `src/routes/salesRouter.js:8-38` y
  `src/routes/cashRegister.js:194-204`; `emissionPointId` se usa en
  `src/routes/cashRegister.js:390-404` y
  `src/services/einvoicingService.js:47-62`.
- Aunque `src/app.js` permite los headers `x-branch-id` y
  `x-emission-point-id` en CORS, la autorización toma el contexto firmado del
  JWT, no dichos headers.

## Tarea 2 — Cambios aplicados

### `src/services/authService.js`

**Antes:** `generateRefreshToken` firmaba branch y emission point, pero no
business; `refreshAccessToken` validaba usuario/membresía y copiaba esos IDs al
access token sin comprobar sucursal, asignación o punto.

**Después:**

- `generateRefreshToken` incluye también `businessId` en el JWT firmado. No se
  agregó columna ni se modificó el esquema de persistencia del refresh token.
- Los refresh tokens con negocio seleccionado exigen que el usuario siga
  activo y que la membresía y el negocio sigan activos. Los usuarios de esquema
  requieren usuario tenant y negocio activos.
- Antes de firmar un nuevo access/refresh token, un `branchId` debe resolver a
  sucursal activa, asignación vigente (fila existente) o excepción owner
  vigente, dentro del negocio correcto.
- Si viene `emissionPointId`, debe estar activo y pertenecer a la sucursal.
  Durante refresh también se conserva la regla existente de disponibilidad:
  no se reemite si otro usuario tiene abierta una sesión en ese punto. No se
  exige una sesión abierta del propio usuario.
- Un contexto inválido rechaza refresh con 401 y pasa por la invalidación del
  refresh token existente en modo estricto; si la escritura de revocación
  falla, el error no se silencia y no se firma token nuevo.
- Las selecciones de negocio y el inicio de sesión con un negocio único
  registran su `businessId` en el refresh token para resolver correctamente el
  tenant cuando un usuario pertenece a varios negocios.

### `src/utils/branchContext.js` y `src/middleware/branchContext.js`

- Se añadieron `validateBranchContext`, `revalidateBranchContext` y
  `ensureRefreshBranchContext`.
- La consulta verifica negocio activo, membresía activa (o fallback de
  `schema_employee` activo), sucursal activa y asignación vigente; admite la
  excepción de owner activo. Si hay punto en el access token, verifica que esté
  activo y pertenezca a esa sucursal.
- `businessContextMiddleware` de `src/middleware/auth.js:98-138` revalida el
  branch claim en requests autenticados con contexto de negocio, no solo en
  routers branch-scoped. `branchContextMiddleware` exige además que exista
  sucursal y devuelve 403 cuando la validación falla; limpia el contexto local
  de la request.
- El resultado se memoiza únicamente durante la request para evitar consultas
  duplicadas entre middlewares. No hay caché de estado entre requests; una
  revocación se observa en la siguiente llamada.
- Si un owner cambia a otro negocio mediante contexto de owner, se elimina el
  branch claim local heredado del negocio del JWT. Las rutas que requieren
  sucursal deben seleccionar un contexto válido para ese negocio.

### `src/routes/auth.js`

- `select-branch` también exige membresía activa (o usuario tenant activo en
  el fallback `schema_employee`).
- Al cambiar de sucursal, el access token nuevo elimina el `emissionPointId`
  anterior; el refresh token nuevo contiene el branch y negocio elegidos.
- `select-emission-point` vuelve a validar el acceso vigente a la sucursal
  antes de seleccionar el punto y guarda el negocio en el refresh token.

### Tests nuevos

- `test/auth-refresh-context.test.js` usa consultas simuladas y verifica que
  refresh rechaza una asignación revocada o un punto inactivo/no disponible,
  revoca el refresh anterior y no firma tokens nuevos; también verifica que el
  middleware global rechaza una sucursal revocada en el siguiente request.
- `test/branch-context.test.js` verifica asignación revocada, punto no válido y
  respuesta 403 con limpieza del contexto.

## Decisión de revalidación y límites

Se eligió revalidación por request en lugar de caché invalidable. La consulta
de rama y asignación se ejecuta una vez por request con `branchId`, junto a la
validación tenant existente; el resultado solo se memoiza dentro de esa misma
request. Esto hace que borrar una asignación o marcar una sucursal/punto
inactivo tenga efecto en el siguiente request.

Un access token firmado no queda globalmente revocado por ES-04: si la
asignación sigue vigente, el token antiguo puede seguir siendo válido para esa
sucursal. No se encontró una versión de contexto compartida existente para
invalidar tokens o desconectar sockets. La validación común en
`src/utils/branchContext.js` es el punto para integrar en ES-03 la publicación
de revocación/desconexión. Cambiar de sucursal emite nuevos tokens y elimina el
punto anterior, pero no invalida otros access tokens que aún correspondan a
asignaciones activas.

Para refresh tokens legacy sin `businessId`, si hay una única membresía activa
se puede resolver el negocio. Si el token trae sucursal pero el usuario tiene
varios negocios y no hay forma inequívoca de resolverlo, se rechaza; deberá
seleccionar negocio y sucursal de nuevo.

### Decisiones por confirmar

- La selección actual permite un punto sin sesión de caja propia abierta y
  rechaza uno ocupado por una sesión abierta de otro usuario
  (`src/routes/auth.js:432-455`). Refresh conserva esa semántica. Confirmar si
  el producto requiere una sesión abierta del usuario para renovar el contexto
  de emisión.
- Los refresh tokens legacy con `branchId` pero sin `businessId`, cuando el
  usuario tiene varias membresías activas, se rechazan con 401 para evitar
  asociar la sucursal a un negocio ambiguo. Confirmar que el cliente puede
  volver a seleccionar negocio/sucursal en este caso.
- En contexto de owner hacia un negocio diferente, el branch heredado se
  limpia y las rutas que exigen sucursal requieren selección válida para el
  negocio destino. Confirmar que este es el flujo esperado para el portafolio
  de negocios.

## Validación realizada

- `node --check` pasó para los archivos JavaScript backend modificados y los
  dos tests nuevos.
- `node --test test/auth-refresh-context.test.js test/branch-context.test.js test/tenant-context.test.js`:
  **14/14 pruebas pasaron**. Las pruebas usan dobles/mocks; no requieren una BD
  real.
- `git diff --check` no detectó errores de whitespace; Git mostró advertencias
  LF/CRLF en archivos preexistentes del worktree.
- No se ejecutó build, SQL, migración ni conexión a la BD.

## Checklist runtime para la fase final

- [ ] Revocar una asignación con access token vigente: el siguiente request
      autenticado que lleve ese contexto devuelve 403.
- [ ] Desactivar una sucursal con access token vigente: el siguiente request
      con ese branch devuelve 403.
- [ ] Revocar branch y luego hacer refresh: no se conserva `branchId` y no se
      emite access token.
- [ ] Desactivar un punto de emisión con refresh token vigente: refresh no
      conserva `emissionPointId`.
- [ ] Abrir la caja desde otro usuario y refrescar el contexto del punto: se
      rechaza por la misma regla de disponibilidad que la selección actual.
- [ ] Cambiar de sucursal: el nuevo access/refresh token usa la sucursal
      elegida y no conserva el punto de la sucursal anterior.
- [ ] Probar owner en su negocio y en contexto de otro negocio; confirmar que
      el branch heredado no autoriza rutas branch-scoped del negocio destino.
