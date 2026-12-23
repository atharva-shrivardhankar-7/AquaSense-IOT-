# AquaSense IoT

Aquarium water monitoring. An ESP32 measures temperature (DS18B20) and TDS, shows them on an OLED, and sends them to a Node.js API. The API stores them in Supabase. Customers see their own devices on a web dashboard, and the admin manages all customers and devices.

```
ESP32 (TDS + DS18B20 + OLED) --HTTPS + device token--> Node.js/Express API --service key--> Supabase (Postgres + Auth + RLS)
                                                              ^
                       React dashboards (customer / admin) ---+-- user login (Supabase Auth JWT)
```

**Status:** All phases (0–7) are built and tested in software with a **simulated** device. The real hardware has **not** been tested, and the **TDS sensor fault is unresolved**. See [`AQUASENSE_PROGRESS.md`](AQUASENSE_PROGRESS.md).

## Folders

| Folder | What | Docs |
|---|---|---|
| `frontend/` | React + Vite + JavaScript, React Router, Recharts | this file |
| `backend/` | Node.js + Express API | [docs/API.md](docs/API.md) |
| `supabase/` | SQL migrations, RLS policies, database tests | [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) |
| `firmware/` | ESP32 PlatformIO project | [docs/FIRMWARE.md](docs/FIRMWARE.md) |
| `tests/` | End-to-end browser test | below |
| `docs/` | Setup, API, firmware, deployment | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [Hinglish](docs/DEPLOYMENT_HINGLISH.md) |

## Run everything on your computer

You need **Node.js 22+**, **Docker Desktop** (for local Supabase) and **Git**.

```bash
# 1. Database (from the repo root)
npx supabase start            # first time takes a few minutes
npx supabase status           # shows the local API URL, publishable key and secret key

# 2. API
cd backend
cp .env.example .env          # set SUPABASE_URL=http://127.0.0.1:54321 and SUPABASE_SECRET_KEY=<local sb_secret_ key>
npm install
npm run seed:dev              # test accounts + devices, prints device tokens
npm run dev                   # http://localhost:4000

# 3. Dashboards (new terminal)
cd frontend
cp .env.example .env          # VITE_SUPABASE_URL=http://127.0.0.1:54321, VITE_SUPABASE_PUBLISHABLE_KEY=<local sb_publishable_ key>, VITE_API_URL=http://localhost:4000
                              # (for `npm run build` locally, put these in .env.production.local instead: .env.production holds the hosted project)
npm install
npm run dev                   # http://localhost:5173

# 4. A simulated device (new terminal; values are fake)
cd backend
npm run simulate-device -- DEV-001 <token from seed:dev> 5
```

Log in at http://localhost:5173/login as `alice@aquasense.test` / `DevPassword123` (customer), or http://localhost:5173/admin/login as `admin@aquasense.test` / `DevPassword123`. These accounts exist only in your local database.

For the real ESP32 see [docs/FIRMWARE.md](docs/FIRMWARE.md) ([Hinglish USB guide](docs/HARDWARE_HINGLISH.md)). To put it online see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Tests

| Command | What | Result (2026-12-17) |
|---|---|---|
| `npx supabase test db` | RLS + constraints (24 tests) | 24/24 pass |
| `cd backend && npm test` | API unit + integration tests against local Supabase (set `TEST_SUPABASE_PUBLISHABLE_KEY`) | 22/22 pass |
| `cd tests && npm install && npm run test:e2e` | Simulated device → API → Supabase → Chrome, 2 customers + admin, desktop + mobile | 39/39 pass |
| `cd firmware && g++ -std=c++17 -I include test/host/test_water_math.cpp -o wm && ./wm` | Firmware calculations and fault detection | 20/20 pass |
| `cd firmware && pio run` | ESP32 build | compiles |
| `cd frontend && npm run lint && npm run build` | Lint + production build | pass |

## Security summary

- The browser never sees the Supabase secret key. It uses the publishable key, and RLS limits reads to the user's own devices.
- Admin rights come only from `profiles.role` in the database. A role sent by the browser or in sign-up data is ignored.
- Device tokens are random 256-bit values. Only their SHA-256 hash is stored, and they are compared in constant time.
- The API has a 4 KB body limit, rate limiting on `/api/readings`, strict validation, and gives no stack traces to clients.
- `.env` files and `firmware/include/secrets.h` are git-ignored.
