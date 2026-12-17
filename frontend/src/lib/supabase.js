// Supabase client for the browser. Used ONLY for login/logout/session.
// All data goes through our Node.js API, which checks permissions.
// The anon key is public by design; never put the service_role key here.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configMissing = !url || !anonKey;

export const supabase = configMissing
  ? null
  : createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
