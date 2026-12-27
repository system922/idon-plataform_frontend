# COMP-01 + REC-01 — Compras, proveedores y recepciones

## Alcance y restricciones

Se refactorizaron las escrituras de órdenes de compra para usar un cliente
dedicado y se fortaleció la recepción para bloquear sobre-recepciones,
requerir una bodega CENTRAL activa y aplicar los movimientos de producto por
`inventoryStockService.applyMovement`. No se ejecutó SQL ni se accedió a una
base de datos. No se modificó el esquema ni se añadieron columnas o tablas.

## Evidencia de inspección

### Estado inicial de las rutas

- Antes del cambio, `src/routes/purchaseOrders.js` ejecutaba `BEGIN`/`COMMIT`/
  `ROLLBACK` mediante el helper global `query` en la creación y edición (líneas
  590-668 y 706-844 en la versión inspeccionada). Ese helper ejecuta
  `pool.query`, por lo que las sentencias no quedaban ligadas a una conexión
  reservada.
- `src/routes/purchaseReceipts.js:626-668` ya reservaba un cliente, persistía
  la clave y el hash de la solicitud, y retornaba la respuesta previamente
  guardada o un 409 si la clave se reutilizaba con otro payload.
- Antes del cambio, las recepciones de productos invocaban
  `changeProductStock` y después insertaban manualmente otro registro en
  `inventory_movements` (`src/routes/purchaseReceipts.js:104-145` en la versión
  inspeccionada). La recepción de materias primas utiliza el movimiento propio
  `raw_material_movements` y `changeRawMaterialStock`
  (`src/routes/purchaseReceipts.js:148-180`).
- El número de recepción se genera a partir del último `receipt_number`
  (`src/utils/orderNumberGenerator.js:11-40`); la ruta serializa ese proceso
  con un advisory lock (`src/routes/purchaseReceipts.js:722` en la versión
  actual). El generador de órdenes ahora recibe el query del cliente
  transaccional (`src/utils/orderNumberGenerator.js:45-70`).

### Esquema real inspeccionado

- `warehouses` define `id`, `code`, `name`, `type`, `branch_id` y `active`;
  restringe `type` a `CENTRAL`, `SUCURSAL` y `ADICIONAL`
  (`src/db/functions/provision_business_tenant.sql:444-468`). El índice
  parcial permite una sola CENTRAL (`:475-479`).
- `purchase_orders` contiene número, tipo, estado, fechas, notas, creador y
  timestamps; no contiene `supplier_id` ni una clave de idempotencia
  (`src/db/functions/provision_business_tenant.sql:2230-2250`).
- Los ítems comerciales tienen `product_id`, `quantity` y `received_qty`
  (`src/db/functions/provision_business_tenant.sql:2261-2293`); los ítems
  manufacturados relacionan producto, receta, materia prima, cantidades y
  recibidos (`:2298-2339`).
- La relación disponible entre proveedor e ítem está en
  `purchase_order_item_suppliers`: tiene `supplier_id`, referencias
  `item_comm_id`/`item_man_id`, costos, cantidad y `received_qty`
  (`src/db/functions/provision_business_tenant.sql:2349-2380`). No hay
  `supplier_id` en la orden ni se encontró en las rutas activas una operación
  previa de asignación proveedor-ítem.
- `purchase_receipts` almacena `purchase_order_id`, `supplier_id`,
  `destination_warehouse_id`, estado y total; el trigger de guardia de bodega
  está declarado en `src/db/functions/provision_business_tenant.sql:2391-2437`.
- `purchase_receipt_requests` tiene `request_key` primaria, orden, `payload_hash`,
  respuesta y timestamps (`src/db/functions/provision_business_tenant.sql:2445-2455`).
- `inventory_movements` tiene producto, tipo, cantidad, costo, referencias,
  notas, aplicado y bodega; no declara `branch_id` ni `user_id`
  (`src/db/functions/provision_business_tenant.sql:1633-1655`). `product_stock`
  admite ubicación por sucursal o bodega (`:1669-1692`).
- Los features existentes son `suppliers.receiving` y `purchases.orders`
  (`src/db/migrations/seeds/seed-features.sql:135-142`). Los eventos pueden
  emitirse al room del negocio mediante `emitToBusiness`
  (`src/socket.js:268-273`).

## Cambios realizados

### COMP-01 — Órdenes de compra

- `src/routes/purchaseOrders.js:518-595`: creación con
  `runInTransaction`, cliente reservado, advisory lock para la numeración,
  validación de productos/cantidades y creación de cabecera e ítems en la misma
  transacción.
- `src/routes/purchaseOrders.js:599-728`: edición con `FOR UPDATE` sobre la
  orden e ítems, validación de estado y cambios en una transacción.
- `src/routes/purchaseOrders.js:731-804`: cambio de estado con lock de orden y
  validación de transición.
- Las eliminaciones de ítems/órdenes también bloquean la orden y operan dentro
  de una transacción (`src/routes/purchaseOrders.js:807-894`).
- Se añadieron `requireFeatureAction('purchases.orders', ...)` a las rutas de
  escritura (`src/routes/purchaseOrders.js:521,602,734,810,868`).
- `src/services/purchaseValidation.js:8-63` valida productos activos, cantidades,
  materias primas y la pertenencia de materia prima a receta.
- `src/utils/transaction.js:4-25` centraliza `BEGIN`/`COMMIT`/
  `ROLLBACK` en el mismo `getClient()` y siempre libera el cliente. El
  conector se puede inyectar en pruebas.
- `src/utils/orderNumberGenerator.js:45-70` permite usar el mismo cliente
  reservado al generar el número de orden.

### REC-01 — Recepciones

- `src/routes/purchaseReceipts.js:530-721` conserva la transacción dedicada y
  el registro idempotente, bloquea orden e ítems y rechaza cantidades por encima
  de lo pendiente.
- `src/services/purchaseValidation.js:65-78` requiere exactamente una bodega
  CENTRAL activa; no existe fallback a otra bodega.
- `src/routes/purchaseReceipts.js:104-122` aplica el ingreso de productos por
  `applyMovement`, usando explícitamente `allowCentral: true`, referencia de
  recepción y un solo movimiento de inventario. La creación del lote FIFO sigue
  en el mismo cliente/transacción (`src/routes/purchaseReceipts.js:1210-1235`).
- `src/services/inventoryStockService.js:209-259` propaga `allowCentral` y
  actualiza stock por ubicación, movimiento y agregado. El agregado ahora suma
  ubicaciones por bodega y por sucursal (`:143-183`), para no perder stock de
  sucursales al reconciliar una recepción CENTRAL.
- Las materias primas siguen la ruta existente `changeRawMaterialStock` +
  `raw_material_movements` dentro de la misma transacción
  (`src/routes/purchaseReceipts.js:148-180,1240-1255`).
- Se valida que el proveedor esté activo en el esquema tenant y se consulta el
  vínculo proveedor-ítem correspondiente al tipo de ítem. Si el vínculo no
  existe, se crea y se asocia a la partida recibida
  (`src/routes/purchaseReceipts.js:762-771,1064-1186`).
- La clave idempotente se persiste en `purchase_receipt_requests`; la misma
  clave y hash devuelve el resultado previo y una clave con otro payload
  devuelve 409 (`src/routes/purchaseReceipts.js:642-672`,
  `src/services/purchaseValidation.js:116-129`).
- Después de `COMMIT`, se emite `data_changed` con un `eventId` común para
  `purchase_receipts`, `purchase_orders`, `inventory`, `movements`, `suppliers`
  y `reports` (`src/routes/purchaseReceipts.js:1303-1325`).
- Se añadieron permisos `suppliers.receiving` para crear, actualizar y borrar
  recepciones (`src/routes/purchaseReceipts.js:459-466,530-535,1353-1360`).

## Pruebas

Pruebas dirigidas ejecutadas, sin BD real:

```text
node --test test/purchase-validation.test.js test/inventory-stock-location.test.js
15 tests passed, 0 failed
```

También pasaron `node --check` para las rutas, servicios, utilidades y pruebas
modificadas. `git diff --check` no reportó errores en los archivos objetivo.

La suite prueba cliente/transacción/rollback, validación de producto y
cantidades, bodega CENTRAL, proveedor inactivo, sobre-recepción, consulta del
vínculo proveedor-ítem, idempotencia y reconciliación de stock por bodega y
sucursal. No se ejecutaron pruebas HTTP ni integración PostgreSQL.

## Archivos modificados

- `src/routes/purchaseOrders.js`
- `src/routes/purchaseReceipts.js`
- `src/services/inventoryStockService.js`
- `src/services/purchaseValidation.js` (nuevo)
- `src/utils/orderNumberGenerator.js`
- `src/utils/transaction.js`
- `test/inventory-stock-location.test.js`
- `test/purchase-validation.test.js` (nuevo)

## Decisiones ❓ y límites del modelo

1. **Idempotencia COMP-01:** `purchase_orders` no tiene clave idempotente ni
   existe una tabla de solicitudes de creación/actualización. No se agregó una
   columna ni tabla sin autorización. La numeración se serializa, pero los
   reintentos HTTP de creación/edición no tienen garantía durable de
   deduplicación.
2. **Proveedor por orden / N-05:** el provisioner no almacena proveedor en la
   orden y el flujo activo no asigna proveedores a sus ítems antes de recibir.
   La recepción valida proveedor activo, que la partida pertenezca a la orden y
   persiste la relación concreta `purchase_order_item_suppliers`; cuando no
   existe relación previa, el proveedor recibido se convierte en el vínculo.
   Falta definir si el negocio debe rechazar todo proveedor no preasignado y
   habilitar una operación existente de preasignación. No se inventó una ruta.
3. **Campos de trazabilidad de movimientos:** el esquema declarado de
   `inventory_movements` no incluye `branch_id` ni `user_id`; la recepción
   conserva `warehouse_id`, `reference_type` y `reference_id`, los campos
   existentes.

## Checklist runtime

- [ ] Confirmar que el tenant tiene activos los features `purchases.orders` y
  `suppliers.receiving`, y permisos ES-02 para los roles que operan compras.
- [ ] Crear/editar y cambiar estado de una orden; verificar rollback y
  concurrencia de actualizaciones sobre una misma orden.
- [ ] Intentar recibir en tenant sin bodega CENTRAL activa: debe responder 409,
  sin alternativa ni cambio de stock.
- [ ] Confirmar recepción parcial y completa; verificar que nunca supera lo
  pendiente y que `destination_warehouse_id` sea la CENTRAL.
- [ ] Repetir recepción con la misma `Idempotency-Key` y payload: debe devolver
  respuesta previa; cambiar payload conservando clave: debe responder 409.
- [ ] Verificar que la recepción crea un movimiento único, un lote FIFO y que
  `products.stock` coincide con la suma de `product_stock` por bodega/sucursal.
- [ ] Verificar que los seis eventos solo se emiten tras confirmar la
  transacción y comparten `eventId`.
- [ ] Resolver las decisiones ❓ de deduplicación de órdenes y preasignación de
  proveedores antes de declarar cobertura completa de COMP-01/N-05.
