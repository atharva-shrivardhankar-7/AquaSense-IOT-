// POST /api/readings — called by the ESP32.
//
// Headers:  Authorization: Bearer <device token>
//           Content-Type: application/json
// Body:     { "device_id": "AQ-001", "temperature": 25.4, "tds": 312, "ec": 624, "sensor_error": null }
//
// Optional: "message_id" (unique per measurement, stops duplicates),
// "age_seconds" (measured this long ago, for readings queued while offline),
// "device": { "firmware_version", "wifi_rssi_dbm", "uptime_seconds" }.
//
// Invalid measurements must be sent as null with a sensor_error code,
// never as 0.
//
// GET /api/device/config?device_id=AQ-001 — also called by the ESP32, once
// after Wi-Fi connects, to check its token and get its upload interval.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../supabase.js';
import { config } from '../config.js';
import { tokenMatches } from '../lib/deviceToken.js';
import { validateReading, waterStatus } from '../lib/readings.js';
import { evaluateReadingAlerts } from '../lib/alerts.js';
import { asyncRoute, check, getSettings, HttpError } from '../lib/helpers.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: config.readingsRateLimitPerMin,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Slow down the upload interval.' },
});

// Finds the device and checks its token. Same message for "unknown device" and
// "wrong token" so attackers can't discover device IDs.
async function authenticateDevice(req, deviceId) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) throw new HttpError(401, 'Missing device token.');
  const device = check(
    await db.from('devices').select('id, device_id, device_token_hash, is_active').eq('device_id', deviceId).maybeSingle(),
  );
  if (!device || !tokenMatches(token, device.device_token_hash)) throw new HttpError(401, 'Unknown device or invalid token.');
  if (!device.is_active) throw new HttpError(403, 'Device is deactivated.');
  return device;
}

// True if the database is missing a column, i.e. migration 6 has not been run.
const missingColumn = (error) => error?.code === 'PGRST204' || error?.code === '42703';
let warnedMigration = false;
function warnMigration() {
  if (!warnedMigration) console.error('Run supabase/migrations/20261223000006_device_health.sql: duplicate protection and device health are off until then.');
  warnedMigration = true;
}

// Saves a reading. Returns { saved } or { duplicate } (the row stored earlier).
async function saveReading(row, messageId) {
  const insert = (r) => db.from('readings').insert(r).select('id, created_at, water_status').single();
  if (!messageId) return { saved: check(await insert(row)) };
  let result = await insert({ ...row, message_id: messageId });
  if (result.error?.code === '23505') {
    const duplicate = check(
      await db.from('readings').select('id, created_at, water_status')
        .eq('device_id', row.device_id).eq('message_id', messageId).single(),
    );
    return { duplicate };
  }
  if (missingColumn(result.error)) {
    warnMigration();
    result = await insert(row);
  }
  return { saved: check(result) };
}

// last_seen is when the device last talked to us, not when it measured.
async function markSeen(device, health) {
  const seen = { last_seen: new Date().toISOString() };
  let { error } = await db.from('devices').update({ ...seen, ...health }).eq('id', device.id);
  if (missingColumn(error)) {
    warnMigration();
    ({ error } = await db.from('devices').update(seen).eq('id', device.id));
  }
  if (error) throw error;
}

router.get(
  '/device/config',
  limiter,
  asyncRoute(async (req, res) => {
    const device = await authenticateDevice(req, String(req.query.device_id || ''));
    const settings = await getSettings();
    res.json({
      device_id: device.device_id,
      reading_interval_seconds: config.deviceReadingIntervalSeconds,
      thresholds: { tds_max: settings.tds_max, temp_min: settings.temp_min, temp_max: settings.temp_max },
      server_time: new Date().toISOString(),
    });
  }),
);

router.post(
  '/readings',
  limiter,
  asyncRoute(async (req, res) => {
    // 1. Validate the JSON body.
    const result = validateReading(req.body);
    if (!result.ok) return res.status(400).json({ error: result.error });
    const reading = result.value;

    // 2. Authenticate the device by its token.
    const device = await authenticateDevice(req, reading.device_id);

    // 3. Work out water status from the configurable thresholds.
    const settings = await getSettings();
    const status = waterStatus(reading, settings);

    const previous = check(
      await db.from('readings').select('water_status').eq('device_id', device.id)
        .order('created_at', { ascending: false }).limit(1),
    );

    // 4. Save the reading and update last_seen.
    const row = {
      device_id: device.id,
      temperature: reading.temperature,
      tds: reading.tds,
      ec: reading.ec,
      sensor_error: reading.sensor_error,
      water_status: status,
    };
    if (reading.age_seconds > 0) row.created_at = new Date(Date.now() - reading.age_seconds * 1000).toISOString();
    const { saved, duplicate } = await saveReading(row, reading.message_id);
    await markSeen(device, reading.health);
    if (duplicate) {
      return res.json({ ok: true, duplicate: true, id: duplicate.id, water_status: duplicate.water_status, created_at: duplicate.created_at });
    }

    // 5. Alerts. A failure here must not make the device resend the reading.
    try {
      await evaluateReadingAlerts(device, { ...reading, water_status: status }, previous[0]?.water_status ?? null);
    } catch (e) {
      console.error('alert evaluation failed:', e.message);
    }

    res.status(201).json({ ok: true, id: saved.id, water_status: status, created_at: saved.created_at });
  }),
);

export default router;
