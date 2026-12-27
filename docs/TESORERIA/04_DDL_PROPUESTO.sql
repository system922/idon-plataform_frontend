-- PROPUESTA ÚNICAMENTE - NO EJECUTAR
-- Se aplicará con migración controlada por tenant.

CREATE TABLE IF NOT EXISTS "{SCHEMA}".cash_central_boxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id INTEGER NULL REFERENCES "{SCHEMA}".branches(id) ON DELETE RESTRICT,
  scope_type VARCHAR(16) NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  opening_date DATE NULL,
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_by UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cash_central_boxes_scope_check
    CHECK (scope_type IN ('branch', 'business')),
  CONSTRAINT cash_central_boxes_scope_branch_check
    CHECK (
      (scope_type = 'branch' AND branch_id IS NOT NULL)
      OR (scope_type = 'business' AND branch_id IS NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS cash_central_boxes_branch_code_uq
  ON "{SCHEMA}".cash_central_boxes (branch_id, code);

CREATE UNIQUE INDEX IF NOT EXISTS cash_central_boxes_business_only_uq
  ON "{SCHEMA}".cash_central_boxes ((1))
  WHERE scope_type = 'business';

CREATE INDEX IF NOT EXISTS cash_central_boxes_active_branch_idx
  ON "{SCHEMA}".cash_central_boxes (is_active, branch_id);

CREATE TABLE IF NOT EXISTS "{SCHEMA}".cash_central_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  box_id UUID NOT NULL REFERENCES "{SCHEMA}".cash_central_boxes(id) ON DELETE RESTRICT,
  branch_id INTEGER NOT NULL REFERENCES "{SCHEMA}".branches(id) ON DELETE RESTRICT,
  direction VARCHAR(10) NOT NULL,
  payment_method VARCHAR(20) NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  movement_type VARCHAR(40) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'posted',
  source_type VARCHAR(60) NOT NULL,
  source_id UUID NULL,
  reference_number VARCHAR(100) NULL,
  journey_id UUID NULL REFERENCES "{SCHEMA}".cash_register_journals(id) ON DELETE RESTRICT,
  session_id UUID NULL REFERENCES "{SCHEMA}".cash_register_sessions(id) ON DELETE RESTRICT,
  closing_id INTEGER NULL REFERENCES "{SCHEMA}".cash_register_closing(id) ON DELETE RESTRICT,
  receivable_id INTEGER NULL REFERENCES "{SCHEMA}".accounts_receivable(id) ON DELETE RESTRICT,
  purchase_receipt_id UUID NULL,
  expense_id INTEGER NULL,
  transfer_id UUID NULL,
  user_id UUID NULL,
  notes TEXT NULL,
  idempotency_key VARCHAR(100) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  voided_at TIMESTAMPTZ NULL,
  voided_by UUID NULL,
  CONSTRAINT cash_central_movements_direction_check
    CHECK (direction IN ('in', 'out')),
  CONSTRAINT cash_central_movements_method_check
    CHECK (payment_method IN ('cash', 'card', 'transfer', 'other')),
  CONSTRAINT cash_central_movements_amount_check
    CHECK (amount > 0),
  CONSTRAINT cash_central_movements_status_check
    CHECK (status IN ('posted', 'voided', 'pending'))
);

CREATE UNIQUE INDEX IF NOT EXISTS cash_central_movements_idempotency_uq
  ON "{SCHEMA}".cash_central_movements (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS cash_central_movements_box_created_idx
  ON "{SCHEMA}".cash_central_movements (box_id, created_at DESC);

CREATE INDEX IF NOT EXISTS cash_central_movements_branch_method_idx
  ON "{SCHEMA}".cash_central_movements (branch_id, payment_method, created_at DESC);

CREATE INDEX IF NOT EXISTS cash_central_movements_source_idx
  ON "{SCHEMA}".cash_central_movements (source_type, source_id);

CREATE TABLE IF NOT EXISTS "{SCHEMA}".cash_central_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_box_id UUID NOT NULL REFERENCES "{SCHEMA}".cash_central_boxes(id) ON DELETE RESTRICT,
  destination_box_id UUID NOT NULL REFERENCES "{SCHEMA}".cash_central_boxes(id) ON DELETE RESTRICT,
  branch_id INTEGER NOT NULL REFERENCES "{SCHEMA}".branches(id) ON DELETE RESTRICT,
  payment_method VARCHAR(20) NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  reference_number VARCHAR(100) NULL,
  user_id UUID NULL,
  source_movement_id UUID NULL,
  destination_movement_id UUID NULL,
  idempotency_key VARCHAR(100) NULL,
  completed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cash_central_transfers_boxes_check
    CHECK (source_box_id <> destination_box_id),
  CONSTRAINT cash_central_transfers_amount_check
    CHECK (amount > 0),
  CONSTRAINT cash_central_transfers_status_check
    CHECK (status IN ('draft', 'completed', 'voided'))
);

CREATE UNIQUE INDEX IF NOT EXISTS cash_central_transfers_idempotency_uq
  ON "{SCHEMA}".cash_central_transfers (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS "{SCHEMA}".cash_central_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  box_id UUID NOT NULL REFERENCES "{SCHEMA}".cash_central_boxes(id) ON DELETE RESTRICT,
  branch_id INTEGER NOT NULL REFERENCES "{SCHEMA}".branches(id) ON DELETE RESTRICT,
  scope_type VARCHAR(16) NOT NULL,
  period_from TIMESTAMPTZ NOT NULL,
  period_to TIMESTAMPTZ NOT NULL,
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  counted_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  difference NUMERIC(14,2) NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  notes TEXT NULL,
  confirmed_by UUID NULL,
  confirmed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cash_central_reconciliations_scope_check
    CHECK (scope_type IN ('journey', 'daily', 'period', 'closing')),
  CONSTRAINT cash_central_reconciliations_status_check
    CHECK (status IN ('draft', 'confirmed', 'adjusted'))
);

CREATE INDEX IF NOT EXISTS cash_central_reconciliations_box_period_idx
  ON "{SCHEMA}".cash_central_reconciliations (box_id, period_from, period_to);

CREATE TABLE IF NOT EXISTS "{SCHEMA}".cash_central_reconciliation_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_id UUID NOT NULL REFERENCES "{SCHEMA}".cash_central_reconciliations(id) ON DELETE CASCADE,
  payment_method VARCHAR(20) NOT NULL,
  opening_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  counted_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  difference NUMERIC(14,2) NOT NULL DEFAULT 0,
  UNIQUE (reconciliation_id, payment_method)
);

ALTER TABLE "{SCHEMA}".expenses
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20),
  ADD COLUMN IF NOT EXISTS cash_central_box_id UUID,
  ADD COLUMN IF NOT EXISTS central_movement_id UUID;

ALTER TABLE "{SCHEMA}".purchase_receipts
  ADD COLUMN IF NOT EXISTS cash_central_box_id UUID,
  ADD COLUMN IF NOT EXISTS central_movement_id UUID;

ALTER TABLE "{SCHEMA}".accounts_payable_payments
  ADD COLUMN IF NOT EXISTS cash_central_box_id UUID,
  ADD COLUMN IF NOT EXISTS central_movement_id UUID,
  ADD COLUMN IF NOT EXISTS branch_id INTEGER;

ALTER TABLE "{SCHEMA}".receivable_payments
  ADD COLUMN IF NOT EXISTS cash_central_box_id UUID,
  ADD COLUMN IF NOT EXISTS central_movement_id UUID,
  ADD COLUMN IF NOT EXISTS branch_id INTEGER;

ALTER TABLE "{SCHEMA}".pos_payments
  ADD COLUMN IF NOT EXISTS cash_central_box_id UUID,
  ADD COLUMN IF NOT EXISTS central_movement_id UUID;

ALTER TABLE "{SCHEMA}".cash_register_closing
  ADD COLUMN IF NOT EXISTS cash_central_box_id UUID,
  ADD COLUMN IF NOT EXISTS central_posted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS central_post_status VARCHAR(20),
  ADD COLUMN IF NOT EXISTS central_consolidation_movement_ids JSONB;
