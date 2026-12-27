# 5. Plan de implementación

## Fase 1 - DDL y migraciones

### Objetivo

Crear las estructuras base de caja central, movimientos, transferencias y conciliación sin alterar el comportamiento actual.

### Archivos backend exactos

- `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql`
  - Cajas/jornadas existentes inician en `1724`.
  - Agregar creación de cajas centrales cerca de las tablas CAJA-01.
- `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrations\tenant\core\00036-water-distributor-bonus-config.sql`
  - No tocar; solo confirmar que queda fuera de esta migración.
- Nuevo: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrations\tenant\core\00037-treasury-cash-central.sql`
- Nuevo control-plane: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrations\control-plane\NNNN-treasury-features.sql`

### Dependencias

- Migración global de features antes de activar rutas.
- Migraciones tenant después de que existan branches, jornadas y tablas contables.

### Criterios de aceptación

- Negocio nuevo crea caja BUSINESS y estructura central.
- Tenant existente puede ejecutar migración sin columnas duplicadas.
- Métodos nuevos solo aceptan `cash/card/transfer/other`.
- Las tablas propuestas tienen índices/idempotencia.
- La migración puede ejecutarse dos veces sin error.

### Riesgos y mitigación

- Duplicar datos legacy: usar `ADD COLUMN IF NOT EXISTS` y backfill solo cuando exista una llave verificable.
- Diferencias de tipos: usar UUID/texto según fuente real y no convertir IDs sin validación.
- Migración parcial: ejecutar tenant en transacción y registrar operación antes de actualizar roles.

### Pruebas

- Unitarias: helpers de normalización de métodos.
- Sintaxis: `node --check` en migrador/control-plane.
- Staging: crear tenant nuevo y tenant legado; verificar idempotencia.

## Fase 2 - Servicio de caja central

### Objetivo

Crear el servicio único para cajas, movimientos, transferencias, saldos y conciliaciones.

### Archivos exactos

- Nuevo: `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashCentralService.js`
- Nuevo: `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashCentralService.test.js`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\utils\transaction.js`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\utils\databaseRetry.js`

### Funciones mínimas

- `resolveBox`
- `registerIncome`
- `registerExpense`
- `registerWithdrawal`
- `registerTransfer`
- `getBalance`
- `getMovements`
- `createReconciliation`
- `confirmReconciliation`

### Criterios de aceptación

- Misma `idempotency_key` devuelve el mismo movimiento sin duplicar.
- Caja BUSINESS no acepta sucursal obligatoria como caja operativa.
- Caja SUCURSAL agrupa puntos de emisión de la sucursal.
- Transferencia crea dos movimientos opuestos.
- Saldo por método nunca baja de cero salvo ajuste autorizado.

### Riesgos

- Eventos simultáneos pueden duplicar movimientos.
- Mitigación: locks por caja + índice único de idempotencia.
- Error entre servicio y tablas origen.
- Mitigación: registrar todo dentro de la misma transacción.

### Pruebas

- Unitarias: ingresos, egresos, transferencias, saldos, idempotencia, anulación.
- Concurrencia: dos solicitudes con la misma llave.
- Staging: caja sucursal, caja business y permisos.

## Fase 3 - Integración automática C1

### Objetivo

Ingresar a caja central los cierres consolidados por método.

### Archivos exactos

- `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\cashRegister.js`
  - cierre: `1081-1570`
  - consolidación: `1804-1840`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashJournalService.js`
  - consolidación: `240-430`
- Nuevo: `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashCentralService.js`

### Criterios de aceptación

- Cada `closing_id/payment_method` crea exactamente un movimiento.
- No modifica FIFO ni `inventory_movements`.
- Método legacy se normaliza a cash/card/transfer/other.
- Reintento C1 no duplica movimiento central.
- El cierre queda marcado como central-posted.

### Riesgos

- Consolidación FIFO falla después de cerrar caja.
- Mitigación: separar commits de inventario y tesorería con estados explícitos.
- Cierres parciales de jornada.
- Mitigación: usar cierre consolidado y caja central solo después del roster completo.

### Pruebas

- Unitarias: normalización y idempotencia por cierre/método.
- Runtime: cerrar una caja, consolidar, verificar un movimiento por método.
- Reintento C1: reenviar consolidación y validar cantidad/IDs.

## Fase 4 - Integración con egresos e ingresos operativos

### Objetivo

Ligar gastos, retiros, recepciones, pagos a proveedor y cobros de cartera.

### Archivos exactos

- `C:\Users\JEFFERSON\idon-plataform_backend\src\controllers\expenseController.js:307-340`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\expenses.js`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\cashRegister.js`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\services\receivableService.js:395-590`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\purchaseReceipts.js:804-940`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\accountingPayable.js:260-310`

### Criterios de aceptación

- Gasto/retiro exige caja central y método.
- Recepción con pago/abono exige caja central solo si hay monto pagado.
- Cobro cartera crea ingreso central por método.
- Pago proveedor crea egreso central por método.
- Cada integración usa idempotencia propia.
- Una operación no resta caja dos veces si ya existe movimiento origen.

### Riesgos

- Gastos legacy sin método/caja.
- Mitigación: backfill conservador y bloqueo solo en nuevas operaciones.
- Pago parcial proveedor/cartera.
- Mitigación: validar saldo antes de registrar movimiento.

### Pruebas

- Unitarias: gasto, retiro, abono, cobro cartera, pago proveedor.
- Integración: rollback transaccional si falla movimiento central.
- Runtime: confirmar saldo por método después de cada operación.

## Fase 5 - API, permisos y realtime

### Objetivo

Exponer `/api/treasury/*`, features ES-02 y eventos realtime.

### Archivos exactos

- Nuevo: `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\treasuryRoutes.js`
- Nuevo: `C:\Users\JEFFERSON\idon-plataform_backend\src\services\cashCentralService.js`
- Nuevo: `C:\Users\JEFFERSON\idon-plataform_backend\src\middleware\requireTreasuryScope.js`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\middleware\requireFeatureAction.js:80-155`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrations\seeds\seed-features.sql:54-62`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\config\realtimeCatalog.js`
- `C:\Users\JEFFERSON\idon-plataform_backend\src\socket.js`

### Endpoints

- `GET /api/treasury/boxes`
- `POST /api/treasury/boxes`
- `PATCH /api/treasury/boxes/:boxId`
- `POST /api/treasury/movements`
- `GET /api/treasury/movements`
- `POST /api/treasury/movements/:movementId/void`
- `POST /api/treasury/transfers`
- `GET /api/treasury/reconciliations`
- `POST /api/treasury/reconciliations`
- `POST /api/treasury/reconciliations/:id/confirm`
- `GET /api/treasury/reconciliation/branch/:branchId`
- `GET /api/treasury/reconciliation/business`

### Permisos

- `treasury.boxes`
- `treasury.movements`
- `treasury.reconcile_branch`
- `treasury.reconcile_business`

### Criterios

- Cajero no accede a caja general ni otra sucursal.
- Owner/admin/contador/tesorero ven general según permisos.
- Realtime actualiza movimientos y conciliaciones.

### Pruebas

- Unitarias: scope owner, sucursal, cajero y contador.
- Endpoint: 403, 404, validación y idempotencia.
- Realtime: evento por negocio/sucursal.

## Fase 6 - Frontend

### Objetivo

Crear pantallas compactas para cajas, movimientos y conciliaciones.

### Archivos exactos

- Nuevo: `C:\Users\JEFFERSON\idon-plataform\src\pages\business\TreasuryBoxesPage.jsx`
- Nuevo: `C:\Users\JEFFERSON\idon-plataform\src\pages\business\TreasuryMovementsPage.jsx`
- Nuevo: `C:\Users\JEFFERSON\idon-plataform\src\pages\business\TreasuryReconciliationPage.jsx`
- Nuevo: `C:\Users\JEFFERSON\idon-plataform\src\pages\business\TreasuryBusinessReconciliationPage.jsx`
- Nuevo: `C:\Users\JEFFERSON\idon-plataform\src\styles\TreasuryPages.css`
- `C:\Users\JEFFERSON\idon-plataform\src\routes\businessRoutes.jsx`
- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\ExpensesHistory.jsx`
- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\AccountingPayablePage.jsx`
- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\AccountingReceivablePage.jsx`
- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\SuppliersReceiving.jsx`
- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\PosCashRegisterPage.jsx`
- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\ReportsAdvancedPage.jsx`
- `C:\Users\JEFFERSON\idon-plataform\src\pages\business\ReportProfitPage.jsx`

### Pantallas

- Cajas: crear/editar/activar central business/sucursal.
- Movimientos: filtros caja/sucursal/método/tipo/fecha.
- Conciliación sucursal: método por fila y diferencia.
- General: sucursales comparadas y utilidad FIFO.
- Detalle: ventas, costo FIFO, gastos y diferencia central.

### Criterios

- Un solo flujo de selección sucursal/caja/método.
- Botones deshabilitados sin caja/método/saldo.
- Error visible sin navegación silenciosa.
- Owner/admin puede seleccionar negocio.
- Cajero no puede cambiar de sucursal/caja fuera de su contexto.

### Pruebas

- Unitarias de render y filtros.
- Runtime por rol.
- Responsive escritorio/tablet/móvil.

## Fase 7 - E2E, staging y puesta en marcha

### Objetivo

Validar todo el flujo económico sin romper caja/FIFO/SRI/compras.

### Escenarios

1. Apertura y cierre C1.
2. Entrada automática por método.
3. Gasto con caja/método.
4. Pago a proveedor.
5. Recepción con abono y cuenta por pagar.
6. Cobro de cartera.
7. Transferencia sucursal ↔ business.
8. Conciliación por sucursal y general.
9. Reintento e idempotencia.
10. Anulación/reverso sin recalcular FIFO dos veces.

### Checklist

- Migración tenant exitosa.
- Migración tenant existente sin columna duplicada.
- Features públicas y permisos asignados.
- Cierres C1 no duplican ingresos.
- Cajas centrales no afectan stock.
- Facturas/SRI permanecen iguales.
- Reporte utilidad/FIFO mantiene fórmula.
- Gasto y recepción no duplican egreso.
- Transferencia produce dos movimientos.
- Realtime no deja datos obsoletos.
