// Admin-only routes. requireAdmin checks the role stored in the database.
import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../supabase.js';
import { requireUser, requireAdmin } from '../middleware/auth.js';
import { generateDeviceToken, hashDeviceToken } from '../lib/deviceToken.js';
import { asyncRoute, check, getSettings, withOnline, assertUuid, parseRange, HttpError, logActivity } from '../lib/helpers.js';
import { latestReading } from './user.js';

const router = Router();
router.use(requireUser, requireAdmin);

const DEVICE_COLUMNS = 'id, device_id, user_id, device_name, location, is_active, last_seen, created_at, owner:profiles(id, full_name, email)';

// ---------- users ----------
router.get('/users', asyncRoute(async (req, res) => {
  const users = check(await db.from('profiles').select('*').order('created_at'));
  const devices = check(await db.from('devices').select('user_id'));
  const counts = {};
  for (const d of devices) if (d.user_id) counts[d.user_id] = (counts[d.user_id] || 0) + 1;
  res.json({
    users: users.map((u) => ({
      id: u.id, full_name: u.full_name, email: u.email, role: u.role, phone: u.phone ?? null, created_at: u.created_at, devices: counts[u.id] || 0,
    })),
  });
}));

// Create a customer account (email + temporary password). Always role=customer.
router.post('/users', asyncRoute(async (req, res) => {
  const { email, password, full_name } = req.body || {};
  if (typeof email !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'Valid email required.');
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');
  const name = typeof full_name === 'string' ? full_name.trim().slice(0, 100) : '';
  const { data, error } = await db.auth.admin.createUser({
    email: email.trim().toLowerCase(), password, email_confirm: true, user_metadata: { full_name: name },
  });
  if (error) throw new HttpError(400, error.message);
  await logActivity(req.user.id, 'user.create', `Created customer ${email}`);
  res.status(201).json({ user: { id: data.user.id, email: data.user.email, full_name: name, role: 'customer' } });
}));

// ---------- bulk upload ----------
export const BULK_MAX_ROWS = 500;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RE = /^\+?[0-9 ()-]{7,20}$/;

// 12 characters from an alphabet without look-alikes (0/O, 1/l/I).
export function tempPassword() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(12);
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

// Validates one row. Returns { email, full_name, phone } or throws a message.
function cleanBulkRow(r) {
  if (!r || typeof r !== 'object') throw new Error('Row is not an object.');
  const email = String(r.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) throw new Error('Invalid email.');
  const full_name = String(r.full_name ?? r.name ?? '').trim();
  if (full_name.length > 100) throw new Error('Name is longer than 100 characters.');
  const role = String(r.role ?? '').trim().toLowerCase();
  if (role && role !== 'customer') throw new Error('Role must be customer (admins are made with the create-admin script).');
  const phone = String(r.phone ?? '').trim();
  if (phone && !PHONE_RE.test(phone)) throw new Error('Invalid phone (digits, spaces, + - ( ), 7–20 characters).');
  return { email, full_name, phone: phone || null };
}

// Create many customers at once. Each gets a random temporary password that
// is returned ONCE in the response (never stored in plain text).
// Body: { rows: [{ full_name|name, email, role?, phone? }] }
router.post('/users/bulk', asyncRoute(async (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows) || !rows.length) throw new HttpError(400, 'rows must be a non-empty list.');
  if (rows.length > BULK_MAX_ROWS) throw new HttpError(400, `At most ${BULK_MAX_ROWS} rows per upload.`);

  const existing = new Set(check(await db.from('profiles').select('email')).map((p) => p.email.toLowerCase()));
  const seen = new Set();
  const results = [];
  for (let i = 0; i < rows.length; i++) {
    const row = i + 1;
    let clean;
    try {
      clean = cleanBulkRow(rows[i]);
    } catch (e) {
      results.push({ row, email: String(rows[i]?.email ?? ''), status: 'error', message: e.message });
      continue;
    }
    const { email, full_name, phone } = clean;
    if (existing.has(email)) { results.push({ row, email, status: 'skipped', message: 'User already exists.' }); continue; }
    if (seen.has(email)) { results.push({ row, email, status: 'skipped', message: 'Duplicate email in this file.' }); continue; }
    seen.add(email);

    const password = tempPassword();
    // Sequential on purpose: keeps Supabase Auth well under its rate limits.
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
    if (error) {
      const dup = /already|registered|exists/i.test(error.message);
      results.push({ row, email, status: dup ? 'skipped' : 'error', message: dup ? 'User already exists.' : error.message });
      continue;
    }
    const out = { row, email, full_name, phone, status: 'created', password };
    if (phone) {
      const { error: pErr } = await db.from('profiles').update({ phone }).eq('id', data.user.id);
      if (pErr) out.message = /phone/.test(pErr.message) ? 'Created, but phone not saved (run migration 20261221000005_profile_phone.sql).' : `Created, but phone not saved: ${pErr.message}`;
    }
    results.push(out);
  }
  const summary = {
    created: results.filter((r) => r.status === 'created').length,
    skipped: results.filter((r) => r.status === 'skipped').length,
    errors: results.filter((r) => r.status === 'error').length,
  };
  await logActivity(req.user.id, 'user.bulk_create', `Bulk upload: ${summary.created} created, ${summary.skipped} skipped, ${summary.errors} errors`);
  res.json({ summary, results });
}));

// ---------- devices ----------
router.get('/devices', asyncRoute(async (req, res) => {
  const devices = check(await db.from('devices').select(DEVICE_COLUMNS).order('device_id'));
  const settings = await getSettings();
  const out = await Promise.all(devices.map(async (d) => ({ ...withOnline(d, settings), latest: await latestReading(d.id) })));
  res.json({ devices: out });
}));

function cleanDeviceFields(body, { partial }) {
  const out = {};
  if (!partial || body.device_name !== undefined) {
    if (typeof body.device_name !== 'string' || !body.device_name.trim() || body.device_name.length > 80) throw new HttpError(400, 'device_name must be 1–80 characters.');
    out.device_name = body.device_name.trim();
  }
  if (body.location !== undefined) {
    if (typeof body.location !== 'string' || body.location.length > 80) throw new HttpError(400, 'location must be up to 80 characters.');
    out.location = body.location.trim();
  }
  if (body.user_id !== undefined) {
    if (body.user_id !== null && body.user_id !== '') assertUuid(body.user_id, 'user_id');
    out.user_id = body.user_id || null;
  }
  if (body.is_active !== undefined) {
    if (typeof body.is_active !== 'boolean') throw new HttpError(400, 'is_active must be true or false.');
    out.is_active = body.is_active;
  }
  return out;
}

async function assertCustomer(userId) {
  if (!userId) return;
  const p = check(await db.from('profiles').select('role').eq('id', userId).maybeSingle());
  if (!p) throw new HttpError(400, 'User not found.');
  if (p.role !== 'customer') throw new HttpError(400, 'Devices can only be assigned to customer accounts.');
}

// Register a device. The plain token is returned ONCE and never stored.
router.post('/devices', asyncRoute(async (req, res) => {
  const body = req.body || {};
  if (typeof body.device_id !== 'string' || !/^[A-Za-z0-9_-]{3,40}$/.test(body.device_id)) {
    throw new HttpError(400, 'device_id must be 3–40 letters, numbers, - or _.');
  }
  const fields = cleanDeviceFields(body, { partial: false });
  await assertCustomer(fields.user_id);
  const token = generateDeviceToken();
  const { data, error } = await db.from('devices')
    .insert({ device_id: body.device_id, ...fields, device_token_hash: hashDeviceToken(token) })
    .select('id, device_id, device_name, location, user_id, is_active, created_at').single();
  if (error?.code === '23505') throw new HttpError(409, 'A device with this device_id already exists.');
  if (error) throw error;
  await logActivity(req.user.id, 'device.create', `Registered device ${data.device_id}`);
  res.status(201).json({ device: data, device_token: token, note: 'Copy this token into the firmware now. It will not be shown again.' });
}));

router.patch('/devices/:id', asyncRoute(async (req, res) => {
  assertUuid(req.params.id, 'device id');
  const fields = cleanDeviceFields(req.body || {}, { partial: true });
  if (!Object.keys(fields).length) throw new HttpError(400, 'Nothing to update.');
  await assertCustomer(fields.user_id);
  const device = check(await db.from('devices').update(fields).eq('id', req.params.id)
    .select('id, device_id, device_name, location, user_id, is_active').maybeSingle());
  if (!device) throw new HttpError(404, 'Device not found.');
  await logActivity(req.user.id, 'device.update', `Updated ${device.device_id}: ${Object.keys(fields).join(', ')}`);
  res.json({ device });
}));

// Issue a new token (old one stops working immediately).
router.post('/devices/:id/token', asyncRoute(async (req, res) => {
  assertUuid(req.params.id, 'device id');
  const token = generateDeviceToken();
  const device = check(await db.from('devices').update({ device_token_hash: hashDeviceToken(token) })
    .eq('id', req.params.id).select('id, device_id').maybeSingle());
  if (!device) throw new HttpError(404, 'Device not found.');
  await logActivity(req.user.id, 'device.token_rotate', `New token issued for ${device.device_id}`);
  res.json({ device, device_token: token, note: 'Update the firmware with this token. The old token no longer works.' });
}));

// ---------- sensor data (all devices) ----------
router.get('/readings', asyncRoute(async (req, res) => {
  const range = parseRange(req.query, 2000);
  if (!req.query.limit) range.limit = 200;
  let q = db.from('readings')
    .select('id, temperature, tds, ec, water_status, sensor_error, created_at, device:devices(id, device_id, device_name)')
    .gte('created_at', range.from).lte('created_at', range.to)
    .order('created_at', { ascending: false }).limit(range.limit);
  if (req.query.device) {
    assertUuid(String(req.query.device), 'device');
    q = q.eq('device_id', req.query.device);
  }
  res.json({ range, readings: check(await q) });
}));

// ---------- statistics ----------
router.get('/statistics', asyncRoute(async (req, res) => {
  const settings = await getSettings();
  const users = check(await db.from('profiles').select('role'));
  const devices = check(await db.from('devices').select('id, is_active, last_seen, user_id'));
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count: readings24h, error } = await db.from('readings').select('id', { count: 'exact', head: true }).gte('created_at', since);
  if (error) throw error;
  const { count: openAlerts, error: e2 } = await db.from('device_alerts').select('id', { count: 'exact', head: true }).is('resolved_at', null);
  if (e2) throw e2;
  const { count: unreadAlerts, error: e3 } = await db.from('device_alerts').select('id', { count: 'exact', head: true }).eq('is_read', false);
  if (e3) throw e3;

  res.json({
    statistics: {
      customers: users.filter((u) => u.role === 'customer').length,
      admins: users.filter((u) => u.role === 'admin').length,
      devices: devices.length,
      active_devices: devices.filter((d) => d.is_active).length,
      unassigned_devices: devices.filter((d) => !d.user_id).length,
      online_devices: devices.filter((d) => withOnline(d, settings).online).length,
      readings_last_24h: readings24h,
      open_alerts: openAlerts,
      unread_alerts: unreadAlerts,
    },
  });
}));

// ---------- activity logs ----------
router.get('/activity', asyncRoute(async (req, res) => {
  const logs = check(await db.from('activity_logs')
    .select('id, action, description, created_at, user:profiles(full_name, email)')
    .order('created_at', { ascending: false }).limit(Math.min(Number(req.query.limit) || 200, 1000)));
  res.json({ logs });
}));

// ---------- settings ----------
router.put('/settings', asyncRoute(async (req, res) => {
  const b = req.body || {};
  const num = (v, name, min, max) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new HttpError(400, `${name} must be a number between ${min} and ${max}.`);
    return v;
  };
  const fields = {
    tds_max: num(b.tds_max, 'tds_max', 0, 10000),
    temp_min: num(b.temp_min, 'temp_min', -55, 125),
    temp_max: num(b.temp_max, 'temp_max', -55, 125),
    offline_after_seconds: Math.round(num(b.offline_after_seconds, 'offline_after_seconds', 10, 86400)),
    updated_at: new Date().toISOString(),
  };
  if (fields.temp_min >= fields.temp_max) throw new HttpError(400, 'temp_min must be lower than temp_max.');
  const settings = check(await db.from('app_settings').update(fields).eq('id', 1).select('*').single());
  await logActivity(req.user.id, 'settings.update', `Thresholds: TDS≤${fields.tds_max}, ${fields.temp_min}–${fields.temp_max} °C, offline ${fields.offline_after_seconds}s`);
  res.json({ settings });
}));

export default router;
