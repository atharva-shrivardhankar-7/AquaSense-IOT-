// Server-side Supabase client using the SERVICE ROLE key.
// This key bypasses RLS, so every route must check permissions itself.
// Never send this key to the browser or the ESP32.
import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';

export const db = createClient(config.supabaseUrl, config.supabaseServiceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
