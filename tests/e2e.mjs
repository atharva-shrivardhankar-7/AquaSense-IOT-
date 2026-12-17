// End-to-end test of the whole software path with LOCAL services:
//   simulated device → Node.js API → local Supabase → dashboards in Chrome.
// The device is SIMULATED (no hardware). See AQUASENSE_PROGRESS.md for how to run.
//
// Needs running: `npx supabase start` (repo root), `npm run dev` or `npm start`
// in backend/ (port 4000), and `npm run build && npm run preview` in frontend/
// (port 4173) built with frontend/.env.local pointing at local Supabase.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = process.env.APP_URL || 'http://localhost:4173';
const API = process.env.API_URL || 'http://localhost:4000';
const PASSWORD = 'DevPassword123';
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass ? '' : `  (${info})`}`); };

// 1. Seed local accounts/devices and capture fresh device tokens.
const seedOut = execFileSync('node', ['scripts/seed-dev.js'], { cwd: path.join(here, '../backend'), encoding: 'utf8' });
const tokens = Object.fromEntries([...seedOut.matchAll(/^\s+(DEV-\d+)\s+([0-9a-f]{64})$/gm)].map((m) => [m[1], m[2]]));
ok('seed created 3 device tokens', Object.keys(tokens).length === 3);

async function send(device, body) {
  const res = await fetch(`${API}/api/readings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[device]}` },
    body: JSON.stringify({ device_id: device, ...body }),
  });
  return res.status;
}
ok('DEV-001 valid reading accepted', (await send('DEV-001', { temperature: 25.3, tds: 310, ec: 620 })) === 201);
ok('DEV-002 TDS fault accepted as sensor error', (await send('DEV-002', { temperature: 24.9, tds: null, ec: null, sensor_error: 'TDS_NO_RESPONSE' })) === 201);
ok('invalid token rejected', (await send('DEV-001', { temperature: 25, tds: 300 }).then(() => fetch(`${API}/api/readings`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer bad' }, body: JSON.stringify({ device_id: 'DEV-001', temperature: 25, tds: 300 }) })).then((r) => r.status)) === 401);

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
fs.mkdirSync(path.join(here, 'shots'), { recursive: true });
const shot = (page, name) => page.screenshot({ path: path.join(here, 'shots', `${name}.png`), fullPage: true });
const settle = (page) => page.waitForSelector('[aria-busy]', { state: 'detached', timeout: 8000 }).catch(() => {});

async function loginAs(email, admin = false, viewport = { width: 1366, height: 850 }) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.goto(`${APP}${admin ? '/admin/login' : '/login'}`);
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForURL(admin ? /\/admin$/ : /\/app$/, { timeout: 10000 }).catch(() => {});
  await settle(page);
  return page;
}

// 2. Not logged in → redirected to login.
{
  const page = await browser.newPage();
  await page.goto(`${APP}/app/devices`);
  await page.waitForURL(/\/login$/, { timeout: 8000 }).catch(() => {});
  ok('protected route redirects to /login', page.url().endsWith('/login'));
  await page.goto(`${APP}/admin/users`);
  await page.waitForURL(/\/admin\/login$/, { timeout: 8000 }).catch(() => {});
  ok('admin route redirects to /admin/login', page.url().endsWith('/admin/login'));
  await page.fill('input[type=email]', 'alice@aquasense.test');
  await page.fill('input[type=password]', 'wrong-password');
  await page.click('button[type=submit]');
  await page.waitForSelector('.form-error', { timeout: 8000 }).catch(() => {});
  ok('wrong password shows error', (await page.locator('.form-error').textContent().catch(() => '')).includes('Wrong email or password'));
  await page.close();
}

// 3. Customer Alice: only her two devices, live updates, sensor error shown as invalid.
const alice = await loginAs('alice@aquasense.test');
ok('alice lands on /app', alice.url().endsWith('/app'));
await alice.goto(`${APP}/app/devices`);
await settle(alice);
const aliceText = await alice.locator('main').textContent();
ok('alice sees DEV-001 and DEV-002', aliceText.includes('DEV-001') && aliceText.includes('DEV-002'));
ok('alice does NOT see Bob\'s DEV-003', !aliceText.includes('DEV-003'));

await alice.goto(`${APP}/app/live`);
await settle(alice);
await alice.waitForSelector('text=Online', { timeout: 8000 }).catch(() => {});
await send('DEV-001', { temperature: 27.77, tds: 333, ec: 666 });
const t0 = Date.now();
const appeared = await alice.waitForSelector('text=27.77', { timeout: 6000 }).then(() => true).catch(() => false);
ok('live page shows a new reading within ~2 s polling', appeared, `waited ${Date.now() - t0} ms`);
console.log(`      new reading visible after ${Date.now() - t0} ms`);
await shot(alice, 'customer-live');

await alice.selectOption('select[aria-label="Select device"]', { label: 'DEV-002 — Alice office' });
await alice.waitForSelector('text=TDS_NO_RESPONSE', { timeout: 6000 }).catch(() => {});
const dev2 = await alice.locator('main').textContent();
ok('sensor error shown as invalid, not as 0 ppm', dev2.includes('TDS_NO_RESPONSE') && dev2.includes('Sensor error') && !/\b0 ppm/.test(dev2));

await alice.goto(`${APP}/admin`);
await alice.waitForURL(/\/app$/, { timeout: 8000 }).catch(() => {});
ok('customer opening /admin is sent back to /app', alice.url().endsWith('/app'));

// API refuses admin data to a customer even if they call it directly.
const aliceToken = await alice.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token'));
  return JSON.parse(localStorage.getItem(k)).access_token;
});
const direct = await fetch(`${API}/api/admin/devices`, { headers: { Authorization: `Bearer ${aliceToken}` } });
ok('API returns 403 for customer calling admin endpoint', direct.status === 403);

for (let i = 0; i < 5; i++) await send('DEV-001', { temperature: 25 + i / 10, tds: 300 + i, ec: 600 + 2 * i });
await alice.goto(`${APP}/app/history`);
await settle(alice);
await alice.waitForSelector('.recharts-line', { timeout: 8000 }).catch(() => {});
ok('history charts render', (await alice.locator('.recharts-line').count()) >= 3);
await alice.click('button:has-text("Weekly")');
await settle(alice);
await alice.click('button:has-text("Custom")');
ok('custom range shows date inputs', (await alice.locator('input[type=date]').count()) === 2);
await shot(alice, 'customer-history');

await alice.goto(`${APP}/app/reports`);
await settle(alice);
const [csv] = await Promise.all([alice.waitForEvent('download', { timeout: 10000 }), alice.click('text=Download CSV')]);
const csvText = fs.readFileSync(await csv.path(), 'utf8');
ok('CSV report downloads with header and rows', csvText.startsWith('device_id,created_at,temperature') && csvText.trim().split('\n').length >= 3, csv.suggestedFilename());
const [pdf] = await Promise.all([alice.waitForEvent('download', { timeout: 10000 }), alice.click('text=Download PDF')]);
ok('PDF report downloads', fs.readFileSync(await pdf.path()).subarray(0, 5).toString() === '%PDF-');

await alice.goto(`${APP}/app/alerts`);
await settle(alice);
ok('alice sees the sensor error alert', (await alice.locator('main').textContent()).includes('TDS_NO_RESPONSE'));

// 4. Customer Bob: only his device, which has no data yet.
const bob = await loginAs('bob@aquasense.test');
await bob.goto(`${APP}/app/devices`);
await settle(bob);
const bobText = await bob.locator('main').textContent();
ok('bob sees only DEV-003', bobText.includes('DEV-003') && !bobText.includes('DEV-001') && !bobText.includes('DEV-002'));
ok('bob\'s device with no readings shows "No data"', bobText.includes('No data'));

// 5. Offline: make DEV-001 look silent for an hour → shown as offline, values not live.
execFileSync('psql', ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-qc', "update devices set last_seen = now() - interval '1 hour' where device_id = 'DEV-001'"]);
await alice.goto(`${APP}/app/live`);
await settle(alice);
await alice.waitForSelector('text=last received reading', { timeout: 6000 }).catch(() => {});
const offText = await alice.locator('main').textContent();
ok('offline device labelled Offline with "not live" notice', offText.includes('Offline') && offText.includes('last received reading'));
await shot(alice, 'customer-offline');
await send('DEV-001', { temperature: 25.1, tds: 301, ec: 602 });

// 6. Admin: sees everything, registers a device, saves settings, creates a customer.
const admin = await loginAs('admin@aquasense.test', true);
ok('admin lands on /admin', admin.url().endsWith('/admin'));
await admin.goto(`${APP}/admin/devices`);
await settle(admin);
const allText = await admin.locator('main').textContent();
ok('admin sees all 3 devices', ['DEV-001', 'DEV-002', 'DEV-003'].every((d) => allText.includes(d)));

const newId = `E2E-${Date.now().toString(36)}`;
await admin.goto(`${APP}/admin/manage`);
await settle(admin);
await admin.fill('input[placeholder="AQ-001"]', newId);
await admin.fill('input[placeholder="Living room tank"]', 'E2E test tank');
await admin.click('button:has-text("Register device")');
await admin.waitForSelector('.token', { timeout: 8000 }).catch(() => {});
const newToken = (await admin.locator('.token').textContent().catch(() => '')).trim();
ok('registering a device shows a 64-char token once', /^[0-9a-f]{64}$/.test(newToken));
const r = await fetch(`${API}/api/readings`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${newToken}` }, body: JSON.stringify({ device_id: newId, temperature: 24, tds: 280, ec: 560 }) });
ok('new device can post with its token', r.status === 201);
await shot(admin, 'admin-manage');

await admin.goto(`${APP}/admin/settings`);
await settle(admin);
await admin.fill('label:has-text("Maximum TDS") input', '450');
await admin.click('button:has-text("Save settings")');
ok('settings save', await admin.waitForSelector('text=Settings saved', { timeout: 6000 }).then(() => true).catch(() => false));
await admin.fill('label:has-text("Maximum TDS") input', '500');
await admin.click('button:has-text("Save settings")');
await admin.waitForSelector('text=Settings saved', { timeout: 6000 }).catch(() => {});

await admin.goto(`${APP}/admin/users`);
await settle(admin);
const email = `e2e-${Date.now().toString(36)}@aquasense.test`;
await admin.fill('input[type=email]', email);
await admin.fill('label:has-text("Temporary password") input', 'TempPassword123');
await admin.click('button:has-text("Create customer")');
ok('admin creates a customer', await admin.waitForSelector(`text=${email}`, { timeout: 8000 }).then(() => true).catch(() => false));

await admin.goto(`${APP}/admin/activity`);
await settle(admin);
const act = await admin.locator('main').textContent();
ok('activity log records device.create and settings.update', act.includes('device.create') && act.includes('settings.update'));

// 7. Every page loads without errors and without horizontal overflow, desktop + mobile.
const customerPages = ['/app', '/app/devices', '/app/live', '/app/water-quality', '/app/history', '/app/reports', '/app/alerts', '/app/profile'];
const adminPages = ['/admin', '/admin/users', '/admin/devices', '/admin/live', '/admin/sensor-data', '/admin/alerts', '/admin/reports', '/admin/manage', '/admin/settings', '/admin/activity'];
for (const [label, vp] of [['desktop', { width: 1366, height: 850 }], ['mobile', { width: 390, height: 844 }]]) {
  const c = await loginAs('alice@aquasense.test', false, vp);
  const a = await loginAs('admin@aquasense.test', true, vp);
  for (const [page, paths] of [[c, customerPages], [a, adminPages]]) {
    for (const p of paths) {
      await page.goto(APP + p);
      await settle(page);
      await page.waitForTimeout(300);
      const h1 = await page.locator('h1').first().textContent().catch(() => null);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const err = await page.locator('.bad-box').count();
      if (!h1 || overflow > 1 || err) ok(`${label} ${p}`, false, `h1=${h1} overflow=${overflow} errors=${err}`);
    }
    ok(`${label} ${page === c ? 'customer' : 'admin'} pages render, no overflow, no error boxes`, !results.some((x) => !x.pass && x.name.startsWith(`${label} /`)));
    ok(`${label} ${page === c ? 'customer' : 'admin'} no console errors`, page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  }
  if (label === 'mobile') { await shot(c, 'mobile-customer'); await a.goto(`${APP}/admin`); await settle(a); await shot(a, 'mobile-admin'); }
}

// Logout
await alice.goto(`${APP}/app`);
await settle(alice);
await alice.click('text=Log out');
await alice.waitForURL(/\/login$/, { timeout: 6000 }).catch(() => {});
ok('logout returns to login', alice.url().endsWith('/login'));
await alice.goto(`${APP}/app`);
await alice.waitForURL(/\/login$/, { timeout: 6000 }).catch(() => {});
ok('after logout, dashboard is not accessible', alice.url().endsWith('/login'));

await browser.close();
const failed = results.filter((x) => !x.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
