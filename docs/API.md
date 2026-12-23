# AquaSense API (Phase 3)

Node.js + Express, in `backend/`. All responses are JSON (except CSV/PDF downloads).

## Run it

```bash
cd backend
cp .env.example .env      # then fill in SUPABASE_URL and SUPABASE_SECRET_KEY
npm install
npm run dev               # http://localhost:4000
```

## Authentication

| Who | How |
|---|---|
| ESP32 device | `Authorization: Bearer <device token>` + `device_id` in the body. Token is shown once when the admin registers the device; only its SHA-256 hash is stored. |
| Dashboard user | `Authorization: Bearer <Supabase access token>`. The server verifies it with Supabase and reads the role from `profiles`. |

## Endpoints

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/health` | anyone | API + database status |
| POST | `/api/readings` | device | Save one reading |
| GET | `/api/device/config?device_id=` | device | Check the token; returns `reading_interval_seconds` and `thresholds` |
| GET | `/api/me` | user | Own profile + `telegram_enabled` (server has a bot token) |
| PATCH | `/api/me` | user | Change own `full_name` and/or `telegram_chat_id` (digits, optional leading `-`; empty clears). Role can't be changed |
| POST | `/api/me/telegram-test` | user | Send a test Telegram message to the saved chat ID |
| GET | `/api/settings` | user | Thresholds |
| GET | `/api/devices` | user | Customer: own devices. Admin: all. Includes `online` and `latest` |
| GET | `/api/devices/:id` | user | One device (404 if not yours). Includes `health` (firmware, Wi-Fi signal, uptime) or `null` |
| GET | `/api/devices/:id/readings?from=&to=&limit=` | user | Readings, oldest first. Default last 24 h |
| GET | `/api/alerts?unread=true` | user | Alerts for visible devices |
| PATCH | `/api/alerts/:id/read` | user | Mark alert read |
| GET | `/api/reports/readings?device=&from=&to=&format=csv\|pdf` | user | Download report |
| GET | `/api/admin/users` | admin | All users with device counts |
| POST | `/api/admin/users` | admin | Create customer `{email, password, full_name}` |
| POST | `/api/admin/users/bulk` | admin | `{rows:[{name, email, role?, phone?}]}` (max 500). Creates customers with random 12-char temporary passwords, returned once. Per-row `status`: `created` / `skipped` (already exists, duplicate in file) / `error` (invalid email, phone, role ≠ customer) |
| GET | `/api/admin/devices` | admin | All devices with owner |
| POST | `/api/admin/devices` | admin | Register `{device_id, device_name, location, user_id}` → returns `device_token` once |
| PATCH | `/api/admin/devices/:id` | admin | Change name, location, owner, `is_active` |
| POST | `/api/admin/devices/:id/token` | admin | Issue new token (old one stops working) |
| GET | `/api/admin/readings?device=&from=&to=&limit=` | admin | Sensor data across devices |
| GET | `/api/admin/statistics` | admin | Counts |
| GET | `/api/admin/activity` | admin | Activity log |
| PUT | `/api/admin/settings` | admin | Update thresholds |

## POST /api/readings

```bash
curl -X POST http://localhost:4000/api/readings \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_DEVICE_TOKEN" \
  -d '{"device_id":"AQ-001","temperature":25.4,"tds":312,"ec":624,"sensor_error":null,
       "message_id":"0000beef-7","age_seconds":0,
       "device":{"firmware_version":"1.1.0","wifi_rssi_dbm":-58,"uptime_seconds":3600}}'
```

The last three fields are optional (firmware 1.0 does not send them):

- `message_id` (1–40 letters, digits, `-`): unique per measurement. Sending the same ID again returns **200** with `"duplicate": true` and stores nothing.
- `age_seconds` (0..3600): how long ago the value was measured. The server subtracts it from its own clock for `created_at`, so the ESP32 needs no clock. `last_seen` is always the time of contact.
- `device`: diagnostics. Invalid values here are ignored and never cause a reading to be rejected.

Rules:
- `temperature` −55..125 °C, `tds` 0..10000 ppm, `ec` 0..20000 µS/cm, numbers or `null`.
- If a sensor fails, send `null` for its values and a `sensor_error` code: `TDS_NO_RESPONSE`, `TDS_OUT_OF_RANGE`, `TDS_ADC_SATURATED`, `TEMP_DISCONNECTED`, `TEMP_OUT_OF_RANGE`, `MULTIPLE`. Never send 0 for a failed reading.
- Without `sensor_error`, `temperature` and `tds` are required.
- Body limit 4 KB. Rate limit 120 requests/minute per IP (configurable).

| Status | Meaning |
|---|---|
| 201 | Saved. Body: `{ ok, id, water_status, created_at }` |
| 200 | Already stored earlier (same `message_id`). Same body plus `duplicate: true` |
| 400 | Malformed JSON or invalid values (message explains) |
| 401 | Missing token, unknown device or wrong token |
| 403 | Device deactivated by admin |
| 413 | Body too large |
| 429 | Rate limit |
| 500 | Server/database error; device should retry later |

## Postman

Import `docs/postman/AquaSense.postman_collection.json` and set `device_id` and `device_token` of a **test** device in the collection variables. Every request checks its expected status.

## Tests (27/27 passed against local Supabase, 2026-12-23)

```bash
npx supabase start                         # in repo root
cd backend
export TEST_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY from `npx supabase status`>
npm test
```

Covers: health, device registration (token only shown once, hash stored), duplicate device, admin-only endpoints refuse customers, missing/invalid JWT, valid reading + `last_seen`, invalid token / other device's token / unknown device / malformed JSON / out-of-range / missing TDS without error / too-large body, sensor error stored as null with exactly one alert, water status change alert, deactivated device, customer data isolation (devices, readings, reports, alerts), role cannot be changed via API, CSV + PDF export, statistics, settings validation, offline alert open/resolve without duplicates, token rotation.

## Testing without hardware

```bash
npm run seed:dev                                       # local Supabase only; prints device tokens
npm run simulate-device -- DEV-001 <token> 5           # SIMULATED values every 5 s
npm run simulate-device -- DEV-002 <token> 5 tds-error # simulate a TDS fault
```

## Good to know

- **Online/offline:** a device is online if its last accepted message is newer than `offline_after_seconds` (default 60, Admin → Settings). Readings are the heartbeat; opening the website changes nothing.
- **Upload interval:** `DEVICE_READING_INTERVAL_SECONDS` on the server (default 5). Keep it well below the offline timeout. The ESP32 picks it up at its next restart.
- **Retention:** readings are never deleted automatically. One device at 5 s adds about 17,000 rows a day, so on a small database plan raise the interval or delete old rows.
- **Thresholds** are examples set by the admin, not a drinking-water safety rating.

## Telegram alerts

Set `TELEGRAM_BOT_TOKEN` (from @BotFather). When an alert opens, the device owner and every admin with a `telegram_chat_id` get a message; they get another when an offline or sensor-error alert resolves. Sending is fire-and-forget with a 5 s timeout, so a Telegram outage never blocks `POST /api/readings`. Without the token nothing is sent and the dashboard shows that Telegram is not set up.
