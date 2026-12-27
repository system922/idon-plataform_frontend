# INV-01 — Inventario y bodegas

## Alcance

Se consolidó la validación de bodega/sucursal y la reconciliación de stock por
ubicación en el servicio de inventario. No se ejecutó SQL, no se accedió a la BD
y no se ejecutó build.

## Evidencia de inspección

### Esquema provisioner

- `src/db/functions/provision_business_tenant.sql:444-512` define bodegas,
  tipos y la bodega central única.
- `src/db/functions/provision_business_tenant.sql:518-585` define guardas
  activas para referencias y transferencias.
- `src/db/functions/provision_business_tenant.sql:1532-1579` define
  inventario físico y su bodega/sucursal.
- `src/db/functions/provision_business_tenant.sql:1633-1667` define
  movimientos de inventario y su bodega.
- `src/db/functions/provision_business_tenant.sql:1669-1701` define
  `product_stock` como stock por bodega/sucursal y su índice único.
- `src/db/functions/provision_business_tenant.sql:1847-1908` define
  transferencias y ítems con guardas de bodega activa.
- `src/db/functions/provision_business_tenant.sql:1955-2016` confirma las
  estructuras equivalentes para tenants sin módulo Inventory pero con compras
  o activos retornables.
- `src/db/migrations/tenant/core/00004-create-warehouses.sql:1-50` confirma
  los tipos `CENTRAL`, `SUCURSAL`, `ADICIONAL` y la unicidad central.
- `src/db/migrations/tenant/core/00004-create-warehouses.sql:147-210` confirma
  índices, FKs y guardas activas de `product_stock` e
  `inventory_movements`.

### Servicios y rutas

- `src/services/inventoryStockService.js:43-67` valida bodega activa y
  pertenencia a sucursal.
- `src/services/inventoryStockService.js:209-267` añade el movimiento
  canónico `applyMovement`.
- `src/services/inventoryStockService.js:183-199` y
  `src/services/inventoryStockService.js:339-361` reconcilian `products.stock`
  desde `product_stock`/`raw_material_stock`.
- `src/routes/stockTransfers.js:119-151` valida las bodegas antes de iniciar
  la transferencia y registra sucursales origen/destino.
- `src/routes/stockTransfers.js:282-357` usa `applyMovement` para movimientos
  de productos y mantiene la entrada/salida dentro de la transacción.
- `src/routes/inventoryRoutes.js:220-225` y
  `src/routes/inventoryRoutes.js:1077-1086` restringen ajustes físicos/manuales
  a bodega sucursal/adicional perteneciente al contexto.
- `src/controllers/warehousesController.js:7,133-150` limita los tipos a
  `CENTRAL`, `SUCURSAL` y `ADICIONAL` y valida central/sucursal.
- `src/controllers/warehousesController.js:179-181` impide desactivar la central.
- `src/controllers/warehousesController.js:380-386` conserva la regla de central
  única y exige bodega de sucursal para `SUCURSAL`.
- `src/controllers/waterDistributionController.js:276-320` valida bodega activa
  de sucursal/adicional antes de mover stock ligado a Agua.
- `src/controllers/waterDistributionController.js:737-772`,
  `:827-883` y `:918-948` sustituyen lecturas de `p.stock` por
  `product_stock` filtrado por sucursal/bodega.
- `src/controllers/waterDistributionController.js:1968-2016` exige una bodega
  explícita en devoluciones y usa el validador no-fallback.

## Cambios aplicados

### Servicio de stock

Se extendió `src/services/inventoryStockService.js` para:

- validar bodega activa;
- rechazar central en operaciones de sucursal;
- validar que `SUCURSAL.branch_id` coincida con la sucursal;
- permitir `ADICIONAL` sin sucursal o perteneciente a la sucursal seleccionada;
- evitar fallback automático a central;
- aplicar locks `FOR UPDATE` a las filas de stock;
- rechazar ubicaciones que quedarían negativas;
- insertar `inventory_movements` desde `applyMovement`;
- reconciliar `products.stock` con la suma de `product_stock` por bodega;
- reconciliar materia prima desde `raw_material_stock`.

### Transferencias

`stockTransfers.js`:

- rechaza central como origen/destino;
- rechaza bodegas ajenas a la sucursal del JWT/contexto;
- conserva el bloqueo y `COMMIT/ROLLBACK` transaccional;
- separa salida/entrada mediante `applyMovement`;
- conserva idempotencia y movimientos FIFO sin duplicar movimientos de producto.

### Inventario físico y ajustes

`inventoryRoutes.js`:

- crea inventarios solo en bodegas sucursal/adicional válidas para la sucursal;
- aplica ajustes por `changeProductStock` y FIFO dentro de la transacción;
- elimina central/`branch_id NULL` como fallback implícito en escrituras.

### Bodegas

`warehousesController.js` ya consolidaba:

- tipos permitidos;
- central única;
- central no desactivable;
- central sin sucursal;
- `SUCURSAL` con sucursal obligatoria;
- múltiples bodegas `SUCURSAL` por sucursal;
- validación de sucursal activa al crear/asignar.

### Agua

`waterDistributionController.js`:

- devuelve stock por bodega/sucursal usando `product_stock`;
- no usa central como fallback;
- rechaza bodega inactiva o ajena a la sucursal;
- exige bodega explícita en devoluciones y retornos.

## Escrituras migradas y pendientes

| Clasificación | Estado | Evidencia |
|---|---|---|
| INV-01 principal | Migrado | `changeProductStock`/`applyMovement` controla stock y movimiento |
| COMP-01 compras | Centralizado parcialmente | `purchaseReceipts.js:104-113` usa `changeProductStock`; queda movimiento directo y requiere migrar a `applyMovement` |
| REC-01 producción | Centralizado parcialmente | `production.js:249-301` usa stock por ubicación; movimientos directos para materia prima/terminados requieren normalización final |
| POS-01 ventas POS | Centralizado parcialmente | `cashRegister.js:528-536,951-958` usa `changeProductStock` + FIFO, pero algunos movimientos siguen gestionados por FIFO |
| AGUA-01 | Centralizado parcialmente | `waterDistributionController.js:276-320` usa stock por ubicación y validación; la inserción de movimientos FIFO puede normalizarse después |
| Transferencias | Migrado | Productos usan `applyMovement`; materias primas usan el movimiento de stock centralizado existente |
| Inventario físico/manual | Centralizado parcialmente | Stock usa `changeProductStock`; movimientos de ajuste siguen pasando por `fifoService.registerAdjustment` |

Copias legacy `inventoryRoutes copy.js`, `purchaseReceipts copy.js` y archivos
`.bak` no participan en el montaje activo y no se modificaron.

## Archivos modificados

- `src/services/inventoryStockService.js`
- `src/routes/stockTransfers.js`
- `src/routes/inventoryRoutes.js`
- `src/controllers/warehousesController.js`
- `src/controllers/waterDistributionController.js`
- `test/inventory-stock-location.test.js`

## Líneas modificadas

Esta implementación modifica servicio, rutas, controlador de Agua y una prueba
nueva. `warehousesController.js` no recibió cambios funcionales adicionales:
ya cumplía tipos, central única y múltiples `SUCURSAL` sin cardinalidad única.

## Validación

- `node --check src/services/inventoryStockService.js`
- `node --check src/routes/stockTransfers.js`
- `node --check src/routes/inventoryRoutes.js`
- `node --check src/controllers/waterDistributionController.js`
- `node --check src/controllers/warehousesController.js`
- `node --test test/inventory-stock-location.test.js`: 5/5 pasaron.
- Pruebas relacionadas: 7/7 pasaron con el test de migración seleccionado.
- `git diff --check`: pasó.
- No se ejecutó SQL ni se tocó la base de datos.
- No se ejecutó build.

## Decisiones pendientes

1. **ADICIONAL con sucursal:** la implementación permite `ADICIONAL` general
   (`branch_id NULL`) o asignada a una sucursal. Esto coincide con la restricción
   de esquema; confirmar si toda bodega adicional debe requerir sucursal.
2. **Centro central sin contexto:** permanece permitido para operaciones
   explícitas sin sucursal, como compras. No se usa como fallback desde una
   operación de sucursal.
3. **Normalización de movimientos:** FIFO/compras/producción todavía crean
   movimientos propios además del movimiento de stock. Completar la adopción
   total de `applyMovement` en COMP-01/REC-01/POS-01/AGUA-01.

## Checklist runtime

- [ ] Dos sucursales venden el mismo producto sin compartir stock.
- [ ] Dos ventas concurrentes no dejan stock negativo.
- [ ] Una transferencia confirma salida y entrada sin movimientos duplicados.
- [ ] Reintentar una transferencia con la misma clave devuelve el mismo resultado.
- [ ] Bodega inactiva es rechazada.
- [ ] Bodega de otra sucursal es rechazada.
- [ ] Central no se usa como fallback en escritura de sucursal.
- [ ] Inventario físico registra ajustes solo en su bodega validada.
- [ ] `products.stock` iguala la suma de `product_stock` por `warehouse_id`.
- [ ] Agua devuelve stock solo de bodegas de la sucursal activa.
- [ ] Devolución de Agua rechaza bodega ajena/inactiva.
