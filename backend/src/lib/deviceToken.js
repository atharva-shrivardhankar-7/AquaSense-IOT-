import crypto from 'node:crypto';

// A new random device token (64 hex characters). Shown to the admin ONCE.
export function generateDeviceToken() {
  return crypto.randomBytes(32).toString('hex');
}

// Only this SHA-256 hash is stored in the database.
// (The token is long and random, so a fast hash is safe here.)
export function hashDeviceToken(token) {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

// Constant-time comparison so response timing doesn't leak the hash.
export function tokenMatches(token, storedHash) {
  if (typeof token !== 'string' || typeof storedHash !== 'string') return false;
  const a = Buffer.from(hashDeviceToken(token), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
