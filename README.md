# BakeryOS (working name)

A multi-bakery SaaS platform for Bhutan: online ordering, custom cake quotes, manual QR payment verification, and production tasks.
Money is stored in chhetrum (Nu. 1 = 100) and times are shown in Bhutan time (UTC+6).

## Run it locally

Requirements: Node 22+, pnpm, Docker Desktop.

```bash
pnpm install
cp .env.example .env        # local defaults work as-is
pnpm db:up                  # PostgreSQL 16 in Docker on port 5433
pnpm db:migrate             # tables + Row-Level Security + payment triggers
pnpm db:migrate:test        # same for the test database
pnpm db:seed                # demo data (dev only)
pnpm dev                    # http://localhost:3000
```

Demo logins (password `bakery-demo-123`):

| Who | Phone | Goes to |
|---|---|---|
| Super Admin | 17000001 | /admin |
| Owner, Druk Sweets | 17000002 | /app |
| Cashier | 17000003 | /app |
| Baker | 17000004 | /app |

## Checks

```bash
pnpm test        # unit + database integration tests (needs Docker DB)
pnpm typecheck
pnpm lint
pnpm build
```

## How bakery data is kept separate

* Every bakery table has `bakery_id`. All bakery data is read and written through
  `withTenant(bakeryId, tx => ...)` in [src/server/db/tenant.ts](src/server/db/tenant.ts).
  It runs as the restricted `bakery_app` database role, under PostgreSQL Row-Level Security,
  so the database itself refuses cross-bakery reads and writes.
* The unrestricted "system" connection ([src/server/db/system.ts](src/server/db/system.ts)) is only for
  login/sessions, signup and the Super Admin panel. ESLint blocks importing it anywhere else.
* Policies, privileges and triggers live in [db/security.sql](db/security.sql) and are re-applied
  on every `pnpm db:migrate`. The tests in `tests/integration/tenant-isolation.test.ts` prove the isolation.

## Payment rule

An order's `amount_paid` and `payment_status` are calculated by a database trigger from payments
that a staff member (owner, manager or cashier of that bakery) has **verified**. When a customer
enters a JR number, the order can only reach "Payment Submitted". The app's database role can't
write those two columns directly. See `tests/integration/payments.test.ts`.

## Changing the schema

1. Edit `src/server/db/schema/*.ts`
2. `pnpm db:generate --name describe_change`
3. `pnpm db:migrate && pnpm db:migrate:test`

New tables with a `bakery_id` column get Row-Level Security automatically.
If the app role needs access, add a GRANT for the new table to `db/security.sql`.

## Production notes

* Create the `bakery_app` role on the managed database yourself (see `db/init/01-roles.sql`),
  with a strong password. Run migrations with the owner account (`DATABASE_ADMIN_URL`).
* Never run `pnpm db:seed` in production.
