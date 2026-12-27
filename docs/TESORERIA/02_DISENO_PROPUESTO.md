# 2. Diseño propuesto de Tesorería / Caja Central

## 2.1 Principios

1. Reutilizar CAJA-01 como origen de ventas, apertura/cierre y método de cobro.
2. No modificar el ledger contable existente salvo columnas mínimas de trazabilidad.
3. Registrar caja central como ledger append-only.
4. Toda operación económica crea movimientos de caja central idempotentes.
5. Sucursal y método deben ser explícitos en los movimientos.
6. Inventario/FIFO se conserva separado de tesorería.
7. Transferencias crean un egreso en origen y un ingreso en destino, nunca saldo neto directo.
8. Caja central BUSINESS: una caja global sin sucursal, visible a owner/admin/tesorero/contador según permisos.
9. Caja central SUCURSAL: una por sucursal, agrupa los puntos de emisión de esa sucursal.
10. El cierre C1 alimenta automáticamente caja central por método, idempotente por `(closing_id, payment_method)`, sin descontar stock FIFO desde tesorería.
11. Los métodos oficiales son `cash`, `card`, `transfer` y `other`; métodos históricos se normalizan al ingreso.
12. Gastos y retiros obligan caja central + método.
13. Retiro usa subtipo; depósitos/traslados se modelan aparte.
14. La caja acumulativa se concilia por jornada diaria y por período.

## 2.2 Modelo propuesto

### 2.2.1 `cash_central_boxes`

Una caja central por sucursal y opcionalmente una caja central general.

Campos:

- `id UUID PRIMARY KEY`
- `branch_id INTEGER NULL REFERENCES branches(id)`
- `scope_type VARCHAR(16) NOT NULL` = `branch` o `business`
- `code VARCHAR(30) NOT NULL`
- `name VARCHAR(150) NOT NULL`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `opening_date DATE NULL`
- `opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0`
- `created_by UUID NULL`
- `created_at TIMESTAMPTZ NOT NULL`
- `updated_at TIMESTAMPTZ NOT NULL`

Índices:

- único por `(branch_id, code)`
- único parcial de una caja general por tenant: `WHERE scope_type = 'business'`
- índice por `(is_active, branch_id)`

Regla propuesta: una caja `branch` requiere `branch_id`; una caja `business` debe tener `branch_id NULL`.

### 2.2.2 `cash_central_movements`

Ledger append-only.

Campos:

- `id UUID PRIMARY KEY`
- `box_id UUID NOT NULL REFERENCES cash_central_boxes(id)`
- `branch_id INTEGER NOT NULL REFERENCES branches(id)`
- `direction VARCHAR(10) NOT NULL` = `in`/`out`
- `payment_method VARCHAR(20) NOT NULL` = `cash/card/transfer/other`
- `amount NUMERIC(14,2) NOT NULL CHECK amount > 0`
- `movement_type VARCHAR(40) NOT IN` = `journey_close`, `sale_payment`, `receivable_payment`, `expense`, `withdrawal`, `purchase_payment`, `transfer_in`, `transfer_out`, `adjustment`, `opening`
- `status VARCHAR(20) NOT NULL` = `posted/voided/pending`
- `source_type VARCHAR(60) NOT NULL`
- `source_id UUID NULL`
- `reference_number VARCHAR(100) NULL`
- `journey_id UUID NULL REFERENCES cash_register_journals(id)`
- `session_id UUID NULL REFERENCES cash_register_sessions(id)`
- `closing_id INTEGER NULL REFERENCES cash_register_closing(id)`
- `receivable_id INTEGER NULL`
- `purchase_receipt_id UUID NULL`
- `expense_id INTEGER NULL`
- `transfer_id UUID NULL`
- `user_id UUID NULL`
- `notes TEXT NULL`
- `idempotency_key VARCHAR(100) NULL`
- `created_at TIMESTAMPTZ NOT NULL`
- `voided_at TIMESTAMPTZ NULL`
- `voided_by UUID NULL`

Índices:

- `(box_id, created_at DESC)`
- `(branch_id, payment_method, created_at DESC)`
- `(source_type, source_id)`
- `(journey_id, session_id)`
- único parcial por `idempotency_key`.

### 2.2.3 `cash_central_transfers`

- `id UUID PRIMARY KEY`
- `source_box_id UUID NOT NULL`
- `destination_box_id UUID NOT NULL`
- `branch_id INTEGER NOT NULL`
- `payment_method VARCHAR(20) NOT NULL`
- `amount NUMERIC(14,2) NOT NULL`
- `status VARCHAR(20)` = `draft/completed/voided`
- `reference_number VARCHAR(100)`
- `user_id UUID`
- `source_movement_id UUID`
- `destination_movement_id UUID`
- `idempotency_key VARCHAR(100)`
- `completed_at TIMESTAMPTZ`
- `created_at TIMESTAMPTZ`

### 2.2.4 `cash_central_reconciliations`

- `id UUID PRIMARY KEY`
- `box_id UUID NOT NULL`
- `branch_id INTEGER NOT NULL`
- `scope_type VARCHAR(16)` = `journey/daily/period/closing`
- `period_from TIMESTAMPTZ NOT NULL`
- `period_to TIMESTAMPTZ NOT NULL`
- `opening_balance NUMERIC(14,2)`
- `expected_balance NUMERIC(14,2)`
- `counted_balance NUMERIC(14,2)`
- `difference NUMERIC(14,2)`
- `status VARCHAR(20)` = `draft/confirmed/adjusted`
- `notes TEXT`
- `confirmed_by UUID`
- `confirmed_at TIMESTAMPTZ`
- `created_at TIMESTAMPTZ`

### 2.2.5 `cash_central_reconciliation_methods`

- `id UUID PRIMARY KEY`
- `reconciliation_id UUID`
- `payment_method VARCHAR(20)`
- `opening_amount NUMERIC(14,2)`
- `expected_amount NUMERIC(14,2)`
- `counted_amount NUMERIC(14,2)`
- `difference NUMERIC(14,2)`

## 2.3 Columnas nuevas en tablas existentes

La implementación futura debe mantener compatibilidad sin duplicar datos:

### Gastos

En `expenses`:

- `payment_method VARCHAR(20) NULL`
- `cash_central_box_id UUID NULL`
- `central_movement_id UUID NULL`
- `reference_type VARCHAR(40) NULL`
- `reference_id UUID NULL`
- `cash_session_id UUID` ya existe.

Mientras no se migre, el frontend debe requerir caja/método solo si la operación lo decide; no modificar comportamiento legacy sin aprobación.

### Recepciones

En `purchase_receipts`:

- `cash_central_box_id UUID NULL`
- `central_movement_id UUID NULL`
- ya existe `payment_method`, `payment_reference` y `paid_at`.

En `accounts_payable_payments`:

- `cash_central_box_id UUID NULL`
- `central_movement_id UUID NULL`
- ya existe `payment_method`, `reference_number`.

### Cuentas por cobrar

En `receivable_payments`:

- ya existe `payment_method`, `session_id`, `reference_number`.
- agregar `cash_central_box_id UUID NULL`
- agregar `central_movement_id UUID NULL`
- agregar `branch_id INTEGER NULL` si no se deriva siempre de la cuenta.

### POS

En `pos_payments`:

- ya existe `payment_method`, `session_id`.
- agregar `cash_central_box_id UUID NULL`
- agregar `central_movement_id UUID NULL`

### Cierres

En `cash_register_closing`:

- ya existen diferencias por efectivo, tarjeta y transferencia.
- agregar `cash_central_box_id UUID NULL`
- agregar `central_consolidation_movement_ids JSONB NULL`
- agregar `central_posted_at TIMESTAMPTZ NULL`
- agregar `central_post_status VARCHAR(20) NULL`

## 2.4 Integración backend

### Servicio `cashCentralService`

Funciones propuestas:

- `resolveBox({ scope, branchId })`.
- `registerIncome({ boxId, branchId, method, amount, sourceType, sourceId, journeyId, sessionId, closingId, userId, idempotencyKey })`.
- `registerExpense({ boxId, branchId, method, amount, sourceType, sourceId, expenseId, userId, idempotencyKey })`.
- `registerTransfer({ sourceBoxId, destinationBoxId, branchId, method, amount, userId, idempotencyKey })`.
- `getBalance({ boxId, branchId, method, from, to })`.
- `getMovementHistory({ boxId, branchId, method, from, to, paging })`.
- `createReconciliation({ boxId, periodFrom, periodTo, countedByMethod })`.
- `confirmReconciliation({ reconciliationId })`.
- `getBranchReconciliation({ branchId, from, to })`.
- `getBusinessReconciliation({ from, to })`.

### Integraciones

#### Cierre de jornada C1

Implementación aprobada:

- Al terminar el cierre y consolidar la jornada, leer los totales por método de `cash_register_closing`.
- Crear movimientos `journey_close` hacia la caja central de sucursal correspondiente.
- Cada método genera un movimiento separado.
- Idempotencia obligatoria por `(closing_id, payment_method)`.
- El stock FIFO sigue siendo responsabilidad exclusiva de `consolidateJourney`.

#### Gastos

- Crear gasto y movimiento central en la misma transacción.
- Método obligatorio.
- Caja central de sucursal obligatoria salvo que se configure caja business explícita.
- Dirección `out`.
- Método del gasto.
- Caja central seleccionada.
- La caja central no debe deducirse dos veces por `cash_drawer_movements`/gasto legacy.

#### Cuentas por cobrar

- Cada `receivable_payment` puede crear ingreso central por método.
- Usar `session_id`, sucursal y cuenta como trazabilidad.
- Idempotencia por pago existente.

#### Recepción de compra

- Cuando hay pago inmediato o abono, crear egreso central por método.
- Caja central obligatoria solo si existe pago inmediato/abono.
- Vincular `purchase_receipt_id`, proveedor y cuenta por pagar.

#### Pago a proveedor

- `accounts_payable_payments` crea egreso central.
- Debe validar caja, método, monto y saldo de cuenta.

#### Retiro

- Crear egreso central `withdrawal` con `withdrawal_subtype`.
- Subtipos aprobados: `owner_withdrawal`, `bank_deposit`.
- Si aplica traslado entre cajas, usar `cash_central_transfers`; no representar el traslado como egreso/ingreso manual simple.

## 2.5 Endpoints propuestos

### Cajas

- `GET /api/treasury/boxes?branchId=&scope=`
- `POST /api/treasury/boxes`
- `PATCH /api/treasury/boxes/:boxId`

### Movimientos

- `POST /api/treasury/movements`
- `GET /api/treasury/movements?boxId=&branchId=&method=&from=&to=`
- `POST /api/treasury/movements/:movementId/void`

Request de ingreso/egreso:

```json
{
  "boxId": "uuid",
  "branchId": 1,
  "direction": "in",
  "paymentMethod": "cash",
  "amount": 100.25,
  "movementType": "expense",
  "sourceType": "expense",
  "sourceId": "123",
  "referenceNumber": "G-001",
  "notes": "Pago de servicio",
  "idempotencyKey": "uuid"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "movementId": "uuid",
    "boxId": "uuid",
    "balanceAfter": 1250.25,
    "idempotent": false
  }
}
```

### Traslados

- `POST /api/treasury/transfers`
- `GET /api/treasury/transfers?...`

### Conciliación

- `POST /api/treasury/reconciliations`
- `GET /api/treasury/reconciliations/:id`
- `POST /api/treasury/reconciliations/:id/confirm`
- `GET /api/treasury/reconciliations/branch/:branchId?from=&to=`
- `GET /api/treasury/reconciliations/business?from=&to=`

## 2.6 Fórmulas

Por caja/método:

`saldo esperado = saldo inicial + ingresos - egresos`

Por caja total:

`saldo esperado = suma de métodos`

Por conciliación:

`diferencia = contado - esperado`

Por cierre C1:

`entradas central sucursal por método = cierre por método`

Por utilidad:

- Ventas netas = cobros pagados/ventas cobradas - devoluciones y NC aplicadas.
- Utilidad neta = ventas netas - costo FIFO - gastos totales de sucursal una sola vez.

Ventas netas para utilidad:

`ventas netas = cobros POS pagados + cobros cartera aplicados - devoluciones/anulaciones pertinentes`

Utilidad propuesta (pendiente definición exacta):

`utilidad neta = ventas netas - costo FIFO - gastos`

Donde ya existe:

- costo FIFO por `inventory_movements.unit_cost` y lotes FIFO.
- gastos por `expenses`.

El sistema ya calcula `ganancia_neta = ganancia_bruta - gastos` en reportes:
`C:\Users\JEFFERSON\idon-plataform_backend\src\routes\reportsRoutes.js:1004-1048`.

## 2.7 Permisos

Se recomienda añadir módulo o feature:

- `treasury.boxes`
- `treasury.movements`
- `treasury.reconcile_branch`
- `treasury.reconcile_business`

Acciones:

- owner/admin: lectura y conciliación general.
- caja operativa: movimientos solo sucursal.
- cajero: solo su caja/sesión, sin conciliación general.
- contador/admin financiero: conciliación general según rol.

Owner debe seguir con bypass actual de `requireFeatureAction`.

## 2.8 Frontend

Pantallas propuestas:

- `/app/treasury/boxes`
- `/app/treasury/movements`
- `/app/treasury/reconciliation`

Si se necesita un layout general owner:

- `/owner/treasury/reconciliation?businessId=...`

Componentes:

- selector sucursal/caja/método.
- formulario compacta de ingreso/egreso/traslado.
- tabla de movimientos con saldo acumulado.
- conciliación por método.
- detalle de ventas con lotes FIFO.
- badges por diferencia positiva/negativa.

Integraciones:

- Gastos: agregar método y caja.
- Recepción: agregar método y caja si paga al recibir.
- Pago a proveedor: agregar caja.
- Cobro cartera: caja derivada de sesión o seleccionada.
- Cierre: vista de consolidación a caja central.

## 2.9 Realtime

Reutilizar `emitRealtimeOperation` y ampliar el catálogo con:

- `treasury`: `treasury`, `central_cash`, `movements`, `reconciliation`

Eventos sugeridos:

- `treasury_movement_posted`
- `treasury_transfer_completed`
- `treasury_reconciliation_confirmed`
- `cash_journey_central_posted`

Emitir por negocio y sucursal, no solo por caja SRI.

## 2.10 Riesgos

1. Idempotencia: cierre reintentado no debe duplicar movimiento central.
2. Doble restar: gasto y retiro del cajón no deben restar caja central y caja SRI dos veces sin un modelo común.
3. Sesiones cerradas: movimientos históricos no pueden cambiar caja/sucursal.
4. Reversiones/anulaciones: caja central debe registrar reverso explícito.
5. Métodos múltiples: sumas y diferencias deben normalizar nombres históricos.
6. Caja general: límites de conciliación por sucursal.
7. Transferencias: par de movimientos y estado atomizado.
8. FIFO: consolidación puede consumir lotes una sola vez por idempotencia.
9. SRI: movimiento no debe alterar comprobantes ni emitir comprobantes fiscales.

