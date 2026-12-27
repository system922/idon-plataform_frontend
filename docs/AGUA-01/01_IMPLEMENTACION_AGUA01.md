# AGUA-01 — Distribución de agua

## Alcance y restricciones

Se endureció el módulo de distribución de agua sobre las reglas de stock por
ubicación, caja, cartera, permisos y eventos. No se ejecutó SQL ni se accedió a
la base de datos. No se modificó el esquema ni se inventaron columnas/tablas.

## Evidencia de inspección

### Stock y bodegas

- `src/routes/waterDistribution.js:50-91` exponía rutas sin permisos ES-02 ni
  middleware de caja.
- `src/controllers/waterDistributionController.js:299-344` validaba bodega activa
  y pertenencia a sucursal y luego invocaba `changeProductStock`.
- `src/controllers/waterDistributionController.js:764-805` valida una bodega
  solicitada contra sucursal; `:837-884` lee stock desde `product_stock`.
- `src/controllers/waterDistributionController.js:1995-2050`,
  `:2068-2128`, `:2169-2456` y `:3670-3850` contienen entradas/salidas de
  envases y devoluciones.
- `src/services/inventoryStockService.js:209-259` ya concentra movimientos,
  reconciliación y bloqueo por ubicación.
- Las consultas anteriores no usan `products.stock` en las rutas listadas.

### Finanzas

- `src/controllers/waterDistributionController.js:560-643` insertaba pagos
  directamente en `receivable_payments` y actualizaba la cuenta por cobrar.
- `src/controllers/waterDistributionController.js:3870-3913` insertaba directamente
  la deuda de ventas de agua.
- `src/controllers/waterDistributionController.js:455-474` era otra creación
  directa de cuenta por cobrar para cargos de envase.
- `src/services/receivableService.js:48-126` y `:315-405` ofrecen balance y pago
  centralizados con locks e idempotencia.

### Caja y permisos

- `src/middleware/cashContext.js:1-69` exige sucursal, punto activo y sesión
  abierta.
- Las features reales incluyen `core.dashboardactivos_retornables`,
  `inventory.products`, `accounting.receivable`, `routes.planning`,
  `routes.history` y `pos.sales`
  (`src/db/migrations/seeds/seed-features.sql:9,18,31,61,185-188`).
- No existe una feature específica llamada `water.*` o `agua.*`.

### Provisioner

- El bloque consolidado crea Agua cuando el módulo `activos_retornables` está
  activo (`src/db/functions/provision_business_tenant.sql:776-930`,
  `:1196-1240`).
- Crea contenedores, configuración, balances, rutas, entregas, items, bonificaciones,
  venta Water POS y movimientos de envase.
- El provisioner también crea las dependencias POS compartidas por `pos` o
  `activos_retornables`.
- Las migraciones históricas 00006-00011 siguen como referencia histórica; no
  son necesarias para un tenant nuevo que recibe el provisioner consolidado.

### Eventos

- `src/socket.js:268-300` ofrece rooms de negocio, sucursal y punto.
- Antes del cambio el controlador no emitía los sockets de agua; la integración
  nueva usa `emitToBranch` y `emitToEmissionPoint`.

## Cambios aplicados

### Stock por sucursal/bodega

- `changeProductStockAtWarehouse` ahora usa
  `inventoryStockService.applyMovement` con `branchId` y bodega validada
  (`src/controllers/waterDistributionController.js:299-344`).
- Las entradas usan movimiento `return`; las salidas usan
  `adjustment_out`.
- Los movimientos se trazan por `water_distribution`,
  bodega, sucursal y usuario.
- Las consultas de contenedores filtran `product_stock` por bodega activa,
  sucursal y tipo `SUCURSAL/ADICIONAL`; no consultan `products.stock`.
- No se usa CENTRAL como fallback.

### Devoluciones y retornos

- Devolución directa y liquidación de ruta exigen `warehouseId`.
- `changeLinkedProductStock` resuelve el producto asociado y pasa la bodega al
  servicio central.
- El servicio rechaza bodega inexistente/inactiva, ajena o fuera de sucursal.
- `water_container_movements` conserva bodega, cliente, envase, tipo y cantidad.

### Finanzas CT-01A

- `src/services/receivableService.js:256-300` recibió
  `createReceivable` central para fuentes no POS.
- `waterDistributionController` usa `createReceivable` para cargos de envase y
  ventas de agua.
- Los cobros de ruta usan `receivableService.registerPayment` dentro de la
  transacción existente (`src/controllers/waterDistributionController.js:560-643`).
- Se eliminaron las inserciones directas de `receivable_payments` y la actualización
  duplicada de `paid_amount/balance` en el cobro de ruta.
- Los pagos conservan key idempotente derivada de cuenta, monto, método y orden.

### Caja CAJA-01

- `POST /api/water/routes/:routeId/collect` y
  `POST /api/water/sales` usan `cashContextMiddleware`
  (`src/routes/waterDistribution.js:89-91`).
- El middleware exige punto activo en sucursal y sesión abierta.

### Permisos ES-02

- Dashboard/configuración: `core.dashboardactivos_retornables`.
- Contenedores/bodegas: `inventory.products`.
- Balances/cobros: `accounting.receivable`.
- Rutas: `routes.planning` / `routes.history`.
- Venta/cobro POS: `pos.sales`.

### Eventos ES-03

- `emitWaterChange` genera `eventId`, emite a sucursal y punto de emisión,
  y usa payload mínimo (`src/controllers/waterDistributionController.js:250-260`).
- Eventos post-transacción para retorno, baja, liquidación, cobro, venta y
  bonificación.
- No se emitió evento antes de commit.

## Archivos modificados

- `src/routes/waterDistribution.js`
- `src/controllers/waterDistributionController.js`
- `src/services/receivableService.js`
- `test/water-agua.test.js`

## Decisiones ❓

1. **Feature Agua dedicada:** no existe `water.*`. Se aplicaron las features
   reales más cercanas. Falta aprobar una feature específica de distribución,
   rutas de Agua o cobros/cartera de Agua.
2. **Lectura sin bodega:** el agregado de contenedores sin filtro suma bodegas
   activas `SUCURSAL/ADICIONAL` de la sucursal seleccionada y no incluye
   CENTRAL. No se encontró fallback central.
3. **Cobros de caja legacy:** la ruta ya posee middleware de caja para cobro
   y venta, pero no todas las operaciones financieras del controlador usan el
   contexto de sesión en su contrato interno. Se recomienda bloquear runtime
   con la regla vigente CAJA-01.
4. **Provisioner histórico:** los tenants antiguos dependen de migraciones
   00006-00011; los tenants nuevos usan el provisioner consolidado. No se
   detectó una dependencia faltante de Agua en el bloque consolidado.

## Validación ejecutada

```text
node --test test/water-agua.test.js test/receivable-service.test.js test/inventory-stock-location.test.js test/cash-journal-context.test.js
22 tests passed, 0 failed
```

Pasaron chequeos de sintaxis y `git diff --check`. No se ejecutó SQL, migración,
build ni acceso real a base de datos.

## Checklist runtime

- [ ] Consultar stock con sucursal y bodega; verificar que no aparece stock de otra sucursal.
- [ ] Intentar devolución con bodega CENTRAL, ajena o inactiva: debe rechazar 409/400.
- [ ] Confirmar entradas/salidas solo por bodega y movimientos trazables.
- [ ] Cobrar venta de Agua; verificar `accounts_receivable` y `receivable_payments`
  creados por CT-01A.
- [ ] Repetir cobro con misma key: no debe duplicar pagos ni movimientos.
- [ ] Operar venta/cobro sin punto/sesión: 403/409.
- [ ] Verificar rooms de sucursal/punto/negocio y `eventId` post-COMMIT.
- [ ] Crear tenant nuevo con módulo `activos_retornables`: verificar tablas de Agua
  sin ejecutar migraciones 00006-00011.
- [ ] Confirmar que no hay lecturas de `products.stock` ni fallback CENTRAL.
