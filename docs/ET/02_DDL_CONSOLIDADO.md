# ET — Fase B: propuesta de DDL consolidado

**Estado:** propuesta estática; no aplicada al provisioner.  
**Corte de referencias:** líneas actuales de los archivos fuente, antes de cualquier edición.  
**Alcance:** definir los cambios de DDL que se incorporarían a `src/db/functions/provision_business_tenant.sql`. El archivo complementario `02_DDL_CONSOLIDADO.sql` contiene únicamente fragmentos para integrar, no una migración.

No se modificó código fuente ni se ejecutaron SQL, migraciones o consultas a PostgreSQL. Como formato uniforme para cada cambio se indican evidencia, ubicación, propuesta, condición y justificación.

## 1. Diff puntual del provisioner

### A. FKs faltantes en `fifo_lots`

**Evidencia:** las columnas están en el `CREATE TABLE` de `fifo_lots` (`provision_business_tenant.sql:2656-2673`); la migración histórica define las tres relaciones (`docs/ET/01_ANALISIS.md:93-95`, basada en `00005-warehouse-inventory-operations.sql:309-333`). El provisioner añade hoy al fragmento `%s` únicamente las FKs de compras (`provision_business_tenant.sql:2679-2687`).

**Ubicación exacta:** sustituir el argumento `CASE WHEN ANY_MATCH(v_modules, 'purchases') ... END` de las líneas actuales 2679-2687, que alimenta el `%s` de la línea 2673. No insertar `ALTER TABLE`: las restricciones deben formar parte del `CREATE TABLE fifo_lots`.

**Propuesta:** conservar las dos FKs actuales de compras y concatenar una restricción por tabla referenciada, sólo cuando esa tabla exista en el schema tenant. El fragmento completo está en `02_DDL_CONSOLIDADO.sql`, sección A.

| Columna de `fifo_lots` | Referencia | Condición de inclusión |
|---|---|---|
| `transfer_id` | `stock_transfers(id)` | `to_regclass` encuentra `p_schema_name.stock_transfers` |
| `transfer_item_id` | `stock_transfer_items(id)` | `to_regclass` encuentra `p_schema_name.stock_transfer_items` |
| `production_batch_id` | `production_batches(id)` | `to_regclass` encuentra `p_schema_name.production_batches` |

Cada condición se evalúa de forma independiente. Así, Agua puede crear `fifo_lots` sin depender de POS, transferencias o producción; y si una estructura referenciada no está instalada, no se genera una FK rota. La dependencia `purchases → inventory` propuesta en C no implica instalar producción.

### B. Índice faltante de `audit_logs`

**Evidencia:** `audit_logs` ya declara `branch_id` con FK a `branches` (`provision_business_tenant.sql:715-726`). Sus índices actuales son por tabla/acción y por fecha (`:728-732`); falta el índice compuesto histórico señalado en `01_ANALISIS.md:70,96`.

**Ubicación exacta:** insertar después del índice de `created_at DESC` de las líneas actuales 730-732 y antes del incremento de `v_table_count` en la línea 733.

**Fragmento propuesto:**

```sql
  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS audit_logs_branch_created_at_idx ON %I.audit_logs (branch_id, created_at DESC)',
    p_schema_name);
```

El nombre coincide exactamente con `00012-audit-log-branch.sql:23-24`; el índice queda en el schema de la tabla tenant.

### C. Dependencia `purchases → inventory`

**Evidencia:** la resolución actual agrega `suppliers` si se contrató `purchases` (`provision_business_tenant.sql:172-175`). La decisión aprobada para esta fase establece también `purchases → inventory`.

**Ubicación exacta:** después del bloque de dependencia de `suppliers` (línea actual 175), antes del bloque de módulos que requieren POS (línea actual 177).

**Fragmento propuesto:**

```sql
  -- purchases requiere inventory además de suppliers
  IF ANY_MATCH(v_modules, 'purchases') AND NOT ANY_MATCH(v_modules, 'inventory') THEN
    v_modules := array_append(v_modules, 'inventory');
  END IF;
```

Se preserva la dependencia existente de `suppliers`. La incorporación de `inventory` resuelve la dependencia estructural aprobada; no agrega automáticamente un módulo de producción ni cambia por sí sola el DDL de `purchases`.

### D. Gate de `expenses` y DDL runtime en compras

**Evidencia:** el gate del provisioner es `accounting OR pos OR activos_retornables` (`provision_business_tenant.sql:2710-2711`). El comentario explica que los resúmenes de caja consumen gastos fuera de `accounting` (`:2713-2714`). `expenses` y `expense_categories` se crean dentro de ese bloque (`:2716-2749`). El inventario de DDL runtime identifica una creación alternativa y más corta de `expenses` en `purchasesRouter.js:80-96` (`01_ANALISIS.md:119`).

**Conclusión y acción de Fase B:** el gate actual no depende de `purchases`. Mantener la compatibilidad estructural para POS y Agua, cuyos resúmenes de caja leen gastos; la propiedad funcional de gastos sigue siendo `accounting`, conforme a la decisión aprobada. No añadir `purchases` al gate ni crear una tabla operativa adicional desde ese módulo.

**Fase D:** retirar el `CREATE TABLE IF NOT EXISTS expenses` de `purchasesRouter.js:80-96` después de confirmar que los consumidores usan la estructura del provisioner. La retirada del DDL no debe dejar accesible el endpoint de gastos para una selección `purchases` que no incluya `accounting`, POS o Agua; validar el gate/autorización del endpoint en esa fase.

### E. Tipo de `pos_payments.status`

**Evidencia:** el provisioner crea el tipo tenant `payment_status` (`provision_business_tenant.sql:335-337`) y usa `%I.payment_status` en `pos_payments.status` (`:1172-1181`). En cambio, los `CREATE TABLE` runtime declaran `status VARCHAR(50)` en `posGeneral.js:276-289` y `ordenes.js:461-475` (`01_ANALISIS.md:114,118`).

**Conclusión:** el provisioner ya tiene la forma acordada —ENUM—, por lo que no se propone cambiar el `CREATE TABLE pos_payments`. Conservar el ENUM como estructura canónica y eliminar en Fase D las creaciones runtime duplicadas de `pos_payments`; antes de retirarlas, verificar que los valores que escriben los consumidores sean miembros de `payment_status` (`pending`, `completed`, `failed`, `refunded`). La compatibilidad de datos runtime existentes no se valida ni se cambia en esta fase.

### F. Otros hallazgos del análisis que requieren seguimiento

1. **Índices POS multibranch:** la revisión de `00028-pos-orders-multibranch.sql` confirma que `branch_id`, `emission_point_id` y sus índices ya están en el provisioner (`01_ANALISIS.md:81`; `provision_business_tenant.sql:1093-1139`). No se propone duplicarlos.
2. **Migraciones 00004/00005:** sus estructuras están incorporadas en definiciones finales, con excepción de las tres FKs de FIFO descritas en A (`01_ANALISIS.md:62-63,93-95`). No se traslada DML de backfill ni se editan migraciones históricas.
3. **Verificación estructural:** el análisis no encontró una función que contraste el resultado del provisioner con un catálogo esperado por módulos (`01_ANALISIS.md:174`). Incorporar ese control corresponde a la Fase D y requiere cambios adicionales al provisioner; no se mezcla con estos fragmentos de consolidación DDL.
4. **`provisioned_at`:** su ajuste corresponde a la Fase E (`01_ANALISIS.md:176`). No es un cambio DDL de esta propuesta.
5. **Seeds y configuración:** los roles `owner`, `admin`, `cashier` y settings aprobados (`currency=USD`, `timezone=America/Guayaquil`, `locale=es-EC`, `tax_rate_default=15`) se mantienen para Fase C; no se incluyen en este DDL ni se insertan datos operativos aquí.

## 2. Resumen de cambios propuestos

| ID | Objeto | Cambio propuesto | Condición/fase |
|---|---|---|---|
| A | `fifo_lots` | Añadir las tres FKs faltantes dentro del `CREATE TABLE`, preservando las FKs de compras existentes | Cada FK se agrega sólo si existe su tabla referenciada |
| B | `audit_logs` | Añadir índice `(branch_id, created_at DESC)` | Estructura común |
| C | Resolución de módulos | Agregar `inventory` cuando se contrate `purchases` | Dependencia aprobada; conservar `suppliers` |
| D | `expenses` | No ampliar el gate actual con `purchases`; quitar el DDL runtime duplicado | Retiro runtime en Fase D; revisar acceso del endpoint |
| E | `pos_payments` | Mantener ENUM en provisioner; eliminar DDL runtime divergente | Retiro runtime en Fase D, tras revisar valores |
| F | Verificación/manifiesto | Mantener como seguimiento, fuera del parche DDL de Fase B | Verificador en Fase D; `provisioned_at` en Fase E |

## 3. Límites y verificación estática

- Los anclajes de línea son los del provisioner y rutas actuales; al insertar fragmentos, las líneas posteriores cambiarán.
- `02_DDL_CONSOLIDADO.sql` no es una migración ni debe ejecutarse directamente. Sus fragmentos se deben integrar en el provisioner activo.
- No se proponen cambios a archivos fuente, migraciones históricas, `public`, control-plane, datos de negocio o tenants existentes.
- `provision_business_tenant copy.sql.bak` no termina en `.sql`. El cargador de funciones filtra por sufijo `.sql` (`src/db/migrate.js:311-317`); por tanto, ese respaldo no coincide con el filtro. La evaluación corresponde a la copia archivada en el workspace en este corte.
- La propuesta cubre únicamente las brechas estructurales confirmadas en el análisis disponible; no constituye validación runtime ni garantiza compatibilidad con schemas ya existentes.
