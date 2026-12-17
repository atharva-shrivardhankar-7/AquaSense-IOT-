# AquaSense IoT

Water-quality monitoring for aquariums: an ESP32 device (TDS + DS18B20 temperature + OLED) sends readings to a Node.js API, stored in Supabase, shown on a customer dashboard and an admin dashboard.

**Current status: Phase 1 (frontend UI with demo data) is done.** There is no backend, database, login or firmware yet. All values in the app are labelled demo data. See [`AQUASENSE_PROGRESS.md`](AQUASENSE_PROGRESS.md) for the exact state and next task.

## Folders

| Folder | What it is | Status |
|---|---|---|
| `frontend/` | React + Vite + JavaScript, React Router, Recharts | Phase 1 done |
| `tests/` | Browser smoke test for the UI | Phase 1 done |
| `backend/` | Node.js + Express API | Phase 3 |
| `database/` | Supabase SQL schema and RLS | Phase 2 |
| `firmware/` | ESP32 PlatformIO project | Phase 6 |

## Run the frontend

You need Node.js 20 or newer.

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Customer login is at `/login`, admin login at `/admin/login`. In demo mode any email and password works.
