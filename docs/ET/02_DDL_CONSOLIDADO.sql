-- ET - Fase B: fragmentos propuestos para integrar manualmente
-- en src/db/functions/provision_business_tenant.sql.
-- NO EJECUTAR este archivo como migración ni contra PostgreSQL.
-- No es un provisioner autónomo.

-- A) Reemplazar el CASE actual que alimenta el %s del CREATE TABLE fifo_lots
-- (provision_business_tenant.sql, anclaje actual: líneas 2679-2687).
-- Preserva las FKs de compras y agrega cada FK sólo si su target existe.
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
      )

-- B) Insertar después del índice audit_logs_created_at_desc_idx
-- y antes del incremento de v_table_count (anclaje actual: líneas 730-733).
  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS audit_logs_branch_created_at_idx ON %I.audit_logs (branch_id, created_at DESC)',
    p_schema_name);

-- C) Insertar después de la dependencia actual purchases -> suppliers
-- y antes del bloque de dependencias de POS (anclaje actual: líneas 172-177).
  -- purchases requiere inventory además de suppliers
  IF ANY_MATCH(v_modules, 'purchases') AND NOT ANY_MATCH(v_modules, 'inventory') THEN
    v_modules := array_append(v_modules, 'inventory');
  END IF;

-- D) No añadir purchases al gate actual de expenses:
-- el provisioner conserva accounting OR pos OR activos_retornables.
-- El DDL runtime de purchasesRouter.js se retira en Fase D; revisar allí
-- el acceso al endpoint para que no dependa de crear expenses bajo demanda.

-- E) No cambiar el tipo de pos_payments.status en el provisioner:
-- ya usa <schema>.payment_status. Retirar en Fase D los CREATE TABLE
-- runtime alternativos que declaran status VARCHAR(50), tras revisar valores.

-- F) No duplicar aquí los índices multibranch de pos_orders, ya incorporados.
-- La verificación de catálogo por módulos y el ajuste de provisioned_at
-- quedan para las fases D y E, respectivamente.
