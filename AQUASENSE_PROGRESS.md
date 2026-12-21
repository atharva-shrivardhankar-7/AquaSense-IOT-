# AquaSense IoT — Progress

_Last updated: 2026-12-17 (end of Phase 7, software complete)_

## Current status

| Phase | Status |
|---|---|
| 0 Inspect and plan | DONE |
| 1 UI foundation | DONE (demo data later replaced in Phase 4) |
| 2 Supabase schema + RLS | DONE, tested on local Supabase |
| 3 Express API | DONE, tested on local Supabase |
| 4 Real login + live data | DONE, tested in Chrome with 2 customers + admin |
| 5 Reports, alerts, history | DONE, tested |
| 6 ESP32 firmware | WRITTEN + COMPILES. **Not tested on hardware.** |
| 7 Integration + deployment docs | DONE for software path with a **simulated** device. Hosted deployment **not done** (needs your accounts). |

**Not done / not verified:**
1. Firmware has never run on the real ESP32 (upload, OLED, DS18B20, Wi-Fi, HTTPS).
2. **TDS fault is UNRESOLVED.** TDS accuracy is not claimed. Run the investigation in `docs/FIRMWARE.md`.
3. Nothing deployed to hosted Supabase/Render/Vercel yet. That needs your accounts and keys.

## Update 2026-12-21 — production Supabase connected

- Hosted project `ljngsraoidynewdqiaxs` URL + publishable key committed in `frontend/.env.production` (public values only).
- Code now uses the new key format: `SUPABASE_SECRET_KEY` (sb_secret_…, backend/Render only) and `VITE_SUPABASE_PUBLISHABLE_KEY` (frontend). Legacy `SUPABASE_SERVICE_ROLE_KEY` / `VITE_SUPABASE_ANON_KEY` still work.
- Verified on local Supabase with sb_secret_/sb_publishable_ keys: DB 24/24, API 22/22, E2E 39/39.
- NOT verified: whether the migrations have been run on the hosted project (could not reach it from the build environment). Run both migration files in the SQL Editor.
- The secret key is NOT in the repo. It was shared in chat, so rotating it in Supabase is recommended.

## Update 2026-12-21 — Telegram alerts

- New: Telegram alerts. Backend `backend/src/lib/telegram.js`; alerts.js notifies device owner + admins with a chat ID on alert open and on offline/sensor-error recovery. Profile page (customer + admin) has a "Telegram alerts" card with Save + "Send test message".
- New migration `20261221000004_telegram_chat_id.sql` (adds `profiles.telegram_chat_id`). Must be run in the hosted SQL Editor.
- Render needs `TELEGRAM_BOT_TOKEN` (secret, never committed). Steps in `docs/DEPLOYMENT_HINGLISH.md` → "Telegram alerts".
- Verified locally with a fake Telegram server: API 23/23, DB 24/24, frontend lint + build OK. Not verified against real Telegram from this environment.

## Update 2026-12-21 — bulk user upload

- Admin → Users has "Bulk upload customers": template download, CSV/.xlsx upload (read-excel-file, lazy-loaded), preview with per-row validation, create, results table + results CSV with one-time temporary passwords.
- Decision: temporary passwords, not invite emails (Supabase's default email sender is rate-limited to a few mails per hour; no SMTP configured). Bulk accounts are always customers.
- API `POST /api/admin/users/bulk`; new migration `20261221000005_profile_phone.sql` (optional phone). Verified: API 24/24, E2E 39/39, browser check with .csv and .xlsx.

## Exact next task

**Hardware step 1:** Flash the diagnostic build (`cd firmware && pio run -e esp32dev-diagnostic -t upload && pio device monitor`). Record raw mV in air, tap water and salt water, then follow the table in `docs/FIRMWARE.md` → "TDS fault investigation".

After that:
1. Create the hosted Supabase project (`docs/SUPABASE_SETUP.md`, Option A).
2. Run the backend locally against it. Register the real device in Admin, put the token in `firmware/include/secrets.h` and flash the normal build.
3. Deploy (`docs/DEPLOYMENT.md`) and run the go-live checklist there.

## Files (by phase)

- Phase 0–1: `AQUASENSE_PROGRESS.md`, `README.md`, `.gitignore`, `frontend/` (Vite React app)
- Phase 2: `supabase/config.jsonc`, `supabase/migrations/20261217000001_initial_schema.sql`, `supabase/tests/rls_test.sql`, `docs/SUPABASE_SETUP.md`
- Phase 3: `backend/` (`src/app.js`, `src/server.js`, `src/routes/{readings,user,admin}.js`, `src/lib/*`, `src/middleware/auth.js`, `scripts/{seed-dev,create-admin,simulate-device}.js`, `test/*.test.js`, `.env.example`), `docs/API.md`
- Phase 4–5: `frontend/src/auth/*`, `frontend/src/lib/{api,supabase,useApi}.js`, `frontend/src/components/RangePicker.jsx`, all pages rewritten to use the API, `frontend/.env.example`, `supabase/migrations/20261217000002_history_buckets.sql`, `GET /api/devices/:id/history`, `tests/e2e.mjs` (replaced the Phase 1 demo smoke test). Demo data files were deleted.
- Phase 6: `firmware/` (`platformio.ini`, `include/{config.h,water_math.h,secrets.example.h}`, `src/main.cpp`, `test/host/test_water_math.cpp`), `docs/FIRMWARE.md`
- Phase 7: `docs/DEPLOYMENT.md`, `frontend/vercel.json`, `frontend/public/_redirects`, final `README.md`

## Tests run and results (2026-12-17, this environment)

| Test | Result |
|---|---|
| Database: `npx supabase test db` (RLS isolation, role can't be self-set, token hash hidden, null-not-zero, no duplicate open alerts) | **24/24 pass** |
| API: `cd backend && npm test` (valid/invalid readings, bad/other-device token, deactivated device, isolation, admin-only, CSV/PDF, alerts, offline, token rotation, history) | **22/22 pass** |
| End-to-end: `tests/e2e.mjs`. Simulated device → API → local Supabase → Chrome. Covers redirects, wrong password, 2 customers isolated, customer blocked from /admin and admin API, live update visible in ~2.4 s, sensor error shown as invalid, offline shown as "not live", history charts and ranges, CSV + PDF download, admin registers device (token once) and device posts with it, settings, create customer, activity log, all pages at desktop + mobile with no overflow or console errors, logout | **39/39 pass** |
| Firmware math on PC (`test/host`) | **14/14 pass** |
| Firmware ESP32 compile, both `esp32dev` and `esp32dev-diagnostic` | **compiles**: RAM 16.3 %, flash 1.17 MB / 3 MB (huge_app partition) |
| Frontend lint (oxlint) + production build | pass, 0 warnings (only a bundle-size notice) |
| `npm audit` backend + frontend (production deps) | 0 vulnerabilities |
| Real ESP32 / sensors / OLED | **NOT TESTED** |
| TDS accuracy | **NOT TESTED, fault unresolved** |
| Hosted deployment | **NOT DONE** |

Note: in this build environment, the PlatformIO registry was blocked. The compile check used the same pinned library versions cloned from GitHub. On your PC, `pio run` installs them normally from `platformio.ini`.

## Known issues / limitations

- TDS fault (same voltage in air/tap/saline) is unresolved. The firmware flags values under 50 mV as `TDS_NO_RESPONSE` and flags saturation, but it cannot detect a sensor stuck at a plausible mid value. That needs the manual test.
- The TDS curve is the DFRobot SEN0244 formula with K = 1.0 (uncalibrated). Other modules may need a different curve.
- The thresholds (TDS ≤ 500 ppm, 22–30 °C, offline 60 s) are examples, editable in Admin → Settings.
- Failed uploads are not queued on the ESP32 (server-side timestamps).
- The offline-alert check runs inside the API process every 30 s. On a sleeping free host it pauses (see DEPLOYMENT.md).
- The frontend JS bundle is about 900 kB (Recharts + Supabase). It works fine, but it could be code-split later.
- Changing the password from Profile uses Supabase directly. If "secure password change" is enabled in Supabase, it may ask the user to log in again.

## Commands

```bash
npx supabase start | status | test db | stop        # repo root, needs Docker
cd backend  && npm install && npm run dev           # API on :4000
cd backend  && npm run seed:dev                     # LOCAL ONLY test users/devices + tokens
cd backend  && npm run simulate-device -- DEV-001 <token> 5 [normal|tds-error|high-tds]
cd backend  && npm run create-admin -- you@example.com            # promote a user to admin
cd backend  && TEST_SUPABASE_PUBLISHABLE_KEY=<local sb_publishable_ key> npm test
cd frontend && npm install && npm run dev           # dashboards on :5173
cd frontend && npm run lint && npm run build
cd tests    && npm install && npm run test:e2e      # needs API on :4000 and `npm run preview` on :4173
cd firmware && pio run -t upload && pio device monitor
cd firmware && pio run -e esp32dev-diagnostic -t upload            # TDS investigation
```

## Credentials / configuration still required (names only)

| Where | Name | From |
|---|---|---|
| `backend/.env` | `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (secret), `CORS_ORIGIN`, `PORT` | Supabase → Project Settings |
| `frontend/.env` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_URL` | Supabase + your API URL |
| `firmware/include/secrets.h` | `WIFI_SSID`, `WIFI_PASSWORD`, `DEVICE_ID`, `DEVICE_TOKEN`, `API_URL`, `API_ROOT_CA` | your Wi-Fi, Admin → Device Management, your API host |
| `backend/.env` / Render | `TELEGRAM_BOT_TOKEN` (secret, optional) | @BotFather |
| Render / Vercel | same as the `.env` files | DEPLOYMENT.md |

None of these are committed. `.env`, `.env.*` (except `.env.example`) and `secrets.h` are git-ignored.

## How to continue

Open this repo and say: "Read AQUASENSE_PROGRESS.md and continue from the exact next incomplete task. Do not restart."
