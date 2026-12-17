// LOCAL DEVELOPMENT ONLY: creates test accounts and devices so you can try
// the dashboards without hardware. Refuses to run against a hosted project.
//
//   npm run seed:dev
//
// Creates:  admin@aquasense.test, alice@aquasense.test, bob@aquasense.test
//           (password for all: DevPassword123)
//           devices DEV-001 (Alice), DEV-002 (Alice), DEV-003 (Bob)
// Prints the device tokens so you can run `npm run simulate-device`.
import { db } from '../src/supabase.js';
import { config } from '../src/config.js';
import { generateDeviceToken, hashDeviceToken } from '../src/lib/deviceToken.js';

const host = new URL(config.supabaseUrl).hostname;
if (!['127.0.0.1', 'localhost'].includes(host)) {
  console.error(`Refusing to seed ${host}. This script is for local Supabase only.`);
  process.exit(1);
}

const PASSWORD = 'DevPassword123';
const users = [
  { email: 'admin@aquasense.test', full_name: 'Dev Admin', admin: true },
  { email: 'alice@aquasense.test', full_name: 'Alice (test customer)' },
  { email: 'bob@aquasense.test', full_name: 'Bob (test customer)' },
];

const ids = {};
for (const u of users) {
  let { data: p } = await db.from('profiles').select('id').eq('email', u.email).maybeSingle();
  if (!p) {
    const { data, error } = await db.auth.admin.createUser({ email: u.email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: u.full_name } });
    if (error) throw error;
    p = { id: data.user.id };
  }
  if (u.admin) await db.from('profiles').update({ role: 'admin' }).eq('id', p.id);
  ids[u.email] = p.id;
}

const devices = [
  { device_id: 'DEV-001', device_name: 'Alice living room', location: 'Pune', owner: 'alice@aquasense.test' },
  { device_id: 'DEV-002', device_name: 'Alice office', location: 'Pune', owner: 'alice@aquasense.test' },
  { device_id: 'DEV-003', device_name: 'Bob shrimp tank', location: 'Nashik', owner: 'bob@aquasense.test' },
];

console.log('\nTest accounts (password: DevPassword123):');
users.forEach((u) => console.log(`  ${u.admin ? 'admin   ' : 'customer'}  ${u.email}`));
console.log('\nDevice tokens (new tokens are issued every time you run this):');
for (const d of devices) {
  const token = generateDeviceToken();
  const row = { device_id: d.device_id, device_name: d.device_name, location: d.location, user_id: ids[d.owner], device_token_hash: hashDeviceToken(token), is_active: true };
  const { error } = await db.from('devices').upsert(row, { onConflict: 'device_id' });
  if (error) throw error;
  console.log(`  ${d.device_id}  ${token}`);
}
console.log('\nSimulate a device:  npm run simulate-device -- DEV-001 <token>\n');
