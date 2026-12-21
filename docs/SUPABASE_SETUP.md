# Supabase setup (Phase 2)

AquaSense uses **one** Supabase project with shared tables. Customers are kept apart by Row Level Security (RLS).

Files:
- `supabase/migrations/20261217000001_initial_schema.sql` — tables, indexes, RLS policies
- `supabase/migrations/20261217000002_history_buckets.sql` — averaged history for charts
- `supabase/migrations/20261221000003_service_role_grants.sql` — table access for the server key (needed on new hosted projects)
- `supabase/migrations/20261221000004_telegram_chat_id.sql` — `profiles.telegram_chat_id` for Telegram alerts
- `supabase/migrations/20261221000005_profile_phone.sql` — optional `profiles.phone` (bulk user upload)
- `supabase/tests/rls_test.sql` — 24 automated database tests
- `supabase/config.jsonc` — local development config (no secrets)

## Option A — hosted Supabase (for the real app)

1. Go to https://supabase.com → **New project**. Pick a region close to you (for India: Mumbai). Save the database password in your password manager.
2. Open **SQL Editor → New query**, paste the whole contents of `supabase/migrations/20261217000001_initial_schema.sql`, click **Run**. It should finish with "Success. No rows returned". Then do the same, in order, for `20261217000002_history_buckets.sql` `20261221000003_service_role_grants.sql`, `20261221000004_telegram_chat_id.sql` and `20261221000005_profile_phone.sql`.
3. Open **Authentication → Sign In / Providers → Email**. For a private customer app, turn **off** "Allow new users to sign up" (the admin creates customer accounts from the Admin dashboard).
4. Create your admin account: **Authentication → Users → Add user → Create new user**, enter your email and a strong password, tick "Auto confirm user".
5. Make that account an admin. In **SQL Editor** run (use your email):
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
   This is the **only** way to create an admin. The browser can never set a role.
6. Get your keys from **Project Settings → API Keys** (and **Data API** for the URL):
   - Project URL → `SUPABASE_URL` (backend) and `VITE_SUPABASE_URL` (frontend)
   - publishable key (`sb_publishable_…`) → `VITE_SUPABASE_PUBLISHABLE_KEY` (frontend only)
   - secret key (`sb_secret_…`) → `SUPABASE_SECRET_KEY` (**backend `.env` / Render only**)

   Put them in `backend/.env` and `frontend/.env` (copy from the `.env.example` files). Never commit `.env` files and never put the secret key in the frontend or the ESP32.

Alternative to step 2 using the CLI: `npx supabase login`, `npx supabase link --project-ref <your-ref>`, `npx supabase db push`.

## Option B — local Supabase (for development and tests)

Needs Docker Desktop.

```bash
npx supabase start      # first run downloads images, takes a few minutes
npx supabase test db    # runs supabase/tests/rls_test.sql
npx supabase status     # shows local URL and local keys
npx supabase stop
```

The local keys printed by `supabase status` are public development keys that only work on your own computer.

## What the tests prove (24/24 passed on local Supabase, 2026-12-17)

- A profile is created for every new user, always with role `customer`, even if sign-up metadata says `"role":"admin"`.
- Customer 1 sees only their own device, readings, alerts, profile and activity. Customer 2 likewise.
- Admin sees all devices and readings.
- Customers cannot read `device_token_hash`, insert readings, change their role or reassign devices.
- Anonymous users cannot read devices or readings.
- An invalid TDS reading can be stored as `NULL` with `sensor_error`; a missing TDS **without** an error is rejected.
- Out-of-range temperature is rejected.
- A second open alert of the same type for the same device is rejected (no duplicate alerts).

## Useful test queries (SQL Editor)

```sql
-- Who is admin?
select email, role from public.profiles order by created_at;

-- Devices and their owners
select d.device_id, d.device_name, p.email as owner, d.is_active, d.last_seen
from public.devices d left join public.profiles p on p.id = d.user_id;

-- Latest 20 readings
select d.device_id, r.temperature, r.tds, r.ec, r.water_status, r.sensor_error, r.created_at
from public.readings r join public.devices d on d.id = r.device_id
order by r.created_at desc limit 20;

-- Open alerts
select d.device_id, a.alert_type, a.message, a.created_at
from public.device_alerts a join public.devices d on d.id = a.device_id
where a.resolved_at is null;
```

## Thresholds

`public.app_settings` holds TDS max 500 ppm, temperature 22–30 °C, offline after 60 s. **These are examples only**, not validated for any fish or plant. Change them in Admin → Settings after calibrating for your aquarium.
