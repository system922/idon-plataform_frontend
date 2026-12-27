# ET — Fase B: aplicación de cambios al provisioner

## Alcance

Se aplicaron únicamente los cambios A, B y C aprobados en `src/db/functions/provision_business_tenant.sql`. No se modificaron el gate de `expenses`, `pos_payments`, rutas, controladores ni migraciones. Se creó este informe, el único archivo adicional solicitado. No se ejecutaron SQL, migraciones, `node --check` ni comandos contra PostgreSQL.

Las líneas citadas a continuación son las del archivo después de aplicar los cambios.

## 1. Diff aplicado

### A — FKs condicionales de `fifo_lots`

**Ubicación final:** argumento que alimenta `%s` en `CREATE TABLE fifo_lots`, líneas 2686-2714.

**Antes:**

```sql
      CASE WHEN ANY_MATCH(v_modules, 'purchases') THEN format(
        ', CONSTRAINT fifo_lots_purchase_receipt_id_fkey
             FOREIGN KEY (purchase_receipt_id)
             REFERENCES %I.purchase_receipts(id) ON DELETE SET NULL,
           CONSTRAINT fifo_lots_purchase_order_item_comm_id_fkey
             FOREIGN KEY (purchase_order_item_comm_id)
             REFERENCES %I.purchase_order_items_comm(id) ON DELETE SET NULL',
        p_schema_name, p_schema_name)
      ELSE '' END);
```

**Después:**

```sql
      concat(
        CASE WHEN ANY_MATCH(v_modules, 'purchases') THEN format(
          ', CONSTRAINT fifo_lots_purchase_receipt_id_fkey
               FOREIGN KEY (purchase_receipt_id)
               REFERENCES %I.purchase_receipts(id) ON DELETE SET NULL,
             CONSTRAINT fifo_lots_purchase_order_item_comm_id_fkey
               FOREIGN KEY (purchase_order_item_comm_id)
               REFERENCES %I.purchase_order_items_comm(id) ON DELETE SET NULL',
          p_schema_name, p_schema_name)
        ELSE '' END,
        CASE WHEN to_regclass(format('%I.%I', p_schema_name, 'stock_transfers')) IS NOT NULL THEN format(
          ', CONSTRAINT fifo_lots_transfer_id_fkey
               FOREIGN KEY (transfer_id)
               REFERENCES %I.stock_transfers(id) ON DELETE SET NULL',
          p_schema_name)
        ELSE '' END,
        CASE WHEN to_regclass(format('%I.%I', p_schema_name, 'stock_transfer_items')) IS NOT NULL THEN format(
          ', CONSTRAINT fifo_lots_transfer_item_id_fkey
               FOREIGN KEY (transfer_item_id)
               REFERENCES %I.stock_transfer_items(id) ON DELETE SET NULL',
          p_schema_name)
        ELSE '' END,
        CASE WHEN to_regclass(format('%I.%I', p_schema_name, 'production_batches')) IS NOT NULL THEN format(
          ', CONSTRAINT fifo_lots_production_batch_id_fkey
               FOREIGN KEY (production_batch_id)
               REFERENCES %I.production_batches(id) ON DELETE SET NULL',
          p_schema_name)
        ELSE '' END
      ));
```

Se conservan las dos FKs de compras. Cada FK nueva se incluye sólo si su tabla de destino existe en el schema tenant.

### B — Índice de `audit_logs`

**Ubicación final:** líneas 737-739, después del índice por fecha y antes de `v_table_count`.

**Antes:**

```sql
  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS %I_audit_logs_created_at_desc_idx ON %I.audit_logs (created_at DESC)',
    p_schema_name, p_schema_name);
  v_table_count := v_table_count + 1;
```

**Después:**

```sql
  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS %I_audit_logs_created_at_desc_idx ON %I.audit_logs (created_at DESC)',
    p_schema_name, p_schema_name);
  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS audit_logs_branch_created_at_idx ON %I.audit_logs (branch_id, created_at DESC)',
    p_schema_name);
  v_table_count := v_table_count + 1;
```

### C — Dependencia `purchases → inventory`

**Ubicación final:** líneas 177-179, inmediatamente después de `purchases → suppliers` y antes del bloque POS.

**Antes:**

```sql
  IF ANY_MATCH(v_modules, 'purchases') AND NOT ANY_MATCH(v_modules, 'suppliers') THEN
    v_modules := array_append(v_modules, 'suppliers');
  END IF;

  -- kitchen, tables, delivery, einvoicing, orders y retail requieren pos (pos_orders FK)
```

**Después:**

```sql
  IF ANY_MATCH(v_modules, 'purchases') AND NOT ANY_MATCH(v_modules, 'suppliers') THEN
    v_modules := array_append(v_modules, 'suppliers');
  END IF;

  IF ANY_MATCH(v_modules, 'purchases') AND NOT ANY_MATCH(v_modules, 'inventory') THEN
    v_modules := array_append(v_modules, 'inventory');
  END IF;

  -- kitchen, tables, delivery, einvoicing, orders y retail requieren pos (pos_orders FK)
```

## 2. Verificación estática

- **Balance de paréntesis:** pasó un escaneo léxico del archivo, incluyendo los cuerpos PL/pgSQL; no se detectaron paréntesis sin pareja ni cierres extra. Se revisó además el bloque dinámico de `fifo_lots`.
- **Comillas:** las comillas simples, identificadores entre comillas dobles y delimitadores dollar-quoted quedaron cerrados; el escaneo no encontró literales sin terminar.
- **Comas:** los fragmentos añadidos no dejan comas finales. Cada restricción opcional comienza con coma para separarse de la columna anterior; los argumentos de `concat` están separados y el último no tiene coma final.
- **Palabras reservadas:** revisión estática/manual de los bloques A-C; no se detectaron palabras reservadas usadas como identificadores sin delimitar.
- **Límite:** esto es validación estática, no análisis del parser de PostgreSQL ni validación runtime. `node --check` no aplica al archivo SQL y no se ejecutó.

### Integridad del cambio

| Medición | Resultado |
|---|---:|
| Líneas antes | 3892 |
| Líneas después | 3919 |
| Diferencia neta | +27 |
| Líneas agregadas | 27 |
| Líneas anteriores sustituidas/eliminadas | 9 |
| Bloques lógicos cambiados | 3 (A, B y C) |

Para comprobar que el resto del archivo permaneció idéntico, se revirtieron en memoria los tres fragmentos aprobados y se comparó el SHA-256 con la huella registrada antes de editar:

- SHA-256 previo: `B96A2F26698FCA5F3714C5EB767000156B327919852E82CAEC79D92F92BCB471`
- Resultado de reconstrucción inversa: **coincide**.

La comparación verifica que, fuera de esos tres bloques, el contenido original no cambió.

## 3. Propuesta de prueba en staging (no ejecutada)

Realizarla sólo en una base staging aislada y con un negocio descartable. El cargador de funciones se ejecuta en el flujo `migrate:control-plane` (`src/db/migrate.js:276-319`) y procesa los archivos `.sql` de `src/db/functions`. No usar una conexión de producción.

En PowerShell, una vez autorizada y configurada la conexión exclusiva de staging:

```powershell
$env:DATABASE_URL = "<URL exclusiva de staging>"
npm run migrate:control-plane
```

Con un negocio de pruebas cuyo único módulo directo sea `purchases`, invocar el endpoint administrativo existente con credenciales de staging:

```powershell
curl.exe -X POST "$env:STAGING_API/api/admin/businesses/$env:BUSINESS_ID/provision" `
  -H "Authorization: Bearer $env:STAGING_ADMIN_TOKEN"
```

Después, desde una sesión `psql` conectada exclusivamente a staging, verificar las FKs que corresponden al conjunto de tablas creado y el índice:

```powershell
psql $env:STAGING_DATABASE_URL -v ON_ERROR_STOP=1 -v tenant_schema="$env:TENANT_SCHEMA" -c "SELECT conname, confrelid::regclass AS referenced_table FROM pg_constraint WHERE conrelid = format('%I.%I', :'tenant_schema', 'fifo_lots')::regclass AND conname IN ('fifo_lots_purchase_receipt_id_fkey', 'fifo_lots_purchase_order_item_comm_id_fkey', 'fifo_lots_transfer_id_fkey', 'fifo_lots_transfer_item_id_fkey', 'fifo_lots_production_batch_id_fkey') ORDER BY conname;"
psql $env:STAGING_DATABASE_URL -v ON_ERROR_STOP=1 -v tenant_schema="$env:TENANT_SCHEMA" -c "SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = :'tenant_schema' AND indexname = 'audit_logs_branch_created_at_idx';"
```

Repetir con un tenant descartable de Agua sin POS para confirmar que su provisioning no exige estructuras POS y que sólo se generan FKs de FIFO para tablas realmente presentes. Comprobar también que `purchases` recibe las tablas de inventario esperadas. Revisar resultados antes de promover el cambio; ninguno de estos comandos se ejecutó durante esta tarea.
