# Implementación de asignaciones FIFO

## Migración tenant

Se agregó `src/db/migrations/tenant/core/00039-fifo-cost-allocations.sql`.
La migración crea:

- `production_batch_item_fifo_allocations`: vincula cada
  `production_batch_items.id` con los `raw_material_fifo_lots.id` consumidos.
- `inventory_movement_fifo_allocations`: vincula cada movimiento de salida con
  los `fifo_lots.id` consumidos.
- Índices de búsqueda por ambos lados de cada relación.
- `CHECK (unit_cost >= 0)` en `fifo_lots` si no existe el constraint nombrado.

Las dos tablas de asignaciones persisten cantidad, costo unitario, costo total
y fecha. La migración no modifica otras tablas, no rellena históricos y no ha
sido ejecutada en Neon ni en otro tenant.

## Cambios de aplicación

- `src/services/rawMaterialFifoService.js` valida costos de capa como finitos y
  no negativos, permite cero real y expone la persistencia/reconciliación de
  asignaciones de producción.
- `src/routes/production.js` conserva
  `consumeRawMaterialFifoRequirements` como fuente de costo; registra cada
  `usedLots` junto al item de batch dentro de la transacción. Verifica
  `SUM(quantity)` y `SUM(total_cost)` contra el detalle, con tolerancia
  `0.0001`. Costos inválidos detienen el flujo para que el `catch` revierta la
  transacción. No se agregaron fallbacks a costos maestros.
- `src/services/fifoService.js` valida las capas de una venta y registra cada
  asignación de lote al movimiento de venta. Mantiene el promedio FIFO en
  `inventory_movements.unit_cost` para compatibilidad con el cálculo por
  orden/producto. Las asignaciones reconcilian contra cantidad absoluta y
  cantidad × costo unitario del movimiento, con tolerancia `0.0001`.
- `src/services/cashJournalService.js` persiste las mismas asignaciones en la
  consolidación FIFO de jornada, en la misma transacción del movimiento sale.
- `src/controllers/waterDistributionController.js` enlaza salidas nuevas de
  Water POS compartido a `pos_orders.id` usando `reference_type =
  'water_distribution'`.
- `src/services/salesCostService.js` elimina `COALESCE(unit_cost, 0)`, da
  prioridad a movimientos directos de orden, consulta referencias Water POS
  aprobadas y devuelve `cost_unavailable` más motivo cuando falta un costo
  verificable. `water_route_delivery_item` solo se une cuando su referencia
  coincide con el id de orden; no se inventa una relación con delivery items
  sin vínculo persistido.
- `src/routes/reportsRoutes.js` y `src/services/reportProfitService.js` no
  calculan costo/utilidad como cero cuando la fuente FIFO es desconocida;
  exponen costo/utilidad nulos y el estado de disponibilidad.

## Pruebas y validación

Pruebas mock agregadas o extendidas en:

- `src/services/rawMaterialFifoService.test.js`: persistencia de capas,
  reconciliación, costo cero, costo `NULL`, insuficiencia FIFO y recepción
  posterior más cara sin reescribir el consumo anterior.
- `src/services/fifoService.test.js`: venta que cruza dos lotes, asignaciones,
  costo promedio del movimiento y rechazo de una capa inválida.
- `src/services/cashJournalService.test.js`: asignaciones en consolidación de
  jornada.
- `src/services/salesCostService.test.js` y
  `src/services/reportProfitService.test.js`: Water POS, costo histórico nulo y
  propagación de `cost_unavailable`.

Validación realizada:

- `node --check` pasó en los 14 archivos JavaScript cambiados (9 de aplicación
  y 5 de pruebas).
- Suite focalizada: 29 pruebas aprobadas y 1 falla no relacionada con las
  asignaciones FIFO. `journey closing posts positive methods to central box
  and is idempotent` en `cashJournalService.test.js:191` obtiene `partial` en
  vez de `posted`.
- No se ejecutó build, SQL, consultas ni operaciones contra Neon/base real.

## Políticas aplicadas

- Costo cero solo cuando el costo FIFO de origen es realmente cero. `NULL` o
  no finito es error de dominio para movimientos nuevos y dato
  `cost_unavailable` en reportes históricos.
- FIFO conserva capas históricas; los cambios al maestro no revalorizan
  existencias ni batches previos.
- El backfill `00028-raw-material-fifo-lots-and-backfill.sql` es la única
  reparación histórica aprobada: no se editó ni se reejecutó.
- Water POS usa movimientos enlazados por referencia; si no hay vínculo
  inequívoco/costo real, reporta costo no disponible.
- `cash_journey` se calcula por `journey_id`; no se crea backfill por orden.

## Pendiente antes de Neon

La migración `00039` está creada pero no aplicada. Antes de desplegarla hay que
confirmar que los tenants objetivo ejecutaron la migración previa
`00028-raw-material-fifo-lots-and-backfill.sql` y cuentan con
`raw_material_fifo_lots`, `production_batch_items`, `inventory_movements` y
`fifo_lots`. Aplicar la migración requiere decisión/ventana explícita del
responsable de Neon; este cambio no accedió a la base.
