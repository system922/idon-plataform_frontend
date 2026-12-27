# Fase 5 — API de Tesorería

Todas las rutas se montan bajo `/api/treasury` y requieren autenticación y
contexto de negocio activo. Los guards validan la feature/acción y el alcance de
caja o sucursal antes de consultar o modificar información.

## Cajas

| Método y ruta | Feature/acción | Alcance |
| --- | --- | --- |
| `GET /boxes?branchId=&scope=` | `treasury.boxes:read` | Owner/admin: negocio completo. Otros roles: sucursal asignada. |
| `POST /boxes` | `treasury.boxes:create` | Crear caja `branch` en sucursal asignada o caja `business`; un cajero no puede crear/consultar caja business. |
| `PATCH /boxes/:boxId` | `treasury.boxes:update` | Caja del negocio/sucursal permitida; solo actualiza `name` y `isActive`, no cambia scope ni sucursal. |

Creación:

```json
{
  "scope": "branch",
  "branchId": 7,
  "code": "CENTRAL_7",
  "name": "Caja central sucursal 7",
  "openingDate": "2026-12-25",
  "openingBalance": 0
}
```

La caja business lleva `scope: "business"` y no admite `branchId`. La base de
datos conserva la unicidad de la caja business y de `code` por sucursal; un
conflicto se responde como `409`.

## Movimientos

| Método y ruta | Feature/acción | Alcance |
| --- | --- | --- |
| `POST /movements` | `treasury.movements:create` | Caja accesible por rol; los cajeros solo pueden usar su caja branch. |
| `GET /movements?boxId=&branchId=&method=&type=&from=&to=&limit=&offset=` | `treasury.movements:read` | Caja/sucursal permitida; cajeros quedan limitados a su sucursal. |
| `POST /movements/:movementId/void` | `treasury.movements:update` | Solo movimiento accesible. Un lado de transferencia responde `409`. |

El alta acepta `direction` (`in`/`out`), `paymentMethod`, `amount`, `movementType`
(`manual`, `manual_income`, `manual_expense`, `income`, `expense` o `withdrawal`),
opcionalmente `withdrawalSubtype` (`owner_withdrawal`/`bank_deposit`),
`referenceNumber`, `notes` e `Idempotency-Key`. El método se normaliza a
`cash`, `card`, `transfer` u `other`; el monto debe ser positivo y tener máximo
dos decimales. `transfer_in`/`transfer_out` no se aceptan aquí.

Respuesta de alta:

```json
{
  "movementId": "uuid",
  "boxId": "uuid",
  "balanceAfter": 125.5,
  "idempotent": false
}
```

## Transferencias

| Método y ruta | Feature/acción | Alcance |
| --- | --- | --- |
| `POST /transfers` | `treasury.movements:create` | Solo owner/admin; entre dos cajas distintas del negocio. |
| `GET /transfers?from=&to=&boxId=&branchId=&limit=&offset=` | `treasury.movements:read` | Solo cajas/sucursales permitidas; cajeros reciben `403`. |

El POST recibe `sourceBoxId`, `destinationBoxId`, `paymentMethod`, `amount`,
`branchId` opcional e `Idempotency-Key` opcional. Crea transferencia y ambos
movimientos atómicamente; el reintento devuelve los IDs existentes.

## Conciliaciones

| Método y ruta | Feature/acción | Alcance |
| --- | --- | --- |
| `GET /reconciliations?boxId=&branchId=&from=&to=&limit=&offset=` | `treasury.reconcile_branch:read` o `treasury.reconcile_business:read` | Acción elegida según caja/sucursal; alcance aplicado por rol. |
| `POST /reconciliations` | `treasury.reconcile_branch:create` o `treasury.reconcile_business:create` | Acción elegida según la caja seleccionada. |
| `POST /reconciliations/:id/confirm` | `treasury.reconcile_branch:update` o `treasury.reconcile_business:update` | Según la caja de la conciliación. |
| `GET /reconciliation/branch/:branchId?from=&to=` | `treasury.reconcile_branch:read` | Sucursal propia/asignada o cualquier sucursal para owner/admin. |
| `GET /reconciliation/business?from=&to=` | `treasury.reconcile_business:read` | Caja business; cajeros reciben `403`. |

El POST genérico recibe `boxId`, `scopeType` (`journey`, `daily`, `period` o
`closing`), `periodFrom`, `periodTo`, `countedByMethod` y `notes` opcional.
`countedByMethod` debe ser un objeto (o el arreglo legacy de objetos con
`paymentMethod`/`payment_method` y `countedAmount`/`counted_amount`) usando los
métodos canónicos `cash`, `card`, `transfer` y `other`, y montos JSON numéricos
no negativos con máximo dos decimales. Se aceptan alias históricos reconocidos
por el backend, pero no claves desconocidas ni dos claves que normalicen al
mismo método. Un método permitido omitido se cuenta como `0`; nunca se reasigna
a otro método.

Ejemplo:

```json
{
  "boxId": "UUID_DE_LA_CAJA",
  "scopeType": "period",
  "periodFrom": "2026-12-01T00:00:00.000Z",
  "periodTo": "2026-12-31T23:59:59.999Z",
  "countedByMethod": {
    "cash": 57.5,
    "card": 0,
    "transfer": 63,
    "other": 0
  },
  "notes": "Conteo físico por método"
}
```

La API guarda una fila por método permitido, incluso cuando el monto es cero.
Para cada método `difference = counted_amount - expected_amount`; el total es
la suma de los cuatro métodos. Los movimientos y los conteos se normalizan a
`cash`, `card`, `transfer` y `other` antes de calcular los saldos. Responde con
`reconciliationId`, saldos de apertura, esperado, contado, diferencia y estado
`draft`. `GET /reconciliations` incluye el arreglo `methods` con apertura,
esperado, contado y diferencia por método. La confirmación responde con
`status`, fechas/usuario de confirmación e `idempotent`.

El resumen de `GET /reconciliation/branch/:branchId` y
`GET /reconciliation/business` usa como apertura los conteos por método de la
última conciliación confirmada; si no existe una, usa el saldo inicial de la
caja en efectivo. Por ello, su esperado por método coincide con el esperado
que se persiste al crear la siguiente conciliación para el mismo período.

Las consultas de conciliación devuelven `fifoUtility: null`; la utilidad FIFO
no forma parte de esta fase.

## Errores

- `400`: campos, fechas, métodos, montos, UUID o paginación inválidos.
- `401`: falta autenticación.
- `403`: feature/acción no autorizada o sucursal/caja fuera de alcance.
- `404`: caja, sucursal, movimiento o conciliación inexistente/inactiva.
- `409`: clave idempotente reutilizada con otro contenido, conflicto de unicidad,
  estado incompatible o intento de anular solo un movimiento de transferencia.
- `500`: error inesperado; se entrega al manejador de errores existente.

## Realtime

Se mantienen los eventos `data_changed` existentes. Además se emiten los
eventos específicos siguientes a la sala del negocio y a las salas de sucursal
afectadas:

- `treasury_movement_posted`
- `treasury_transfer_completed`
- `treasury_reconciliation_confirmed`
- `cash_journey_central_posted`

Los payloads incluyen `eventId` para deduplicación, `businessId`, `action`,
`branchIds` y los IDs mínimos de la operación (caja, movimiento, transferencia,
conciliación o jornada). Los eventos de jornada se emiten solo cuando C1 posteó
al menos un movimiento central. No se publica un evento de movimiento al
reintentar una operación ya satisfecha idempotentemente.
