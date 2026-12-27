# 1. Estado actual y brecha de Tesorería

## 1.1 Resumen ejecutivo

El proyecto ya tiene:

- Jornadas y sesiones reales por sucursal y punto de emisión SRI.
- Arqueo/cierre por caja con totales separados por efectivo, transferencia y tarjeta.
- Registro de ventas y cobros por método de pago.
- Registro de ingresos extra por método de pago y sesión.
- Gastos ligados a sucursal y sesión; todavía sin método de pago ni caja central.
- Recepciones de compra con método de pago y abono/cuenta por pagar.
- Pagos de cuentas por cobrar y pagar con método de pago.
- Costo FIFO ya integrado en la consolidación de jornada y reportes de ganancia.
- Permisos accionables y scope por sucursal/owner.

No existe todavía una caja central/tesorería reusable:

- No se encontró una tabla `cash_central_boxes`, `cash_central_movements`, `treasury` o equivalente.
- Las `warehouses` central/sucursal son bodegas de inventario, no cajas de dinero.
- No existe una caja central por sucursal ni caja general del negocio.
- No existe histórico centralizado de movimientos de dinero independiente de cada caja SRI.
- No existe conciliación general de tesorería con saldo inicial, movimientos por método y diferencias.

## 1.2 Cajas, sesiones y cierres

### Esquema DDL

El provisionador crea la jornada:

- `cash_register_journals` incluye `branch_id`, `journey_date`, `status`, `roster`, `snapshot`, `idempotency_key`, timestamps y llave única por sucursal/fecha.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1724-1747`.

También crea la apertura:

- `cash_register_openings` tiene conteo por denominación, `total_efectivo`, `monto_banca`, `total_inicial`, `observaciones`, `journey_id`, `branch_id` y `emission_point_id`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1751-1779`.

La sesión de caja:

- `cash_register_sessions` liga `journey_id`, `branch_id`, `emission_point_id`, usuario, estado, apertura, cierre y montos.
- Tiene índice único de una sola sesión abierta por punto de emisión.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1782-1809`.
- Los `pos_orders` y `pos_payments` reciben relaciones `session_id` y `journey_id` por FKs idempotentes.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1810-1839`.

El cierre:

- `cash_register_closing` separa contado/sistema/diferencia por efectivo, transferencia y tarjeta.
- También guarda órdenes, extras, gastos, totales y valores netos.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1849-1884`.

El roster de participantes:

- `cash_register_journal_participants` congela cajas participantes y registra `pending/closed/failed/excluded`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1888-1913`.

### Servicios y ruta

- `getOrCreateJourney` crea/recupera la jornada por sucursal y fecha y congela el roster de puntos activos:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashJournalService.js:19-96`.
- `assertCashSessionMayOpen` impide abrir puntos fuera del roster o con sesión abierta:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashJournalService.js:99-154`.
- `bindSessionToParticipant` relaciona sesión, jornada y punto:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashJournalService.js:156-178`.
- `markParticipantClosed` marca cierre y excluye cajas sin sesión abierta:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashJournalService.js:180-238`.
- `consolidateJourney` bloquea por jornada, descuenta stock FIFO y marca órdenes como procesadas:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashJournalService.js:240-430`.
- `/opening` crea jornada y sesión:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\cashRegister.js:2523-2690`.
- `/closing` calcula sistema por efectivo, transferencia y tarjeta y marca el participante cerrado:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\cashRegister.js:1081-1570`.
- `/consolidate-journey` permite consolidar/reintentar la jornada:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\cashRegister.js:1804-1850`.

Conclusión: CAJA-01 ya tiene jornada, sesión, apertura, cierre, roster e idempotencia. El cierre sí consolida stock FIFO, pero no mueve dinero a una caja central independiente.

## 1.3 Dinero que entra y sale

### Ventas POS

- `pos_payments` guarda método, monto, referencia, sesión y estado.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1570-1593`.
- La ruta de cierre suma ventas por método y cobros de cartera:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\cashRegister.js:1180-1306`.
- La ruta también considera extras por método y gastos de sesión:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\cashRegister.js:1292-1305`.

### Ingresos extra y retiros

- `incomes_extras` tiene `payment_method`, `cash_session_id`, sucursal y punto:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1918-1940`.
- `cash_drawer_movements` registra `drawer_open`, retiros pendientes/cancelados, gasto, ingreso extra y método.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:3622-3666`.
- `createCashDrawerAction` acepta ingreso extra solo con `cash/card/transfer` y reserva sesión:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\cashRegister.js:34-130`.

### Gastos

- `expenses` tiene sucursal, sesión de caja, punto de emisión, categoría y creación; no tiene método de pago ni caja central.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:3574-3620`.
- `expense_categories` está activa y las rutas requieren `accounting.expenses`, `purchases.history` o `purchases.categories`:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\expenses.js:1-22`
  y `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\expensesCategoriesRoutes.js:1-80`.
- `createExpense` valida sucursal, crea el gasto y lo enlaza por sucursal, pero no registra método/caja:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\controllers\expenseController.js:307-340`.

### Cartera/cobros

- `accounts_receivable` tiene sucursal, punto y sesión.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:2776-2815`.
- `receivable_payments` tiene método, referencia, usuario, notas y sesión:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:2838-2866`.
- `registerPayment` valida método, monto, saldo, idempotencia y sesión:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\services\receivableService.js:395-590`.

### Compras y recepción

- `purchase_receipts` ya tiene `payment_method`, `payment_reference` y `paid_at`:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:3070-3088`.
- La recepción permite pago ahora, abono parcial o cuenta por pagar:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\purchaseReceipts.js:804-940`.
- Los pagos registrados en cuenta por pagar usan `accounts_payable_payments.payment_method`:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:3756-3765`.
- El endpoint manual de pago a proveedor registra método, monto y referencia:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\accountingPayable.js:260-310`.
- Falta ligar la recepción/pago a una caja central y, salvo en la sesión/caja de origen, no existe sucursal/caja explícita en `accounts_payable_payments`.

## 1.4 Bodegas, sucursales y puntos

- `branches`: sucursal con código/nombre/estado.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:633-645`.
- `warehouses`: tipos `CENTRAL`, `SUCURSAL`, `ADICIONAL`; el central no tiene sucursal.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:648-692`.
- `emission_points`: puntos SRI asociados a sucursal:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:800-808`.
- No existe una entidad de caja central en este esquema.

## 1.5 Permisos y features

Existen features relevantes:

- `pos.cash_register`: apertura/cierre de caja.
- `accounting.expenses`: gastos.
- `accounting.receivable`: cartera.
- `accounting.payable`: cuentas por pagar.
- `suppliers.receiving`: recepción.
- `purchases.history` y `purchases.categories`.
- `reports.*` y `accounting.balance`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrations\seeds\seed-features.sql:18-62`, `:133-147`.

No existe una feature identificada de caja central/tesorería/conciliación. El middleware ya permite owner bypass y valida acciones por feature/permisos:

- `requireAnyFeatureAction` y `requireFeatureAction`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\middleware\requireFeatureAction.js:80-155`.

## 1.6 Frontend actual

Rutas visibles:

- Caja/Historial: `/app/pos/pos.cash_register` → `PosCashRegisterHistoryPage`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform\src\routes\businessRoutes.jsx:187-193`.
- Cartera: `/app/accounting/accounting.receivable`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform\src\routes\businessRoutes.jsx:483-497`.
- Recepción: `/app/suppliers/suppliers.receiving`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform\src\routes\businessRoutes.jsx:677-683`.
- Gastos: `/app/purchases/purchases.history`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform\src\routes\businessRoutes.jsx:713-720`.
- Reportes de ganancias: `/app/reports/reports.profit`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform\src\routes\businessRoutes.jsx:385-391`.

La auditoría de caja consulta aperturas, cierres y sesiones:

- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\PosCashRegisterHistoryPage.jsx:240-330`.

El cierre obtiene resumen por sesión y ventas por método:

- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\PosCashRegisterPage.jsx:200-260`.

Gastos todavía captura sucursal y categoría, sin caja central/método en el formulario observado:

- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\ExpensesHistory.jsx:250-320`.

Pagos a proveedores ya presentan método:

- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\AccountingPayablePage.jsx:251-360`.

Recepción permite pago ahora/abono/cuenta por pagar, pero el método efectivo se fija por defecto en el payload actual:

- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\SuppliersReceiving.jsx:1120-1195`.

El reporte avanzado obtiene ganancias FIFO y muestra costo/ganancia neta:

- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\ReportsAdvancedPage.jsx:209-275`.

## 1.7 FIFO y utilidad

- `consumeFifoLots` consume lotes FIFO por bodega y calcula costo promedio:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\services\fifoService.js:4-62`.
- `getOrderProfit` compara venta contra costo FIFO:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\services\fifoService.js:240-275`.
- `getPeriodProfit` descuenta gastos operativos:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\services\fifoService.js:278-310`.
- El reporte `/reports` calcula ganancia bruta y neta:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\reportsRoutes.js:1000-1048`.
- El detalle `/reports/profit-detail` retorna costo y lotes usados:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\reportsRoutes.js:1078-1300`.

## 1.8 Qué ya sirve

1. Cierres de caja por método y sesión.
2. Consolidación FIFO de ventas cerradas.
3. Cobros de cartera con método y sesión.
4. Gastos asociados a sucursal/sesión.
5. Recepciones con pago/abono/cuenta por pagar.
6. Reporte de utilidad neta con costo FIFO y gastos.

## 1.9 Qué falta

1. Caja central de sucursal y caja general.
2. Movimiento central único por ingreso/egreso/traslado.
3. Vinculación de gastos, retiros, recepciones y pagos a caja central.
4. Reglas explícitas de caja central por método.
5. Histórico central acumulado.
6. Conciliación central y diferencias por caja/método.
7. Utilidad central correlacionada por sucursal/caja.
8. Permiso/feature específica de tesorería.
9. Realtime dedicado a tesorería.
10. Migración controlada para tenants existentes.

