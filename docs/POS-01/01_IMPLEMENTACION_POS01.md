# POS-01 — Unificación ventas/POS

## Alcance

Se creó un caso de uso central de venta y se integraron las rutas POS principales.
No se ejecutó SQL, no se accedió a la BD y no se ejecutó build.

## Evidencia de inspección

### Backend

- `src/routes/salesRouter.js:77-105` creaba una venta pagada sin partidas ni
  pagos.
- `src/routes/posGeneral.js:116-240` creaba orden, partidas y pagos con lógica
  local.
- `src/routes/ordenes.js:41-132` creaba órdenes pendientes sin pagos.
- `src/routes/retail.js:16-196` duplicaba orden, partidas y pagos.
- `src/db/functions/provision_business_tenant.sql:1098-1146` define
  `pos_orders`, sucursal, punto y estado local.
- `src/db/functions/provision_business_tenant.sql:1151-1174` define
  `pos_order_items`.
- `src/db/functions/provision_business_tenant.sql:1177-1191` define
  `pos_payments`.
- `src/middleware/cashContext.js:1-72` valida punto activo y sesión abierta.
- `src/services/receivableService.js:193-365` registra y concilia cartera.
- `src/routes/einvoicing.js:216-228` emite facturas después de la venta; el
  estado tributario permanece separado de `pos_orders.status`.

### Frontend

- `src/pages/business/PosCheckoutPage.jsx:840-1118` usa la operación actual de
  cobro por ítems y valida respuestas parciales.
- `src/pages/business/PosRetailPage.jsx:930-1055` crea venta desde `/retail/orders`.
- `src/pages/business/PosGeneralPage.jsx:819-956` crea venta/abono a crédito;
  crea la orden y luego crea la cuenta por cobrar en endpoints separados.
- `src/pages/business/PosGeneralPage.jsx:1120-1149` usa
  `/pos-general/orders` y ahora valida `res.ok`.
- `src/config/api.js:347-376` expone `fetchWithAuth` con `ok/status/json`,
  pero el frontend debe comprobar explícitamente `res.ok`.

## Servicio central

`src/services/saleService.js` implementa `createSale` con:

- validación de sucursal, punto y sesión previa por middleware;
- partidas no vacías y cantidades positivas;
- precios/totales calculados en backend;
- pagos contado, mixto y crédito;
- cuenta por cobrar para la porción a crédito mediante CT-01A;
- inserción transaccional de orden, partidas y pagos inmediatos;
- estado local `paid` o `draft` separado del estado tributario;
- idempotencia persistida en `pos_orders.notes` sin alterar esquema.

Una venta con crédito no duplica esa porción en `pos_payments`; solo se registra
la porción inmediata en `pos_payments` y el saldo en cartera.

## Integración backend

- `/api/sales`: delega en `createSale` y devuelve 201 solo después de COMMIT.
- `/api/pos-general/orders`: delega en `createSale`.
- `/api/ordenes`: delega en `createSale`.
- `/api/retail/orders`: delega en `createSale`.

Todas mantienen compatibilidad con respuestas que incluyen `id`,
`order_number`, `items`, `total`, `payments`, `creditAmount`, `receivable` e
`idempotent`.

Las rutas usan `requireFeatureAction('pos.sales', 'create')`.

## Atomicidad e idempotencia

- Cada operación usa `BEGIN/COMMIT/ROLLBACK` dedicado.
- Ninguna ruta devuelve 2xx antes de confirmar el COMMIT.
- Una orden, sus partidas y pagos inmediatos se insertan juntas.
- Crédito usa `createReceivableForSale` dentro de la misma transacción.
- No se ejecuta descuento de inventario: la consolidación C1 de caja conserva
  el stock hasta cerrar la última caja del roster.
- Si existe `Idempotency-Key`, se guarda un prefijo hash en `pos_orders.notes`.
- Misma clave/payload devuelve la orden previa; payload distinto devuelve 409.

## Frontend

- Retail: agrega `Idempotency-Key` y valida `res.ok` antes de imprimir o limpiar.
- POS General: agrega `Idempotency-Key` a venta normal y crédito; interpreta
  respuestas 400/403/409/500 con el mensaje del backend.
- Pos Checkout conserva su flujo de cobro existente y ya valida varias
  respuestas; `pay-items` y el cierre de efectivo ahora pasan por un validador
  HTTP antes de continuar. No se hizo una migración total del cobro por ítems.

## Archivos modificados

- `src/services/saleService.js`
- `src/services/receivableService.js`
- `src/routes/salesRouter.js`
- `src/routes/posGeneral.js`
- `src/routes/ordenes.js`
- `src/routes/retail.js`
- `src/pages/business/PosRetailPage.jsx`
- `src/pages/business/PosGeneralPage.jsx`
- `src/pages/business/PosCheckoutPage.jsx`
- `test/sale-service.test.js`

## Decisiones pendientes

1. **Idempotencia durable:** no existe columna dedicada en `pos_orders`;
   se usa `notes` como compatibilidad. ❓ Recomendado migrar una columna
   `idempotency_key` y un índice único.
2. **Pagos mixtos:** `pos_payments` puede contener varios registros por método,
   pero no existe una tabla de desglose unificada. El contrato actual mantiene
   esa estructura existente.
3. **Checkout por ítems:** `PosCheckoutPage` modifica una orden existente
   mediante `/pay-items`; debe migrarse completamente a `createSale` solo si se
   aprueba crear una nueva venta por comensal, no una venta pagada parcial.

## Validación

- `node --check` pasó para servicios y rutas backend modificadas.
- `node --test test/sale-service.test.js test/receivable-service.test.js`:
  10/10 pasaron.
- `git diff --check`: pasó.
- No se ejecutó SQL ni se accedió a la BD.
- No se ejecutó build.

## Checklist runtime

- [ ] Venta sin partidas devuelve 400.
- [ ] Pagos que no suman el total devuelve 400.
- [ ] Venta contado crea orden, partidas y pagos.
- [ ] Venta mixta crea pagos inmediatos y deuda crédito.
- [ ] Venta crédito crea cuenta por cobrar, sin pago inmediato duplicado.
- [ ] Fallo intermedio hace rollback total.
- [ ] Sin caja/punto activa devuelve 403/409.
- [ ] Reintento con misma clave/payload no crea otra venta.
- [ ] Reintento con clave/payload distinto devuelve 409.
- [ ] Solo el último cierre consolida inventario.
- [ ] El frontend no limpia carrito ni imprime tras 400/403/409/500.
- [ ] Factura/fiscalización ocurre después del 2xx local de la venta.
