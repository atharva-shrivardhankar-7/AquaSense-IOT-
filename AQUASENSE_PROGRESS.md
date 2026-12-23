# AquaSense IoT — Progress

_Last updated: 2026-12-23 (firmware 1.1.0, ready for the first hardware test)_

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
| 7 Integration + deployment docs | DONE for software path with a **simulated** device. Hosted on Supabase/Render/Vercel since 2026-12-21 (see below). |

**Not done / not verified:**
1. Firmware has never run on the real ESP32 (upload, OLED, DS18B20, Wi-Fi, HTTPS).
2. **TDS fault is UNRESOLVED.** TDS accuracy is not claimed. Run the investigation in `docs/FIRMWARE.md`.
3. Live deployment works. After idle time the first request can get 502 with `x-render-routing: no-deploy`, and the next one succeeds after about 15 s. This looks like the free Render instance waking up (inferred, dashboard not checked). The firmware retries a 502 and keeps the reading.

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

## Update 2026-12-23 — real device to live website

Requested in "Hardware-to-Cloud Master Prompt". The API, RLS, dashboards and alerts already covered most of it; the gaps filled are:

- **Firmware 1.1.0:** root certificates built in, uploads in their own task with a 120-reading retry queue and backoff, unique message IDs, check-in that verifies the token, OLED address auto-detected, I2C scan and board type in the serial log. `secrets.h` now uses `API_BASE_URL`.
- **API:** `GET /api/device/config`; optional `message_id`, `age_seconds` and `device` on `POST /api/readings`. Firmware 1.0 payloads still work.
- **Database:** migration `20261223000006_device_health.sql` (nullable columns + one index). The API also works before it is run, without duplicate protection and device health.
- **Website:** Admin → device page shows Wi-Fi signal, firmware and uptime. Nothing else changed.
- **Docs:** `docs/HARDWARE_HINGLISH.md`, `docs/postman/`.

| Level | State |
|---|---|
| Build checked | Firmware, both environments (also on the user's Windows laptop, 2026-12-23). Frontend lint + build |
| Tested on local Supabase with simulated payloads | API 27/27, database 24/24, website 39/39, Postman collection, firmware math 20/20 |
| Database on the hosted project | Migration 6 run by the user on 2026-12-23 (their report, not verified) |
| Physical ESP32, live end-to-end | **NOT TESTED** |

**Hardware seen in the user's video (stills only):** closed white enclosure, a small OLED (off), a USB opening, and a cable with a steel probe that looks like a DS18B20. The ESP32 board, the TDS module and all wiring are inside the box and were **not** visible, so the pins in `config.h` are still unconfirmed.

**Open question for the user:** the prompt suggests the labels GOOD / SOFT / HIGH / CHANGE WATER. No threshold values were given, so the site keeps Normal / Check water / Sensor error.

## Exact next task

Merged and live since 2026-12-23.

1. Confirm the wiring from photos of the opened box, then follow `docs/HARDWARE_HINGLISH.md`: diagnostic build first (TDS in air, tap and salt water), then the normal build and the final test list.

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
- The ESP32 queue (120 readings) is in RAM, so a power cut empties it.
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
| `firmware/include/secrets.h` | `WIFI_SSID`, `WIFI_PASSWORD`, `DEVICE_ID`, `DEVICE_TOKEN`, `API_BASE_URL` | your Wi-Fi, Admin → Device Management, your API host |
| `backend/.env` / Render | `TELEGRAM_BOT_TOKEN` (secret, optional) | @BotFather |
| Render / Vercel | same as the `.env` files | DEPLOYMENT.md |

None of these are committed. `.env`, `.env.*` (except `.env.example`) and `secrets.h` are git-ignored.

## How to continue

Open this repo and say: "Read AQUASENSE_PROGRESS.md and continue from the exact next incomplete task. Do not restart."
