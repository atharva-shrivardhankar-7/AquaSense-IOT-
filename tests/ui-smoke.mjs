// UI smoke test for Phase 1. See AQUASENSE_PROGRESS.md for how to run it.
// Needs: the frontend running with `npm run preview` (port 4173) and Google Chrome.
// Run: cd tests && npm install && npm run test:ui
// Set CHROME_PATH if Chrome is not at /usr/bin/google-chrome.
import { chromium } from 'playwright-core';
import fs from 'fs';

const BASE = 'http://localhost:4173';
const customer = ['/app', '/app/devices', '/app/live', '/app/water-quality', '/app/history', '/app/reports', '/app/alerts', '/app/profile'];
const admin = ['/admin', '/admin/users', '/admin/devices', '/admin/devices/d1', '/admin/devices/d4', '/admin/live', '/admin/sensor-data', '/admin/alerts', '/admin/reports', '/admin/manage', '/admin/settings', '/admin/activity'];
const noEmpty = ['/admin/settings']; // static form page, no data list
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass, info }); };

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
fs.mkdirSync('./shots', { recursive: true });

for (const [vpName, vp] of [['desktop', { width: 1366, height: 850 }], ['tablet', { width: 820, height: 1100 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  for (const path of [...customer, ...admin]) {
    await page.goto(BASE + path);
    await page.waitForSelector('[aria-busy]', { state: 'detached', timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(150);
    const h1 = await page.locator('h1').first().textContent().catch(() => null);
    const banner = await page.locator('.demo-banner').count();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(`${vpName} ${path} renders`, !!h1 && banner === 1, `h1="${h1}" banner=${banner}`);
    ok(`${vpName} ${path} no page overflow`, overflow <= 1, `overflow=${overflow}px`);
    if (vpName === 'desktop' && !noEmpty.includes(path)) {
      await page.goto(BASE + path + '?demo=empty');
      await page.waitForSelector('[aria-busy]', { state: 'detached', timeout: 5000 }).catch(() => {});
      ok(`empty state ${path}`, (await page.locator('.state-box.empty').count()) > 0);
      await page.goto(BASE + path + '?demo=slow');
      ok(`loading state ${path}`, (await page.locator('[aria-busy]').count()) === 1);
    }
  }
  ok(`${vpName} no console errors`, errors.length === 0, errors.slice(0, 3).join(' | '));

  for (const p of ['/app', '/admin', '/app/live', '/admin/devices']) {
    await page.goto(BASE + p);
    await page.waitForSelector('[aria-busy]', { state: 'detached' }).catch(() => {});
    await page.waitForTimeout(300);
    await page.screenshot({ path: `./shots/${vpName}${p.replaceAll('/', '_')}.png`, fullPage: true });
  }
  await page.close();
}

// Navigation by clicking sidebar links (desktop) and mobile menu.
const page = await browser.newPage({ viewport: { width: 1366, height: 850 } });
await page.goto(BASE + '/login');
await page.click('button[type=submit]');
ok('login validation shows error', (await page.locator('.form-error').count()) === 1);
await page.fill('input[type=email]', 'demo@example.com');
await page.fill('input[type=password]', 'x');
await page.click('button[type=submit]');
ok('customer login -> /app', page.url().endsWith('/app'));
for (const label of ['My Devices', 'Live Monitoring', 'Water Quality', 'History', 'Reports', 'Alerts', 'Profile', 'Overview']) {
  await page.click(`.sidebar nav >> text="${label}"`);
  await page.waitForFunction((l) => document.querySelector('.sidebar nav a.active')?.textContent === l, label, { timeout: 3000 }).catch(() => {});
  const active = await page.locator('.sidebar nav a.active').textContent();
  ok(`sidebar click ${label}`, active === label, `active=${active}`);
}
// customer must not see other customers' devices (demo filtering)
await page.goto(BASE + '/app/devices');
await page.waitForSelector('[aria-busy]', { state: 'detached' });
ok('customer sees only own devices', (await page.locator('text=AQ-003').count()) === 0 && (await page.locator('text=AQ-001').count()) > 0);
await page.click('text=Log out');
ok('logout -> /login', page.url().endsWith('/login'));
await page.goto(BASE + '/admin/devices');
await page.waitForSelector('[aria-busy]', { state: 'detached' });
await page.click('a[href="/admin/devices/d3"]');
await page.waitForURL('**/admin/devices/d3');
await page.waitForSelector('h1:has-text("AQ-003")', { timeout: 3000 }).catch(() => {});
ok('admin device details link', (await page.locator('h1').textContent()).includes('AQ-003'));
await page.goto(BASE + '/admin/devices/zzz');
await page.waitForSelector('[aria-busy]', { state: 'detached' });
ok('unknown device shows not found', (await page.locator('h1').textContent()) === 'Device not found');
await page.goto(BASE + '/nope');
ok('404 page', (await page.locator('h1').textContent()) === 'Page not found');

const m = await browser.newPage({ viewport: { width: 390, height: 844 } });
await m.goto(BASE + '/admin');
ok('mobile sidebar hidden initially', !(await m.locator('.sidebar').evaluate((e) => e.getBoundingClientRect().right > 0)));
await m.click('.menu-btn');
await m.waitForTimeout(300);
ok('mobile menu opens', await m.locator('.sidebar').evaluate((e) => e.getBoundingClientRect().left >= 0));
await m.click('.sidebar nav >> text="Users"');
await m.waitForTimeout(300);
ok('mobile menu navigates and closes', m.url().endsWith('/admin/users') && !(await m.locator('.sidebar').evaluate((e) => e.getBoundingClientRect().right > 0)));

await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`${results.length - failed.length}/${results.length} checks passed`);
failed.forEach((f) => console.log('FAIL', f.name, f.info));
