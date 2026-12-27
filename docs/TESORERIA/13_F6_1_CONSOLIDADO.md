# F6.1 — Consolidado de Tesorería

## Endpoint

`GET /api/treasury/reconciliation/business/consolidated`

Parámetros requeridos: `from` y `to`, como fechas `YYYY-MM-DD` en zona horaria
`America/Guayaquil`. Parámetros opcionales:

- `branchId`: incluye la caja BUSINESS y las cajas de la sucursal seleccionada.
- `method`: `cash`, `card`, `transfer` u `other` (también acepta los alias
  históricos reconocidos por Tesorería).

El filtro `method` limita los saldos/movimientos de la tabla; el resumen de
utilidad mantiene sus fuentes de ventas, FIFO y gastos completas para las
fechas/sucursal seleccionadas.

Ejemplo:

```http
GET /api/treasury/reconciliation/business/consolidated?from=2026-12-01&to=2026-12-31&branchId=1&method=transfer
```

Respuesta resumida:

```json
{
  "scopeType": "business",
  "from": "2026-12-01",
  "to": "2026-12-31",
  "filters": { "branchId": 1, "method": "transfer" },
  "boxes": [{
    "boxId": "uuid",
    "scopeType": "branch",
    "branchId": 1,
    "branchName": "Matriz",
    "code": "CC-MATRIZ",
    "name": "Caja Matriz",
    "opening_balance": 0,
    "reconciliation": null,
    "methods": [{
      "paymentMethod": "transfer",
      "opening": 0,
      "income": 63,
      "expense": 0,
      "grossIn": 63,
      "grossOut": 0,
      "operatingIn": 0,
      "operatingOut": 0,
      "internalTransferIn": 63,
      "internalTransferOut": 0,
      "internalTransferNet": 63,
      "expected": 63,
      "counted": null,
      "difference": null
    }]
  }],
  "totals": {
    "byMethod": {
      "transfer": {
        "opening": 0,
        "income": 63,
        "expense": 0,
        "grossIn": 63,
        "grossOut": 0,
        "operatingIn": 0,
        "operatingOut": 0,
        "internalTransferIn": 63,
        "internalTransferOut": 0,
        "internalTransferNet": 63,
        "expected": 63,
        "counted": null,
        "difference": null
      }
    },
    "total": {
      "opening": 0,
      "income": 63,
      "expense": 0,
      "grossIn": 63,
      "grossOut": 0,
      "operatingIn": 0,
      "operatingOut": 0,
      "internalTransferIn": 63,
      "internalTransferOut": 0,
      "internalTransferNet": 63,
      "expected": 63,
      "counted": null,
      "difference": null
    }
  },
  "transferRule": "Las transferencias internas se compensan; no cambian el total empresa cuando ambos lados están incluidos...",
  "fifoUtility": {
    "available": true,
    "paidSales": 120,
    "authorizedCreditNotes": 20,
    "salesNet": 100,
    "fifoCost": 50,
    "expenses": 10,
    "netProfit": 40
  }
}
```

`counted` y `difference` se informan únicamente para conciliaciones confirmadas
cuyo intervalo coincide exactamente con el rango consultado. El total general
de conteo/diferencia es `null` si alguna caja del alcance no tiene esa
conciliación confirmada. El filtro de estado se aplica en la tabla de la vista.

## Fórmulas y fuentes

- **Apertura por método:** conteo por método de la última conciliación
  confirmada cuyo período termina antes del inicio seleccionado. Si no existe,
  se usa `cash_central_boxes.opening_balance` en efectivo y cero en los otros
  métodos.
- **Esperado:** `apertura + ingresos posted - egresos posted`, por caja y
  método. Los movimientos se filtran por fecha local de Guayaquil. `expected`
  sigue incluyendo transferencias para que represente el saldo real esperado
  en cada caja; las transferencias se desglosan por separado.
- **TOTAL EMPRESA:** suma de caja BUSINESS y cajas activas de sucursal. Los
  movimientos `income`/`expense` y `grossIn`/`grossOut` son brutos. `operatingIn`
  y `operatingOut` excluyen `transfer_in`/`transfer_out`; `internalTransferIn`,
  `internalTransferOut` y `internalTransferNet` los informan aparte. Los pares
  de transferencias internas (`out` en origen e `in` en destino) se cancelan
  en `internalTransferNet` al incluir ambos lados. Con filtro de sucursal uno
  de los lados puede quedar fuera.
- **Ventas pagadas:** `pos_orders.total` con `status = 'paid'`, siguiendo la
  comparación usada por `/api/reports/advanced` (el estado es ENUM en PostgreSQL).
  El rango usa `created_at` y el criterio horario de ese reporte.
- **NC autorizadas:** `credit_notes.total` solo con `cn.status = 'autorizada'`,
  vinculadas por `cn.invoice_id -> einvoices.id -> einvoices.order_id ->
  pos_orders.id` a una orden POS pagada. El rango usa `credit_notes.emission_date`
  en `America/Guayaquil` y el filtro de sucursal se toma de `pos_orders.branch_id`;
  errores/rechazos no se restan. No se usa
  `einvoices.credited_amount` como control ni se consulta `credit_note_applications`.
- **Costo FIFO:** se reutiliza `getOrderProductCosts` (movimientos FIFO directos
  de la orden o costo heredado de `cash_journey`).
- **Gastos:** suma de `expenses.amount` por `expenses.date`, sucursal opcional.
- **Ventas netas:** `ventas pagadas - NC autorizadas vinculadas`.
- **Utilidad neta:** `ventas netas - costo FIFO - gastos`.

Si faltan tablas de fuente de utilidad o hay filas sin costo FIFO verificable,
la API deja las métricas afectadas en `null`, marca `available: false` y entrega
una nota. No sustituye datos faltantes por valores que aparenten una utilidad
válida. Las cobranzas posteriores de cuentas por cobrar no se suman a ventas:
se conserva la definición de órdenes POS pagadas del reporte existente.

### Corrección runtime F6.1

La consulta del consolidado tolera cero cajas/movimientos/conciliaciones:
devuelve listas vacías y totales en cero; `counted`/`difference` quedan `null`
si no hay conciliación confirmada exacta para el rango. El cálculo auxiliar de
utilidad informa `status: "unavailable"` y valores `null` cuando faltan tablas,
costos verificables o vínculos de NC; errores PostgreSQL `42P01`/`42703`
también se registran y se traducen a utilidad no disponible, sin convertir una
falla de esquema en HTTP 500.

La consulta de NC usa exclusivamente el esquema confirmado:
`credit_notes.invoice_id -> einvoices.id -> einvoices.order_id ->
pos_orders.id`. No referencia `credit_notes.order_id`,
`credit_notes.einvoice_id` ni `credit_note_applications`. Los estados usados
son `cn.status = 'autorizada'` y `po.status = 'paid'`; las NC en `error` no se
restan.

### Corrección GROUP BY de conciliaciones

La consulta de conciliaciones del consolidado obtiene `r.*` dentro de un CTE
`DISTINCT ON`; al agrupar después de unir los métodos, el planificador no puede
asumir que `r.id` determina las demás columnas de esa relación derivada. Por
eso el `GROUP BY` enumera todas las columnas no agregadas del `SELECT`
(`r.id`, `r.box_id`, estado, período, esperado, contado y diferencia). Los
métodos continúan agregándose por conciliación a un arreglo JSON, incluido el
arreglo vacío si no hay filas de método.

### Separación de movimientos operativos y transferencias

La consulta del consolidado ahora entrega por caja/método, por cada método y
en `totals.total`: `operatingIn`, `operatingOut`, `internalTransferIn`,
`internalTransferOut` e `internalTransferNet` (`in - out`). Los campos
compatibles `income`/`expense` y los alias `grossIn`/`grossOut` conservan los
importes brutos. El esperado por caja sigue usando los brutos, de modo que
refleja el saldo de esa caja; al consolidar BUSINESS y sucursales, los pares de
transferencia se compensan y el esperado global coincide con aperturas más
ingresos operativos menos egresos operativos. La vista separa estos importes
en tarjetas y columnas e indica cuándo un filtro de sucursal puede excluir un
lado de la transferencia.

Para probar sin consultar la base, ejecutar en Backend:

```powershell
node --test src/services/cashCentralService.test.js src/services/reportProfitService.test.js
node --check src/services/cashCentralService.js
node --check src/services/reportProfitService.js
node --check src/routes/treasuryRoutes.js
```

El runtime log no está disponible en el workspace inspeccionado. Para atribuir
el HTTP 500 original a un mensaje/columna concretos, conservar el mensaje y
`code` PostgreSQL del log de la petición afectada; no se ejecutó SQL ni se
consultó el tenant durante esta corrección.

## Permisos

Se requiere `treasury.reconcile_business:read` y que el feature esté activo.
Owner/admin tienen bypass de permiso; los demás roles dependen del permiso
dinámico. Cajero queda bloqueado. El filtro `branchId` se valida contra
sucursales activas y, para roles no business-wide, contra su asignación.

La pantalla deja **Consolidado** como vista inicial. **Caja BUSINESS** conserva
su historial y flujo de conciliación; **Sucursales** conserva la vista actual.

## Consultas de verificación

Consultas de diagnóstico; no se ejecutaron durante esta implementación.

Ingresos, egresos y neto por caja/método:

```sql
SELECT b.code, b.scope_type, b.branch_id, m.payment_method,
       SUM(CASE WHEN m.direction = 'in' THEN m.amount ELSE 0 END) AS income,
       SUM(CASE WHEN m.direction = 'out' THEN m.amount ELSE 0 END) AS expense,
       SUM(CASE WHEN m.direction = 'in' THEN m.amount ELSE -m.amount END) AS net
FROM tenant_schema.cash_central_boxes b
JOIN tenant_schema.cash_central_movements m ON m.box_id = b.id
WHERE b.is_active = TRUE
  AND m.status = 'posted'
  AND (m.created_at AT TIME ZONE 'America/Guayaquil')::date
      BETWEEN DATE '2026-12-01' AND DATE '2026-12-31'
GROUP BY b.code, b.scope_type, b.branch_id, m.payment_method
ORDER BY b.scope_type, b.branch_id, m.payment_method;
```

Transferencias internas que no netean a cero (posible dato faltante):

```sql
SELECT transfer_id, payment_method,
       SUM(CASE WHEN direction = 'in' THEN amount ELSE -amount END) AS net
FROM tenant_schema.cash_central_movements
WHERE transfer_id IS NOT NULL
  AND status = 'posted'
  AND (created_at AT TIME ZONE 'America/Guayaquil')::date
      BETWEEN DATE '2026-12-01' AND DATE '2026-12-31'
GROUP BY transfer_id, payment_method
HAVING SUM(CASE WHEN direction = 'in' THEN amount ELSE -amount END) <> 0;
```

Detalle confirmado por método en el rango exacto:

```sql
SELECT r.box_id, r.period_from, r.period_to, r.status,
       m.payment_method, m.opening_amount, m.expected_amount,
       m.counted_amount, m.difference
FROM tenant_schema.cash_central_reconciliations r
JOIN tenant_schema.cash_central_reconciliation_methods m
  ON m.reconciliation_id = r.id
WHERE r.status = 'confirmed'
  AND (r.period_from AT TIME ZONE 'America/Guayaquil')::date = DATE '2026-12-01'
  AND (r.period_to AT TIME ZONE 'America/Guayaquil')::date = DATE '2026-12-31'
ORDER BY r.box_id, m.payment_method;
```

NC autorizadas vinculadas a órdenes POS pagadas que se descuentan de ventas:

```sql
SELECT COALESCE(SUM(cn.total), 0) AS authorized_credit_notes
FROM tenant_schema.credit_notes cn
JOIN tenant_schema.einvoices ei ON ei.id = cn.invoice_id
JOIN tenant_schema.pos_orders po ON po.id = ei.order_id
WHERE cn.status = 'autorizada'
  AND po.status = 'paid'
  AND (cn.emission_date AT TIME ZONE 'America/Guayaquil')::date
      BETWEEN DATE '2026-12-01' AND DATE '2026-12-31';
```

El servicio suma las ventas pagadas por `pos_orders.created_at` en el período
y resta esa suma de NC autorizadas por `credit_notes.emission_date`. El estado
`paid` se compara con literal PostgreSQL, igual que en `/api/reports/advanced`;
no se fuerza cast del ENUM.

No se cambió facturación, notas de crédito ni la lógica del servicio FIFO.
