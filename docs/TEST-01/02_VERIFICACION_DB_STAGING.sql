-- TEST-01: staging verification only - READ ONLY
-- Execute with psql:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v schema=tenant_test -f 02_VERIFICACION_DB_STAGING.sql
-- Replace tenant_test only with the tenant schema of the staging environment.
-- Never execute against production.

\set ON_ERROR_STOP on
BEGIN TRANSACTION READ ONLY;

-- 1. Tablas críticas por tenant
SELECT
  table_name,
  to_regclass(format('%I.%I', :'schema', table_name)) IS NOT NULL AS exists
FROM unnest(ARRAY[
  'branches',
  'warehouses',
  'emission_points',
  'product_stock',
  'inventory_movements',
  'stock_transfers',
  'stock_transfer_items',
  'cash_register_journals',
  'cash_register_openings',
  'cash_register_sessions',
  'cash_register_closing',
  'cash_register_journal_participants',
  'accounts_receivable',
  'receivable_payments',
  'einvoices',
  'credit_notes',
  'credit_note_applications',
  'credit_note_balances',
  'refund_requests',
  'fifo_lots',
  'expense_categories',
  'expenses',
  'employees',
  'attendance_records',
  'worked_hours',
  'employee_payrolls',
  'employee_payroll_details',
  'crm_custom_segments',
  'email_campaigns'
]) AS table_name;

-- 2. Roles requeridos y settings seed
SELECT name, description
FROM :"schema".roles
WHERE name IN ('owner', 'admin', 'cashier')
ORDER BY name;

SELECT key, value
FROM :"schema".settings
WHERE key IN ('business_currency', 'business_timezone', 'business_locale', 'tax_rate')
ORDER BY key;

-- 3. Índice audit_logs_branch_created_at_idx
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = :'schema'
  AND indexname = 'audit_logs_branch_created_at_idx';

-- 4. FKs de fifo_lots
SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = to_regclass(format('%I.%I', :'schema',
                                                     'fifo_lots'))
  AND conname LIKE '%fkey'
ORDER BY conname;

-- 5. Warehouses: CENTRAL única activa y tipos prohibidos ausentes
SELECT
  COUNT(*) FILTER (WHERE type = 'CENTRAL') AS central_count,
  COUNT(*) FILTER (WHERE type = 'CENTRAL' AND active) AS active_central_count,
  COUNT(*) FILTER (WHERE type NOT IN ('CENTRAL', 'SUCURSAL', 'ADICIONAL')) AS invalid_type_count,
  COUNT(*) FILTER (WHERE type IN ('warehouse', 'store', 'mixed')) AS prohibited_type_count
FROM :"schema".warehouses;

SELECT id, code, name, type, branch_id, active
FROM :"schema".warehouses
WHERE type = 'CENTRAL';

-- 6. Reconciliación products.stock = suma product_stock
SELECT
  p.id,
  p.stock AS aggregate_stock,
  COALESCE(SUM(ps.quantity), 0) AS location_stock,
  p.stock - COALESCE(SUM(ps.quantity), 0) AS difference
FROM :"schema".products p
LEFT JOIN :"schema".product_stock ps ON ps.product_id = p.id
GROUP BY p.id, p.stock
HAVING ABS(p.stock - COALESCE(SUM(ps.quantity), 0)) > 0.0005
ORDER BY p.id;

-- 7. Restricción: una sola sesión abierta por punto
SELECT emission_point_id, COUNT(*) AS open_sessions
FROM :"schema".cash_register_sessions
WHERE status = 'open'
GROUP BY emission_point_id
HAVING COUNT(*) > 1;

-- 8. Caja: roster de jornada y participantes congelados
SELECT
  j.id AS journey_id,
  j.branch_id,
  j.journey_date,
  j.status,
  j.roster,
  j.idempotency_key,
  j.snapshot,
  COUNT(p.id) AS participant_count
FROM :"schema".cash_register_journals j
LEFT JOIN :"schema".cash_register_journal_participants p
  ON p.journal_id = j.id
GROUP BY j.id, j.branch_id, j.journey_date, j.status,
         j.roster, j.idempotency_key, j.snapshot
ORDER BY j.journey_date DESC;

-- 9. Integridad básica de deuda/cobros/NC
SELECT
  ar.id,
  ar.amount,
  ar.paid_amount,
  ar.balance,
  ar.status,
  COALESCE(SUM(rp.amount), 0) AS persisted_payments
FROM :"schema".accounts_receivable ar
LEFT JOIN :"schema".receivable_payments rp ON rp.receivable_id = ar.id
GROUP BY ar.id, ar.amount, ar.paid_amount, ar.balance, ar.status
HAVING ABS(ar.paid_amount - COALESCE(SUM(rp.amount), 0)) > 0.001
    OR ABS(ar.amount - ar.paid_amount - ar.balance) > 0.001
ORDER BY ar.id;

ROLLBACK;
