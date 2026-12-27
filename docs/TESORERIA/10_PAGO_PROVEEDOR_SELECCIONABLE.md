# Pago de proveedor desde caja BUSINESS o sucursal

## Inspección previa

- El backend monta `/api/purchase-receipts`, `/api/accounting-payable` y `/api/treasury` en `src/app.js:264-267`.
- `src/routes/purchaseReceipts.js:844` crea la recepción, la cuenta por pagar y el abono/pago inicial en una transacción; `src/routes/purchaseReceipts.js:592` registra pagos posteriores a la recepción. El PATCH de estado ya no permite saldarla sin pago.
- `src/routes/accountingPayable.js:275` registra el pago del proveedor, el egreso central y la actualización del saldo en una transacción.
- `src/routes/treasuryRoutes.js:195` expone las opciones de origen de pago, respetando `treasury.boxes:read` y el alcance de sucursal.
- `src/services/cashCentralService.js:163` valida la caja seleccionada; `:421` registra el egreso; `:592` calcula el saldo y `:636` rechaza saldo insuficiente por método.
- `src/db/migrations/tenant/core/00037-treasury-cash-central.sql:11` define `cash_central_boxes` (UUID, `branch_id`, `scope_type`, `opening_balance`); `:44` define `cash_central_movements` (incluye `branch_id`, método, dirección, origen e idempotencia); `:184-192` añade `cash_central_box_id` y `central_movement_id` a recepciones y además `branch_id` a pagos a proveedor. `00038-treasury-payment-selection.sql:4-41` añade `purchase_receipts.accounts_payable_id` y `accounts_payable_payments.idempotency_key`.
- Frontend: `SuppliersReceiving.jsx:101` ofrece el pago posterior; `:264` presenta el origen para pago/abono al recibir y `:1222` arma la solicitud. `AccountingPayablePage.jsx:253` contiene el modal, la selección del origen y la clave de idempotencia.
- La consulta de opciones requiere `treasury.boxes:read`, además del permiso normal para operar recepción/pagos. Si el rol carece de esa lectura, la UI mostrará el error del API y no permitirá completar el pago desde el selector.

## Selección y consulta

Las pantallas de recepción y cuentas por pagar permiten seleccionar:

- **Caja central BUSINESS:** sucursal nula.
- **Caja central de sucursal:** requiere escoger sucursal y caja activa.

`GET /api/treasury/payment-options?scope=business|branch&branchId=...` devuelve cajas centrales activas con sus saldos por método y, para una sucursal, los puntos de emisión activos junto con su disponibilidad operativa. Requiere `treasury.boxes:read` y respeta el alcance de sucursal.

Ejemplo de respuesta (campos de balance resumidos):

```json
{
  "boxes": [{
    "id": "uuid-de-la-caja",
    "branch_id": 12,
    "scope_type": "branch",
    "code": "BR-01",
    "name": "Caja sucursal",
    "is_active": true,
    "opening_balance": "50.00",
    "balance": {
      "byMethod": {
        "cash": { "opening": 50, "income": 100, "expense": 20, "balance": 130 },
        "card": { "opening": 0, "income": 0, "expense": 0, "balance": 0 },
        "transfer": { "opening": 0, "income": 0, "expense": 0, "balance": 0 },
        "other": { "opening": 0, "income": 0, "expense": 0, "balance": 0 }
      },
      "totalBalance": 130
    }
  }],
  "emissionPoints": [{
    "id": 1, "code": "001", "description": "Punto de emisión",
    "is_default": true, "active": true, "available": true
  }]
}
```

En pagos desde sucursal la interfaz compara el monto con el saldo del método elegido y bloquea el envío si no alcanza. El backend repite la validación dentro de la transacción, después de bloquear la caja central. El saldo por método se calcula con el saldo inicial existente (solo efectivo) más movimientos centrales publicados.

## Contratos de pago

### Crear recepción con pago o abono

`POST /api/purchase-receipts` acepta en el cuerpo:

```json
{
  "cash_central_scope": "branch",
  "branch_id": 12,
  "cash_central_box_id": "uuid-de-la-caja",
  "supplier_groups": []
}
```

La selección de nivel superior aplica a los pagos de la recepción; se aceptan también `cash_central_scope`, `branch_id` y `cash_central_box_id` por grupo. Cada pago crea una fila de `accounts_payable_payments` y, si la caja existe, un egreso `purchase_payment` en la misma transacción. El movimiento lleva el `branch_id` de la caja o `NULL` para BUSINESS.

### Pago posterior de una recepción

`POST /api/purchase-receipts/:id/payments` acepta `amount`, `payment_method`, `cash_central_scope`, `branch_id` y `cash_central_box_id`, más referencia opcional. Actualiza el saldo de la cuenta por pagar vinculada, el estado de recepción y el movimiento central en una transacción. La UI envía un `Idempotency-Key` estable por intento para que los reintentos no dupliquen el pago. `PATCH /api/purchase-receipts/:id/status` ya no permite marcar como pagada sin registrar el pago.

### Pago de cuenta por pagar

`POST /api/accounting-payable/payable/:id/register-payment` acepta los mismos campos de selección además de `payment_method`, `amount` y `reference_number`. Los clientes deben enviar `Idempotency-Key` (o `idempotencyKey` en el cuerpo) para que los reintentos de la petición devuelvan el pago previo.

## Errores y compatibilidad

- `400`: método, monto, sucursal, caja o scope inválidos; monto superior al saldo de la cuenta por pagar.
- `403`: sucursal fuera del alcance del usuario o falta de permiso para consultar opciones.
- `404`: caja explícitamente seleccionada inexistente/inactiva o no disponible.
- `409`: saldo insuficiente en caja de sucursal (`Saldo insuficiente en caja central de la sucursal para el método X`), pago de una recepción cancelada o clave de idempotencia reutilizada con otro pago.
- Si no se especifica una caja, el backend mantiene BUSINESS como valor por defecto. Si no existe caja BUSINESS activa, conserva el comportamiento compatible: se registra la operación principal y queda sin movimiento central, con advertencia en el log de Tesorería.
- Una caja de sucursal sin saldo suficiente rechaza la operación completa y revierte sus cambios transaccionales.

## Esquema y límites

La migración `00038-treasury-payment-selection.sql` añade `purchase_receipts.accounts_payable_id` y `accounts_payable_payments.idempotency_key`, con sus índices/relación. No se añade `branch_id` a `purchase_receipts`: se obtiene desde la caja asociada; el movimiento y el registro de pago sí guardan la sucursal. La migración vincula recepciones anteriores con la cuenta por pagar mediante proveedor y descripción generada; los registros históricos que no coincidan requieren revisión manual. No ejecutar el código nuevo antes de aplicar la migración a los tenants.

Los puntos de emisión se muestran como información operativa; no se vincula el pago del proveedor a una sesión de caja ni se modifica el cierre de jornada. Las cajas BUSINESS no validan saldo para mantener la política actual de esa caja; la validación obligatoria aplica al origen sucursal.

La recepción sigue ingresando a bodega central. Esta integración no modifica FIFO, stock, facturación, notas de crédito, anulaciones ni eventos realtime ajenos a Tesorería.
