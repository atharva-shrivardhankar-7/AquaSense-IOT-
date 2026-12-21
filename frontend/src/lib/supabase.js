// Supabase client for the browser. Used ONLY for login/logout/session.
// All data goes through our Node.js API, which checks permissions.
// The anon key is public by design; never put the service_role key here.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
// Publishable key (sb_publishable_...) or the legacy anon key.
const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

// A secret key must never be in the browser; refuse to start with one.
if (anonKey?.startsWith('sb_secret_')) {
  throw new Error('A Supabase SECRET key is configured in the frontend. Use the publishable key instead.');
}

export const configMissing = !url || !anonKey;

export const supabase = configMissing
  ? null
  : createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
