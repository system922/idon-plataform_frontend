# ES-03 — Socket.IO autorizado

## Alcance

Se añadieron rooms derivadas de contexto autorizado, reconexión del cliente al
cambiar de contexto, desconexión de sockets en los puntos de revocación
disponibles y eventos con payloads mínimos e identificadores de deduplicación.
No se ejecutó SQL, no se accedió a la BD y no se ejecutó build.

## Inspección y evidencia

### Backend: handshake y contexto

- Antes del cambio, `src/socket.js` verificaba el JWT y la membresía con
  `resolveTenantContext`, ignorando el `businessId` del cliente para un usuario
  normal, y unía únicamente `business:<businessId>`. No validaba el `branchId`
  ni `emissionPointId` del JWT.
- `src/utils/tenantHelper.js:12-76` resuelve el negocio del JWT y confirma que
  el negocio y la membresía estén activos. Para `schema_employee` valida el
  usuario tenant activo.
- `src/utils/branchContext.js:6-119` valida negocio, membresía, sucursal
  activa, asignación u owner activo y punto de emisión activo/relacionado.
- `src/middleware/auth.js:24-40` copia `branchId` y `emissionPointId` del JWT a
  `req.user`; no existe un claim de `warehouseId`.
- Las sucursales y puntos tienen IDs locales al tenant
  (`src/db/functions/provision_business_tenant.sql:430-438,596-608`). Por eso
  las rooms nuevas usan `branch:<businessId>:<branchId>` y
  `cash:<businessId>:<emissionPointId>`: una room `branch:<id>` sin negocio
  podría colisionar entre tenants.
- `src/index.js:24-31` inicializa Socket.IO en el proceso. `src/socket.js`
  configura el `Server` sin adapter compartido; la desconexión y los broadcasts
  son locales a esa instancia.

### Backend: emisiones y revocación

- Las emisiones activas se encontraban en controladores/rutas de gastos,
  productos, clientes, categorías, descuentos, inventario, órdenes, POS,
  compras y retail. Los eventos observados son `data_changed`,
  `new_order`, `order_updated`, `order_ready` y `discount_created`,
  `discount_updated`, `discount_deleted`; ver, por ejemplo,
  `src/controllers/expenseController.js:112-163`,
  `src/controllers/productosController.js:69-116`,
  `src/routes/customers.js:389-509`,
  `src/routes/categoriesRoutes.js:88-170`,
  `src/routes/descuentosRoutes.js:194-342`,
  `src/routes/inventoryRoutes.js:291-1115`,
  `src/routes/ordenes.js:175-860`,
  `src/routes/posGeneral.js:314` y
  `src/routes/purchaseReceipts.js:1322`.
- `src/db/functions/provision_business_tenant.sql:1100-1120` define
  `pos_orders.branch_id` y `emission_point_id`; la migración existente
  `src/db/migrations/control-plane/00028-pos-orders-multibranch.sql:13-15`
  agrega ambas columnas a tenants existentes.
- Inventario físico guarda `warehouse_id`
  (`src/db/functions/provision_business_tenant.sql:1530-1549`); la migración
  `src/db/migrations/tenant/core/00004-create-warehouses.sql:217-228` agrega
  esa relación. `src/routes/inventoryRoutes.js:16-33` resuelve la sucursal de
  la bodega para dirigir el evento; bodegas centrales publican al negocio. Si
  falta la bodega, no existe o carece de sucursal cuando no es central, se
  reporta el error en vez de ampliar silenciosamente el evento a todo el negocio.
- La asignación de sucursales se reemplaza en
  `src/controllers/businessUsersController.js:232-363`. La desactivación de
  sucursal y punto está en
  `src/controllers/branchesController.js:212-276,533-555`.
  La desactivación global del usuario está en
  `src/routes/admin/users.js:77-100`.
- No se encontró una ruta activa que desactive una membresía
  `business_users`; el endpoint de usuarios de negocio encontrado actualiza
  asignaciones de sucursal (`src/routes/businessUsers.js:15`).

### Frontend: conexiones y cambios de contexto

- Los consumidores activos inspeccionados son
  `src/hooks/useRealtimeSync.js:12-61`,
  `src/hooks/useAutoPrint.js:11-157`,
  `src/admin/layout/BusinessLayout.jsx:600-637` y
  `src/pages/business/OrdersKitchenScreenPage.jsx:165-206`.
- `src/context/SessionContext.js:508-542,557-623` actualiza token, sucursal
  activa y punto de emisión al seleccionar contexto. El contexto expuesto por
  `useSession` contiene esos valores en `:813-823`.
- Cocina y sincronización vuelven a consultar datos por HTTP al recibir eventos.
  La impresión ya tenía deduplicación por ID de orden en
  `src/hooks/useAutoPrint.js:18-21,31-58`.

## Cambios aplicados

### Autorización y rooms (`src/socket.js`)

- El handshake ahora valida el token, usuario activo, membresía/negocio activo
  y, cuando el token incluye contexto, la sucursal y el punto antes de asignar
  propiedades al socket. Para `schema_employee`, `resolveTenantContext` conserva
  la validación del usuario tenant.
- El `businessId` enviado por un usuario normal se ignora. Para owner que pide
  otro negocio, se solicita ese contexto a `resolveTenantContext`; la membresía
  owner se verifica antes de asignar rooms. Sucursal/punto solicitados para ese
  contexto también se verifican con `validateBranchContext`.
- El servidor deriva y une las rooms `user:<userId>`,
  `business-user:<businessId>:<userId>` y `business:<businessId>`. Solo añade
  rooms de sucursal/caja con IDs validados. No hay evento de cliente para unirse
  a rooms arbitrarias.
- Se añadieron `emitToBranch` y `emitToEmissionPoint`. Los eventos existentes
  reciben `eventId`; para emisiones relacionadas con una misma operación de
  orden se reutiliza el mismo ID.

### Alcance de eventos y payloads

| Ámbito | Eventos |
|---|---|
| Negocio | Datos tenant-wide de gastos, productos, clientes, categorías, descuentos, compras, retail y órdenes heredadas sin sucursal |
| Sucursal | Órdenes con `branch_id`; inventario físico y movimientos cuando la bodega tiene `branch_id` |
| Punto de emisión | `order_ready` cuando la orden tiene `emission_point_id` |

- `POST /ordenes` ahora guarda los claims de sucursal y punto en las columnas
  existentes; crea `new_order` con `{ id, eventId }` y `data_changed` en la room
  de esa sucursal. Las modificaciones y eliminaciones usan el contexto
  persistido de la orden. `order_ready` se dirige al punto cuando está
  registrado; de lo contrario, a sucursal o negocio.
- `pos-general` ya guardaba `branch_id`; ahora guarda también
  `emission_point_id` y emite `data_changed` a la room de sucursal.
- Las emisiones de inventario se dirigen a la sucursal obtenida de la bodega;
  para bodega central se conserva la room de negocio.
- Se redujeron payloads: `new_order` ya no envía la orden completa ni el schema;
  `order_updated` envía solo ID/estado; `order_ready` solo ID de orden.
  `discount_*` envía solo ID, y la notificación de compra ya no transporta
  conteos. Los consumidores actuales vuelven a consultar el endpoint
  autorizado.
- IDs de órdenes emitidos se almacenan/recuperan desde el backend antes de
  imprimir (`src/hooks/useAutoPrint.js:129-141`). Cocina y
  `useRealtimeSync` vuelven a cargar por HTTP; el payload no se usa como fuente
  de datos de negocio.

### Cambio de contexto y deduplicación

- Los sockets de sincronización, impresión, layout y cocina usan el token
  vigente y dependen de negocio/sucursal/punto del `SessionContext`. Al cambiar
  token o contexto, el cleanup desconecta el socket anterior y se crea una
  conexión nueva; el handshake revalida antes de aceptarla. No se añadió un
  evento `context:update`.
- `useRealtimeSync`, cocina y el aviso `order_ready` mantienen una ventana de
  hasta 256 `eventId` vistos. La impresión sigue evitando procesar dos veces el
  mismo ID de orden.

### Revocación y desconexión

- Cambio de asignaciones: desconecta los sockets del usuario en ese negocio.
- Desactivación de sucursal: desconecta sockets en su room de sucursal.
- Desactivación de punto: desconecta sockets en su room de caja.
- Desactivación global de usuario: desconecta todas sus conexiones y el
  handshake posterior rechaza el usuario inactivo.
- Membresía: el handshake rechaza una membresía inactiva; no hay una ruta
  localizada para enlazar una desconexión inmediata al cambio de
  `business_users`.
- El adapter de Socket.IO es local. Con varias instancias, un cambio solo
  desconecta sockets conectados a la instancia que ejecuta el controlador; un
  adapter/pub-sub compartido queda pendiente antes de escalar horizontalmente.

## Archivos modificados

Backend:

- `src/socket.js`
- `src/controllers/businessUsersController.js`
- `src/controllers/branchesController.js`
- `src/routes/admin/users.js`
- `src/routes/ordenes.js`
- `src/routes/posGeneral.js`
- `src/routes/inventoryRoutes.js`
- `src/routes/descuentosRoutes.js`
- `src/routes/purchaseReceipts.js`
- `test/socket-auth.test.js`

Frontend:

- `src/hooks/useRealtimeSync.js`
- `src/hooks/useAutoPrint.js`
- `src/admin/layout/BusinessLayout.jsx`
- `src/pages/business/OrdersKitchenScreenPage.jsx`

## Límites y decisiones por confirmar

1. **Membresía desactivada:** no se halló un endpoint de baja de membresía
   `business_users`. El handshake sí valida membresía, pero para sockets ya
   conectados hace falta enlazar el futuro endpoint con
   `disconnectUserSockets(userId, businessId)`.
2. **Varias instancias:** confirmar si el despliegue actual puede tener más de
   un proceso Socket.IO. Si es así, debe añadirse un adapter compartido antes
   de depender de desconexión inmediata entre instancias.
3. **Rooms de bodega:** no existe claim/contexto `warehouseId` en la
   autenticación actual; el alcance disponible es sucursal y punto de emisión.
   Confirmar si el dominio necesita selección explícita de bodega para habilitar
   `warehouse:<businessId>:<warehouseId>`.

Los eventos de retail/órdenes sin `branch_id` y entidades tenant-wide siguen en
la room de negocio por compatibilidad y por no tener un vínculo de sucursal
confirmado. Las copias con sufijo `copy` no se incluyeron en el runtime
inspeccionado.

## Validación

- `node --check` pasó para los archivos JavaScript backend modificados y
  `src/hooks/useRealtimeSync.js`.
- `node --test test/socket-auth.test.js test/auth-refresh-context.test.js test/branch-context.test.js test/tenant-context.test.js`:
  **18/18 pruebas pasaron**, sin BD real.
- `git diff --check` pasó; Git solo mostró avisos preexistentes LF/CRLF.
- El ESLint frontend no pudo ejecutarse: el ESLint instalado es v10 y el
  frontend solo configura `eslintConfig` legacy; tampoco está disponible
  `@babel/parser` para parsear JSX de forma aislada. No se instaló tooling ni se
  ejecutó build.
- No se ejecutó SQL ni se tocó la BD.

## Checklist de pruebas runtime

- [ ] Usuario de negocio A no recibe eventos de negocio B.
- [ ] Usuario de sucursal A no recibe eventos branch-scoped de sucursal B.
- [ ] Cambio de sucursal desconecta la conexión anterior y une a la nueva room.
- [ ] Revocar asignación/desactivar sucursal desconecta el socket activo.
- [ ] Desactivar punto de emisión desconecta sockets de su room `cash`.
- [ ] Reconnect con membresía, sucursal o punto revocados es rechazado.
- [ ] `new_order` provoca refetch autenticado antes de imprimir.
- [ ] Repetir un `eventId` no duplica el refetch/sonido; repetir un ID de orden
      no duplica impresión.
- [ ] Payloads de eventos incluyen solo el identificador/acción necesarios y
      no contienen datos de otro tenant.
- [ ] Probar la desconexión con más de una instancia después de instalar el
      adapter compartido.
