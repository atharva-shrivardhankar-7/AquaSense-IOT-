// Integration tests against a LOCAL Supabase (npx supabase start).
// Run: npm test      (skips automatically if backend/.env doesn't point to localhost)
//
// Creates its own throwaway users/devices with a random suffix and deletes them afterwards.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';
import http from 'node:http';

// Fake Telegram server: records every sendMessage call.
const telegramCalls = [];
let telegramServer;

const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)/.test(process.env.SUPABASE_URL || '');
const skip = isLocal ? false : 'needs local Supabase (SUPABASE_URL=http://127.0.0.1:54321 in backend/.env)';

let server, base, db, anon;
const sfx = Math.random().toString(36).slice(2, 8);
const PASSWORD = 'TestPassword123';
const ctx = {};

async function api(path, { token, method = 'GET', body, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, headers: res.headers, json: type.includes('json') ? await res.json() : null, text: type.includes('json') ? null : await res.text() };
}

async function login(email) {
  const client = createClient(process.env.SUPABASE_URL, anon, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return data.session.access_token;
}

before(async () => {
  if (skip) return;
  process.env.OFFLINE_CHECK_INTERVAL_SECONDS = '3600';
  telegramServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const json = JSON.parse(body || '{}');
      telegramCalls.push({ path: req.url, ...json });
      const bad = json.chat_id === '999';
      res.writeHead(bad ? 400 : 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(bad ? { ok: false, description: 'Bad Request: chat not found' } : { ok: true }));
    });
  }).listen(0);
  process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${telegramServer.address().port}`;
  process.env.TELEGRAM_BOT_TOKEN = 'test-bot-token';
  const { createApp } = await import('../src/app.js');
  db = (await import('../src/supabase.js')).db;
  // The anon key is needed to log in as a normal user, like the browser does.
  anon = process.env.TEST_SUPABASE_PUBLISHABLE_KEY || process.env.TEST_SUPABASE_ANON_KEY;
  if (!anon) throw new Error('Set TEST_SUPABASE_PUBLISHABLE_KEY (from `npx supabase status`) to run API tests.');

  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;

  for (const name of ['admin', 'c1', 'c2']) {
    const { data, error } = await db.auth.admin.createUser({ email: `${name}-${sfx}@test.local`, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } });
    if (error) throw error;
    ctx[name] = { id: data.user.id, email: data.user.email };
  }
  await db.from('profiles').update({ role: 'admin' }).eq('id', ctx.admin.id);
  for (const name of ['admin', 'c1', 'c2']) ctx[name].token = await login(ctx[name].email);
});

after(async () => {
  if (skip) return;
  server?.close();
  telegramServer?.close();
  for (const d of ctx.devices || []) await db.from('devices').delete().eq('id', d);
  for (const name of ['admin', 'c1', 'c2']) if (ctx[name]) await db.auth.admin.deleteUser(ctx[name].id);
  for (const id of ctx.bulkIds || []) await db.auth.admin.deleteUser(id);
});

test('GET /api/health', { skip }, async () => {
  const r = await api('/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.json.status, 'ok');
});

test('admin registers two devices; token returned once, only hash stored', { skip }, async () => {
  ctx.devices = [];
  for (const [n, owner] of [['A', 'c1'], ['B', 'c2']]) {
    const r = await api('/api/admin/devices', { token: ctx.admin.token, method: 'POST', body: { device_id: `T${n}-${sfx}`, device_name: `Tank ${n}`, user_id: ctx[owner].id } });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.device_token.length, 64);
    ctx[`dev${n}`] = { ...r.json.device, token: r.json.device_token };
    ctx.devices.push(r.json.device.id);
    const { data } = await db.from('devices').select('device_token_hash').eq('id', r.json.device.id).single();
    assert.notEqual(data.device_token_hash, r.json.device_token);
  }
  const dup = await api('/api/admin/devices', { token: ctx.admin.token, method: 'POST', body: { device_id: `TA-${sfx}`, device_name: 'dup' } });
  assert.equal(dup.status, 409);
});

test('telegram: save chat ID (validated) and send a test message', { skip }, async () => {
  assert.equal((await api('/api/me', { token: ctx.c1.token, method: 'PATCH', body: { telegram_chat_id: 'abc' } })).status, 400);
  for (const [who, id] of [['c1', '1111'], ['c2', '2222'], ['admin', '9001']]) {
    const r = await api('/api/me', { token: ctx[who].token, method: 'PATCH', body: { telegram_chat_id: id } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.user.telegram_chat_id, id);
    assert.equal(r.json.telegram_enabled, true);
  }
  const t = await api('/api/me/telegram-test', { token: ctx.c1.token, method: 'POST' });
  assert.equal(t.status, 200, JSON.stringify(t.json));
  const call = telegramCalls.at(-1);
  assert.equal(call.chat_id, '1111');
  assert.equal(call.path, '/bottest-bot-token/sendMessage');
  telegramCalls.length = 0;
});

test('customer cannot use admin endpoints', { skip }, async () => {
  for (const path of ['/api/admin/users', '/api/admin/devices', '/api/admin/statistics']) {
    assert.equal((await api(path, { token: ctx.c1.token })).status, 403, path);
  }
  const r = await api('/api/admin/devices', { token: ctx.c1.token, method: 'POST', body: { device_id: `X-${sfx}`, device_name: 'x' } });
  assert.equal(r.status, 403);
});

test('no token / bad token → 401', { skip }, async () => {
  assert.equal((await api('/api/devices')).status, 401);
  assert.equal((await api('/api/devices', { token: 'not-a-jwt' })).status, 401);
});

test('POST /api/readings: valid reading saved, last_seen updated', { skip }, async () => {
  const r = await api('/api/readings', { token: ctx.devA.token, method: 'POST', body: { device_id: ctx.devA.device_id, temperature: 25.5, tds: 320, ec: 640, sensor_error: null } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.water_status, 'Normal');
  const { data } = await db.from('devices').select('last_seen').eq('id', ctx.devA.id).single();
  assert.ok(data.last_seen);
});

test('POST /api/readings: rejects bad token, wrong device, malformed, out of range, fake zeros', { skip }, async () => {
  const good = { device_id: ctx.devA.device_id, temperature: 25, tds: 300, ec: 600 };
  assert.equal((await api('/api/readings', { method: 'POST', body: good })).status, 401, 'no token');
  assert.equal((await api('/api/readings', { token: 'x'.repeat(64), method: 'POST', body: good })).status, 401, 'wrong token');
  assert.equal((await api('/api/readings', { token: ctx.devB.token, method: 'POST', body: good })).status, 401, 'other device token');
  assert.equal((await api('/api/readings', { token: ctx.devA.token, method: 'POST', body: { ...good, device_id: 'NOPE-404' } })).status, 401, 'unknown device');
  assert.equal((await api('/api/readings', { token: ctx.devA.token, method: 'POST', raw: '{bad json', body: '' })).status, 400, 'malformed');
  assert.equal((await api('/api/readings', { token: ctx.devA.token, method: 'POST', body: { ...good, temperature: 999 } })).status, 400, 'range');
  assert.equal((await api('/api/readings', { token: ctx.devA.token, method: 'POST', body: { ...good, tds: null } })).status, 400, 'null tds without error');
  assert.equal((await api('/api/readings', { token: ctx.devA.token, method: 'POST', body: { ...good, pad: 'x'.repeat(10000) } })).status, 413, 'too large');
});

test('device check-in: token checked, interval and thresholds returned', { skip }, async () => {
  const path = `/api/device/config?device_id=${ctx.devA.device_id}`;
  assert.equal((await api(path)).status, 401);
  assert.equal((await api(path, { token: ctx.devB.token })).status, 401);
  const r = await api(path, { token: ctx.devA.token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.reading_interval_seconds, 5);
  assert.ok(r.json.thresholds.tds_max > 0);
});

test('re-sent reading is stored once; queued reading keeps its time; health saved', { skip }, async () => {
  const body = { device_id: ctx.devA.device_id, temperature: 25, tds: 301, ec: 602, message_id: `abc-${sfx}`, age_seconds: 120, device: { firmware_version: '1.1.0', wifi_rssi_dbm: -58, uptime_seconds: 3600 } };
  const send = (dev, b) => api('/api/readings', { token: dev.token, method: 'POST', body: { ...b, device_id: dev.device_id } });
  const first = await send(ctx.devA, body);
  assert.equal(first.status, 201, JSON.stringify(first.json));
  const again = await send(ctx.devA, body);
  assert.equal(again.status, 200);
  assert.equal(again.json.duplicate, true);
  assert.equal(again.json.id, first.json.id);
  const { data } = await db.from('readings').select('id').eq('device_id', ctx.devA.id).eq('message_id', body.message_id);
  assert.equal(data.length, 1);
  const age = (Date.now() - new Date(first.json.created_at)) / 1000;
  assert.ok(age > 115 && age < 130, `stored ${age}s in the past`);
  // The same ID from another device is a different reading.
  assert.equal((await send(ctx.devB, body)).status, 201);
  const d = (await api(`/api/devices/${ctx.devA.id}`, { token: ctx.c1.token })).json.device;
  assert.equal(d.online, true, 'last_seen is the contact time, not the measuring time');
  assert.deepEqual(d.health, { firmware_version: '1.1.0', wifi_rssi_dbm: -58, uptime_seconds: 3600 });
});

test('sensor error stored as null + one alert only (no duplicates)', { skip }, async () => {
  const bad = { device_id: ctx.devA.device_id, temperature: 25, tds: null, ec: null, sensor_error: 'TDS_NO_RESPONSE' };
  for (let i = 0; i < 3; i++) {
    const r = await api('/api/readings', { token: ctx.devA.token, method: 'POST', body: bad });
    assert.equal(r.status, 201);
    assert.equal(r.json.water_status, 'Sensor error');
  }
  const { data } = await db.from('device_alerts').select('id').eq('device_id', ctx.devA.id).eq('alert_type', 'sensor_error').is('resolved_at', null);
  assert.equal(data.length, 1);
  await new Promise((r) => setTimeout(r, 300)); // Telegram is sent in the background
  const sent = telegramCalls.filter((c) => c.text.includes('TDS_NO_RESPONSE'));
  assert.deepEqual(sent.map((c) => c.chat_id).sort(), ['1111', '9001'], 'owner + admin get ONE message each; other customer none');
  telegramCalls.length = 0;
  // Valid reading again resolves it
  await api('/api/readings', { token: ctx.devA.token, method: 'POST', body: { device_id: ctx.devA.device_id, temperature: 25, tds: 300, ec: 600 } });
  const { data: open } = await db.from('device_alerts').select('id').eq('device_id', ctx.devA.id).eq('alert_type', 'sensor_error').is('resolved_at', null);
  assert.equal(open.length, 0);
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(telegramCalls.some((c) => c.chat_id === '1111' && c.text.includes('valid again')), 'recovery message sent');
  telegramCalls.length = 0;
});

test('water status change alert', { skip }, async () => {
  await api('/api/readings', { token: ctx.devA.token, method: 'POST', body: { device_id: ctx.devA.device_id, temperature: 25, tds: 900, ec: 1800 } });
  const { data } = await db.from('device_alerts').select('message').eq('device_id', ctx.devA.id).eq('alert_type', 'water_status').is('resolved_at', null);
  assert.equal(data.length, 1);
  assert.match(data[0].message, /Normal → Check water/);
});

test('deactivated device → 403', { skip }, async () => {
  const p = await api(`/api/admin/devices/${ctx.devB.id}`, { token: ctx.admin.token, method: 'PATCH', body: { is_active: false } });
  assert.equal(p.status, 200);
  const r = await api('/api/readings', { token: ctx.devB.token, method: 'POST', body: { device_id: ctx.devB.device_id, temperature: 25, tds: 300 } });
  assert.equal(r.status, 403);
  await api(`/api/admin/devices/${ctx.devB.id}`, { token: ctx.admin.token, method: 'PATCH', body: { is_active: true } });
});

test('customer data isolation', { skip }, async () => {
  const c1 = await api('/api/devices', { token: ctx.c1.token });
  assert.deepEqual(c1.json.devices.map((d) => d.device_id), [ctx.devA.device_id]);
  const c2 = await api('/api/devices', { token: ctx.c2.token });
  assert.deepEqual(c2.json.devices.map((d) => d.device_id), [ctx.devB.device_id]);
  assert.equal((await api(`/api/devices/${ctx.devB.id}`, { token: ctx.c1.token })).status, 404);
  assert.equal((await api(`/api/devices/${ctx.devB.id}/readings`, { token: ctx.c1.token })).status, 404);
  assert.equal((await api(`/api/reports/readings?device=${ctx.devB.id}`, { token: ctx.c1.token })).status, 404);
  const own = await api(`/api/devices/${ctx.devA.id}/readings`, { token: ctx.c1.token });
  assert.equal(own.status, 200);
  assert.ok(own.json.readings.length >= 5);
  const alerts = await api('/api/alerts', { token: ctx.c2.token });
  assert.equal(alerts.json.alerts.filter((a) => a.device.id === ctx.devA.id).length, 0);
});

test('history endpoint returns averaged buckets, ignoring invalid values', { skip }, async () => {
  const r = await api(`/api/devices/${ctx.devA.id}/history`, { token: ctx.c1.token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.bucket_seconds, 288);
  assert.ok(r.json.points.length >= 1);
  const total = (k) => r.json.points.reduce((a, p) => a + Number(p[k]), 0);
  assert.ok(total('readings') >= 5);
  assert.ok(total('errors') >= 3);
  for (const p of r.json.points) if (p.tds !== null) assert.ok(Number(p.tds) > 100, 'errors (null) must not drag average towards 0');
  assert.equal((await api(`/api/devices/${ctx.devB.id}/history`, { token: ctx.c1.token })).status, 404);
});

test('customer cannot change own role via PATCH /api/me', { skip }, async () => {
  const r = await api('/api/me', { token: ctx.c1.token, method: 'PATCH', body: { full_name: 'New Name', role: 'admin' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.user.role, 'customer');
  assert.equal(r.json.user.full_name, 'New Name');
});

test('reports: CSV and PDF', { skip }, async () => {
  const csv = await api(`/api/reports/readings?device=${ctx.devA.id}&format=csv`, { token: ctx.c1.token });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  const lines = csv.text.trim().split('\n');
  assert.equal(lines[0], 'device_id,created_at,temperature,tds,ec,water_status,sensor_error');
  assert.ok(lines.length >= 6);
  assert.ok(lines.some((l) => l.endsWith(',,,Sensor error,TDS_NO_RESPONSE')), 'invalid reading exported as empty, not 0');
  const pdf = await fetch(`${base}/api/reports/readings?device=${ctx.devA.id}&format=pdf`, { headers: { Authorization: `Bearer ${ctx.c1.token}` } });
  assert.equal(pdf.status, 200);
  const buf = Buffer.from(await pdf.arrayBuffer());
  assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
});

test('admin statistics, users, settings validation', { skip }, async () => {
  const s = await api('/api/admin/statistics', { token: ctx.admin.token });
  assert.equal(s.status, 200);
  assert.ok(s.json.statistics.devices >= 2);
  const u = await api('/api/admin/users', { token: ctx.admin.token });
  assert.ok(u.json.users.find((x) => x.id === ctx.c1.id).devices === 1);
  const bad = await api('/api/admin/settings', { token: ctx.admin.token, method: 'PUT', body: { tds_max: 500, temp_min: 30, temp_max: 20, offline_after_seconds: 60 } });
  assert.equal(bad.status, 400);
});

test('admin bulk user upload: per-row created / skipped / error, temp password works', { skip }, async () => {
  const b1 = `bulk1-${sfx}@test.local`, b2 = `bulk2-${sfx}@test.local`;
  const rows = [
    { name: 'Bulk One', email: b1.toUpperCase(), phone: '+91 98765 43210' },
    { name: 'Dup Existing', email: ctx.c1.email },
    { name: 'Dup In File', email: b1 },
    { name: 'Bad Email', email: 'not-an-email' },
    { name: 'Wants Admin', email: `bulk3-${sfx}@test.local`, role: 'admin' },
    { full_name: 'Bulk Two', email: b2, role: 'Customer' },
    { name: 'Bad Phone', email: `bulk4-${sfx}@test.local`, phone: 'abc' },
  ];
  const denied = await api('/api/admin/users/bulk', { token: ctx.c1.token, method: 'POST', body: { rows } });
  assert.equal(denied.status, 403);
  assert.equal((await api('/api/admin/users/bulk', { token: ctx.admin.token, method: 'POST', body: { rows: [] } })).status, 400);

  const r = await api('/api/admin/users/bulk', { token: ctx.admin.token, method: 'POST', body: { rows } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.summary, { created: 2, skipped: 2, errors: 3 });
  assert.deepEqual(r.json.results.map((x) => x.status), ['created', 'skipped', 'skipped', 'error', 'error', 'created', 'error']);
  const created = r.json.results.filter((x) => x.status === 'created');
  assert.ok(created.every((x) => typeof x.password === 'string' && x.password.length === 12));
  assert.equal(created[0].email, b1);

  const profs = (await db.from('profiles').select('id, email, role, phone, full_name').in('email', [b1, b2])).data;
  ctx.bulkIds = profs.map((p) => p.id);
  assert.equal(profs.length, 2);
  assert.ok(profs.every((p) => p.role === 'customer'));
  assert.equal(profs.find((p) => p.email === b1).phone, '+91 98765 43210');
  assert.equal(profs.find((p) => p.email === b2).full_name, 'Bulk Two');

  // The temporary password logs in.
  const client = createClient(process.env.SUPABASE_URL, anon, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email: b2, password: created[1].password });
  assert.equal(error, null);

  const list = await api('/api/admin/users', { token: ctx.admin.token });
  assert.equal(list.json.users.find((u) => u.email === b1).phone, '+91 98765 43210');
});

test('offline check opens one alert, a new reading resolves it', { skip }, async () => {
  const { checkOfflineDevices } = await import('../src/lib/alerts.js');
  await db.from('devices').update({ last_seen: new Date(Date.now() - 3600e3).toISOString() }).eq('id', ctx.devA.id);
  await checkOfflineDevices();
  await checkOfflineDevices();
  const q = () => db.from('device_alerts').select('id').eq('device_id', ctx.devA.id).eq('alert_type', 'offline').is('resolved_at', null);
  assert.equal((await q()).data.length, 1);
  const d = await api(`/api/devices/${ctx.devA.id}`, { token: ctx.c1.token });
  assert.equal(d.json.device.online, false);
  await api('/api/readings', { token: ctx.devA.token, method: 'POST', body: { device_id: ctx.devA.device_id, temperature: 25, tds: 300, ec: 600 } });
  assert.equal((await q()).data.length, 0);
});

test('token rotation: old token stops working', { skip }, async () => {
  const r = await api(`/api/admin/devices/${ctx.devB.id}/token`, { token: ctx.admin.token, method: 'POST' });
  assert.equal(r.status, 200);
  const body = { device_id: ctx.devB.device_id, temperature: 25, tds: 300 };
  assert.equal((await api('/api/readings', { token: ctx.devB.token, method: 'POST', body })).status, 401);
  assert.equal((await api('/api/readings', { token: r.json.device_token, method: 'POST', body })).status, 201);
});
