// User authentication for dashboard routes.
// The browser sends the Supabase access token as "Authorization: Bearer <jwt>".
// We verify it with Supabase and read the role from the database, never
// from anything the browser sends.
import { db } from '../supabase.js';
import { HttpError } from '../lib/helpers.js';

export async function requireUser(req, res, next) {
  try {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new HttpError(401, 'Not logged in.');

    const { data, error } = await db.auth.getUser(token);
    if (error || !data?.user) throw new HttpError(401, 'Session expired or invalid. Please log in again.');

    const { data: profile, error: pErr } = await db
      .from('profiles')
      .select('id, full_name, email, role, created_at, telegram_chat_id')
      .eq('id', data.user.id)
      .single();
    if (pErr || !profile) throw new HttpError(403, 'No profile found for this account.');

    req.user = profile; // { id, full_name, email, role, created_at }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return next(new HttpError(403, 'Admin access required.'));
  next();
}
