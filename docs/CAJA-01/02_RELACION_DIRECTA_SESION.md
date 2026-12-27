# CAJA-01 — Relación directa por sesión y jornada

## Diagrama

```text
cash_register_journals
  └── cash_register_sessions
        ├── pos_orders.session_id
        ├── pos_payments.session_id
        ├── accounts_receivable.session_id
        └── receivable_payments.session_id

pos_orders
  ├── pos_order_items
  ├── pos_payments
  ├── einvoices.order_id
  └── accounts_receivable.source_id
```

`pos_orders.journey_id` relaciona directamente la venta con la jornada.
`pos_orders.session_id` relaciona directamente la venta con la caja/sesión que la creó.

## DDL para provisionamiento de negocios nuevos

Las columnas se crean en `provision_business_tenant.sql`.
No se ejecutaron migraciones ni modificaciones sobre tenants existentes.

```sql
ALTER TABLE pos_orders
  ADD COLUMN IF NOT EXISTS session_id UUID,
  ADD COLUMN IF NOT EXISTS journey_id UUID;

ALTER TABLE pos_payments
  ADD COLUMN IF NOT EXISTS session_id UUID;

ALTER TABLE accounts_receivable
  ADD COLUMN IF NOT EXISTS session_id UUID;

ALTER TABLE receivable_payments
  ADD COLUMN IF NOT EXISTS session_id UUID;
```

Referencia futura para tenants existentes:

```sql
ALTER TABLE pos_orders
  ADD CONSTRAINT pos_orders_session_id_fkey
  FOREIGN KEY (session_id) REFERENCES cash_register_sessions(id) ON DELETE SET NULL;

ALTER TABLE pos_orders
  ADD CONSTRAINT pos_orders_journey_id_fkey
  FOREIGN KEY (journey_id) REFERENCES cash_register_journals(id) ON DELETE SET NULL;

ALTER TABLE pos_payments
  ADD CONSTRAINT pos_payments_session_id_fkey
  FOREIGN KEY (session_id) REFERENCES cash_register_sessions(id) ON DELETE SET NULL;

ALTER TABLE accounts_receivable
  ADD CONSTRAINT accounts_receivable_session_id_fkey
  FOREIGN KEY (session_id) REFERENCES cash_register_sessions(id) ON DELETE SET NULL;

ALTER TABLE receivable_payments
  ADD CONSTRAINT receivable_payments_session_id_fkey
  FOREIGN KEY (session_id) REFERENCES cash_register_sessions(id) ON DELETE SET NULL;
```

## Consultas Neon de verificación

### Ventas por sesión

```sql
SELECT s.id AS session_id, s.opened_by, s.branch_id, s.emission_point_id,
       s.opened_at, s.closed_at,
       o.id AS order_id, o.order_number, o.status, o.total,
       o.session_id, o.journey_id, o.created_at
FROM "tenant_prueba_cafeteria".cash_register_sessions s
LEFT JOIN "tenant_prueba_cafeteria".pos_orders o
  ON o.session_id = s.id
WHERE s.opened_at >= '2026-12-18 00:00:00-05'
ORDER BY s.opened_at, o.created_at;
```

### Ventas por jornada

```sql
SELECT j.id AS journey_id, j.journey_date, j.status,
       o.id AS order_id, o.order_number, o.status AS order_status,
       o.total, o.session_id, o.created_at
FROM "tenant_prueba_cafeteria".cash_register_journals j
LEFT JOIN "tenant_prueba_cafeteria".pos_orders o
  ON o.journey_id = j.id
WHERE j.journey_date >= '2026-12-18'
ORDER BY j.journey_date, o.created_at;
```

### Pagos iniciales por sesión

```sql
SELECT s.id AS session_id, p.id AS payment_id, p.order_id,
       p.payment_method, p.amount, p.status, p.paid_at
FROM "tenant_prueba_cafeteria".cash_register_sessions s
JOIN "tenant_prueba_cafeteria".pos_payments p
  ON p.session_id = s.id
WHERE s.opened_at >= '2026-12-18 00:00:00-05'
ORDER BY s.opened_at, p.paid_at;
```

### Pagos de cartera por sesión

```sql
SELECT s.id AS session_id, ar.id AS receivable_id,
       ar.order_number, rp.id AS payment_id, rp.amount,
       rp.payment_method, rp.paid_at
FROM "tenant_prueba_cafeteria".cash_register_sessions s
JOIN "tenant_prueba_cafeteria".receivable_payments rp
  ON rp.session_id = s.id
JOIN "tenant_prueba_cafeteria".accounts_receivable ar
  ON ar.id = rp.receivable_id
ORDER BY rp.paid_at DESC;
```

### Facturas por sesión

```sql
SELECT s.id AS session_id, o.order_number,
       ei.id AS invoice_id, ei.invoice_number, ei.status,
       ei.total, ei.created_at
FROM "tenant_prueba_cafeteria".cash_register_sessions s
JOIN "tenant_prueba_cafeteria".pos_orders o
  ON o.session_id = s.id
JOIN "tenant_prueba_cafeteria".einvoices ei
  ON ei.order_id = o.id
WHERE s.opened_at >= '2026-12-18 00:00:00-05'
ORDER BY ei.created_at DESC;
```

### Cierres y participantes

```sql
SELECT j.id AS journey_id, j.status AS journey_status,
       j.idempotency_key, jp.emission_point_id,
       jp.session_id, jp.status AS participant_status,
       jp.closing_id
FROM "tenant_prueba_cafeteria".cash_register_journals j
LEFT JOIN "tenant_prueba_cafeteria".cash_register_journal_participants jp
  ON jp.journey_id = j.id
ORDER BY j.journey_date DESC, jp.emission_point_id;
```

### Stock y movimientos

```sql
SELECT *
FROM "tenant_prueba_cafeteria".inventory_movements
WHERE type = 'sale'
ORDER BY created_at DESC;

SELECT ps.product_id, ps.warehouse_id, ps.quantity,
       p.name AS product_name, p.stock AS aggregate_stock
FROM "tenant_prueba_cafeteria".product_stock ps
JOIN "tenant_prueba_cafeteria".products p
  ON p.id = ps.product_id
ORDER BY ps.warehouse_id, p.name;
```
