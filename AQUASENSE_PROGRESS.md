# AquaSense IoT — Progress

_Last updated: 2026-12-17 (end of Phase 1)_

## Current status

- **Phase 0 (inspect and plan): DONE.**
- **Phase 1 (UI foundation and frontend): DONE and tested.**
- Phase 2 (Supabase): NOT STARTED.
- All data in the app is **demo data** from `frontend/src/data/demoData.js`. Every dashboard page shows a yellow "Demo data" banner. Nothing is live.

## Exact next task

**Phase 2, step 1:** create `database/schema.sql` with the tables `profiles`, `devices`, `readings`, `device_alerts`, `activity_logs` (as in the spec), indexes, and RLS enabled. `readings.temperature`, `readings.tds` and `readings.ec` must be **nullable** so invalid TDS readings are stored as `NULL` + `sensor_error`, never as 0. Then write RLS policies, setup instructions and test queries.

Before Phase 2 can be tested, the user must create a Supabase project (see "Credentials still required").

## Implementation checklist

- [x] Phase 0: inspect repo (it was empty), create this file, plan
- [x] Phase 1: frontend UI with labelled demo data
  - [x] Customer pages: Login, Overview, My Devices, Live Monitoring, Water Quality, History, Reports, Alerts, Profile
  - [x] Admin pages: Admin Login, Overview, Users, All Devices, Device Details, Live Monitoring, Sensor Data, Alerts, Reports, Device Management, Settings, Activity Logs
  - [x] Loading, empty, offline and sensor-error states
  - [x] Responsive sidebar (slide-in menu under 800 px)
- [ ] Phase 2: Supabase schema, RLS, setup instructions, test queries
- [ ] Phase 3: Express API (`/api/health`, `POST /api/readings`, devices, admin endpoints), `.env.example`, rate limits
- [ ] Phase 4: Supabase Auth login/logout, protected routes, replace demo data, 2 s refresh
- [ ] Phase 5: history filters, CSV/PDF export, alerts without duplicates, configurable thresholds
- [ ] Phase 6: ESP32 firmware (PlatformIO), TDS fault investigation
- [ ] Phase 7: end-to-end tests, deployment, final README

## Files created (Phase 0–1)

- `AQUASENSE_PROGRESS.md`, `README.md`, `.gitignore`
- `frontend/` — Vite React app
  - `src/App.jsx` — all routes
  - `src/index.css` — all styles
  - `src/data/demoData.js` — **demo data only**, example thresholds, `devicesFor(scope)`
  - `src/components/Layout.jsx` — sidebar + top bar + demo banner
  - `src/components/ui.jsx` — PageHeader, StatCard, StatusBadge, Loading, EmptyState, DemoBanner
  - `src/components/format.js` — date helpers
  - `src/components/useDemoData.js` — fake loading delay; `?demo=empty` / `?demo=slow` URL switches
  - `src/components/ReadingChart.jsx` — Recharts line chart
  - `src/pages/Login.jsx` — customer + admin login (demo)
  - `src/pages/shared.jsx` — Live Monitoring, Alerts, Reports, readings table (used by both dashboards)
  - `src/pages/customer/*.jsx`, `src/pages/admin/*.jsx`
- `tests/ui-smoke.mjs`, `tests/package.json` — browser smoke test

## Routes

Customer: `/login`, `/app`, `/app/devices`, `/app/live`, `/app/water-quality`, `/app/history`, `/app/reports`, `/app/alerts`, `/app/profile`

Admin: `/admin/login`, `/admin`, `/admin/users`, `/admin/devices`, `/admin/devices/:id`, `/admin/live`, `/admin/sensor-data`, `/admin/alerts`, `/admin/reports`, `/admin/manage`, `/admin/settings`, `/admin/activity`

## Tests run and results (2026-12-17)

| Test | Result |
|---|---|
| `npm run build` | Pass (one warning: JS bundle 701 kB, mostly Recharts; fine for now, can code-split in Phase 7) |
| `npm run lint` (oxlint) | Pass, 0 warnings |
| `tests/ui-smoke.mjs` in headless Chrome | **179/179 checks passed** |

What the smoke test checks:
- All 20 dashboard routes render a heading and exactly one demo banner, at desktop (1366), tablet (820) and mobile (390) widths.
- No horizontal page overflow at any of those widths.
- No browser console errors.
- Every data page shows an empty state with `?demo=empty` and a loading spinner with `?demo=slow`.
- Sidebar navigation by clicking, active link highlighting, login form validation, logout, device details link, unknown device, 404 page.
- Mobile menu opens, navigates and closes.
- Demo customer sees only their own devices (UI filter only; real isolation is Phase 2/4).

Screenshots were reviewed manually for desktop and mobile.

## Known limitations / unfinished (expected at this stage)

- Login is fake: any email/password opens the dashboard. Routes are **not protected**.
- Buttons for CSV/PDF export, saving settings, saving profile and editing devices are disabled with "Phase 4/5" tooltips. Device registration form validates but saves nothing.
- History has 24 h / 7 d / 30 d presets only; custom date range is Phase 5.
- Thresholds (TDS ≤ 500 ppm, 22–30 °C, offline after 60 s) are **examples only**, not validated.
- Demo EC = 2 × TDS is a placeholder, not a real conversion.
- TDS sensor hardware fault (same voltage in air, tap water and saline) is **unresolved**; Phase 6 must investigate it.

## Commands

```bash
# Run the frontend
cd frontend
npm install
npm run dev            # http://localhost:5173

# Check it
npm run lint
npm run build

# UI smoke test (needs Google Chrome installed)
npm run preview        # keep running, serves on http://localhost:4173
# in a second terminal:
cd tests
npm install
npm run test:ui        # set CHROME_PATH if Chrome is not at /usr/bin/google-chrome
```

## Credentials / configuration still required

None for Phase 1. For Phase 2–3 (names only, never commit real values):

- `SUPABASE_URL` — from your Supabase project settings
- `SUPABASE_ANON_KEY` — frontend only (`VITE_SUPABASE_ANON_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY` — **backend `.env` only**, never in frontend or firmware
- `PORT` — API port
- Per-device token — generated on registration, stored only as a hash

## How to continue

Open this repo and say: "Read AQUASENSE_PROGRESS.md and continue from the exact next incomplete task. Do not restart."
