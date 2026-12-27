# Auditoría de producción y costo FIFO

## Alcance y método

Auditoría estática del backend: esquema de tenant, endpoint de producción,
servicios de costo/inventario y ventas FIFO. No se ejecutó SQL, no se consultó
ningún tenant y no se modificó código de aplicación. La ruta solicitada
`C:\Users\JEFFERSON\idon-plataforma\docs\TESORERIA` no existe en el workspace;
este entregable se guardó en `C:\Users\JEFFERSON\idon-plataform\docs\TESORERIA`.

La evidencia de datos describe el esquema declarado por el provisioner y las
migraciones revisadas, no confirma que una instalación/tenant específico tenga
ya todas las migraciones aplicadas.

## Evidencia del esquema

Fuente: `src/db/functions/provision_business_tenant.sql`.

| Tabla | Columnas relevantes / relación | Evidencia |
|---|---|---|
| `products` | `id`, `product_type` (default `COMMERCIAL`), `stock`, `unit_cost`; producto compuesto usa una `recipe` asociada. | `:884-902`, `:899` |
| `recipes` | `id`, `product_id` único, `yield_qty`, `yield_unit`, `total_cost`, `is_active`; `product_id -> products.id`. | `:2295-2312` |
| `recipe_ingredients` | `recipe_id -> recipes.id`, `raw_material_id -> raw_materials.id`, `quantity`, `conversion_factor`, `unit_cost`, `total_cost`. | `:2346-2364` |
| `raw_materials` | `id`, `stock`, `unit_cost`, `is_active`, `is_composite`, `recipe_id`. | `:2315-2341` |
| `raw_material_stock` | `raw_material_id`, `warehouse_id`, `quantity`, `average_unit_cost`; único por materia prima y bodega. | `:2424-2433` |
| `raw_material_movements` | `raw_material_id`, `movement_type`, `quantity`, `reference_type`, `reference_id`, `warehouse_id`, `unit_cost`. | `:2368-2385` |
| `raw_material_fifo_lots` | `raw_material_id`, `warehouse_id`, `quantity`, `remaining_quantity`, `unit_cost NOT NULL CHECK >= 0`, `purchase_date`, `source_reference` único. | `:2435-2448` |
| `production_batches` | `product_id`, `recipe_id`, `warehouse_id`, cantidad de salida, `unit_cost`, `total_cost`, `status`, `created_at`. | `:2537-2549` |
| `production_batch_items` | una fila por materia prima/lote de producción: `quantity`, `unit_cost`, `total_cost`; `source_recipe_id`; unique `(production_batch_id, raw_material_id)`. | `:2551-2560` |
| `inventory_movements` | `product_id`, `type`, `quantity`, `unit_cost`, `reference_id`, `reference_type`, `applied`, `warehouse_id`. | `:2195-2224` |
| `product_stock` | cantidad por `product_id` y `warehouse_id`/sucursal; no almacena costo por ubicación. | `:2255-2270` |
| `fifo_lots` | producto y bodega, `production_batch_id` FK a producción, `source_fifo_lot_id`, `quantity`, `remaining_quantity`, `unit_cost NOT NULL`, fecha FIFO y estado activo. | `:3369-3395`, FK `:3533-3543` |

`production_batches` y `production_batch_items` también se crean en la
migración `src/db/migrations/tenant/core/00005-warehouse-inventory-operations.sql:271-298`.
La tabla de asignaciones materia-prima-lote consumido y la tabla de
asignaciones lote-producido-lote vendido **no aparecen** en el esquema
inspeccionado.

## Flujo actual de producción

1. `src/app.js:101,266` monta la ruta como `POST /api/production/batches`.
   `src/routes/production.js:18-34` valida producto, bodegas y cantidad
   positiva entera; `:53-55` inicia una transacción. Las escrituras del proceso
   se confirman juntas (`:341-342`) o se revierten ante error (`:346-352`).
2. `src/routes/production.js:143-162` exige producto con receta activa.
   `src/services/productionRecipeService.js:5-83` expande recetas anidadas,
   aplica rendimiento y conversiones, combina ingredientes repetidos y
   rechaza receta inactiva/vacía, componentes inactivos, ciclos o cantidades
   inválidas. `recipe_ingredients.unit_cost/total_cost` no son la fuente del
   costo para producir.
3. La ruta compara los requerimientos con stock total y de la bodega
   (`src/routes/production.js:184-224`). Después llama
   `consumeRawMaterialFifoRequirements` (`:226-238`).
4. `src/services/rawMaterialFifoService.js:19-27` bloquea las capas de
   `raw_material_fifo_lots` de esa materia prima/bodega con stock y las ordena
   por `purchase_date, created_at, id`. `:29-39` exige que la cantidad de
   capas alcance; `:47-52` comprueba costo numérico no negativo. `:53-68`
   calcula `totalCost = Σ(cantidad tomada × unit_cost de la capa)` y registra
   `usedLots` en memoria. Primero se preplanifican todos los ingredientes y
   después se descuentan las capas (`:85-131`). Una falta FIFO produce error
   409; al estar dentro de la transacción de producción no se completa
   parcialmente.
5. `src/routes/production.js:233-238` asigna a cada requisito el costo total
   FIFO y su costo promedio consumido. `:240-260` suma esos totales, divide
   por la cantidad de producto terminado y guarda `production_batches.unit_cost`
   y `total_cost`.
6. `src/routes/production.js:263-306` descuenta stock agregado de materias
   primas y guarda `production_batch_items` y un `raw_material_movements`
   `movement_type='production'`, con `reference_type='production_batch'` y
   costo promedio por ingrediente. **No guarda en una tabla una fila por cada
   capa FIFO consumida**; el servicio devuelve los lotes usados, pero la ruta
   no persiste `usedLots`.
7. `src/routes/production.js:309-317` aumenta el producto terminado en
   `product_stock` mediante `changeProductStock`. Luego `:319-338` crea:
   - `inventory_movements`: `type='production_in'`, cantidad positiva,
     `unit_cost` del lote, `reference_type='production_batch'`,
     `reference_id=batchId`, `applied=TRUE`.
   - un `fifo_lots` con `production_batch_id=batchId`, cantidad restante
     inicial igual a la cantidad producida y el mismo `unit_cost`.

### Regla de costo vigente

Para un batch:

```text
costo total del batch = Σ (cantidad requerida de cada materia prima
                           × costo FIFO real de las capas que consume)
unit_cost del terminado = costo total del batch / cantidad producida
```

Los valores se guardan con precisión de cuatro decimales en las tablas de
producción/lotes. `products.unit_cost` se mantiene aparte como costo agregado
ponderado por `changeProductStock` (`src/services/inventoryStockService.js:95-100,160-163,196-200`).
Ese promedio no reemplaza el costo snapshot de `fifo_lots` ni el costo escrito
en el movimiento `production_in`.

## Cambio de costo de materia prima e históricos

Una recepción MANUFACTURED guarda el costo de recepción en el movimiento y
crea una nueva capa `raw_material_fifo_lots` con ese `unit_cost`
(`src/routes/purchaseReceipts.js:136-195`, invocación por recepción en
`:1668-1680`). Por tanto:

- Una producción nueva consulta capas FIFO **disponibles en su bodega**. Si
  hay capas antiguas sin consumir, las consume primero, aunque haya entrado
  una compra posterior más cara/barata. El precio nuevo entra al costo cuando
  la producción llega a consumir sus capas.
- Cambiar `raw_materials.unit_cost` o `raw_material_stock.average_unit_cost`
  por sí solo no cambia los costos de capas existentes ni es la fuente usada
  por el cálculo de producción.
- Las producciones nuevas guardan costo nuevo en su propio batch, item,
  movimiento `production_in` y lote terminado. La ruta normal no recorre ni
  actualiza batches/lotes anteriores.

**Excepción relevante:** la migración
`src/db/migrations/tenant/core/00028-raw-material-fifo-lots-and-backfill.sql`
es una reconstrucción histórica de una sola vez (se detiene si la versión ya
está en `schema_migrations`, `:27-32`). Durante ese backfill vuelve a consumir
capas a la fecha histórica y actualiza `production_batch_items`,
`raw_material_movements`, `production_batches`, el `fifo_lots` de producto y
el `inventory_movements` `production_in` (`:127-260`). Esto puede corregir /
reescribir costos históricos durante la migración inicial; no es el
comportamiento de cada producción nueva. No se confirmó si ya corrió en ningún
tenant.

## Venta del producto terminado

- `src/services/fifoService.js:74-91` (`FIFOService.registerSale`) lee lotes
  activos del producto y bodega y los ordena por fecha de compra, creación e
  id. `:99-127` toma cantidades de cada lote y suma `cantidad × lot.unit_cost`;
  si falta cantidad, falla en vez de completar con otro costo.
- `:130-147` calcula costo unitario promedio ponderado de los lotes usados y
  persiste salida `inventory_movements.type='sale'`, cantidad negativa,
  `reference_type='pos_order'`, `reference_id=orderId` y ese costo.
  `src/routes/cashRegister.js:2070-2094` usa ese servicio al procesar ventas.
  La ruta de cierre de jornada usa `consumeFifoLots` y luego `applyMovement`
  con el costo promedio FIFO (`src/services/cashJournalService.js:586-605`).
- `src/services/salesCostService.js:67-109` obtiene el costo por orden/producto
  desde los movimientos `sale` aplicados, multiplicando cantidad absoluta por
  `unit_cost`. Esa es la fuente que consume el cálculo de utilidad de ventas.

Así, si la salida alcanza el lote producido, el FIFO de producto lee y consume
su `fifo_lots.unit_cost`, y ese costo llega al movimiento de venta. Sin
embargo, el movimiento de venta solo guarda el promedio de todos los lotes
usados; no guarda los ids/cantidades de cada lote consumido.

## Hallazgos y brechas

### Hallazgos confirmados por código

1. **Sí se crea un lote terminado con costo propio.** Cada ejecución exitosa
   del endpoint crea `production_batches`, un `inventory_movements` de
   `production_in` y un `fifo_lots` ligado por `production_batch_id`; los tres
   reciben el costo unitario derivado de las capas de ingredientes.
2. **El costo de nueva producción sale del FIFO de materia prima, no del
   precio actual promedio del maestro.** Una recepción a otro costo agrega una
   nueva capa; las producciones siguientes consumen primero las capas más
   antiguas aún disponibles. Eso conserva el costo histórico de inventario y
   puede demorar la aplicación completa del precio nuevo.
3. **La venta usa FIFO del producto terminado y reporta el costo en el
   movimiento.** El vínculo persistido llega desde la salida a `pos_order`, y
   desde el lote producido a `production_batch`; falta una relación persistida
   que pruebe qué lote(s) de producto abastecieron cada venta.

### Brechas / riesgos

- **Trazabilidad exacta de capas consumidas no persistida:** el costo agregado
  de producción queda guardado, pero no se puede auditar en SQL qué ids y
  cantidades de `raw_material_fifo_lots` formaron cada `production_batch_item`.
  La lista `usedLots` se descarta en la ruta.
- **Trazabilidad exacta de capas vendidas no persistida:** `registerSale`
  guarda costo promedio y orden, pero no las asignaciones de cada
  `fifo_lots.id` a la salida. Un reporte por movimiento no demuestra por sí
  mismo que una venta consumió un batch de producción específico.
- **Costo cero permitido:** las capas, batch, items y lote de producto aceptan
  `unit_cost = 0`. Si todas las capas consumidas cuestan cero, una producción
  válida queda con costo cero. Esto no inventa costo, pero no distingue
  “gratis/realmente cero” de “costo no informado”.
- **Guardas de venta desiguales:** `FIFOService.registerSale` lee y suma el
  costo sin la validación finita/no-negativa de `consumeFifoLots`
  (`fifoService.js:30-34` solo existe en el helper exportado). Las capas de
  productos tienen `unit_cost NOT NULL` pero el provisioner no declara
  `CHECK (unit_cost >= 0)` para `fifo_lots` (`provision_business_tenant.sql:3369-3385`).
- **Reporte protege incompletamente datos nulos:** `salesCostService.js:103`
  usa `COALESCE(im.unit_cost, 0)`, por lo que un movimiento de venta legacy
  con costo nulo se puede presentar como costo cero. Los movimientos nuevos
  de esta ruta reciben costo FIFO, pero el esquema permite `unit_cost` nulo en
  `inventory_movements`.
- **Backfill histórico:** `00028` actualiza costos de producciones anteriores
  como parte de su replay. Debe considerarse al decidir una garantía de
  inmutabilidad histórica absoluta.
- **No hay prueba de ruta de producción localizada:** existen pruebas unitarias
  para consumo FIFO (`src/services/rawMaterialFifoService.test.js:10-132`),
  pero no se encontró un test de `POST /api/production/batches` que verifique
  batch, stock, movimiento y lote juntos.

## Consultas de verificación para ejecutar manualmente

Reemplazar `tenant_schema` y los UUID de ejemplo antes de ejecutar. Estas
consultas se documentan solamente; **no fueron ejecutadas**.

### 1. Consistencia de costo del batch, movimiento y lote terminado

```sql
WITH item_costs AS (
  SELECT production_batch_id,
         COUNT(*) AS ingredient_rows,
         SUM(total_cost)::numeric AS ingredients_total_cost
  FROM tenant_schema.production_batch_items
  GROUP BY production_batch_id
),
production_movements AS (
  SELECT reference_id, product_id, warehouse_id,
         SUM(quantity)::numeric AS movement_quantity,
         MIN(unit_cost)::numeric AS movement_unit_cost,
         COUNT(*) AS movement_rows
  FROM tenant_schema.inventory_movements
  WHERE type = 'production_in'
    AND reference_type = 'production_batch'
    AND applied = TRUE
  GROUP BY reference_id, product_id, warehouse_id
)
SELECT pb.id AS batch_id, pb.product_id, pb.warehouse_id, pb.quantity,
       pb.unit_cost AS batch_unit_cost, pb.total_cost AS batch_total_cost,
       ic.ingredient_rows, ic.ingredients_total_cost,
       fl.id AS fifo_lot_id, fl.quantity AS lot_quantity,
       fl.remaining_quantity, fl.unit_cost AS fifo_lot_unit_cost,
       pm.movement_quantity, pm.movement_unit_cost, pm.movement_rows
FROM tenant_schema.production_batches pb
LEFT JOIN item_costs ic ON ic.production_batch_id = pb.id
LEFT JOIN tenant_schema.fifo_lots fl
  ON fl.production_batch_id = pb.id
 AND fl.product_id = pb.product_id
 AND fl.warehouse_id = pb.warehouse_id
LEFT JOIN production_movements pm
  ON pm.reference_id = pb.id::text
 AND pm.product_id = pb.product_id
 AND pm.warehouse_id = pb.warehouse_id
WHERE pb.id = 'UUID_DE_PRODUCCION'::uuid;
```

Comparar `batch_total_cost` con `ingredients_total_cost`; `batch_unit_cost`,
`fifo_lot_unit_cost` y `movement_unit_cost`; y las cantidades del batch,
movimiento y lote. Para el chequeo solicitado de costo positivo, añadir
`AND pb.unit_cost > 0 AND fl.unit_cost > 0` o revisar los ceros como excepciones
de negocio.

### 2. Costo guardado por ingrediente y movimiento de consumo

```sql
SELECT pb.id AS batch_id, pbi.raw_material_id, rm.name,
       pbi.quantity AS batch_quantity,
       pbi.unit_cost AS batch_item_unit_cost,
       pbi.total_cost AS batch_item_total_cost,
       rmm.quantity AS movement_quantity,
       rmm.unit_cost AS movement_unit_cost,
       rmm.warehouse_id, rmm.reference_type, rmm.reference_id
FROM tenant_schema.production_batches pb
JOIN tenant_schema.production_batch_items pbi
  ON pbi.production_batch_id = pb.id
JOIN tenant_schema.raw_materials rm ON rm.id = pbi.raw_material_id
LEFT JOIN tenant_schema.raw_material_movements rmm
  ON rmm.reference_type = 'production_batch'
 AND rmm.reference_id = pb.id
 AND rmm.movement_type = 'production'
 AND rmm.raw_material_id = pbi.raw_material_id
WHERE pb.id = 'UUID_DE_PRODUCCION'::uuid
ORDER BY pbi.raw_material_id;
```

Esto compara costo/cantidad del item con el movimiento agregado. **No prueba
qué capas fuente exactas se consumieron**, porque no hay tabla de asignaciones.

### 3. Stock terminado por bodega y ventas con costo de salida

```sql
SELECT pb.id AS batch_id, pb.product_id, pb.warehouse_id,
       ps.quantity AS product_stock_quantity,
       fl.quantity AS produced_lot_quantity,
       fl.remaining_quantity AS produced_lot_remaining,
       fl.unit_cost AS produced_lot_unit_cost
FROM tenant_schema.production_batches pb
LEFT JOIN tenant_schema.product_stock ps
  ON ps.product_id = pb.product_id
 AND ps.warehouse_id = pb.warehouse_id
LEFT JOIN tenant_schema.fifo_lots fl
  ON fl.production_batch_id = pb.id
 AND fl.product_id = pb.product_id
 AND fl.warehouse_id = pb.warehouse_id
WHERE pb.id = 'UUID_DE_PRODUCCION'::uuid;

SELECT po.id AS order_id, po.order_number, im.product_id, im.warehouse_id,
       im.quantity AS sold_quantity, im.unit_cost AS recorded_fifo_unit_cost,
       ABS(im.quantity) * im.unit_cost AS recorded_fifo_total_cost,
       im.reference_type, im.reference_id, im.created_at
FROM tenant_schema.inventory_movements im
JOIN tenant_schema.pos_orders po ON po.id::text = im.reference_id
WHERE im.type IN ('sale', 'venta')
  AND im.applied = TRUE
  AND po.id = 'UUID_DE_ORDEN'::uuid
ORDER BY im.product_id, im.created_at;
```

La segunda consulta valida el costo de salida vinculado a la orden, no la
identidad del lote usado. Para demostrar exactamente qué lote producido
abasteció esa venta hace falta persistir asignaciones FIFO lote→movimiento o
reproducir el ledger completo; el esquema actual no conserva esas asignaciones.

## Estado de implementación

Esta auditoría no cambia aplicación ni esquema. La propuesta y el orden sugerido
para una corrección futura están en `17_PLAN_CORRECCION_PRODUCCION_COSTO.md`.
