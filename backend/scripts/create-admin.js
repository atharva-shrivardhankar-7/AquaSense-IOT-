// Makes an existing account an admin, or creates a new admin account.
//
// Usage:
//   npm run create-admin -- you@example.com              (promote existing user)
//   npm run create-admin -- you@example.com "Password123" "Your Name"   (create + promote)
//
// Uses the service role key from backend/.env, so it only runs on your computer/server.
import { db } from '../src/supabase.js';

const [email, password, fullName = 'Admin'] = process.argv.slice(2);
if (!email) {
  console.log('Usage: npm run create-admin -- <email> [password] [full name]');
  process.exit(1);
}

let { data: profile } = await db.from('profiles').select('id').eq('email', email.toLowerCase()).maybeSingle();

if (!profile) {
  if (!password) {
    console.error(`No user with email ${email}. Pass a password to create one.`);
    process.exit(1);
  }
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error) {
    console.error('Could not create user:', error.message);
    process.exit(1);
  }
  profile = { id: data.user.id };
  console.log(`Created user ${email}`);
}

const { error } = await db.from('profiles').update({ role: 'admin' }).eq('id', profile.id);
if (error) {
  console.error('Could not set admin role:', error.message);
  process.exit(1);
}
console.log(`${email} is now an admin.`);
