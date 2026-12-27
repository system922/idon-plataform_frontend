# Política de costos FIFO y excepciones

## Costos cero y datos inválidos

- `unit_cost = 0` es válido solo cuando proviene de una capa FIFO real cuyo
  costo es cero.
- `NULL`, `NaN`, infinito y costos negativos no se convierten en cero ni se
  rellenan desde `raw_materials.unit_cost`, `raw_material_stock.average_unit_cost`,
  `recipe_ingredients.unit_cost` o `products.unit_cost`.
- En producción o una salida FIFO nueva, un costo de capa inválido genera un
  error de dominio y la transacción se revierte.
- En reportes, si `inventory_movements.unit_cost` histórico es `NULL` o falta
  un vínculo verificable, el costo responde como `cost_unavailable`, con
  `total_cost: null`, `unit_cost: null` y motivo. No se calcula utilidad como
  si el costo fuese cero.

## FIFO por capas e historial

- Cada recepción crea una capa FIFO con el costo real de esa recepción.
- Producción y venta consumen las capas elegibles en orden FIFO. El costo de la
  producción/lote/venta queda como snapshot de lo consumido.
- Cambiar un costo maestro no revaloriza capas, batches, movimientos ni ventas
  existentes; las producciones nuevas consumen los costos que estén realmente
  disponibles en las capas.
- `00028-raw-material-fifo-lots-and-backfill.sql` se acepta como una reparación
  histórica única. No editarla ni volver a ejecutarla. La migración nueva
  `00039-fifo-cost-allocations.sql` solo agrega trazabilidad y la validación de
  costo no negativo; no hace backfill.

## Water POS

- Para el Water POS compartido con POS, las salidas FIFO de inventario se
  registran como movimientos `adjustment_out`, `reference_type =
  'water_distribution'` y `reference_id = pos_orders.id`. Su costo viene de
  las capas FIFO consumidas y del `unit_cost` real guardado en el movimiento.
- El lector de costos reconoce también movimientos
  `reference_type = 'water_route_delivery_item'` cuando su `reference_id`
  corresponde a la orden consultada. Un id de delivery item que no sea el id
  de una orden no se puede asociar por inferencia: el código auditado no aporta
  una relación inequívoca entre esos ids.
- No se debe asociar un movimiento antiguo por texto descriptivo, fecha,
  producto o semejanza de importes: sin vínculo inequívoco con la orden se
  informa `cost_unavailable`. No se reconstruye costo por orden ni se usa un
  promedio de costo maestro.
- Si no hay capa FIFO suficiente o una capa carece de costo válido, la
  operación no registra una salida con costo cero inventado.

## `cash_journey`

- Los costos consolidados de una jornada se leen de
  `inventory_movements.type IN ('sale', 'venta')`,
  `reference_type = 'cash_journey'` y `reference_id = journey_id`.
- Si una orden tiene un movimiento directo ligado por `pos_order`, se prioriza
  ese costo exacto. Los movimientos consolidados de jornada se distribuyen
  solamente cuando no hay costo directo y hay cantidad de órdenes verificable.
- Si el costo del movimiento es `NULL`, el costo de la fila es
  `cost_unavailable`; no se sustituye por cero.
- No se crea backfill por orden ni se reescriben movimientos históricos.

## Alcance

Estas reglas son de inventario/costo. No cambian facturación, notas de crédito,
anulaciones ni el algoritmo de consumo FIFO.
