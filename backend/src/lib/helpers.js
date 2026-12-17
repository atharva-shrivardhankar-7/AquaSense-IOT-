import { db } from '../supabase.js';

// Wraps an async route so thrown errors reach the error handler.
// (Express 5 already does this, but being explicit keeps it clear.)
export const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Throws if a Supabase call returned an error.
export function check({ data, error }) {
  if (error) throw error;
  return data;
}

export async function getSettings() {
  return check(await db.from('app_settings').select('*').eq('id', 1).single());
}

// Writes an activity log entry. Never throws (logging must not break requests).
export async function logActivity(userId, action, description = '') {
  const { error } = await db.from('activity_logs').insert({ user_id: userId, action, description });
  if (error) console.error('activity log failed:', error.message);
}

// Adds `online` to a device row based on last_seen and the timeout.
export function withOnline(device, settings) {
  const online =
    device.is_active && device.last_seen
      ? Date.now() - new Date(device.last_seen).getTime() <= settings.offline_after_seconds * 1000
      : false;
  return { ...device, online };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function assertUuid(value, what = 'id') {
  if (!UUID_RE.test(value)) throw new HttpError(400, `Invalid ${what}.`);
}

// Parses ?from=&to=&limit= for reading queries. Defaults: last 24 hours, 500 rows.
export function parseRange(query, maxLimit = 5000) {
  const to = query.to ? new Date(query.to) : new Date();
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - 24 * 3600 * 1000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw new HttpError(400, 'Invalid from/to date.');
  if (from > to) throw new HttpError(400, '`from` must be before `to`.');
  const limit = Math.min(Math.max(parseInt(query.limit || '500', 10) || 500, 1), maxLimit);
  return { from: from.toISOString(), to: to.toISOString(), limit };
}
