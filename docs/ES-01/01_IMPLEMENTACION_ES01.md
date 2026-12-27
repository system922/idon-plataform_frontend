# ES-01 — Implementación de seguridad y aislamiento multinegocio

## Alcance

Se implementaron la validación de membresía en el handshake Socket.IO, la autorización exclusiva para admin de plataforma en el `PUT /api/fiscal/config`, y la minimización de `/api/business-owners/find` manteniéndolo público con rate limit. Los formularios de registro ahora requieren datos de contacto ingresados por el usuario. No se ejecutó SQL ni se accedió a la base de datos.

El árbol de trabajo ya contenía cambios ajenos a esta tarea en varios archivos. Se conservaron; en particular, se mantuvieron las modificaciones preexistentes de caché en `fiscalRoutes.js` y no se editó `app.js`.

## 1. Inspección y evidencia

| Archivo | Evidencia y hallazgo |
|---|---|
| Backend [`socket.js`](../../idon-plataform_backend/src/socket.js#L45) | El middleware Socket.IO valida el JWT y ahora obtiene `userId` y `businessId` exclusivamente de sus claims; no lee el `businessId` del handshake. La room se une en `connection`, después de completar los middlewares (líneas 45–101). |
| Backend [`tenantHelper.js`](../../idon-plataform_backend/src/utils/tenantHelper.js#L12) | `resolveTenantContext` exige usuario y negocio, valida `businesses.is_active` y `business_users.is_active`; para contexto owner exige además `business_users.is_owner = TRUE` (líneas 12–40). El caso legacy `schema_employee` comprueba el usuario activo del schema tenant (45–69). |
| Backend [`auth.js`](../../idon-plataform_backend/src/middleware/auth.js#L10) | `authMiddleware` verifica el JWT y expone en `req.user` `userId`, `businessId`, `roleCode`, `role`, `userType` e `isOwner` (líneas 10–35). |
| Backend [`auth.js`](../../idon-plataform_backend/src/middleware/auth.js#L73) | `adminMiddleware` acepta `roleCode === 'admin'`, `role === 'super_admin'` o `userType === 'admin_idon'` (líneas 73–87). El PUT fiscal usa una comprobación más específica para no autorizar a un empleado tenant solo por tener `roleCode === 'admin'`. |
| Backend [`authService.js`](../../idon-plataform_backend/src/services/authService.js#L618) | El JWT de administrador de plataforma contiene `userType: 'admin_idon'` y `roleCode: 'admin'` (líneas 618–626). Los JWT de negocio distinguen `owner`/`employee` e incluyen `businessId` en el login de negocio (748–761); `selectBusiness` emite un token con `businessId` y `isOwner` (1222–1286). |
| Backend [`fiscalRoutes.js`](../../idon-plataform_backend/src/routes/fiscalRoutes.js#L26) | GET `/config` ya requería autenticación. PUT `/config` ahora exige `userType === 'admin_idon'` y `roleCode === 'admin'` o `role === 'super_admin'`. No existe una ruta POST `/config` en este router. |
| Backend [`app.js`](../../idon-plataform_backend/src/app.js#L179) | `/api/business-owners` se monta sin middleware global. `/api/fiscal` se monta en la línea 189; la autenticación y autorización se aplican dentro de `fiscalRoutes.js`. |
| Backend [`businessOwners.js`](../../idon-plataform_backend/src/routes/businessOwners.js#L15) | `/find` es público, limitado a 10 consultas por IP cada 15 minutos, y devuelve solo `exists` más nombre y apellido cuando hay coincidencia (líneas 15–45). |
| Frontend [`api.js`](../../src/config/api.js#L14) | `/business-owners/find` está declarado como ruta pública (líneas 14–26). |
| Frontend [`RegisterPage.jsx`](../../src/pages/RegisterPage.jsx#L47) | El formulario precarga solo nombre y apellido; email y teléfono se limpian y se ingresan manualmente. El email se valida incluso cuando el propietario ya existe (líneas 47–56, 138–147). |
| Frontend [`LoginPage.jsx`](../../src/pages/LoginPage.jsx#L275) | Los flujos de cédula y RUC precargan solo nombre y apellido; email/teléfono quedan vacíos y editables. Email es obligatorio para continuar (líneas 275–288, 329–342 y 380–384). |
| Frontend [`SessionContext.js`](../../src/context/SessionContext.js#L640) | La selección de negocio llama `/auth/select-business` y guarda el nuevo token para la sesión (líneas 640–646 y 702–703). |
| Frontend Socket.IO | Los clientes mantienen `auth: { token, businessId }` y `transports: ['websocket', 'polling']`: [`BusinessLayout.jsx`](../../src/admin/layout/BusinessLayout.jsx#L607), [`OrdersKitchenScreenPage.jsx`](../../src/pages/business/OrdersKitchenScreenPage.jsx#L172), [`useRealtimeSync.js`](../../src/hooks/useRealtimeSync.js#L28) y [`useAutoPrint.js`](../../src/hooks/useAutoPrint.js#L112). |
| Backend rate limiting [`rateLimit.js`](../../idon-plataform_backend/src/utils/rateLimit.js#L61) | Existen `getRequestIp` y `consumeToken` (líneas 61–101). Si Redis falla, `consumeToken` registra el error y permite la solicitud (`allowed: true`); no es un control fail-closed. |

## 2. Cambios aplicados

### A. `src/socket.js`

**Antes:**

```js
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    const businessId = socket.handshake.auth?.businessId || socket.handshake.query?.businessId;

    if (!token) return next(new Error('Token requerido'));

    const decoded = verifyToken(token);
    socket.user = decoded;
    socket.businessId = businessId || decoded.businessId;

    if (!socket.businessId) return next(new Error('businessId requerido'));

    next();
  } catch {
    next(new Error('Token inválido'));
  }
});
```

El middleware anterior confiaba primero en el `businessId` enviado por el cliente y no validaba membresía.

**Después:** se agregó `import { resolveTenantContext } from './utils/tenantHelper.js';` y se reemplazó el middleware por:

```js
io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (!token) return next(new Error('Token requerido'));

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    return next(new Error('Token inválido'));
  }

  const userId = decoded.userId || decoded.id;
  const businessId = decoded.businessId || decoded.business_id;
  if (!userId || !businessId) {
    return next(new Error('Contexto de negocio requerido'));
  }

  const headers = {};
  if (decoded.userType === 'owner') {
    headers['x-business-id'] = businessId;
    headers['x-owner-context'] = 'true';
  }

  try {
    const tenantContext = await resolveTenantContext({
      user: {
        userId,
        businessId,
        userType: decoded.userType,
        isOwner: decoded.isOwner === true,
        schemaName: decoded.schemaName || null,
      },
      headers,
    });

    socket.user = decoded;
    socket.businessId = tenantContext.businessId;
    next();
  } catch (error) {
    if (error.status === 403) {
      return next(new Error('Acceso al negocio denegado'));
    }

    logger.error(
      { userId, businessId, err: error },
      '[SOCKET] No se pudo validar la membresía del negocio'
    );
    next(new Error('No se pudo validar el acceso al negocio'));
  }
});
```

Los cambios complementarios actualizan el comentario del flujo de handshake: ahora documenta token en `auth` o `query`, validación de membresía y room validada. La entrada a `business:<businessId>` sigue ocurriendo solo en el callback `connection`.

Se conserva el nombre de room, los transportes y los eventos. El campo `businessId` enviado por los clientes sigue siendo compatible con el formato del handshake, pero ya no determina el tenant. Los JWT de portafolio sin negocio seleccionado no pueden abrir un socket; la selección de negocio debe producir primero el JWT operativo.

### B. `src/routes/fiscalRoutes.js`

**Antes:**

```js
router.put('/config', authMiddleware, async (req, res) => {
```

**Después:** se añadió este middleware y se aplica antes del handler:

```js
import { errorResponse } from '../utils/response.js';

const requireFiscalConfigRole = (req, res, next) => {
  const user = req.user;
  const isPlatformAdmin = user?.userType === 'admin_idon' && (
    user?.roleCode === 'admin' ||
    user?.roleCode === 'super_admin' ||
    user?.role === 'super_admin'
  );

  if (!isPlatformAdmin) {
    return res.status(403).json(errorResponse('Platform admin access required', 403));
  }

  next();
};

router.put('/config', authMiddleware, requireFiscalConfigRole, async (req, res) => {
```

Solo el admin de plataforma pasa la condición; owners y usuarios normales reciben 403. Sin token, `authMiddleware` sigue respondiendo 401. GET `/config` permanece accesible a cualquier usuario autenticado.

### C. `src/routes/businessOwners.js`

Se añadieron estas importaciones y constantes:

```js
import { consumeToken, getRequestIp } from '../utils/rateLimit.js';

const FIND_LIMIT = 10;
const FIND_WINDOW_SECONDS = 15 * 60;
```

Al inicio del handler de `/find` se agregó:

```js
const rateLimit = await consumeToken(
  `ratelimit:business-owner-find:${getRequestIp(req)}`,
  FIND_LIMIT,
  FIND_WINDOW_SECONDS
);
if (!rateLimit.allowed) {
  res.set('Retry-After', String(rateLimit.retryAfterSeconds));
  return res.status(429).json(errorResponse('Demasiadas consultas. Intenta nuevamente más tarde.', 429));
}
```

Esto mantiene el límite de **10 consultas por IP cada 15 minutos**. El SELECT se redujo de `first_name, last_name, email, phone` a `first_name, last_name`; la respuesta conserva `{ exists: false }` cuando no encuentra propietario y `{ exists: true, owner: { first_name, last_name } }` cuando sí encuentra. La ruta sigue pública según la decisión aprobada.

### D. Frontend: `RegisterPage.jsx` y `LoginPage.jsx`

En ambos formularios, al encontrar un propietario se precargan únicamente `first_name` y `last_name`; `email` y `phone` se asignan explícitamente a `''`. Se quitaron `disabled`/`readOnly` de los campos de email y teléfono cuando `ownerExists` es verdadero. El email sigue siendo obligatorio y se valida para poder continuar; RegisterPage conserva la validación obligatoria del teléfono que ya tenía, mientras LoginPage conserva su teléfono opcional. Los nombres encontrados siguen bloqueados para evitar reemplazar datos fuente.

En LoginPage, el aviso ya no dice que email/teléfono se cargarán automáticamente; indica que el usuario debe ingresar email y completar el teléfono si corresponde.

**Diff funcional resumido:**

```diff
- SELECT first_name, last_name, email, phone
+ SELECT first_name, last_name

- email: data.owner.email || '',
- phone: data.owner.phone || ''
+ email: '',
+ phone: ''

- disabled={ownerExists || loading}
- readOnly={ownerExists}
+ disabled={loading}
```

## 3. Contrato Socket.IO y ciclo de revocación

La inspección estática confirma que no se cambiaron `auth.token`, los transportes `websocket`/`polling`, el nombre de room ni los eventos que escucha el frontend (`new_order`, `order_ready`, `data_changed`). El `businessId` del cliente se ignora para autorizar y enrutar; el JWT operativo determina el negocio.

No se encontró lógica existente que desconecte sockets por revocación posterior de membresía. Cada conexión nueva valida la membresía, pero una conexión ya establecida no se desconecta automáticamente si la membresía cambia; queda pendiente para ES-03. La compatibilidad real debe confirmarse en staging.

## 4. Validación ejecutada

- `node --check src/socket.js`: correcto.
- `node --check src/routes/fiscalRoutes.js`: correcto.
- `node --check src/routes/businessOwners.js`: correcto.
- `node --test test/tenant-context.test.js`: **7/7 pruebas aprobadas**, incluyendo membresía activa/inactiva, tenant legacy y contexto owner.
- El build de frontend no se completó tras la indicación de no ejecutar builds; no se volvió a ejecutar.
- La validación JSX aislada no se pudo ejecutar: `@babel/parser` no está instalado en el frontend; no se agregaron dependencias.
- `git diff --check` en los archivos modificados: correcto; solo se reportaron avisos de conversión de LF/CRLF de Windows.
- No se ejecutó SQL ni se tocó la base de datos.

## 5. Checklist de staging pendiente

- [ ] Socket: usuario activo de negocio A conecta y entra únicamente a `business:A`.
- [ ] Socket: enviar `businessId=B` en `auth` o `query` con JWT de A no cambia el negocio validado ni permite entrar a `business:B`.
- [ ] Socket: usuario sin membresía activa, negocio inactivo o token sin negocio seleccionado recibe rechazo del handshake.
- [ ] Socket: verificar que el flujo de portafolio llame a `select-business` antes de abrir sockets.
- [ ] Fiscal: usuario normal y owner reciben 403 en PUT; admin de plataforma recibe respuesta permitida; usuario sin token recibe 401.
- [ ] Fiscal: GET sigue disponible para usuarios autenticados.
- [ ] `businessOwners/find`: sin autenticación sigue devolviendo nombres solamente; confirmar ausencia de email/teléfono y 429 al superar el límite.
- [ ] Registro/Login: con propietario encontrado, nombres se precargan; email y teléfono no se precargan; email se puede ingresar y es requerido; teléfono se puede ingresar según el flujo.
- [ ] ES-03: revocar una membresía con socket conectado y confirmar la futura política de desconexión.

## 6. Cierre de ES-01

ES-01 queda cerrado en código y documentación según las decisiones aprobadas: sockets validan membresía activa antes de unirse a la room, la configuración fiscal global queda reservada al admin de plataforma, y `/business-owners/find` mantiene acceso público minimizado y limitado. No quedan decisiones de producto abiertas en esta etapa. Las verificaciones de staging listadas arriba siguen siendo la validación operativa posterior; no se ejecutaron en esta tarea.
