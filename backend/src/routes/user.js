// Routes for any logged-in user (customer or admin).
// Customers only ever get their own devices; admins get everything.
import { Router } from 'express';
import { db } from '../supabase.js';
import { requireUser } from '../middleware/auth.js';
import { asyncRoute, check, getSettings, withOnline, assertUuid, parseRange, HttpError, logActivity } from '../lib/helpers.js';
import { readingsToCsv, readingsToPdf } from '../lib/report.js';
import { sendTelegram, telegramEnabled } from '../lib/telegram.js';

const router = Router();
router.use(requireUser);

const DEVICE_COLUMNS = 'id, device_id, user_id, device_name, location, is_active, last_seen, created_at';

// Loads a device the current user may see, or throws 404.
// (404 rather than 403 so customers can't probe other customers' devices.)
export async function getVisibleDevice(user, id) {
  assertUuid(id, 'device id');
  let q = db.from('devices').select(DEVICE_COLUMNS).eq('id', id);
  if (user.role !== 'admin') q = q.eq('user_id', user.id);
  const device = check(await q.maybeSingle());
  if (!device) throw new HttpError(404, 'Device not found.');
  return device;
}

export async function latestReading(deviceId) {
  const rows = check(
    await db.from('readings').select('temperature, tds, ec, water_status, sensor_error, created_at')
      .eq('device_id', deviceId).order('created_at', { ascending: false }).limit(1),
  );
  return rows[0] || null;
}

// Last health report from the device, or null (never reported, or migration 6
// has not been run yet).
async function deviceHealth(id) {
  const { data, error } = await db.from('devices').select('firmware_version, wifi_rssi_dbm, uptime_seconds').eq('id', id).maybeSingle();
  if (error?.code === '42703') return null;
  if (error) throw error;
  return data?.firmware_version ? data : null;
}

// ---------- profile ----------
const PROFILE_COLUMNS = 'id, full_name, email, role, created_at, telegram_chat_id';

router.get('/me', (req, res) => res.json({ user: req.user, telegram_enabled: telegramEnabled() }));

// Change own name and/or Telegram chat ID. Role is never accepted from the browser.
router.patch('/me', asyncRoute(async (req, res) => {
  const body = req.body || {};
  const fields = {};
  if (body.full_name !== undefined) {
    const name = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    if (!name || name.length > 100) throw new HttpError(400, 'full_name must be 1–100 characters.');
    fields.full_name = name;
  }
  if (body.telegram_chat_id !== undefined) {
    const id = body.telegram_chat_id === null ? '' : String(body.telegram_chat_id).trim();
    if (id && !/^-?[0-9]{1,20}$/.test(id)) throw new HttpError(400, 'Telegram chat ID must be a number, like 123456789.');
    fields.telegram_chat_id = id || null;
  }
  if (!Object.keys(fields).length) throw new HttpError(400, 'Nothing to update.');
  const user = check(await db.from('profiles').update(fields).eq('id', req.user.id).select(PROFILE_COLUMNS).single());
  await logActivity(req.user.id, 'profile.update', `Updated ${Object.keys(fields).join(', ')}`);
  res.json({ user, telegram_enabled: telegramEnabled() });
}));

// Sends a test message to the saved chat ID so the user can check the setup.
router.post('/me/telegram-test', asyncRoute(async (req, res) => {
  if (!telegramEnabled()) throw new HttpError(400, 'Telegram alerts are not set up on the server yet (TELEGRAM_BOT_TOKEN missing).');
  if (!req.user.telegram_chat_id) throw new HttpError(400, 'Save your Telegram chat ID first.');
  const r = await sendTelegram(req.user.telegram_chat_id, `✅ AquaSense test message for ${req.user.full_name || req.user.email}. Alerts will arrive here.`);
  if (!r.ok) throw new HttpError(400, `Telegram: ${r.error}. Did you press Start in the bot chat?`);
  res.json({ ok: true });
}));

router.post('/me/login-event', asyncRoute(async (req, res) => {
  await logActivity(req.user.id, 'auth.login', `${req.user.role === 'admin' ? 'Admin' : 'Customer'} logged in`);
  res.json({ ok: true });
}));

// ---------- settings (thresholds, read-only here) ----------
router.get('/settings', asyncRoute(async (req, res) => {
  res.json({ settings: await getSettings() });
}));

// ---------- devices ----------
router.get('/devices', asyncRoute(async (req, res) => {
  let q = db.from('devices').select(DEVICE_COLUMNS).order('device_id');
  if (req.user.role !== 'admin') q = q.eq('user_id', req.user.id);
  const devices = check(await q);
  const settings = await getSettings();
  const out = await Promise.all(devices.map(async (d) => ({ ...withOnline(d, settings), latest: await latestReading(d.id) })));
  res.json({ devices: out });
}));

router.get('/devices/:id', asyncRoute(async (req, res) => {
  const device = await getVisibleDevice(req.user, req.params.id);
  const settings = await getSettings();
  res.json({ device: { ...withOnline(device, settings), latest: await latestReading(device.id), health: await deviceHealth(device.id) } });
}));

router.get('/devices/:id/readings', asyncRoute(async (req, res) => {
  const device = await getVisibleDevice(req.user, req.params.id);
  const range = parseRange(req.query);
  const readings = check(
    await db.from('readings').select('id, temperature, tds, ec, water_status, sensor_error, created_at')
      .eq('device_id', device.id).gte('created_at', range.from).lte('created_at', range.to)
      .order('created_at', { ascending: false }).limit(range.limit),
  );
  res.json({ range, readings: readings.reverse() }); // oldest first, for charts
}));

// Averaged history for charts: about 300 points whatever the range.
// GET /api/devices/:id/history?from=&to=
router.get('/devices/:id/history', asyncRoute(async (req, res) => {
  const device = await getVisibleDevice(req.user, req.params.id);
  const range = parseRange(req.query);
  const spanSec = (new Date(range.to) - new Date(range.from)) / 1000;
  if (spanSec > 366 * 86400) throw new HttpError(400, 'Range too long (max 1 year).');
  const bucketSeconds = Math.max(5, Math.ceil(spanSec / 300));
  const points = check(await db.rpc('readings_history', {
    p_device_id: device.id, p_from: range.from, p_to: range.to, p_bucket_seconds: bucketSeconds,
  }));
  res.json({ range: { from: range.from, to: range.to }, bucket_seconds: bucketSeconds, points });
}));

// ---------- alerts ----------
router.get('/alerts', asyncRoute(async (req, res) => {
  let deviceIds = null;
  if (req.user.role !== 'admin') {
    deviceIds = check(await db.from('devices').select('id').eq('user_id', req.user.id)).map((d) => d.id);
    if (!deviceIds.length) return res.json({ alerts: [] });
  }
  let q = db.from('device_alerts')
    .select('id, alert_type, message, severity, is_read, resolved_at, created_at, device:devices(id, device_id, device_name)')
    .order('created_at', { ascending: false }).limit(200);
  if (deviceIds) q = q.in('device_id', deviceIds);
  if (req.query.unread === 'true') q = q.eq('is_read', false);
  res.json({ alerts: check(await q) });
}));

router.patch('/alerts/:id/read', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw new HttpError(400, 'Invalid alert id.');
  const alert = check(await db.from('device_alerts').select('id, device_id').eq('id', id).maybeSingle());
  if (!alert) throw new HttpError(404, 'Alert not found.');
  await getVisibleDevice(req.user, alert.device_id); // 404 if not theirs
  check(await db.from('device_alerts').update({ is_read: true }).eq('id', id));
  res.json({ ok: true });
}));

// ---------- reports: GET /api/reports/readings?device=<uuid>&from=&to=&format=csv|pdf ----------
router.get('/reports/readings', asyncRoute(async (req, res) => {
  const device = await getVisibleDevice(req.user, String(req.query.device || ''));
  const range = parseRange(req.query, 20000);
  if (!req.query.limit) range.limit = 20000;
  const format = req.query.format === 'pdf' ? 'pdf' : 'csv';
  const rows = check(
    await db.from('readings').select('temperature, tds, ec, water_status, sensor_error, created_at')
      .eq('device_id', device.id).gte('created_at', range.from).lte('created_at', range.to)
      .order('created_at', { ascending: false }).limit(range.limit),
  );
  const name = `aquasense-${device.device_id}-${range.from.slice(0, 10)}-to-${range.to.slice(0, 10)}`;
  await logActivity(req.user.id, 'report.export', `Exported ${format.toUpperCase()} for ${device.device_id} (${rows.length} readings)`);

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
    return res.send(readingsToCsv(device, rows));
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.pdf"`);
  readingsToPdf(res, device, rows, range);
}));

export default router;
