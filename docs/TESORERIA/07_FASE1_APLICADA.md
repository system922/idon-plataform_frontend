# 7. Fase 1 aplicada - DDL y features de Tesorería

## 7.1 Estado

Esta fase solo añade estructura. No activa rutas, servicios, integración de cierre ni cambios de interfaz.

Archivos añadidos o modificados:

- Provisioner: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql`
- Migración tenant: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrations\tenant\core\00037-treasury-cash-central.sql`
- Migración control-plane: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrations\control-plane\00040-treasury-features.sql`
- Documentación: `C:\Users\JEFFERSON\idon-plataform\docs\TESORERIA\07_FASE1_APLICADA.md`

El provisioner agrega:

- `cash_central_boxes`
- `cash_central_movements`
- `cash_central_transfers`
- `cash_central_reconciliations`
- `cash_central_reconciliation_methods`
- Una caja BUSINESS inicial `CENTRAL_BUSINESS` con saldo 0.
- Columnas nuevas en tablas existentes solo con `ADD COLUMN IF NOT EXISTS`.
- Índices no destructivos.

No se crean cajas por sucursal durante la provisión. Deben crearse mediante Fase 2/6.

## 7.2 Inserción en el provisioner

El provisioner ya crea branches, CAJA-01, cartera, recepción, gastos y cierre antes del bloque final.

El bloque de Tesorería se añadió después de:

- `cash_register_journals`, `cash_register_openings`, `cash_register_sessions`, `cash_register_closing`, `cash_register_journal_participants`
- `accounts_receivable`, `receivable_payments`
- `accounts_payable`, `accounts_payable_payments`
- `purchase_receipts`
- `expenses`
- `pos_payments`

Evidencia de tipos existentes:

- `accounts_receivable.id` es SERIAL/INTEGER:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:2781-2815`.
- `accounts_payable.id` es SERIAL/INTEGER:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:3707-3748`.
- `cash_register_closing.id` es SERIAL/INTEGER:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1849-1884`.
- `purchase_receipts.id` es UUID:
  `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:3070-3088`.
- `expenses.id` y pagos a proveedores usan INTEGER.

Por eso `cash_central_movements.receivable_id` y `expense_id` usan tipos INTEGER. `purchase_receipt_id` usa UUID.

## 7.3 Migración tenant existente

Archivo:

- `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrations\tenant\core\00037-treasury-cash-central.sql`

Se descubre automáticamente por:

- `migrateTenantModule` ordena archivos `*.sql`.
- Crea `schema_migrations`.
- Ignora migraciones ya aplicadas por `version`.
- Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrate.js:51-115`.

La migración no inserta:

- caja sucursal;
- movimientos;
- transferencias;
- conciliaciones;
- saldos iniciales;
- datos históricos.

La caja BUSINESS solo se crea por el provisioner de negocios nuevos. Para tenants existentes no se hace backfill automático; se decide en Fase 2 y se autoriza explícitamente.

## 7.4 Features control-plane

Archivo:

- `C:\Users\JEFFERSON\idon-plataform_backend\src\db\migrations\control-plane\00040-treasury-features.sql`

Features:

- `treasury.boxes`
- `treasury.movements`
- `treasury.reconcile_branch`
- `treasury.reconcile_business`

Todas:

- módulo `accounting`;
- `is_premium=false`;
- `ON CONFLICT (code) DO NOTHING`.

No asigna permisos a roles existentes ni modifica negocios.

## 7.5 Verificaciones solo lectura

Ejecutar contra el schema de un tenant seleccionado.

### Tablas

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = '{SCHEMA}'
  AND table_name IN (
    'cash_central_boxes',
    'cash_central_movements',
    'cash_central_transfers',
    'cash_central_reconciliations',
    'cash_central_reconciliation_methods'
  )
ORDER BY table_name;
```

### Índices

```sql
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = '{SCHEMA}'
  AND (
    indexname LIKE 'cash_central_%'
    OR indexname LIKE 'expenses_treasury_idx'
    OR indexname LIKE 'receivable_payments_treasury_idx'
    OR indexname LIKE 'accounts_payable_payments_treasury_idx'
    OR indexname LIKE 'pos_payments_treasury_idx'
  )
ORDER BY tablename, indexname;
```

### Constraints

```sql
SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid IN (
  to_regclass('{SCHEMA}.cash_central_boxes'),
  to_regclass('{SCHEMA}.cash_central_movements'),
  to_regclass('{SCHEMA}.cash_central_transfers'),
  to_regclass('{SCHEMA}.cash_central_reconciliations'),
  to_regclass('{SCHEMA}.cash_central_reconciliation_methods')
)
ORDER BY conname;
```

### Caja BUSINESS única

```sql
SELECT scope_type, code, name, branch_id, is_active, opening_balance
FROM "{SCHEMA}".cash_central_boxes
WHERE scope_type = 'business';
```

Debe existir una sola caja BUSINESS en negocios nuevos.

### Cajas por sucursal

```sql
SELECT scope_type, COUNT(*) AS quantity
FROM "{SCHEMA}".cash_central_boxes
GROUP BY scope_type
ORDER BY scope_type;
```

En fase 1 deben existir 0 cajas branch a menos que se hayan creado manualmente.

### Columnas nuevas

```sql
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = '{SCHEMA}'
  AND (
    (table_name = 'expenses' AND column_name IN ('payment_method', 'cash_central_box_id', 'central_movement_id', 'reference_type', 'reference_id'))
    OR (table_name = 'purchase_receipts' AND column_name IN ('cash_central_box_id', 'central_movement_id'))
    OR (table_name = 'accounts_payable_payments' AND column_name IN ('cash_central_box_id', 'central_movement_id', 'branch_id'))
    OR (table_name = 'receivable_payments' AND column_name IN ('cash_central_box_id', 'central_movement_id', 'branch_id'))
    OR (table_name = 'pos_payments' AND column_name IN ('cash_central_box_id', 'central_movement_id'))
    OR (table_name = 'cash_register_closing' AND column_name IN ('cash_central_box_id', 'central_posted_at', 'central_post_status', 'central_consolidation_movement_ids'))
    OR (table_name = 'accounts_receivable' AND column_name = 'central_movement_id')
    OR (table_name = 'accounts_payable' AND column_name = 'central_movement_id')
  )
ORDER BY table_name, column_name;
```

### Features

```sql
SELECT f.code, f.name, f.is_premium, f.is_active,
       m.code AS module_code
FROM public.features f
JOIN public.modules m ON m.id = f.module_id
WHERE f.code IN (
  'treasury.boxes',
  'treasury.movements',
  'treasury.reconcile_branch',
  'treasury.reconcile_business'
)
ORDER BY f.code;
```

### Migración aplicada en tenant

```sql
SELECT version, module, description, applied_at
FROM "{SCHEMA}".schema_migrations
WHERE version = 'core_00037-treasury-cash-central';
```

## 7.6 No alteración de lógica existente

No se modificó:

- facturación electrónica;
- notas de crédito;
- anulaciones SRI;
- rutas o servicios de caja;
- FIFO/INVENTARIO;
- compras/recepciones;
- cartera CT-01A;
- realtime;
- frontend;
- permisos existentes.

Solo se añadieron estructuras y columnas.

## 7.7 Corrección de reconciliación del provisioner

Durante el dry-run se detectó un desajuste de argumentos en
`CREATE TABLE IF NOT EXISTS %I.water_distributor_bonus_ledger`:

- la plantilla contiene seis placeholders `%I`;
- correspondían los schemas de `water_distributor_bonus_ledger`, `branches`,
  `customers`, `water_distribution_routes`, `products` y `warehouses`;
- la llamada recibía solo tres argumentos.

Se corrigió pasando `p_schema_name` seis veces.

Validación estática posterior:

- no quedan llamadas `EXECUTE format(...)` con más placeholders que argumentos;
- `node --check src/db/migrate.js` pasa;
- `git diff --check` pasa para los bloques SQL de Fase 1.

La corrección pertenece a una estructura existente dentro del provisioner y no
crea ni modifica datos.

## 7.8 Nota sobre tenants existentes

La migración tenant debe ejecutarse de forma controlada con `tenant-target` o script autorizado. No se debe ejecutar bulk hasta confirmar:

- respaldo;
- ausencia de errores de tipos en columnas;
- ejecución en staging;
- `schema_migrations` sin duplicados;
- caja BUSINESS creada solo si corresponde.
