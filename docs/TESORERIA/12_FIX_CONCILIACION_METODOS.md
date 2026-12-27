# Corrección de conciliación por método

## Causa observada

La conciliación `afd7330c-e3fb-46f4-8c5f-6028d585bc11` de `CC-MATRIZ`,
sucursal 1, muestra un total esperado y contado de `$120,50`, pero sus métodos
no coinciden: esperado efectivo `$57,50` y transferencia `$63,00`; contado
efectivo `$57,50` y tarjeta `$63,00`.

El registro persistido confirma que el monto de `$63,00` quedó asociado a
`card`. En el frontend inspeccionado los campos ya se identificaban por clave,
pero la construcción del payload no tenía una función única ni vista previa por
método; no se recibió una captura de Network para distinguir si el origen fue
un payload antiguo o una selección incorrecta en la versión que creó el
registro. La corrección fuerza el mapeo canónico en ambas pantallas y el
backend ahora rechaza claves desconocidas, duplicadas o montos inválidos.

## Cambios

- El frontend crea `countedByMethod` exclusivamente con las claves `cash`,
  `card`, `transfer`, `other`, en vez de depender del orden de los campos.
- Antes de guardar, la conciliación por sucursal muestra esperado, contado y
  diferencia por método; resalta diferencias distintas de cero.
- El historial permite abrir el detalle completo de la conciliación, con
  período, sucursal, caja, estado, totales y desglose por método.
- El servicio valida los cuatro métodos, convierte alias históricos a sus
  claves canónicas, trata claves permitidas faltantes como cero y rechaza
  alias duplicados, claves desconocidas, valores no numéricos, negativos o con
  más de dos decimales.
- El cálculo de movimientos esperados normaliza cada método antes de sumar.
  La diferencia de cada método es `contado - esperado`; el servicio persiste
  también filas con cero.
- El resumen usado por la pantalla y la creación toman el mismo saldo de
  apertura: conteos de la última conciliación confirmada o, si no existe,
  saldo inicial de la caja en efectivo.

## Contrato exacto

`POST /api/treasury/reconciliations`:

```json
{
  "boxId": "UUID_DE_LA_CAJA_CENTRAL",
  "scopeType": "period",
  "periodFrom": "2026-12-01T00:00:00.000Z",
  "periodTo": "2026-12-31T23:59:59.999Z",
  "countedByMethod": {
    "cash": 57.5,
    "card": 0,
    "transfer": 63,
    "other": 0
  },
  "notes": "Reconteo por método"
}
```

Los valores son números JSON, no strings. El backend también mantiene
compatibilidad con un arreglo de objetos que use `paymentMethod` o
`payment_method`, y `countedAmount` o `counted_amount`. El frontend debe enviar
el objeto con las claves canónicas exactas. Un método permitido omitido
equivale a cero. Alias distintos que normalicen al mismo método se rechazan
para evitar que una entrada sobrescriba a otra.

## Rehacer la conciliación observada

1. Consultar `GET /api/treasury/reconciliations?boxId=<UUID>&from=<INICIO>&to=<FIN>`
   y comprobar el estado de `afd7330c-e3fb-46f4-8c5f-6028d585bc11`.
2. La API actual no ofrece edición ni anulación de conciliaciones confirmadas.
   Si está confirmada, no crear a ciegas otra conciliación del mismo período:
   la próxima conciliación toma como apertura los conteos de la última
   confirmada. Se requiere que un administrador decida el procedimiento de
   corrección contable antes de registrar una nueva.
3. Si está en borrador, tampoco hay endpoint para editarla. Confirmarla
   conservaría el método incorrecto. No confirmarla; se debe usar un flujo
   administrativo autorizado para descartar/corregir ese borrador, o solicitar
   una capacidad de edición/anulación antes de volver a crearla.
4. Una vez que el registro incorrecto esté resuelto por el procedimiento
   autorizado, crear la conciliación usando el mismo período y caja únicamente
   con el payload corregido anterior: efectivo `57.50`, tarjeta `0`,
   transferencia `63.00`, otro `0`. Obtener el UUID real de `CC-MATRIZ` desde
   `GET /api/treasury/boxes?scope=branch&branchId=1`; no sustituirlo por el
   código de caja.

No se ejecutó SQL ni se modificó la base de datos.

## Consultas de diagnóstico (solo lectura)

Ver cabecera y desglose de la conciliación existente:

```sql
SELECT
  r.id,
  r.status,
  r.box_id,
  r.branch_id,
  r.period_from,
  r.period_to,
  r.opening_balance,
  r.expected_balance,
  r.counted_balance,
  r.difference,
  m.payment_method,
  m.opening_amount,
  m.expected_amount,
  m.counted_amount,
  m.difference AS method_difference
FROM tenant_prueba_final.cash_central_reconciliations r
JOIN tenant_prueba_final.cash_central_reconciliation_methods m
  ON m.reconciliation_id = r.id
WHERE r.id = 'afd7330c-e3fb-46f4-8c5f-6028d585bc11'
ORDER BY m.payment_method;
```

Verificar sumas por método de una conciliación corregida:

```sql
SELECT
  r.id,
  r.status,
  m.payment_method,
  m.expected_amount,
  m.counted_amount,
  m.difference,
  ROUND(m.counted_amount - m.expected_amount, 2) AS calculated_difference,
  SUM(m.expected_amount) OVER (PARTITION BY r.id) AS methods_expected_total,
  SUM(m.counted_amount) OVER (PARTITION BY r.id) AS methods_counted_total,
  SUM(m.difference) OVER (PARTITION BY r.id) AS methods_difference_total
FROM tenant_prueba_final.cash_central_reconciliations r
JOIN tenant_prueba_final.cash_central_reconciliation_methods m
  ON m.reconciliation_id = r.id
WHERE r.id = '<UUID_DE_LA_NUEVA_CONCILIACION>'
ORDER BY m.payment_method;
```

Comprobar que se guardaron exactamente las cuatro claves y que el total de
filas por método coincide con la cabecera:

```sql
SELECT
  r.id,
  COUNT(*) AS method_rows,
  COUNT(*) FILTER (
    WHERE m.payment_method IN ('cash', 'card', 'transfer', 'other')
  ) AS canonical_method_rows,
  SUM(m.expected_amount) AS methods_expected_total,
  r.expected_balance,
  SUM(m.counted_amount) AS methods_counted_total,
  r.counted_balance,
  SUM(m.difference) AS methods_difference_total,
  r.difference
FROM tenant_prueba_final.cash_central_reconciliations r
JOIN tenant_prueba_final.cash_central_reconciliation_methods m
  ON m.reconciliation_id = r.id
WHERE r.id = '<UUID_DE_LA_NUEVA_CONCILIACION>'
GROUP BY r.id;
```

No se modificaron facturación, notas de crédito, anulaciones ni FIFO.
