# Plan de corrección: costo FIFO de producción

## Estado

**Implementación de código completada; migración aún no aplicada.**
La ruta normal conserva el cálculo FIFO vigente. Este cambio cierra las
validaciones, persistencia de asignaciones y reportes de costo sin ejecutar SQL
ni modificar la base de datos.

## Estado de implementación

| Paso | Estado | Evidencia |
|---|---|---|
| Mantener FIFO real y rechazar costos NULL/no finitos/negativos | Implementado | `src/routes/production.js`, `src/services/rawMaterialFifoService.js`, `src/services/fifoService.js` |
| Guardar capas usadas por ingrediente y reconciliar cantidades/costos | Implementado | `00039-fifo-cost-allocations.sql`, `persistProductionBatchItemFifoAllocations` |
| Guardar capas consumidas por venta POS y cierre de jornada | Implementado | `FIFOService.registerSale`, `cashJournalService.js` |
| Reportar costos faltantes como `cost_unavailable`, no como cero | Implementado | `salesCostService.js`, consumidores en `reportsRoutes.js` y `reportProfitService.js` |
| Política de Water POS y `cash_journey` | Implementado/documentado | `18_POLITICA_COSTOS_EXCEPCIONES.md` |
| Pruebas focalizadas y `node --check` | Ejecutado | `19_IMPLEMENTACION_ASIGNACIONES_FIFO.md` |
| Aplicar migración tenant | Pendiente | Requiere aprobación/ventana de despliegue; no ejecutada |

## Objetivos y restricciones

- Un costo de producción proviene solo de las capas FIFO reales de materias
  primas de la bodega elegida.
- Una nueva recepción crea una capa con el precio de esa recepción. Se consumen
  primero las capas antiguas disponibles; cambiar costo promedio del maestro no
  revaloriza capas ni batches anteriores.
- Mantener snapshots ya existentes en `production_batches`,
  `production_batch_items`, `raw_material_movements`, `inventory_movements`
  (`production_in`) y `fifo_lots`.
- No recurrir a `products.unit_cost`, `raw_materials.unit_cost`,
  `raw_material_stock.average_unit_cost` ni `recipe_ingredients.unit_cost` para
  llenar un costo FIFO inexistente.
- No tocar facturación, notas de crédito, anulaciones ni algoritmos FIFO fuera
  de la cobertura aprobada para estas asignaciones.
- No ejecutar SQL ni tocar la base en el trabajo de propuesta.

## Pasos propuestos

### 1. Mantener el cálculo real; endurecer estados de costo

Archivos de referencia:

- `src/routes/production.js:226-260,309-338`
- `src/services/rawMaterialFifoService.js:19-80,85-131`
- `src/services/inventoryStockService.js:290-387`

1. Mantener `consumeRawMaterialFifoRequirements` como fuente de costo y el
   bloqueo/orden FIFO actual.
2. Añadir una guarda de producción sobre el resultado agregado:
   validar `totalCost`, cada `averageCost` y costo unitario del terminado como
   números finitos y no negativos; si el total no es confiable, detener con
   error de dominio y rollback. No usar `raw_materials.unit_cost` como fallback.
3. Definir qué significa costo cero (decisión ❓). No convertir automáticamente
   `0` a otro costo ni inventar precio.
4. Comparar después de redondeos persistidos la suma de `production_batch_items`
   con `production_batches.total_cost` y comprobar que el movimiento y el lote
   de producto terminado reciben el mismo costo snapshot.
5. Mantener el incremento en `product_stock`; no tratar el ponderado de
   `products.unit_cost` como costo del lote. `fifo_lots.unit_cost` sigue siendo
   la fuente en ventas.

### 2. Persistir la composición FIFO exacta (implementado)

Hoy `usedLots` contiene `lotId`, cantidad y `unitCost`, pero
`production.js` solo persiste un promedio y total por ingrediente. Si se
requiere una auditoría reproducible a nivel de capa, proponer una migración
tenant con una tabla de asignaciones de producción, no agregar una columna
inventada a una tabla ya existente.

Tabla creada por la migración tenant `00039-fifo-cost-allocations.sql`:

```text
production_batch_item_fifo_allocations
  id (PK)
  production_batch_item_id -> production_batch_items.id
  raw_material_fifo_lot_id -> raw_material_fifo_lots.id
  quantity NUMERIC(14,3) > 0
  unit_cost NUMERIC(14,4) >= 0
  total_cost NUMERIC(14,4) >= 0
  created_at
```

La transacción de producción persiste cada lote de `usedLots` y reconcilia
cantidad y costo contra `production_batch_items` con tolerancia `0.0001`.

### 3. Persistir la asignación FIFO de cada salida de venta (implementado)

Archivos de referencia:

- `src/services/fifoService.js:74-147`
- `src/services/cashJournalService.js:586-605`
- `src/services/salesCostService.js:99-109`

La rutina de venta ya calcula las capas consumidas, pero únicamente guarda el
costo promedio en `inventory_movements`. Para demostrar que un producto
compuesto consumió un `fifo_lots` de producción específico, tabla adicional independiente:

```text
inventory_movement_fifo_allocations
  id (PK)
  inventory_movement_id -> inventory_movements.id
  fifo_lot_id -> fifo_lots.id
  quantity NUMERIC(14,3) > 0
  unit_cost NUMERIC(14,4) >= 0
  total_cost NUMERIC(14,4) >= 0
  created_at
```

La migración `00039` crea la tabla. Las asignaciones se persisten en la misma
transacción tanto para `FIFOService.registerSale` como para la ruta de jornada
que usa `consumeFifoLots`. Cantidad y costo total reconcilian contra el
movimiento con tolerancia `0.0001`. Se mantiene el formato que usa
`getOrderProductCosts` para que su costo por orden/producto siga derivándose
del movimiento, sin duplicar la fórmula ni alterar facturación.

### 4. Validar entradas de venta y reporte de costos (implementado)

- Aplicar en `FIFOService.registerSale` una validación de costo de capa
  equivalente a la de `consumeFifoLots` (finito y `>= 0`); rechazar la venta si
  encuentra una capa con costo inválido.
- `salesCostService.js` ya no sustituye `unit_cost IS NULL` por cero: responde
  `total_cost: null`, `unit_cost: null`, `status: 'cost_unavailable'` y un
  `reason`. Los consumidores evitan calcular ganancias con ese costo.
- No cambiar costos existentes ni rellenar filas anteriores a partir de
  promedios actuales.

### 5. Política explícita de inmutabilidad histórica (implementado/documentado)

- La ejecución normal de producción no debe actualizar otros batches, lotes o
  movimientos ya registrados.
- `00028-raw-material-fifo-lots-and-backfill.sql:27-32,127-260` es un backfill
  histórico que sí reescribe costos en su primera aplicación. Antes de declarar
  una inmutabilidad absoluta, revisar el estado de despliegue y decidir si se
  conserva como reparación inicial documentada o si se requiere una política
  de migración distinta. No editar ni reejecutar esa migración sin aprobación.
- Nuevas recepciones a nuevo precio agregan capas nuevas. No actualizar
  `raw_material_fifo_lots.unit_cost` de capas anteriores para reflejar el
  costo de proveedor más reciente.

## Pruebas y validación ejecutadas

1. Se añadieron pruebas mock de capas de producción, nuevas recepciones,
   costo cero/NULL, asignaciones de venta cruzando capas, `cash_journey`,
   Water POS y reportes con costo no disponible.
2. `node --check` pasó en los 14 archivos JavaScript cambiados (9 de
   aplicación y 5 de pruebas).
3. Las pruebas focalizadas reportaron 29 aprobadas y una falla en el test
   `journey closing posts positive methods to central box and is idempotent`
   (`cashJournalService.test.js:191`), que no toca el flujo de asignaciones
   FIFO modificado; la falla devuelve `partial` donde el test espera `posted`.
4. No se ejecutó SQL ni se accedió a una base de datos real.

## Criterios de aceptación

- Cada producción completada tiene exactamente un costo snapshot positivo o
  cero autorizado por la regla de negocio, en batch, movimiento `production_in`
  y lote de salida.
- La suma de costo de los ingredientes coincide con `production_batches.total_cost`
  dentro de la precisión de cuatro decimales y con el costo total de las
  asignaciones si se aprueban.
- Una recepción nueva agrega nueva capa; el FIFO de las existencias existentes
  no se revaloriza.
- Una venta sin suficiente capa/costo confiable no completa ni inventa costo.
- Los historiales no cambian en el flujo operativo normal; la excepción del
  backfill inicial queda explícita en documentación y pruebas.

## Decisiones aprobadas

1. Costo cero se permite únicamente cuando procede de capas reales FIFO de
   materia prima con costo cero. `NULL`, no finito o negativo es error de
   dominio y rollback; no hay fallback a costos maestros o de receta.
2. Se crean y persisten asignaciones FIFO de producción y de movimientos de
   inventario.
3. El backfill `00028-raw-material-fifo-lots-and-backfill.sql` se acepta como
   reparación histórica única. No se edita ni se reejecuta.
4. FIFO por capas: una recepción nueva añade capa; cambiar el costo maestro no
   revaloriza stock, producciones o ventas existentes.
5. Water POS usa el costo real de movimientos enlazados; si no puede verificarse
   el vínculo o el costo, el reporte informa `cost_unavailable`. `cash_journey`
   se calcula por jornada, sin backfill por orden.
