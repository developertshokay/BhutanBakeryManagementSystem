-- =====================================================================
-- Tenant isolation, privileges and payment rules.
-- Idempotent: re-applied after every migration by `pnpm db:migrate`.
--
-- Two connections exist:
--   * the OWNER (migrations + the "system" data layer)  -> not subject to RLS
--   * `bakery_app` (all bakery data)                    -> subject to RLS
-- The app sets `app.bakery_id` at the start of every tenant transaction
-- (see src/server/db/tenant.ts). Without it, tenant tables return nothing.
-- =====================================================================

-- ---------- 1. Reset & grant privileges to the restricted role ----------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM bakery_app;
GRANT USAGE ON SCHEMA public TO bakery_app;

-- Tenant data the app can fully manage (still filtered by RLS).
GRANT SELECT, INSERT, UPDATE, DELETE ON
  branches, memberships, categories, products, product_variants, product_images,
  customers, order_items, custom_cake_requests, order_images, payment_qr_codes, tasks
TO bakery_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  suppliers, ingredients, recipe_items, notifications
TO bakery_app;

GRANT SELECT, INSERT, UPDATE ON bakery_counters TO bakery_app;

-- Stock history is append-only.
GRANT SELECT, INSERT ON stock_moves TO bakery_app;

-- Platform data a bakery may read about itself (filtered by RLS where it has a bakery_id).
GRANT SELECT ON plans, subscription_invoices TO bakery_app;
GRANT SELECT, INSERT ON support_tickets TO bakery_app;

-- Append-only logs.
GRANT SELECT, INSERT ON activity_log, order_status_history TO bakery_app;

-- Payments are never deleted (audit trail).
GRANT SELECT, INSERT, UPDATE ON payments TO bakery_app;

-- Bakeries: a bakery can read itself and edit its own profile,
-- but NOT its slug, status, plan, subscription expiry or id (platform-controlled).
GRANT SELECT ON bakeries TO bakery_app;
DO $$
BEGIN
  EXECUTE (
    SELECT format('GRANT UPDATE (%s) ON bakeries TO bakery_app',
                  string_agg(quote_ident(column_name), ', '))
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bakeries'
      AND column_name NOT IN ('id', 'slug', 'status', 'plan_id', 'subscription_expires_at', 'created_at')
  );
END $$;

-- Orders: everything EXCEPT writing amount_paid / payment_status,
-- which only the payment trigger below may change.
GRANT SELECT, INSERT, DELETE ON orders TO bakery_app;
DO $$
BEGIN
  EXECUTE (
    SELECT format('GRANT UPDATE (%s) ON orders TO bakery_app',
                  string_agg(quote_ident(column_name), ', '))
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders'
      AND column_name NOT IN ('id', 'bakery_id', 'amount_paid', 'payment_status', 'created_at')
  );
END $$;

-- Users: only non-sensitive columns, read-only (staff names on orders/tasks).
-- Passwords (user_credentials), sessions and platform_audit_log are not granted at all.
GRANT SELECT (id, name, email, phone, is_active) ON users TO bakery_app;

-- ---------- 2. Row-Level Security ----------
CREATE OR REPLACE FUNCTION current_bakery_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.bakery_id', true), '')::uuid
$$;

-- Every table with a bakery_id column gets the same policy.
DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables tb
      ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'bakery_id'
      AND tb.table_type = 'BASE TABLE'
      AND c.table_name NOT IN ('platform_audit_log')
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I TO bakery_app
         USING (bakery_id = current_bakery_id())
         WITH CHECK (bakery_id = current_bakery_id())', t);
  END LOOP;
END $$;

ALTER TABLE bakeries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON bakeries;
CREATE POLICY tenant_isolation ON bakeries TO bakery_app
  USING (id = current_bakery_id())
  WITH CHECK (id = current_bakery_id());

-- ---------- 3. Payment rules ----------
-- Rule: an order is only ever "paid" from payments a staff member VERIFIED.
-- Entering a JR/reference number creates a 'submitted' payment, which can
-- move the order to "submitted" at most.

-- 3a. Guard each payment row.
CREATE OR REPLACE FUNCTION payments_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'verified' THEN
    -- The verifier must be active staff of THIS bakery allowed to handle payments.
    IF NOT EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.bakery_id = NEW.bakery_id AND m.user_id = NEW.verified_by
        AND m.is_active AND m.role IN ('owner', 'manager', 'cashier')
    ) THEN
      RAISE EXCEPTION 'payment can only be verified by owner, manager or cashier of this bakery'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  -- The payment must belong to an order of the same bakery.
  IF NOT EXISTS (SELECT 1 FROM orders o WHERE o.id = NEW.order_id AND o.bakery_id = NEW.bakery_id) THEN
    RAISE EXCEPTION 'payment order belongs to another bakery' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'verified' THEN
    -- Verified records are frozen. Corrections are made with a refund or a new payment.
    IF NEW.amount <> OLD.amount OR NEW.kind <> OLD.kind OR NEW.order_id <> OLD.order_id
       OR NEW.status <> OLD.status THEN
      RAISE EXCEPTION 'verified payments cannot be changed; record a refund instead'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS payments_guard ON payments;
CREATE TRIGGER payments_guard BEFORE INSERT OR UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION payments_guard();

-- 3b. Derive order.amount_paid and order.payment_status.
CREATE OR REPLACE FUNCTION recompute_order_payment(p_order_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_total     integer;
  v_paid      integer;
  v_refunded  integer;
  v_net       integer;
  v_submitted boolean;
  v_status    payment_status;
BEGIN
  SELECT total INTO v_total FROM orders WHERE id = p_order_id;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT
    coalesce(sum(amount) FILTER (WHERE status = 'verified' AND kind = 'payment'), 0),
    coalesce(sum(amount) FILTER (WHERE status = 'verified' AND kind = 'refund'), 0),
    bool_or(status = 'submitted' AND kind = 'payment')
  INTO v_paid, v_refunded, v_submitted
  FROM payments WHERE order_id = p_order_id;

  v_net := v_paid - v_refunded;

  v_status := CASE
    WHEN v_refunded > 0 AND v_net <= 0           THEN 'refunded'
    WHEN v_total > 0 AND v_net >= v_total         THEN 'paid'
    WHEN v_net > 0                                THEN 'partially_paid'
    WHEN coalesce(v_submitted, false)             THEN 'submitted'
    ELSE 'unpaid'
  END;

  UPDATE orders SET amount_paid = v_net, payment_status = v_status
  WHERE id = p_order_id AND (amount_paid IS DISTINCT FROM v_net OR payment_status IS DISTINCT FROM v_status);
END $$;

CREATE OR REPLACE FUNCTION payments_after_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN PERFORM recompute_order_payment(OLD.order_id); END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN PERFORM recompute_order_payment(NEW.order_id); END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS payments_after_change ON payments;
CREATE TRIGGER payments_after_change AFTER INSERT OR UPDATE OR DELETE ON payments
  FOR EACH ROW EXECUTE FUNCTION payments_after_change();

CREATE OR REPLACE FUNCTION orders_total_changed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.total IS DISTINCT FROM OLD.total THEN
    PERFORM recompute_order_payment(NEW.id);
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS orders_total_changed ON orders;
CREATE TRIGGER orders_total_changed AFTER UPDATE OF total ON orders
  FOR EACH ROW EXECUTE FUNCTION orders_total_changed();

-- New orders always start unpaid, whatever the inserting code says.
CREATE OR REPLACE FUNCTION orders_insert_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.amount_paid := 0;
  NEW.payment_status := 'unpaid';
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS orders_insert_guard ON orders;
CREATE TRIGGER orders_insert_guard BEFORE INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION orders_insert_guard();

-- Trigger functions are not callable by the app directly.
REVOKE ALL ON FUNCTION recompute_order_payment(uuid) FROM PUBLIC;
