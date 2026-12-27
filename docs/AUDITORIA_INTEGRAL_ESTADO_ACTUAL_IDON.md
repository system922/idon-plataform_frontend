# Auditoría integral de estado actual de IDON

Fecha: 2026-12-16

## 1. Resumen ejecutivo

IDON es un sistema monolítico distribuido con frontend React y backend Express/PostgreSQL. Posee una separación de tenant por esquema PostgreSQL, contexto de negocio por cabeceras y, en parte del backend, contexto de sucursal y punto de emisión. La base tiene cobertura funcional amplia: POS, inventario, bodegas, compras, recepciones, caja, cartera, gastos, facturación, odontología y distribución de agua.

La arquitectura no está todavía probada de extremo a extremo como multinegocio/multisucursal/multicaja segura y sincronizada. Se encontraron riesgos P1 relacionados con:

- Autorización insuficiente de sockets por negocio.
- Escritura global de configuración fiscal sin restricción clara de administrador.
- Permisos granulares no aplicados de forma uniforme.
- Respuestas HTTP ambiguas en el frontend de cobros críticos.
- Ausencia de una barrera global visible para caja/punto de emisión.
- Riesgo de registros de venta no completos y sin partidas/pagos.

La sincronización tiene una implementación parcial basada en Socket.IO y refetch callbacks. Solo algunos módulos la usan y el contrato frontal presenta incompatibilidades entre claves de `sessionStorage`/`localStorage`, URLs API y contexto de sucursal/caja. La tercera fase verificó que hay 67 archivos con el atributo o texto exacto relacionado con “Actualizar datos”, distribuidos en 55 archivos fuera de odontología/sin nombre `copy`, 4 archivos de odontología excluidos y 8 variantes `copy`.

## 2. Alcance y metodología

Método utilizado:

- Inventario estático de proyectos, excluyendo `node_modules`, artefactos, cachés y `.git`.
- Revisión dirigida de rutas, sesión, API, sockets, auth, middleware, ventas, inventario, caja, migraciones y configuraciones.
- Cruce entre frontend y backend mediante nombres de entidades, endpoints y eventos.
- Lectura de documentación existente solo como referencia previa, sin asumir que describe el estado real.

No se ejecutaron:

- Migraciones o escrituras de base de datos.
- Compilaciones, servidores, pruebas funcionales o navegación con usuario.
- Consultas a producción o a otro tenant.
- Instalación/eliminación de dependencias.
- Operaciones Git, cambio de rama o despliegues.
- Modificación de código, SQL, configuración o datos.

En consecuencia, varios puntos se clasifican como “no verificable estáticamente” o “pendiente de prueba dinámica”.

## 3. Inventario de archivos

### 3.1 Conteos

| Proyecto | Archivos relevantes encontrados | Fuente principal |
|---|---:|---|
| Frontend | 760 excluyendo dependencias/generados | `src/`: 714 archivos |
| Backend | 372 excluyendo dependencias/generados | `src/`: 332 archivos |
| Total combinado | 1132 | Ambos proyectos |

Desglose de `src`:

- Frontend: 369 JSX, 190 CSS, 107 JS, 28 SVG, 19 PNG y 1 HTML.
- Backend: 278 JS, 52 SQL y 2 archivos de credenciales.

El backend contiene 33 migraciones tenant/control-plane registradas, semillas y SQL de funciones/provisión. El frontend contiene además documentación, configuración, assets públicos y un directorio `build` generado.

### 3.2 Extensión de revisión

Se revisaron en detalle alrededor de 30 archivos centrales del frontend y 24 del backend, con búsquedas cruzadas sobre el resto. La afirmación “archivo por archivo” no puede ser técnicamente válida en una sola pasada de un proyecto de 1046 archivos fuente sin la separación de variantes y dependencias; por tanto, no se declara lectura línea por línea de todos los archivos.

### 3.3 Inventario funcional relevante

Principales áreas frontend:

- `src/App.js`, `src/routes/businessRoutes.jsx`, `src/components/RouteGuard.jsx`
- `src/context/SessionContext.js`, `src/context/AuthContext.js`
- `src/config/api.js`
- `src/hooks/useRealtimeSync.js`, `src/hooks/useAutoPrint.js`, `src/hooks/useAppVersion.js`
- Páginas de negocio en `src/pages/business/`
- Páginas de propietario en `src/pages/owner/`
- Administración en `src/pages/admin_idon/`
- Odontología y distribución de agua dentro de `src/pages/business/` y `src/components/`

Principales áreas backend:

- `src/app.js`, `src/index.js`, `src/socket.js`
- `src/middleware/auth.js`, `src/utils/tenantHelper.js`
- `src/routes/auth.js`, `src/routes/branches.js`, `src/routes/businessUsers.js`
- `src/routes/salesRouter.js`, `src/routes/ordenes.js`, `src/routes/retail.js`
- `src/routes/inventoryRoutes.js`, `src/routes/purchaseOrders.js`, `src/routes/purchaseReceipts.js`
- `src/routes/cashRegister.js`, `src/routes/accountingReceivable.js`
- `src/db/migrations/`, `src/db/functions/provision_business_tenant.sql`

## 4. Estado de revisión de archivos

La revisión estática fue suficiente para determinar:

- Arquitectura activa frente a copias heredadas.
- Contratos de autenticación y contexto.
- Existencia y cobertura parcial de Socket.IO.
- Presencia de transacciones, locks y separaciones tenant.
- Riesgos visibles de autorización y sincronización.

No revisables o no comprobados sin ejecución:

- Comportamiento real de todos los endpoints.
- Permisos almacenados y asignados en una base de datos real.
- Vigencia de los archivos `.env`.
- Compatibilidad de producción de todas las migraciones.
- Navegación entre estados de UI.
- Rendimiento concurrente.
- Reacción a desconexiones/reconexiones.

## 5. Arquitectura real del sistema

### 5.1 Frontend

El frontend usa React, Axios, React Router, contextos locales/globales y Socket.IO. No se encontró Redux/RTK Query ni Zustand como estrategia central de caché. El estado se administra principalmente con contextos y estado local de componentes.

`SessionContext.js` selecciona negocio, sucursal y punto de emisión y añade sus identificadores a las solicitudes. `config/api.js` centraliza autenticación y refresh token.

Los sockets existen, pero no hay una estrategia única reutilizable para todos los módulos. `useRealtimeSync.js` es parcial y solo se usa en algunos módulos.

### 5.2 Backend

El backend usa Express sobre PostgreSQL. Las rutas se organizan por dominio y la mayoría añade:

1. `authMiddleware`
2. `businessContextMiddleware`
3. En operaciones de sucursal, `branchContextMiddleware`

Los tenants usan esquemas PostgreSQL separados y la resolución valida la membresía activa del usuario en el negocio. Existen transacciones y `FOR UPDATE` en áreas críticas.

### 5.3 Realtime

El backend inicializa Socket.IO sobre el servidor HTTP. Las salas son `business:<businessId>`. Hay emisión de entidades como:

- `products`
- `categories`
- `customers`
- `expenses`
- `orders`
- `inventory`

El frontend escucha `data_changed` y vuelve a cargar datos mediante callbacks. Hay además sockets especiales para pedidos y impresión.

## 6. Auditoría funcional por módulo

| Módulo | Estado observado | Evidencia principal |
|---|---|---|
| Autenticación y sesión | Parcialmente completo | Login, refresh y selección de contexto existen; conviven claves/archivos heredados |
| Negocios y portafolio | Parcial | Contexto de propietario y árbol existen, pero el aislamiento debe probarse dinámicamente |
| Sucursales | Parcial | Selección y asignaciones implementadas; revocación posterior no invalida JWT automáticamente |
| Cajas | Parcial | Apertura/cierre implementados; selección global no se impone de forma uniforme |
| Usuarios y roles | Parcial | Roles existen, pero permisos por operación no se aplican consistentemente |
| Productos/categorías | Parcial | CRUD y `data_changed` existen; cobertura incompleta por página |
| Inventario/bodegas | Parcialmente completo | Migraciones, locks y transferencias existen; realtime limitado |
| Compras/recepciones | Parcial | Transacciones y movimientos existen; hallazgo sobre conexiones y cobertura de eventos |
| Ventas/POS | Parcial/alto riesgo | Flujos existentes, pero hay respuesta HTTP ambigua y posible venta sin partidas/pagos |
| Pedidos/cocina | Parcialmente completo | Socket especial `new_order/order_updated/order_ready` existe |
| Clientes/proveedores | Parcial | CRUD y algunos eventos existen |
| Facturación electrónica | Parcial | Servicio existente, revisión sin prueba SRI |
| Devoluciones/anulaciones | No verificable estáticamente completo | Hay rutas relacionadas, falta trazabilidad dinámica exhaustiva |
| Cartera/cobranzas | Parcial | Transacciones con locks; realtime no está generalizado |
| Gastos | Parcialmente completo | `expenses` usa Socket.IO y hook frontend |
| Contabilidad/reportes | Parcial | Botones manuales y polling; pocas suscripciones verificadas |
| Notificaciones | Parcial | Poll cada 60 segundos; no una arquitectura central |
| Impresión | Parcial | QZ, socket y polling coexisten |
| Odontología | Amplio | Muchas rutas/modelos/controladores; falta una revisión funcional exhaustiva por módulo |
| Distribución de agua | Amplio | Servicio/controller extenso y migraciones específicas; riesgo alto por volumen y complejidad |

## 7. Auditoría multinegocio

Estado: **cumple parcialmente**.

Existe separación por esquema y validación de membresía mediante `resolveTenantContext`. Sin embargo:

- Los sockets aceptan `businessId` del handshake y no lo comparan con una pertenencia validada.
- Configuración fiscal global puede ser modificada por cualquier usuario autenticado.
- El frontend conserva contexto duplicado entre `SessionContext`, `localStorage` y `sessionStorage`.

Archivos: [tenantHelper.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/utils/tenantHelper.js), [socket.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/socket.js), [auth.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/middleware/auth.js), [SessionContext.js](/C:/Users/JEFFERSON/idon-plataform/src/context/SessionContext.js).

## 8. Auditoría multisucursal

Estado: **cumple parcialmente**.

El token registra sucursal y el middleware exige un `branchId` entero. La asignación se valida al cambiar de sucursal, pero no se vuelve a consultar en cada solicitud. Una asignación revocada puede seguir funcionando mientras dure un token ya emitido.

También hay una arquitectura socket solo por negocio, sin salas por sucursal. Eso puede causar refrescos innecesarios o payloads de sucursal en usuarios no autorizados si un endpoint emitido contiene más datos que el identificador de entidad.

## 9. Auditoría multicaja

Estado: **no verificable dinámicamente y parcialmente implementado**.

El frontend contempla punto de emisión y el backend exige sucursal para POS/caja. El guard de rutas principal solo valida selección de sucursal y no impone selección de punto de emisión. No se pudo verificar en ejecución si todos los endpoints POS rechazan operaciones sin caja.

Archivos principales:

- [SessionContext.js](/C:/Users/JEFFERSON/idon-plataform/src/context/SessionContext.js)
- [App.js](/C:/Users/JEFFERSON/idon-plataform/src/App.js)
- [api.js](/C:/Users/JEFFERSON/idon-plataform/src/config/api.js)
- [cashRegister.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/routes/cashRegister.js)

## 10. Auditoría multiusuario y permisos

Estado: **parcial**.

El backend carga rol/usuario en el JWT y el frontend tiene rutas y módulos. Sin embargo, `RouteGuard` permite directamente `manager` sin verificar `hasAccess(moduleCode, pageCode)`. En backend no se encontró aplicación uniforme de permisos por acción en las rutas revisadas. La autenticación no equivale a autorización de operación.

Las revocaciones de sesiones y asignaciones no se validaron en tiempo real. El patrón actual debe incluir comprobación efectiva de usuario activo, membresía, sucursal, caja y permiso sobre cada operación sensible.

## 11. Auditoría de inventario y bodegas

Estado: **parcialmente completo**.

Existen:

- Migraciones de bodegas e inventario.
- Operaciones de stock.
- Transferencias entre bodegas.
- Locks `FOR UPDATE`.
- Eventos `data_changed` para inventario.
- Reporte conectado parcialmente a inventario, movimientos y productos.

Riesgos:

- No todos los módulos que afectan stock están suscritos a entidades relacionadas.
- Varias compras/recepciones pueden emitir eventos sin invalidar módulos secundarios.
- No hay una estrategia central de reconciliación.

## 12. Auditoría de base de datos y migraciones

Se encontraron 52 SQL backend. Hay migraciones separadas de control-plane y tenant.

Observaciones:

- El control-plane ejecuta migraciones al arranque sin ledger de versiones visible.
- Las migraciones tenant mantienen un registro `schema_migrations`.
- Existen claves foráneas y restricciones en bodegas y operaciones de stock.
- Hay transacciones en rutas críticas.
- Algunos modelos y rutas usan SQL directo, reduciendo uniformidad.

Hallazgo destacado: compras puede ejecutar `BEGIN/COMMIT` con `query` del pool, sin reservar un cliente, por lo que en concurrencia las llamadas pueden llegar a conexiones distintas.

## 13. Auditoría de seguridad

Hallazgos principales:

- Socket cross-tenant por cliente manipulable.
- Configuración fiscal global sin autorización de negocio.
- Endpoint público de búsqueda de propietarios potencialmente expone datos personales.
- Validador `/api/security/validate-key` público y sin límite de intentos.
- Permisos de UI no garantizan permisos de backend.
- Revocación de sucursal no necesariamente invalidada por JWT activo.
- Archivos `.env`, certificado y clave privada presentes en el árbol; no se inspeccionaron ni se confirmó si están versionados ni si son activos.

## 14. Auditoría de actualización automática y tiempo real

### 14.1 Estado

Estado general: **no cumple de forma integral**.

La actualización local posterior a operaciones existe en algunas páginas mediante `load*` o funciones locales. Socket.IO existe parcialmente. No existe un sistema transversal de invalidación para React, ni se encontró QueryClient/RTK Query.

### 14.2 Botones manuales

La búsqueda encontró 73 archivos que contienen controles visibles con título o texto de actualización como “Actualizar”, “Refrescar” o “Recargar”. Deben revisarse 73 ubicaciones antes de eliminación completa. La cifra incluye variantes `copy.jsx`, páginas heredadas y componentes administrativos.

Clasificación verificable:

- **Cifra corregida:** no existen 59 controles activos exactos como categoría única. La clasificación verificable contiene 67 archivos con el atributo/texto exacto relacionado, incluyendo odontología y variantes `copy`.
- **8 archivos activos identificados por nombre `copy`** contienen variantes similares y se consideran heredados hasta confirmar referencias.
- Los archivos restantes de la búsqueda ampliada corresponden a textos de edición (“Actualizar” como acción de guardar), recarga técnica, componentes reutilizables o variantes no usadas.
- No se clasificaron los 73 como 73 páginas independientes de usuario: varias son páginas administrativas distintas, pero también existen componentes reutilizables y variantes.

Ejemplos confirmados:

- [OwnerAccountPage.jsx](/C:/Users/JEFFERSON/idon-plataform/src/pages/owner/OwnerAccountPage.jsx)
- [AccountingClosingPage.jsx](/C:/Users/JEFFERSON/idon-plataform/src/pages/business/AccountingClosingPage.jsx)
- [AccountingBalancePage.jsx](/C:/Users/JEFFERSON/idon-plataform/src/pages/business/AccountingBalancePage.jsx)
- [AccountingReceivablePage.jsx](/C:/Users/JEFFERSON/idon-plataform/src/pages/business/AccountingReceivablePage.jsx)
- [AccountingPayablePage.jsx](/C:/Users/JEFFERSON/idon-plataform/src/pages/business/AccountingPayablePage.jsx)
- [CoreUsersPage.jsx](/C:/Users/JEFFERSON/idon-plataform/src/pages/business/CoreUsersPage.jsx)
- [CoreDashboardPage.jsx](/C:/Users/JEFFERSON/idon-plataform/src/pages/business/CoreDashboardPage.jsx)
- [OrdersTablesPage.jsx](/C:/Users/JEFFERSON/idon-plataform/src/pages/business/OrdersTablesPage.jsx)

### 14.3 Cobertura realtime confirmada

`useRealtimeSync` está usado en:

- Gastos contables e historial de gastos.
- Inventario físico/ajustes/reportes.
- Categorías.
- Clientes.
- Productos.
- Historial de pedidos.

Esto representa cobertura parcial. No se encontraron usos en compras, proveedores, caja, cartera, facturación, usuarios, sucursales o bodega en esta búsqueda.

### 14.4 Problemas del hook

`useRealtimeSync.js` usa `API_BASE` como URL de Socket.IO aunque el export parece Axios. Usa `localStorage`, mientras `SessionContext` usa principalmente `sessionStorage` y claves de autenticación activas. Puede fallar la conexión en sesión activa.

### 14.5 Matriz de cumplimiento

| Módulo/página | Actualización actual | Mecanismo | Botón manual | Tiempo real entre usuarios | Problema | Corrección necesaria |
|---|---|---|---:|---|---|---|
| Productos | Carga local + Socket parcial | `useRealtimeSync('products')`, evento backend | Posible según página | Parcial | Hook puede no conectarse por almacenamiento/URL | Centralizar sesión + URL socket + invalidación |
| Categorías | Carga local + Socket parcial | `useRealtimeSync('categories')` | Sí en variantes | Parcial | Cobertura limitada | Completar invalidación |
| Clientes | Carga local + Socket parcial | `useRealtimeSync('customers')` | Sí en variantes | Parcial | Cobertura limitada | Completar invalidación |
| Gastos | Carga local + Socket parcial | `useRealtimeSync('expenses')` | Sí | Parcial | Aislamiento depende de evento backend | Validar contexto y room |
| Inventario | Carga local + eventos | `useRealtimeSync([...])` | Sí | Parcial | Entity-only, sin sucursal/bodega | Rooms por negocio/sucursal/bodega |
| Pedidos cocina/POS | Socket especial + polling | `new_order`, `order_ready`, intervalos | Posible | Parcial | Convive polling y socket; no sucursal/caja | Unificar eventos/idempotencia |
| Compras/recepciones | Recarga local o manual | API REST | Sí/no según página | No verificable | Pocas emisiones relacionadas | Emitir e invalidar inventario/compras/reportes |
| Caja/cierre | Operación + refresh manual | API REST | Sí | No encontrado | No realtime confirmado | Eventar estado de sesión/caja |
| Cartera/cobros | Transacciones backend | API REST | Sí | No encontrado | Cobro no sincroniza otras páginas | Emitir entidad cartera/pagos |
| Facturación | API local | API REST | Sí | No encontrado | Sin realtime confirmado | Invalidar facturas/ventas/reportes |
| Usuarios/sucursales/cajas | Refetch local | API REST | Sí | No encontrado | Cambios no se propagan | Centralizar contexto y eventos |
| Dashboard/reportes | Fetch/intervalos/manual | REST/poll | Sí | No | Datos obsoletos potenciales | Invalidate/refetch por entidades |
| Notificaciones | Poll 60 s | REST interval | No necesariamente | No realtime | Latencia hasta 60 s | Socket/notificación push |
| App release | Poll 3 min o retorno | `meta.json` | Interno | N/A | Recarga automática puede perder formulario | Controlar actualizaciones sin pérdida |

Clasificación general:

- Cumple: flujos muy parciales de pedidos/gastos/inventario.
- Cumple parcialmente: páginas con hooks Socket.IO.
- No cumple: módulos sin suscripciones ni invalidación.
- No verificable estáticamente: garantía de actualización entre usuarios en producción.

## 15. Trazabilidad de operaciones críticas

### Venta/POS

Frontend: `PosCheckoutPage` → API Axios → `/api/sales` o rutas POS → middleware tenant/sucursal → INSERT.

Riesgos:

- Respuesta HTTP no validada uniformemente.
- `/api/sales` crea `pos_orders` con estado pagado y no contiene partidas ni pagos en el mismo endpoint.
- Falta test de atomicidad y confirmación de backend antes de mostrar éxito.

### Compra/recepción

Frontend → `/api/purchase-orders` o `/api/purchase-receipts` → autenticación/contexto → transacción SQL → inventario/movimientos → respuesta.

Riesgo: uso de pool global en transacciones de orden de compra puede afectar atomicidad.

### Inventario

Frontend → `/api/inventory` → tenant/sucursal → locks/transacción → ajuste/stock → evento Socket.IO.

Estado: implementación más avanzada que muchos módulos, pero realtime solo por negocio y no por bodega/caja.

### Caja

Frontend → `/api/pos/cash-register` → tenant/sucursal → sesión/cierre → SQL.

Estado: requiere validación dinámica de coherencia de punto de emisión y autorización por usuario/caja.

## 16. Hallazgos técnicos por prioridad

### IDON-P1-01: Autorización faltante en sockets

- Prioridad: P1
- Evidencia: `src/socket.js:46-65` acepta `businessId` del handshake y lo une a una room.
- Impacto: posible cruce de datos entre negocios.
- Causa: la pertenencia no se verifica.
- Corrección: derivar negocio de token validado/membresía DB; validar sesiones revocadas; rooms por business/sucursal/caja; no confiar en handshake.
- Verificación: dos usuarios de negocios distintos, eventos y payload; acceso denegado cross-tenant.

### IDON-P1-02: Configuración fiscal global modificable

- Prioridad: P1
- Evidencia: `/api/fiscal/config` usa solo `authMiddleware` y modifica `public.fiscal_config`.
- Impacto: empleado autenticado puede alterar configuración compartida.
- Causa: ruta pública autenticada sin admin/rol.
- Corrección: mover la escritura a `/api/admin/fiscal-config` o exigir rol admin.
- Verificación: empleados 403; admin permitido.

### IDON-P1-03: Permisos granulares no uniformes

- Prioridad: P1
- Evidencia: `RouteGuard` permite `manager`; rutas backend revisadas no exigen permiso por operación.
- Impacto: usuarios pueden operar fuera de permisos asignados.
- Causa: autorización implementada parcialmente en sesión/UI.
- Corrección: modelo central de permisos; verificar en backend por endpoint.
- Verificación: matriz rol-operación.

### IDON-P1-04: Cobro puede mostrar éxito ante respuesta ambigua

- Prioridad: P1
- Evidencia: `PosCheckoutPage.jsx` espera objetos de pago sin comprobar `res.ok` en todas las rutas.
- Impacto: UI informa éxito pese a 4xx/5xx.
- Causa: `fetchWithAuth` devuelve objeto de error.
- Corrección: normalizar errores o rechazar HTTP; confirmar respuesta antes de setState éxitos.
- Verificación: mock 400/500 y doble reintento.

### IDON-P1-05: Punto de emisión sin barrera global

- Prioridad: P1
- Evidencia: guards solo exigen sucursal y el interceptor omite punto si no está seleccionado.
- Impacto: operación desde POS sin caja/punto válido.
- Causa: estado de selección incompleto.
- Corrección: guard global por sucursal y punto; validación backend obligatoria.
- Verificación: sesión sin punto obtiene 403 y UI bloqueada.

### IDON-P1-06: Venta pagada sin partidas ni pagos

- Prioridad: P1
- Evidencia: `POST /api/sales/` acepta total/creador y inserta orden `paid`.
- Impacto: estados financieros inconsistentes.
- Causa: operación no transaccional y no valida partidas/pagos.
- Corrección: validar y crear orden, partidas y pagos dentro de una transacción.
- Verificación: payload incompleto 400; rollback ante fallo parcial.

### IDON-P2-01: Hook realtime usa contexto incorrecto

- Prioridad: P2
- Evidencia: `useRealtimeSync` usa URL API/Axios e instancias de `localStorage` mientras sesión usa `sessionStorage`.
- Impacto: sockets no conectan o conectan a negocio incorrecto.
- Corrección: exportar URL base limpia y consumir sesión activa.

### IDON-P2-02: Socket no identifica sucursal/caja

- Prioridad: P2
- Evidencia: room solo `business:<id>`.
- Impacto: refrescos innecesarios y posibles payloads cross-scope.
- Corrección: rooms por business/branch/cash y autorización de suscripciones.

### IDON-P2-03: Revocación de sucursal no invalida token

- Prioridad: P2
- Evidencia: selección valida una vez; middleware solo valida entero en JWT.
- Impacto: acceso hasta expiración.
- Corrección: verificar asignación activa y revocaciones en solicitudes críticas.

### IDON-P2-04: Transacción compra sin cliente dedicado

- Prioridad: P2
- Evidencia: `purchaseOrders.js` usa `query(BEGIN/COMMIT)`.
- Impacto: riesgo de atomicidad interconexiones.
- Corrección: usar `pool.connect()` y reservar el cliente.

### IDON-P2-05: Datos personales y oráculo de clave

- Prioridad: P2
- Evidencia: búsqueda pública de propietarios y `/validate-key`.
- Impacto: exposición y fuerza bruta.
- Corrección: autenticación, minimización, rate limit y no revelar existencia.

### IDON-P2-06: Cobertura realtime fragmentada

- Prioridad: P2
- Evidencia: solo algunos módulos usan `useRealtimeSync`.
- Impacto: pantallas quedan obsoletas sin botón o polling.
- Corrección: catálogo de entidades, invalidación central y rooms autorizadas.

### IDON-P2-07: Actualizaciones manuales generalizadas

- Prioridad: P2
- Evidencia: 73 archivos con control de actualización.
- Impacto: UX dependiente de acción manual.
- Corrección: sustituir por fetch local + socket/refetch/invalidation.

### IDON-P2-08: Estrategia de caché duplicada

- Prioridad: P2
- Evidencia: cacheHelper backend, estado local frontend, intervalos y sockets.
- Impacto: stale data y condiciones de carrera.
- Corrección: definir fuente de verdad y invalidación por entidad.

### IDON-P3-01: Migraciones de control-plane sin ledger

- Prioridad: P3
- Evidencia: `migrateControlPlane()` recorre SQL sin versiones observadas.
- Impacto: reejecución depende de idempotencia.
- Corrección: ledger y validación de migración aplicada.

### IDON-P3-02: Código heredado/copiado

- Prioridad: P3
- Evidencia: numerosos archivos `copy`, archivos de sesión viejos y `cashCloseService` no referenciado.
- Impacto: ambigüedad sobre flujo activo y deuda técnica.
- Corrección: identificar activos, eliminar variantes solo después de migración.

## 17. Contradicciones frontend/backend

- El frontend de `PosCheckoutPage` puede esperar éxito aunque Axios devuelva un objeto HTTP no exitoso.
- El guard frontend no impone punto de emisión aunque el backend lo requiere en operaciones específicas.
- `useRealtimeSync` usa claves de sesión que no coinciden con el contexto activo.
- La UI tiene guards por módulo/rol que no sustituyen permisos backend.
- Hay utilidades/copias heredadas que podrían parecer activas por nombre, pero no están referenciadas.
- `cashCloseService` simula éxito/error, mientras el flujo activo de caja usa otra implementación.

## 18. Funcionalidades incompletas o desconectadas

- Sincronización transversal de compras/ventas/caja/cartera/facturación.
- Invalidación central de caché frontend.
- Rooms por sucursal/caja.
- Permiso granular uniforme.
- Revocación inmediata de sucursal y caja.
- Validación dinámica de punto de emisión.
- Prueba de todas las operaciones de odontología y agua.
- Eliminación de variantes heredadas.
- Ledger de migración control-plane.

## 19. Archivos que necesitan corrección

Prioritarios:

- [socket.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/socket.js)
- [tenantHelper.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/utils/tenantHelper.js)
- [auth.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/middleware/auth.js)
- [fiscalRoutes.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/routes/fiscalRoutes.js)
- [salesRouter.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/routes/salesRouter.js)
- [purchaseOrders.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/routes/purchaseOrders.js)
- [security.js](/C:/Users/JEFFERSON/idon-plataform_backend/src/routes/security.js)
- [useRealtimeSync.js](/C:/Users/JEFFERSON/idon-plataform/src/hooks/useRealtimeSync.js)
- [api.js](/C:/Users/JEFFERSON/idon-plataform/src/config/api.js)
- [SessionContext.js](/C:/Users/JEFFERSON/idon-plataform/src/context/SessionContext.js)
- [RouteGuard.jsx](/C:/Users/JEFFERSON/idon-plataform/src/components/RouteGuard.jsx)
- [PosCheckoutPage.jsx](/C:/Users/JEFFERSON/idon-plataform/src/pages/business/PosCheckoutPage.jsx)
- [App.js](/C:/Users/JEFFERSON/idon-plataform/src/App.js)

## 20. Dependencias y orden técnico de corrección

1. Estabilizar identidad: token, sesión activa, memberships y revocación.
2. Imponer autorización backend por negocio, sucursal, caja y permiso.
3. Corregir salas Socket.IO y contrato frontend.
4. Crear catálogo de entidades/eventos e invalidación central.
5. Reforzar POS/ventas/caja con transacciones y respuestas HTTP fiables.
6. Corregir compra/recepción/inventario.
7. Eliminar o ocultar controles manuales solo después de implementar reemplazos.
8. Crear pruebas cruzadas multitenant.
9. Ejecutar migraciones en entorno de desarrollo identificado.
10. Retirar copias heredadas y credenciales sensibles.

## 21. Pruebas necesarias

- Login propietario/empleado; selección de negocio/sucursal/punto.
- Dos usuarios concurrentes de negocios distintos.
- Dos sucursales/cajas del mismo negocio.
- Revocación de asignación mientras el JWT sigue activo.
- Producto, categoría, inventario, compra y recepción desde dos sesiones.
- Venta pagada completa, pagada incompleta y fallida.
- Cobro dividido con 400/500/timeout.
- Apertura/cierre de caja sin punto.
- Cierre de caja por usuario no autorizado.
- Desconexión/reconexión Socket.IO.
- Evento duplicado y operación idempotente.
- Refresh de token y cambio de negocio.
- Migración desde un tenant y desde control-plane.
- Configuración fiscal: usuario normal 403, admin permitido.
- Endpoint `/validate-key`: autenticación/rate limit.

## 22. Hallazgos por prioridad

Conteo consolidado previo a esta continuación: 6 P1, 8 P2 y 2 P3.

## 23. Conclusiones

IDON tiene una base funcional amplia y una estrategia inicial de tenant/multisucursal. Sin embargo, no cumple de forma integral su objetivo de actualización automática y sincronización segura.

Los puntos más urgentes son:

- Cerrar cross-tenancy en Socket.IO.
- Aplicar permisos granulares en backend.
- Añadir protección global de caja/punto de emisión.
- Hacer que los cobros/ventas confirmen el resultado HTTP y la transacción.
- Unificar el almacenamiento y URL del frontend con la sesión activa.
- Reemplazar refrescos manuales por un sistema de entidades/evasiones e invalidaciones.

El estado no puede considerarse listo para operación multinegocio segura hasta que las pruebas dinámicas confirmen backend, sockets y contexto en todos los módulos.

## 24. Continuación profunda de la auditoría

Esta sección registra el trabajo realizado después de la revisión inicial y prevalece sobre las conclusiones anteriores cuando exista contradicción explícita.

### 24.1 Cobertura acumulada

Cobertura aproximada:

| Etapa | Archivos profundizados | Evidencia |
|---|---:|---|
| Primera auditoría | Aproximadamente 54 | Archivos centrales de frontend/backend, sockets, sesión, API, caja y migraciones |
| Continuación profunda | Aproximadamente 29 adicionales o ampliados | Auth, refresh, caja, POS, compras, recepciones, inventario, clientes, roles y SQL |
| Total acumulado | Aproximadamente 83 | Sin afirmar cobertura del 100 % |
| Inventario verificable de pendientes funcionales | No cerrado por conteo agregado | El conteo 963 anterior mezclaba archivos fuente, CSS, imágenes, variantes y odontología excluida; se reemplaza por el inventario pendiente del módulo/ruta en las secciones 25.5 y 25.11 |

Esta diferencia depende de que el conteo original de 1132 incluía documentación, configuraciones y archivos fuera de `src`; el conteo mínimo pendiente se mantiene como no verificable hasta construir una tabla exacta por lectura/importación.

### 24.2 Archivos activos profundizados en esta continuación

| Archivo | Responsabilidad revisada | Estado |
|---|---|---|
| `src/routes/auth.js` | Login, selección de negocio/sucursal/caja y refresh | Ampliado |
| `src/services/authService.js` | JWT, refresh token y membresías | Ampliado |
| `src/middleware/auth.js` | Usuario, negocio y sucursal en cada petición | Ampliado |
| `src/utils/tenantHelper.js` | Resolución de tenant por membresía activa | Confirmado |
| `src/db/migrate.js` | Migraciones control-plane y tenant | Confirmado y corregido |
| `src/routes/ordenes.js` | Estados, pagos, partidas y eventos de pedido | Ampliado |
| `src/routes/posGeneral.js` | Venta general, ramas, partidas y pagos | Ampliado |
| `src/routes/retail.js` | Venta retail, pagos y eventos | Ampliado |
| `src/routes/salesRouter.js` | Registro simple de venta pagada | Confirmado como riesgo |
| `src/routes/purchaseOrders.js` | Órdenes de compra y estado | Ampliado |
| `src/routes/purchaseReceipts.js` | Recepciones, idempotencia, stock y eventos | Ampliado |
| `src/routes/inventoryRoutes.js` | Inventarios físicos y ajustes transaccionales | Ampliado |
| `src/routes/cashRegister.js` | Apertura, cierre e inventario dual | Ampliado |
| `src/routes/customers.js` | CRUD y eventos de clientes | Ampliado |
| `src/routes/accountingReceivable.js` | Cuentas por cobrar | Revisado superficialmente |
| `src/components/RouteGuard.jsx` | Protección visual de módulos | Confirmado |
| `src/App.js` | Guard global de negocio y sucursal | Confirmado |
| `src/context/SessionContext.js` | Negocio, sucursal y punto de emisión | Ampliado |
| `src/hooks/useRealtimeSync.js` | Suscripción por entidad | Confirmado |

### 24.3 Corrección de hallazgos anteriores

#### IDON-P3-01 — Estado corregido

El hallazgo original se mantiene solo en parte:

- Las migraciones tenant sí registran versión y módulo en `schema_migrations` y mantienen saltos por versiones aplicadas.
- Las migraciones del control-plane sí se ejecutan en una sola transacción y registran funciones en otra transacción.
- No se encontró un ledger equivalente a `schema_migrations` para las migraciones del control-plane.
- La clasificación cambia de “riesgo general sin ledger” a: **riesgo limitado al control-plane**, no al tenant.

#### IDON-P2-04 — Alcance ampliado

Se confirma que `purchaseOrders.js` usa `query('BEGIN')`, `query('COMMIT')` y `query('ROLLBACK')` sin reservar `pool.connect()`. Esto afecta las rutas POST/PUT/estado de orden de compra según el código revisado.

No existe el mismo patrón en `purchaseReceipts.js`: esa ruta reserva un cliente dedicado y usa idempotencia persistida.

#### IDON-P1-05 — Alcance corregido

El frontend no incluye `requiresEmissionPointSelection` en `AppRouter` ni en las redirecciones principales. El backend sí valida punto de emisión en `select-emission-point` y en ventas simples de `salesRouter`.

Pero no todos los endpoints POS usan un middleware específico de caja. `posGeneral.js` exige sucursal, pero la revisión estática no encontró una validación global obligatoria de `emissionPointId` en la operación completa.

Estado actualizado: **P1 confirmado como inconsistencia de cobertura**, no como ausencia total.

#### IDON-P1-03 — Alcance ampliado

Los roles tienen permisos JSON en el tenant y navegación los utiliza para construir menú. El hallazgo sigue válido porque el backend no aplicó middleware uniforme de permisos sobre operaciones.

Además, `RouteGuard` permite a `manager` sin ejecutar `hasAccess`, contradicción frontal y backend por separado.

#### IDON-P1-01 — Alcance ampliado

El servidor valida el JWT, pero no consulta membresía para el `businessId` suministrado en el handshake. El problema se mantiene P1.

No se encontró una separación de rooms por sucursal/caja ni una verificación de conexión ante cambios posteriores de autorización.

### 24.4 Nuevos hallazgos

#### IDON-P1-07: Cobro y ventas pueden existir en varias rutas divergentes

- **Prioridad:** P1
- **Evidencia:** existen `PosCheckoutPage`, `/ordenes/:id/status`, `/sales`, `/pos-general/orders`, `/retail/orders` y rutas de caja con semánticas similares.
- **Riesgo:** una operación puede crear órdenes, pagos e inventario por rutas distintas con validaciones distintas.
- **Causa:** duplicación de rutas y flujos, sin un servicio único de venta.
- **Corrección:** un caso de uso transaccional común y contratos únicos de venta/pago.
- **Verificación:** ejecutar una venta por cada ruta con payload mínimo, excedente, devolución y falla intermedia.

#### IDON-P1-08: La selección de punto no es una barrera compartida por todos los endpoints

- **Prioridad:** P1
- **Evidencia:** `branchContextMiddleware` exige sucursal; caja verifica punto en select/cierre en algunos casos, pero POS general no encontró validación global equivalente.
- **Riesgo:** operaciones registradas sin caja efectiva o mezcladas con sesiones abiertas.
- **Causa:** contexto de emisión en JWT no convertido en middleware obligatorio.
- **Corrección:** middleware `cashContextMiddleware` para POS/caja/facturación y validación de asignación/sesión.
- **Verificación:** token sin punto 403 en operaciones sensibles.

#### IDON-P2-09: Refresh puede preservar sucursal/caja revocadas durante la vida del refresh

- **Prioridad:** P2
- **Evidencia:** `refreshAccessToken` obtiene `branchId` y `emissionPointId` del refresh token y los vuelve a colocar en el nuevo access token sin comprobar nuevamente asignación activa o sesión abierta.
- **Riesgo:** un usuario conserva contexto revocado hasta que expire o cambie manualmente.
- **Causa:** refresh solo verifica cuenta activa y contenido del refresh token.
- **Corrección:** validar membresía, sucursal activa y caja disponible en cada refresh.
- **Verificación:** revocar sucursal/caja y forzar refresh; debe 403 o degradar el contexto.

#### IDON-P2-10: Gastos tienen rutas duplicadas sin mismo middleware

- **Prioridad:** P2
- **Evidencia:** existen `routes/expenses.js`, `routes/expensesCategoriesRoutes.js`, `routes/purchasesRouter.js` y `controllers/expenseController.js` con operaciones similares.
- **Riesgo:** diferencias de caché, validación, sucursal y eventos.
- **Causa:** múltiples entradas CRUD con responsabilidades solapadas.
- **Corrección:** una ruta única, transacción y catálogo de eventos.
- **Verificación:** CRUD por ambos endpoints y comparación de datos.

#### IDON-P2-11: Inventario físico tiene validación fuerte, pero realtime solo por negocio

- **Prioridad:** P2
- **Evidencia:** `inventoryRoutes.js` usa transacción/locks y valida bodega, pero el evento se limita a `entity: inventory`.
- **Riesgo:** refrescos globales sin identificar sucursal/bodega.
- **Causa:** room por negocio.
- **Corrección:** payload y room con negocio/sucursal/bodega, además de invalidación específica.
- **Verificación:** dos sucursales con bodegas distintas no reciben payload ajeno.

#### IDON-P2-12: Recepciones tienen mejor idempotencia, pero no emitieron entidad adicional

- **Prioridad:** P2
- **Evidencia:** `purchaseReceipts.js` usa un cliente dedicado, llaves de idempotencia y evento `data_changed`.
- **Riesgo:** el evento refresca compras o inventario solo si el frontend escucha la entidad correcta.
- **Causa:** emisión enfocada en inventario sin catálogo de invalidación estable.
- **Corrección:** emitir entidades relacionadas (`purchase_receipts`, `purchase_orders`, `inventory`, `movements`, `suppliers`, `reports`) o una invalidación consolidada.

#### IDON-P3-03: Proliferación de archivos heredados

- **Prioridad:** P3
- **Evidencia:** múltiples archivos con sufijos `copy`, variantes `PosCheckoutPage_agosto.jsx`, `auth_viejo.js`, servicios copiados.
- **Riesgo:** confusión sobre cuál es activo y posible mantenimiento de rutas muertos.
- **Causa:** evolución sin depuración.
- **Corrección:** registrar puntos de entrada/importaciones y eliminar solo después de prueba.

### 24.5 Flujo de compra/recepción profundizado

1. La interfaz consulta `/api/purchase-orders`.
2. Se crea borrador con los items.
3. Aprobar/envíar cambia estado.
4. Recepción usa `/api/purchase-receipts`, reserva cliente, valida item, bodega central y idempotencia.
5. Actualiza recibidos, stock/movimientos y finaliza orden.
6. Commit.
7. Se intenta emitir `data_changed`.
8. El frontend no tiene una suscripción transversal comprobada para compras/recepción/inventario/reportes.

Resultado: backend de recepción más robusto que la orden de compra, pero integración frontend realtime incompleta.

### 24.6 Flujo de venta/POS profundizado

1. Frontend selecciona sucursal y punto de emisión en sesión.
2. POS crea orden mediante `ordenes`, `pos-general` o `retail`.
3. Cada ruta usa semánticas de pagos, partidas e inventario diferentes.
4. La ruta `/ordenes/:id/status` crea pagos dentro de la transacción.
5. El frontend no valida todas las respuestas antes de mostrar éxito.
6. Socket emite `order_updated` y `data_changed` solo para partes del proceso.
7. Inventario/caja/cartera/reportes dependen de ejecuciones adicionales y no tienen invalidación central.

Resultado: el flujo puede ser correcto en una ruta específica, pero no existe un contrato único ni una garantía uniforme.

### 24.7 Inventario real de botones manuales activos

La lista anterior de 59 se reemplaza por la clasificación corregida de la sección 25.6:

- 67 archivos tienen coincidencia textual exacta o relacionada.
- 55 archivos quedan fuera de odontología y sin nombre `copy`, pero uno de ellos no tiene consumidor detectado.
- 8 son variantes `copy`.
- 4 pertenecen a odontología y quedan excluidos de esta fase.

### 24.8 Matriz ampliada de sincronización

| Área | Backend | Frontend | Estado actualizado |
|---|---|---|---|
| Productos | CRUD + evento `products` | `useRealtimeSync` en algunas páginas | Cumple parcialmente |
| Categorías | CRUD + evento `categories` | Hook parcial | Cumple parcialmente |
| Clientes | CRUD + evento `customers` | Hook + botón manual | Cumple parcialmente |
| Gastos | CRUD/controlador + evento `expenses` | Hook + botones manuales | Cumple parcialmente |
| Inventario físico | Locks/transacción + evento `inventory` | Hook y refetch | Cumple parcialmente |
| Compras | Transacción pool global en órdenes | Sin hook confirmado | No cumple |
| Recepciones | Cliente dedicado + idempotencia + evento | Sin invalidación central | Cumple parcialmente |
| Ventas/POS | Varias rutas y semánticas | Respuestas parcialmente validadas | No cumple |
| Caja/cierre | Transacción/locks/dual-write | Botones manuales | Cumple parcialmente |
| Cartera/cobros | Transacción/locks | Botones manuales | No cumple |
| Facturación | Servicios REST | Varias páginas manuales | No verificable |
| Usuarios/roles | API REST y permisos JSON | Guards UI | No cumple backend uniforme |
| Reportes | Caché financiera | Fetch/manual/poll | No cumple tiempo real |
| Notificaciones | API/poll | Poll 60 s | No cumple tiempo real |
| Odontología | Rutas/controladores/modelos extensos | Varias pantallas y botones | No verificable estáticamente completo |
| Agua | Controller/SQL/migraciones extensos | Páginas específicas | No verificable estáticamente completo |

### 24.9 Cobertura SQL ampliada

Revisados con profundidad adicional:

- `src/db/migrate.js`
- `src/db/functions/provision_business_tenant.sql`
- migraciones tenant 00001–00012
- migraciones control-plane 00028–00033

Se mantiene el acceso de solo lectura no ejecutado. No se evaluó ejecución ni estado de migración real en PostgreSQL.

Riesgos SQL destacados:

- Uso correcto de `pool.connect()` en recepción e inventario.
- Uso de pool global para algunas transacciones de compra.
- Creación dinámica de tablas por rutas antiguas.
- Posible divergencia entre migraciones y rutas que crean tablas bajo demanda.

### 24.10 Archivos pendientes tras esta continuación

Motivos principales:

- Odontología: 18 rutas/controladores/modelos/componentes no revisados individualmente.
- Distribución de agua: controller y rutas de gran tamaño, requiere revisión funcional por flujo.
- Facturación: múltiples variantes y servicios externos.
- CRM, nómina y administración: rutas secundarias no recorridas línea por línea.
- Copias heredadas: su participación debe determinarse por imports.
- CSS, imágenes y assets: no participan directamente en la lógica funcional.
- Configuraciones, HTML estático y artefactos: no requieren auditoría funcional por archivo salvo cambios relevantes.

### 24.11 Estado actualizado de cumplimiento

- **Multinegocio:** parcialmente; resolver socket, fiscal y refresh.
- **Multisucursal:** parcialmente; falta revalidación por refresh y rooms por sucursal.
- **Multicaja:** parcialmente; falta middleware común y cobertura uniforme.
- **Multiusuario/permisos:** parcialmente; permisos visuales existen, autorización backend no uniforme.
- **Actualización automática:** no cumple integralmente.
- **Tiempo real:** parcial por entidad y negocio; sin sucursal/caja, sin invalidación central y sin reconciliación uniforme.

### 24.12 Conteos revisados actualizados

- Hallazgos consolidados antes de la tercera fase: 8 P1, 12 P2 y 3 P3.
- Conteos de controles corregidos por la tercera fase: 67 coincidencias en archivos; clasificación en odontología, variantes `copy` y archivos activos.
- 8 variantes `copy` con controles relacionados.
- Se mantienen pendientes pruebas dinámicas y ejecución real.

## 25. Tercera fase: cierre de cobertura por rutas reales

### 25.1 Alcance y exclusión

La referencia principal fue [businessRoutes.jsx](/C:/Users/JEFFERSON/idon-plataform/src/routes/businessRoutes.jsx). También se identificaron los registros Owner y Admin desde [App.js](/C:/Users/JEFFERSON/idon-plataform/src/App.js).

Odontología quedó expresamente excluida de esta fase. Sus once rutas registradas se contabilizan como inventario, pero no se revisaron sus páginas, componentes, rutas, controladores, tablas ni procesos.

No se consultó PostgreSQL, no se ejecutaron pruebas dinámicas y no se confirmó comportamiento de producción.

### 25.2 Inventario real de rutas

Se identificaron **135 entradas `path`** en `businessRoutes.jsx`, lo que incluye rutas concretas, rutas con parámetros, rutas genéricas, redirecciones y catch-all.

Clasificación por módulo:

| Módulo | Rutas principales |
|---|---|
| Núcleo | `core`, dashboard, ajustes, usuarios, roles, auditoría y sucursales |
| POS | caja, facturación, impresión, ventas, retail, general, descuentos y agua |
| Inventario | ajustes, categorías, productos, físico y productos compuestos |
| Reportes | avanzado, colaboradores, clientes, inventario, productos, ganancia y ventas |
| Pagos | raíz y características genéricas |
| Contabilidad | balance, cierre, cartera, cuentas por pagar, impuestos y SRI |
| Órdenes | crear, mesas, historial, cocina y QR |
| Cocina | pantalla KDS y ruta genérica |
| Delivery, mesas, reservas, fidelización | rutas genéricas |
| Proveedores | gestión, precios, recepciones y órdenes |
| Compras/gastos | categorías e historial |
| Empleados | nómina, gestión, asistencia, horarios y permisos |
| CRM | clientes, email, analítica y segmentos |
| Rutas, tracking, cola y e-commerce | rutas genéricas |
| Notificaciones | push, programadas y email |
| Facturación electrónica | estado, crédito, débito, anulación, remisiones, reportes y retenciones |
| ATS | página principal y secciones |
| Distribución de agua | dashboard, configuración, clientes, rutas y bonificaciones |
| Odontología | excluida; once rutas registradas |

Las rutas genéricas con `/:feature` delegan en `GenericFeaturePage` y no prueban por sí mismas que exista una implementación real.

### 25.3 Rutas Owner

Se identificaron doce rutas bajo `/owner` más índices/redirecciones:

- `/owner/dashboard`
- `/owner/idon-news`
- `/owner/branches`
- `/owner/warehouses`
- `/owner/emission-points`
- `/owner/users`
- `/owner/profile`
- `/owner/reports`
- `/owner/settings`
- `/owner/settings/general`
- `/owner/settings/sri`
- `/owner/retail-dashboard`
- `/owner/audit`
- `/owner/roles`

`emission-points` y `reports` usan `OwnerModulePlaceholder`; son rutas registradas pero no páginas funcionales completas.

### 25.4 Rutas Admin

Se identificaron 24 rutas funcionales o de navegación bajo `/admin`, incluyendo dashboard, solicitudes, negocios, módulos, funciones, versiones, pagos, facturación de plataforma, usuarios, roles, auditoría, ajustes, respaldos y reportes.

La ruta completa solo se registra cuando `isAdminUser(user)` reconoce el usuario como administrador.

### 25.5 Cobertura de páginas reales

Cobertura de esta fase:

- Inventario completo de declaradores `path` de `businessRoutes.jsx`.
- Lectura previa de componentes principales de POS, caja, inventario, compras, recepción y reportes.
- Inventario Owner/Admin desde `App.js`.
- Odontología excluida.

Páginas pendientes de profundidad archivo por archivo:

- Los módulos genéricos que usan `GenericFeaturePage`.
- Delivery, tables, reservations, loyalty, payments, routes, tracking, queue y ecommerce.
- Varias páginas de reportes y CRM no revisadas individualmente.
- Páginas Owner con `OwnerModulePlaceholder`.
- Páginas Admin no revisadas individualmente.
- Páginas de notificaciones y facturación electrónica parcialmente revisadas.
- Distribución de agua: requiere revisión por flujo y no se incluyó en odontología.

No se declara cobertura funcional del 100 %.

### 25.6 Corrección de conteos de actualización

Los conteos anteriores estaban mezclados y no deben utilizarse como cifras definitivas.

Resultado verificable:

| Clasificación | Cantidad |
|---|---:|
| Archivos con atributo o texto exacto relacionado con `Actualizar datos` | 67 |
| Archivos activos fuera de odontología y sin nombre `copy` | 55 |
| Archivos de odontología excluidos | 4 |
| Variantes `copy` | 8 |

Clasificación de los 55 archivos no-copia fuera de odontología:

- 54 archivos JSX tienen el atributo exacto `title="Actualizar datos"` o una variante confirmada.
- Uno adicional, `OwnerAccountPage.jsx`, contiene `title="Actualizar datos de la empresa seleccionada"`.
- `InventorySuppliersPage.jsx` contiene el atributo exacto pero no tiene importación desde las rutas activas ni consumidor detectado.

No se debe afirmar que existen 59 botones activos exactos: los 59 indicados antes eran una clasificación parcial que incluía odontología y un archivo sin referencia, sin separar variantes.

La cantidad **70 líneas** reportada por búsquedas amplias corresponde a coincidencias textuales, no a archivos ni controles únicos.

### 25.7 Variantes heredadas

Las siguientes variantes `copy` tienen el control exacto y no tuvieron importaciones detectadas desde `App.js` o `businessRoutes.jsx`:

- `Clientes copy.jsx`
- `Requests copy.jsx`
- `AccountingBalancePage copy.jsx`
- `AccountingSriPage copy.jsx`
- `EinvoicingCreditNotesPage copy.jsx`
- `EinvoicingVoidPage copy.jsx`
- `ReportsAdvancedPage copy.jsx`
- `SuppliersManagePage copy.jsx`

Clasificación: sin referencias detectadas. Debe mantenerse esta conclusión únicamente hasta ampliar la búsqueda a imports dinámicos y configuración de bundles.

### 25.8 Páginas con actualización manual activa

Los controles exactos están principalmente en:

- Administración y plataforma.
- Núcleo y auditoría.
- Contabilidad y caja.
- CRM.
- Inventario y proveedores.
- Facturación electrónica.
- Empleados y gastos.
- Reportes.
- Pedidos e impresión.

Cada control debe evaluarse junto a su función `handleRefresh`, `load*` o `cargar*`. La presencia del botón no prueba que el dato esté sincronizado ni que exista realtime.

Estado global:

- Muchos botones hacen un refetch directo.
- Algunos tienen hook Socket.IO complementario.
- Otros no tienen suscripción realtime.
- Varias páginas poseen polling o intervalo.
- Odontología no se audita en esta fase.

### 25.9 Hallazgos consolidados de la tercera fase

#### IDON-P1-01 confirmado y ampliado

Estado: confirmado estáticamente.

El handshake permite escoger `businessId` y unir el socket sin validar membresía. La aplicación solo compara el claim al emitir desde algunos controladores. No existen rooms por sucursal/caja/bodega.

#### IDON-P1-02 confirmado

Estado: confirmado estáticamente.

La escritura de fiscal global queda protegida solo por autenticación. Debe restringirse a administración.

#### IDON-P1-03 confirmado y ampliado

Estado: confirmado estáticamente.

Los permisos JSON existen y alimentan navegación, pero no se encontró autorización uniforme por acción en los controladores revisados.

#### IDON-P1-05 confirmado parcialmente

Estado: parcialmente confirmado.

El contexto de caja existe en selección y cierre, pero no es un middleware obligatorio de todas las operaciones POS.

#### IDON-P1-07 confirmado

Estado: confirmado estáticamente.

Existen rutas diferentes para ventas y siguen contratos y validaciones divergentes.

#### IDON-P1-08 confirmado

Estado: confirmado estáticamente.

No existe una barrera uniforme de punto de emisión para todos los flujos POS.

#### IDON-P2-04 confirmado

Estado: confirmado estáticamente.

Órdenes de compra ejecutan transacciones con `pool.query` y no reservan un cliente dedicado.

#### IDON-P2-09 confirmado

Estado: confirmado estáticamente.

El refresh vuelve a emitir sucursal y punto sin revalidar asignación o sesión abierta.

#### IDON-P2-13 nuevo: cobros legacy pueden cruzar sucursal

- Prioridad: P2
- Evidencia: `registerPaymentLegacy` valida monto positivo y actualiza la cuenta/orden sin comprobar igualdad con saldo o sucursal en cada operación.
- Impacto: posible cobro inconsistente o aplicación entre contextos.
- Corrección: validar saldo, sucursal, caja, cliente, idempotencia y estado antes de registrar.
- Verificación: cobro parcial, sobrepago, sucursal distinta y reintento.

#### IDON-P2-14 nuevo: permisos insuficientes en empleados, roles y CRM

- Prioridad: P2
- Evidencia: las rutas revisadas usan autenticación/contexto pero no autorización granular uniforme.
- Impacto: usuarios autenticados pueden realizar operaciones administrativas dentro del tenant.
- Corrección: aplicar permisos por acción y separar solicitante/aprobador/executor.
- Verificación: matriz completa de roles y acciones.

#### IDON-P2-15 nuevo: búsqueda pública de propietarios expone datos personales

- Prioridad: P2
- Evidencia: `/api/business-owners/find` está montado sin autenticación y puede devolver nombre, email y teléfono por documento.
- Impacto: exposición y enumeración.
- Corrección: autenticación, autorización, minimización de datos y rate limit.
- Verificación: usuario anónimo 401/403 y rate limit.

#### IDON-P3-03 ampliado

Estado: confirmado estáticamente.

Existen numerosos archivos `copy` y variantes históricas. Solo las ocho variantes con el control exacto fueron comprobadas como no importadas directamente en esta búsqueda limitada.

### 25.10 Conteos consolidados corregidos

Conteos previos antes de esta fase:

- P1: 8
- P2: 12
- P3: 3

Correcciones aplicadas por esta fase:

- `IDON-P1-01`, `IDON-P1-03` y `IDON-P1-05` se mantienen vigentes y ampliados.
- `IDON-P2-04` y `IDON-P2-09` se mantienen vigentes.
- `IDON-P2-13` se agrega como nuevo.
- `IDON-P2-14` y `IDON-P2-15` amplían hallazgos anteriores de permisos y exposición, pero no deben contarse como P2 independientes si ya se integran a P1-03/P2-05.
- `IDON-P3-03` se amplía.

Conteo final conservador de hallazgos individuales: **8 P1, 13 P2 y 3 P3**.

Este conteo cuenta P2-13 y P2-14/P2-15 solo una vez dentro de hallazgos separados; P1-03/P2-05 permanecen vigentes como hallazgos relacionados, no duplicados.

### 25.11 Estado actualizado de rutas y módulos

- Las páginas reales principales están identificadas desde `businessRoutes.jsx`.
- Las rutas genéricas no prueban implementación completa.
- Owner tiene dos placeholders registrados.
- Admin está registrado detrás de la condición de usuario administrador.
- Odontología queda excluida.
- Las rutas de agua están presentes y deben revisarse como módulo activo separado.
- Las rutas de cobros legacy requieren trazabilidad y aislamiento.

### 25.12 Pruebas pendientes específicas

- Recorrer todas las rutas concretas con una sesión autorizada.
- Confirmar cada ruta genérica `GenericFeaturePage`.
- Verificar Owner: branches, warehouses, profile, audit y placeholders.
- Verificar Admin: negocios, usuarios, roles, pagos y facturación.
- Verificar Socket.IO con negocio distinto.
- Verificar sucursales y cajas participantes.
- Ejecutar cobros legacy con parcial/sobrepago/reintento.
- Ejecutar refresh después de revocar sucursal/caja.
- Verificar permisos por acción en empleados, roles y CRM.
- Confirmar recepción de eventos por sucursal y bodega.
- Verificar las variantes `copy` como sin bundle/import dinámico.

## 26. Cuarta fase: cierre integral y trazabilidad final

### 26.1 Alcance consolidado

Esta fase conservó las conclusiones documentadas en las fases 1 a 3 y profundizó los módulos que seguían incompletos:

- Distribución de agua.
- Facturación electrónica y notas de crédito.
- CRM y clientes.
- Empleados, asistencia, nómina y roles.
- Compras, proveedores y gastos.
- Owner y administración.
- Mecanismos de actualización manual y realtime.

Odontología sigue expresamente excluida.

No se ejecutaron pruebas dinámicas, migraciones, escrituras, Git ni consultas de producción.

### 26.2 Consolidación de hallazgos históricos

| Identificador histórico | Estado consolidado | Evidencia actual |
|---|---|---|
| IDON-P1-01 | Confirmado | Socket acepta `businessId` del handshake sin validar membresía. |
| IDON-P1-02 | Confirmado | Configuración fiscal global protegida solo por autenticación. |
| IDON-P1-03 | Confirmado y ampliado | Permisos visuales existen, pero backend no aplica middleware uniforme por acción. Se solapa P2-14. |
| IDON-P1-04 | Pendiente de prueba dinámica | Frontend no valida uniformemente todas las respuestas HTTP críticas. |
| IDON-P1-05 | Confirmado parcialmente | Existe selección de punto, pero no barrera común para todos los endpoints POS. |
| IDON-P1-06 | Requiere prueba dinámica | `POST /api/sales` puede crear una venta pagada simple; las variantes POS tienen mayor trazabilidad. |
| IDON-P1-07 | Confirmado | Rutas de venta divergentes (`/ordenes`, `/sales`, `/pos-general`, `/retail`). |
| IDON-P1-08 | Confirmado | Punto de emisión no es contexto obligatorio uniforme. |
| IDON-P2-01 | Confirmado parcialmente | Hook realtime usa contrato y almacenamiento potencialmente distinto de la sesión activa. |
| IDON-P2-02 | Confirmado | Rooms son por negocio, no por sucursal/caja/bodega. |
| IDON-P2-03 | Confirmado parcialmente | Revocación de sucursal no se revalida en cada solicitud. |
| IDON-P2-04 | Confirmado | Compras usa pool global para transacciones. |
| IDON-P2-05 | Confirmado | Exposición pública y datos personales siguen presentes en rutas identificadas. Se solapa P2-15. |
| IDON-P2-06 | Confirmado | Realtime fragmentado por entidades y páginas. |
| IDON-P2-07 | Confirmado | Controles manuales persistentes en módulos activos. |
| IDON-P2-08 | Confirmado parcialmente | Caché Redis, caché local, polling y state local conviven sin invalidación global uniforme. |
| IDON-P2-09 | Confirmado | Refresh conserva contexto sin revalidar sucursal/caja activa. |
| IDON-P2-10 | Confirmado | CRUD de gastos tiene rutas y responsabilidad duplicadas. |
| IDON-P2-11 | Confirmado | Inventario físico valida stock/bodega pero evento solo se limita a negocio. |
| IDON-P2-12 | Confirmado | Recepción usa idempotencia y cliente dedicado, pero falta invalidación frontend transversal. |
| IDON-P2-13 | Confirmado parcialmente | Cobro legacy puede aplicar un pago sin validar sucursal, caja y saldo de manera uniforme. |
| P3-01 | Confirmado y corregido | Tenant tiene ledger; control-plane no tiene ledger equivalente registrado al arranque. |
| P3-02 | Vigente | Existen archivos heredados y sin referencias. |
| P3-03 | Vigente | Hay variantes `copy`, servicios y páginas antiguas sin depuración. |

Hallazgos nuevos consolidados:

#### IDON-P1-09: Créditos y NC no cumplen el flujo de deuda/saldo/reembolso aprobado

- Estado: confirmado estáticamente.
- Evidencia: `POST /api/einvoicing/credit-notes` crea la NC y actualiza `einvoices` mediante consultas separadas, sin transacción dedicada visible, sin validar el límite tributario por partida ni aplicar primero la deuda soporte.
- Evidencia adicional: `POST /api/einvoicing/credit-notes/:id/apply` solo disminuye `remaining_balance`; no crea una aplicación a `accounts_receivable`, un movimiento de cartera, un pago inmune o un estado de reembolso independiente.
- Impacto: puede divergir la factura, deuda, NC y saldo a favor.
- Causa: NC implementada como tabla de crédito y saldo aislado, sin el modelo completo de aplicación y reembolso definido por T1/T2/T3/F1/F2/F3.
- Corrección: transacción con snapshot fiscal, bloqueo de deuda/NC, aplicación inmutable y reembolso separado.
- Dependencias: facturas, crédito, cartera, pagos, devolución física y caja.
- Verificación: NC parcial, excedente, doble aplicación, reembolso y falla concurrente.

#### IDON-P2-16: Agua puede mostrar stock agregado como disponibilidad de sucursal

- Estado: confirmado estáticamente.
- Evidencia: el overview toma disponibilidad desde `products.stock` y el dashboard la presenta como stock de sucursal.
- Evidencia relacionada: `product_stock` mantiene cantidades por ubicación y `products.stock` es agregado.
- Impacto: una sucursal puede ver inventario de otra ubicación.
- Corrección: consultar `product_stock` filtrado por sucursal/bodega.
- Prueba: productos compartidos en dos bodegas con cantidades distintas.

#### IDON-P2-17: Migración de agua no garantiza el esquema de rutas existentes

- Estado: confirmado estáticamente.
- Evidencia: las tablas antiguas están en el control-plane, las rutas diarias dependen de migraciones tenant/manual y pueden quedar incompletas según el proveedor.
- Impacto: rutas, entregas y asentamientos pueden fallar en tenants ya aprovisionados.
- Corrección: migración core diaria idempotente y verificación post-aprovisionamiento.
- Prueba: crear tenant antiguo sin tablas diarias y ejecutar verificación/migración controlada.

#### IDON-P3-04: Ruta de devolución de agua no valida suficiente la bodega destino

- Estado: confirmado estáticamente.
- Evidencia: `settleRoute` registra `returnWarehouseId` sin validar pertenencia suficiente a sucursal/bodega en la ruta observada.
- Impacto: atribución incorrecta de movimientos y devoluciones.
- Corrección: validar warehouse/branch en cada operación de retorno.
- Prueba: solicitar devolución a una bodega ajena.

### 26.3 Inventario de rutas Owner/Admin

Owner:

- Dashboard: operativo si el propietario tiene acceso y el negocio seleccionado.
- IDON news: usa página compartida; no prueba aislamiento por sí solo.
- Branches y warehouses: endpoints tenant/owner protegidos por control de propietario.
- Emission-points: placeholder registrado, sin operación real confirmada.
- Users y roles: reutilizan páginas de negocio.
- Profile: consulta cuenta y permite actualizar perfil; la selección de negocio consulta `/owner/businesses/:id/account`.
- Reports: placeholder.
- General/SRI: la página SRI es real, pero su configuración global requiere auditoría de autorización.
- Audit: reutiliza la página de auditoría de negocio.
- Retail dashboard: redirige al dashboard owner.

Admin:

- Las 24 rutas usan `AdminLayout` y solo se renderizan si `isAdminUser(user)`.
- Backend: `/api/admin/*` usa `authAdmin` y `adminMiddleware`.
- Negocios, solicitudes, roles, usuarios, módulos, pagos, facturación de plataforma y auditoría tienen operaciones SQL reales.
- El UI administrador no sustituye el control backend.
- No se comprobó dinámicamente que todo endpoint admin tenga validación de estado de sesión y revocación inmediata.

### 26.4 Distribución de agua

Estado funcional: **parcialmente conectado**.

Frontend activo:

- Dashboard de activos retornables.
- Catálogo/configuración.
- Clientes.
- Rutas.
- Bonificaciones.
- Water POS.

Backend:

- `/api/water-distribution` está montado con auth y contexto de negocio.
- Rutas operativas usan `branchContextMiddleware`, excepto overview permite propietario sin sucursal.
- `waterDistributionController` usa transacción dedicada y operaciones relacionadas con balances, stock, pagos, receivables y bonos.
- Venta e factura son operaciones separadas; una factura fallida deja registrada la venta y requiere reintento.
- No se encontró sincronización realtime agua específica; hay un evento browser local `water-distribution:balances-updated` limitado a la pestaña.

Pendientes:

- Disponibilidad por sucursal/bodega.
- Garantía de esquema en tenants antiguos.
- Validación de permiso de agua en backend.
- Validación de warehouse en devoluciones.
- Sincronización entre sesiones.

### 26.5 Facturación electrónica

Estado: **parcial; riesgo alto en NC**.

Conectado:

- Emisión, PDF/XML, reenvío y correo.
- Lista y detalle de facturas.
- Crédito/débito, anulación, remisiones, reportes y retenciones según rutas.
- Limites de correo y locks Redis en reenvíos.

Riesgos:

- NC se crea y modifica en consultas separadas sin transacción visible.
- No se encontró aplicación completa a deuda de factura soporte.
- No se encontró reembolso independiente con autorización, evidencia e idempotencia.
- Pago original no debe considerarse inmutable hasta validar el flujo completo.
- Falta realtime y reconciliación de estados SRI.

### 26.6 CRM y empleados

CRM:

- Clientes tienen CRUD, eventos de socket parcial y hook realtime.
- Segmentos y analítica usan tablas tenant y venta POS/e-invoicing.
- `getDataSource` intenta detectar facturación antes que POS, pero el cálculo principal de estadísticas revisado usa POS directamente.
- Sincronización CRM no está completa para campañas y analítica.

Empleados:

- Gestión CRUD existe.
- Asistencia calcula horas y guarda `worked_hours`.
- Nómina genera previews y guarda estructuras, pero varias operaciones crean tablas bajo demanda.
- Falta middleware uniforme de permiso por acción.
- Nómina, sueldo y asistencia exponen datos sensibles según rol.

### 26.7 Compras, proveedores y gastos

- Proveedores tienen CRUD y histórico de precios.
- Órdenes usan transacciones inadecuadas para la conexión bajo concurrencia.
- Recepciones usan cliente dedicado e idempotencia y son más robustas.
- Todas las recepciones deben continuar apuntando a CENTRAL; esta regla aparece implementada en recepción.
- Gastos tienen rutas duplicadas; los eventos no cubren todas las entidades relacionadas.
- Compras no emitieron un catálogo claro de eventos para proveedores, inventario, movimientos, reportes y cuentas por pagar.

### 26.8 Conteo exacto de controles manuales

Clasificación corregida:

- 67 archivos contienen `title="Actualizar datos"`.
- 55 contienen el título exacto fuera de odontología y sin nombre `copy`.
- De esos 55, 54 tienen un import o referencia detectada en App/businessRoutes y uno, `InventorySuppliersPage.jsx`, no.
- OwnerAccount contiene una variante con texto largo y sí está importado por Owner.
- Resultado conservador: **55 controles manuales activos confirmados fuera de odontología**:
  - 54 páginas/componentes con título exacto y ruta/uso detectado.
  - uno OwnerAccount con texto distinto.
- 8 variantes `copy` no activas detectadas.
- 4 controles de odontología excluidos.

No se contabilizan botones que contienen “Actualizar” como texto de guardar formularios ni acciones equivalentes con otro título.

### 26.9 Matriz de sincronización por entidad

| Entidad | Cambio productor | Backend/evento | Suscriptor frontend | Estado |
|---|---|---|---|---|
| Productos | CRUD producto | `data_changed:products` en algunas rutas | `useRealtimeSync` en páginas determinadas | Parcial |
| Categorías | CRUD categoría | `data_changed:categories` | Hook categorías | Parcial |
| Clientes | CRUD cliente | `data_changed:customers` | Clientes/CRM | Parcial |
| Gastos | CRUD gasto | `data_changed:expenses` | Gastos | Parcial |
| Inventario | Ajuste/físico | `data_changed:inventory` | Hook inventario/reportes | Parcial |
| Movimientos | Ajuste/compra/venta | Sin entidad única transversal | Ninguna central | No cumple |
| Bodegas | CRUD/movimientos | Sin eventos confirmados | Refetch manual | No cumple |
| Transferencias | Crear/aplicar transfer | Sin suscripción transversal | Refetch manual | No cumple |
| Inventario físico | Crear/cerrar/ajustar | `inventory` | Hook | Parcial |
| Proveedores | CRUD/precios | Sin evento consistente | Refetch manual | No cumple |
| Órdenes compra | Crear/aprobar/editar | Sin evento observado | Refetch manual | No cumple |
| Recepciones | Registrar recepción | `data_changed` vía negocio | Hook no confirmado | Parcial |
| Ventas/partidas/pagos | Pos, retail, general u órdenes | `orders`/`order_updated` parcial | Hooks/polling en páginas determinadas | No cumple universalmente |
| Caja/cierres | Apertura/cierre | Sin evento consistente | Refetch manual | No cumple |
| Cartera/cobros | Cobro/pago | Caché financiera, sin Socket | Refetch manual | No cumple |
| Facturas | Emitir/anular/reintentar | Sin evento consistente | Refetch/manual | No cumple |
| NC | Crear/aplicar/emitir | Sin evento consistente | Refetch/manual | No cumple |
| Usuarios/roles | Cambiar usuario/rol | Caché navegación, sin realtime | Refetch/manual | No cumple |
| Sucursales/cajas | Seleccionar/cerrar/revocar | Sin room específica | Interfaz no refleja evento | No cumple |
| Reportes | Dependen de muchas entidades | Caché backend, invalidaciones parciales | Poll/manual | No cumple |
| Notificaciones | Crear/leer | Poll 60 s o REST | Poll/lectura manual | No cumple realtime |
| Agua | Rutas/entregas/cobros | Sin evento backend water | Evento browser local | No cumple entre usuarios |

### 26.10 Arquitectura objetivo de actualización automática

Sin implementar:

1. Backend como autoridad de datos y resultado confirmado.
2. Contrato uniforme con evento, entidad, acción, negocio, sucursal, caja/bodega y versión.
3. Room compuesta por tenant y ámbito autorizado.
4. Validación de membresía y permiso al conectar y al emitir.
5. Suscripciones frontend derivadas de sesión activa y entidad visible.
6. Invalidación central por entidad y dependencias.
7. Refetch local posterior a operación propia después de confirmación HTTP.
8. Refetch de reconciliación al reconectar.
9. Idempotencia para eventos/operaciones críticas.
10. Dedupe de eventos por clave de operación.
11. Separación de snapshot fiscal, operación comercial y devolución física.
12. Sin payload sensible innecesario en eventos.

### 26.11 Estado final consolidado

- Multinegocio: parcial; tenant SQL funciona, socket y contextos necesitan endurecimiento.
- Multisucursal: parcial; asignación existe, revocación y rooms no son uniformes.
- Multicaja: parcial; selección existe, falta middleware global.
- Multiusuario/permisos: parcial; navegación tiene permisos JSON, operaciones backend no tienen matriz uniforme.
- Actualización automática: no cumple integralmente.
- Socket.IO: parcial por negocio; no cumple aislamiento sucursal/caja/bodega ni autorización dinámica.
- Water: parcialmente conectado y con riesgos P2.
- Facturación/NC: parcialmente conectado y con divergencias contra decisiones F/T.
- CRM/empleados: parcialmente conectado; permisos y realtime incompletos.
- Compras/recepción: recepción más robusta que orden de compra.

### 26.12 Conteos finales conservadores

- P1: 9
- P2: 15
- P3: 4

P2-14 y P2-15 no se cuentan como independientes adicionales: se integran a P1-03 y P2-05 respectivamente.
P1-05 y P1-08 siguen relacionados, no se combinan como un único hallazgo.

### 26.13 Pendientes para planificación

1. Crear matriz backend de permisos por acción.
2. Endurecer Socket.IO y revocaciones.
3. Crear middleware de caja.
4. Unificar ventas/POS.
5. Crear transacciones dedicadas en órdenes de compra.
6. Completar NC/deuda/reembolso bajo T1/T2/T3/F1/F2/F3.
7. Definir stock de sucursal/bodega para agua.
8. Completar migración de agua para tenants antiguos.
9. Diseñar catálogo de entidades y events.
10. Añadir tests cross-tenant, cross-branch y cross-cash.
11. Clasificar y retirar variantes heredadas solo después de confirmar imports/bundles.
12. Completar revisión de páginas genéricas, Admin, Owner y módulos no prioritarios según alcance futuro.
