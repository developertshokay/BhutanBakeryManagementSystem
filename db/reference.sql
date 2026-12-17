-- =====================================================================
-- Reference data the app needs in every database. Idempotent: re-applied
-- after every migration by `pnpm db:migrate` (after security.sql).
-- Existing rows are left alone, so prices edited in production are kept.
-- =====================================================================

INSERT INTO plans (id, name, price_monthly, max_branches, max_staff, features, sort_order) VALUES
  ('plan-basic', 'Basic', 150000, 1, 3, '["Online ordering page","Custom cake requests","QR payments","Tasks"]', 0),
  ('plan-standard', 'Standard', 300000, 2, 10, '["Everything in Basic","Inventory & recipes","Calendar","Customer CRM","SMS notifications"]', 1),
  ('plan-pro', 'Pro', 550000, 5, 30, '["Everything in Standard","Multiple branches","Advanced reports","Priority support"]', 2)
ON CONFLICT (id) DO NOTHING;
