# Deployment (Phase 7)

> Hinglish step-by-step version: [DEPLOYMENT_HINGLISH.md](DEPLOYMENT_HINGLISH.md)

Three parts go online. All use HTTPS.

| Part | Suggested host | Folder |
|---|---|---|
| Database + login | Supabase (hosted) | `supabase/` |
| API | Render (or Railway / any Node 22+ host) | `backend/` |
| Dashboards | Vercel or Netlify | `frontend/` |

Do them in this order.

## 1. Supabase

Follow `docs/SUPABASE_SETUP.md` Option A. Run **all five** migration files in order:
1. `supabase/migrations/20261217000001_initial_schema.sql`
2. `supabase/migrations/20261217000002_history_buckets.sql`
3. `supabase/migrations/20261221000003_service_role_grants.sql` (new projects don't grant table access to the server key automatically; without it the API logs "permission denied for table")
4. `supabase/migrations/20261221000004_telegram_chat_id.sql` (Telegram alerts)
5. `supabase/migrations/20261221000005_profile_phone.sql` (phone column for bulk user upload)

Create your admin account and promote it (step 5 there). Keep the project URL, publishable key (`sb_publishable_…`) and secret key (`sb_secret_…`) ready.

The production project (`ljngsraoidynewdqiaxs`) is already connected: its URL and publishable key are committed in `frontend/.env.production` (public values). The secret key is **not** in the repo and must only be entered in Render.

## 2. API on Render

1. https://render.com → **New → Web Service** → connect the GitHub repo.
2. Settings:
   - Root directory: `backend`
   - Runtime: Node
   - Build command: `npm ci`
   - Start command: `npm start`
   - Health check path: `/api/health`
3. Environment variables (Render → Environment):
   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | your Supabase project URL |
   | `SUPABASE_SECRET_KEY` | secret key `sb_secret_…` (never commit it) |
   | `CORS_ORIGIN` | your frontend URL, e.g. `https://aquasense.vercel.app` (set after step 3) |
   | `TELEGRAM_BOT_TOKEN` | optional, token from @BotFather. Enables Telegram alerts; users add their chat ID in Profile |
   | `READINGS_RATE_LIMIT_PER_MIN` | `120` |
   | `OFFLINE_CHECK_INTERVAL_SECONDS` | `30` |
   | `NODE_VERSION` | `22` (Node 20 crashes: supabase-js realtime needs native WebSocket, Node 22+) |
   Render sets `PORT` itself.
4. Deploy, then open `https://<your-api>.onrender.com/api/health` → `{"status":"ok","database":"ok"}`.

> **Free tier warning.** Render's free web services **sleep after ~15 minutes without traffic**. While asleep, the offline-alert timer does not run and the first request takes 30–60 s. With an ESP32 posting every 5 s it stays awake, but if every device is off, offline alerts are delayed until the next request. For a real customer service use a paid instance (always on).

## 3. Dashboards on Vercel

1. https://vercel.com → **Add New → Project** → import the repo.
2. Root directory: `frontend`. Framework preset: Vite (build `npm run build`, output `dist`).
3. Environment variables:
   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | Supabase project URL. Optional: already in `frontend/.env.production` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | publishable key (public by design). Optional: already in `frontend/.env.production` |
   | `VITE_API_URL` | `https://<your-api>.onrender.com` |
4. Deploy. `frontend/vercel.json` makes page refreshes on `/app/...` work. (Netlify: `frontend/public/_redirects` does the same.)
5. Go back to Render and set `CORS_ORIGIN` to the Vercel URL, then redeploy the API.
6. Supabase → **Authentication → URL Configuration** → Site URL = your Vercel URL.

## 4. ESP32

In `firmware/include/secrets.h`:
- `API_URL` = `https://<your-api>.onrender.com/api/readings`
- `API_ROOT_CA` = the root certificate of that host:
  ```bash
  openssl s_client -showcerts -connect <your-api>.onrender.com:443 </dev/null
  ```
  Copy the **last** `-----BEGIN CERTIFICATE-----` block, and format it as shown in `secrets.example.h`. Root certificates last for years, but if the host changes its certificate authority, uploads stop with `net err` on the OLED and you need to update it.

Upload with `pio run -t upload`, watch `pio device monitor` for `-> 201`.

## 5. Go-live checklist

- [ ] `/api/health` returns ok
- [ ] Admin can log in at `/admin/login`; customer at `/login`
- [ ] Sign-ups are disabled in Supabase (admin creates customers)
- [ ] Device registered in Admin → Device Management, token copied into firmware
- [ ] ESP32 serial shows `-> 201`; Live Monitoring updates every ~2 s
- [ ] Unplug the ESP32: it shows Offline within ~60–90 s and an alert appears
- [ ] Log in as a second customer: they cannot see the first customer's device
- [ ] `.env` files and `secrets.h` are **not** in Git (`git status` shows them as ignored)
- [ ] Thresholds in Admin → Settings reviewed (defaults are examples only)
- [ ] TDS sensor fault investigated and probe calibrated (`docs/FIRMWARE.md`) before trusting TDS values

## Updating later

Push to GitHub; Render and Vercel redeploy automatically. New database changes go in a new file in `supabase/migrations/` and must be run in the SQL Editor (or `npx supabase db push`).
