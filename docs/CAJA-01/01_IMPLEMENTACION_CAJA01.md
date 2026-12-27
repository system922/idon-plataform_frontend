# CAJA-01 — Caja y punto de emisión

## Alcance

Se implementó el cierre individual sin descuento de inventario, la jornada
consolidada por sucursal, el roster congelado y el middleware de caja.
No se ejecutó SQL, no se accedió a la BD y no se ejecutó build.

## Evidencia de inspección

### Tablas reales

- `src/db/functions/provision_business_tenant.sql:1318-1341` define
  `cash_register_journals`: `branch_id`, `journey_date`, estado
  `pending/running/completed/failed`, `roster`, `snapshot`, `idempotency_key`,
  fechas y unicidad por sucursal/fecha.
- `src/db/functions/provision_business_tenant.sql:1345-1373` define
  `cash_register_openings`: conteo de efectivo, `journey_id`, sucursal y punto.
- `src/db/functions/provision_business_tenant.sql:1376-1403` define
  `cash_register_sessions`: `journey_id`, sucursal, punto, usuario, estado,
  apertura/cierre y unicidad de una sola sesión abierta por punto.
- `src/db/functions/provision_business_tenant.sql:1408-1443` define
  `cash_register_closing`: cierre individual, montos/diferencias,
  `journey_id`, sucursal y punto.
- `src/db/functions/provision_business_tenant.sql:1447-1471` define
  `cash_register_journal_participants`: cierre, sesión, punto, usuario, estado
  `pending/closed/failed/excluded` y unicidad por jornada/punto.

### Estado previo observado

- `src/routes/cashRegister.js:192-620` cerraba caja e incluía directamente el
  descuento FIFO de las órdenes pagadas.
- `src/routes/cashRegister.js:780-1000` permitía reprocesar inventario después
  del cierre mediante `/process-inventory`.
- `src/routes/cashRegister.js:1383-1490` abría sesiones sin vincular todas las
  aperturas a la jornada ni congelar un roster.
- `src/routes/auth.js:401-509` selecciona punto de emisión y valida que el punto
  pertenezca a la sucursal.
- `src/middleware/auth.js:24-40` coloca `branchId` y `emissionPointId` en
  `req.user`.
- `src/routes/salesRouter.js:77-105`,
  `src/routes/posGeneral.js:116-240`,
  `src/routes/ordenes.js:41-132`,
  `src/routes/retail.js:16-196` registraban ventas sin exigir sesión abierta
  común.
- `src/services/fifoService.js:13-84` descontaba FIFO y creaba movimientos de
  venta.
- `src/services/inventoryStockService.js:209-267` ya ofrece `applyMovement`
  canónico con bodega/sucursal y movimiento trazable.
- `src/routes/einvoicing.js:379-425` crea notas de crédito y solo actualiza
  crédito/factura; no contiene movimiento de inventario.
- `src/routes/cashRegister.js:1143-1222` ya bloqueaba la reversión histórica
  manual de movimientos de venta.

## Cambios aplicados

### Servicio de jornada

`src/services/cashJournalService.js`:

- obtiene o crea jornada por `(branch_id, journey_date)`;
- congela el roster con los puntos de emisión activos al abrir la primera caja;
- inserta participantes en `cash_register_journal_participants`;
- no modifica el roster si la jornada ya existe;
- marca el participante cerrado con cierre y sesión;
- calcula si todas las cajas del roster están cerradas/excluidas;
- bloquea la consolidación con un advisory lock por tenant/sucursal/fecha;
- usa `status pending/running/completed/failed`;
- usa `idempotency_key` durable por sucursal/fecha;
- un journal `completed` devuelve el resultado previo;
- un journal `running` rechaza una segunda consolidación;
- un journal `failed` admite reintento controlado.

`src/services/cashJournalService.js:18-96` congela el roster con puntos activos
de emisión; no usa otra tabla administrativa como fuente.

`src/services/cashJournalService.js:160-280` consolida ventas pagadas/draft con
cuenta por cobrar al inventario de la sucursal.

### Cierre individual C1

`src/routes/cashRegister.js:192-495` ahora:

- registra el cierre individual;
- cierra la sesión asociada;
- marca el participante cerrado;
- no llama directamente a `changeProductStock`, FIFO ni descuento de ventas;
- cuando todas las cajas del roster están cerradas, llama a la consolidación;
- conserva `process_inventory=false` como forma de desactivar consolidación
  individual, sin inventar flujo alterno.

`src/routes/cashRegister.js:695-745` ofrece reintento de jornada.

`src/routes/cashRegister.js:748-752` deshabilita `/process-inventory` como
proceso individual: la consolidación ocurre por la última caja del roster.

### Apertura C2

`src/routes/cashRegister.js:1355-1440`:

- valida sucursal activa;
- valida punto activo perteneciente a la sucursal;
- obtiene/crea la jornada;
- inserta la apertura y sesión con `journey_id`;
- una edición administrativa posterior no reemplaza `cash_register_journals.roster`.

### Middleware de caja

`src/middleware/cashContext.js:1-72` valida:

- punto de emisión en JWT;
- punto activo;
- pertenencia a sucursal activa;
- sesión abierta abierta por el usuario;
- sesión de caja en la sucursal/punto actuales.

Sin punto o sesión abierta devuelve 403/409.

### Rutas protegidas

- `POST /api/sales` — `src/routes/salesRouter.js:78`
- `POST /api/pos-general/orders` — `src/routes/posGeneral.js:117`
- `POST /api/ordenes` — `src/routes/ordenes.js:42`
- `POST /api/ordenes/:id/pay-items` — `src/routes/ordenes.js:563`
- `POST /api/retail/orders` — `src/routes/retail.js:17`
- Pagos legacy/cuentas por cobrar:
  `src/routes/accountingReceivable.js:10,13,22`
- `POST /api/pos/cash-register/closing` —
  `src/routes/cashRegister.js:192`

Las rutas de lectura, cocina e impresión no se bloquearon con sesión de caja
porque no registran cobros/ventas.

## C1/C1-R/C2

### C1

- El cierre individual solo registra montos y sesión cerrada.
- La consolidación se ejecuta una vez al completar todos los participantes.
- Las ventas se descartan desde `pos_orders` y se descuentan mediante
  `applyMovement` en una bodega `SUCURSAL` activa de la sucursal.
- FIFO se consume en la misma transacción y no se crea el movimiento FIFO
  duplicado desde el flujo directo de cierre.
- `completed` evita duplicados; `running` bloquea concurrentes; `failed`
  conserva diagnóstico y permite reintento.

### C1-R

- Devoluciones antes de consolidación deben quedar asociadas a caja/jornada
  mediante el flujo contable existente; no existe una tabla/endpoint específico
  auditado que aplique automáticamente stock.
- Después de consolidación no se reabre la jornada.
- Las notas de crédito no incrementan inventario automáticamente
  (`src/routes/einvoicing.js:379-425`).
- Una devolución física posterior requiere movimiento físico/reconciliación
  trazable, no retorno automático por NC.
- `/revert-inventory` continúa bloqueado con 409
  (`src/routes/cashRegister.js:1143-1222`) y no permite reversión histórica.

### C2

- El roster se congela al crear la jornada.
- Cambios posteriores en puntos activos no alteran `roster` ni participantes.
- Solo los puntos presentes en el roster pueden completar su cierre.

## Idempotencia y concurrencia

- Advisory lock PostgreSQL por tenant/sucursal/fecha.
- Lock Redis previo en cierre individual por usuario/fecha:
  `src/routes/cashRegister.js:243-251`.
- Única clave de jornada por sucursal/fecha:
  `cash_register_journals(branch_id, journey_date)`.
- Única clave de idempotencia parcial:
  `idempotency_key` único.
- Única sesión abierta por punto:
  `cash_register_sessions.emission_point_id`.

## Archivos modificados

- `src/middleware/cashContext.js`
- `src/services/cashJournalService.js`
- `src/routes/cashRegister.js`
- `src/routes/salesRouter.js`
- `src/routes/posGeneral.js`
- `src/routes/ordenes.js`
- `src/routes/retail.js`
- `src/routes/accountingReceivable.js`
- `test/cash-journal-context.test.js`

## Decisiones pendientes

1. **Múltiples bodegas SUCURSAL:** el flujo falla si no existe exactamente una
   bodega `SUCURSAL` activa para la sucursal. Esto evita fallback y no impone
   cardinalidad única. ❓ Falta una decisión aprobada para asignar una bodega
   concreta a punto/caja o para elegirla en la consolidación.
2. **Migración de sesión/jornada:** el provisioner incluye `journey_id` en
   aperturas/sesiones/cierres, pero `00010-cash-register-sessions.sql` solo
   crea sesiones sin `journey_id`. ❓ Confirmar si el provisioner/migración final
   garantiza esta columna en tenants existentes antes de despliegue.
3. **Estado de efectivo en devoluciones:** no se decidió si una devolución
   posterior modifica efectivo inmediato, se registra como reconciliación o
   requiere autorización separada. El comportamiento implementado no modifica
   inventario ni efectivo por NC automáticamente.

## Validación

- `node --check` pasó para servicio, middleware y rutas modificadas.
- `node --test test/cash-journal-context.test.js`: 5/5 pasaron.
- `git diff --check`: pasó.
- No se ejecutó SQL ni se accedió a la BD.
- No se ejecutó build.

## Checklist runtime

- [ ] Una caja: el cierre individual no modifica `product_stock` ni genera
      movimiento; la última caja consolida una vez.
- [ ] Varias cajas: solo el último participante completo dispara consolidación.
- [ ] Dos cierres concurrentes producen una sola consolidación.
- [ ] Reintentar la consolidación no duplica movimientos ni descuentos.
- [ ] Una consolidación fallida queda `failed` y reanuda sin duplicados.
- [ ] Editar puntos/cajas durante jornada no cambia el roster congelado.
- [ ] Venta POS sin punto o sesión abierta devuelve 403/409.
- [ ] Punto revocado/inactivo devuelve 403.
- [ ] Devolución antes de consolidación queda trazada a caja/jornada.
- [ ] Devolución después de consolidación no reabre jornada ni incrementa stock
      por NC.
- [ ] NC registra solo crédito contable/fiscal y no inventario.
- [ ] Reintento con cierre completado devuelve el mismo snapshot.
