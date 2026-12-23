// Reads settings from environment variables (.env file in development).
import 'dotenv/config';

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing environment variable ${name}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
  return value;
}

// Server key: the new "secret key" (sb_secret_...) or the legacy service_role JWT.
function serverKey() {
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    console.error('Missing environment variable SUPABASE_SECRET_KEY. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
  if (key.startsWith('sb_publishable_')) {
    console.error('SUPABASE_SECRET_KEY is set to the publishable key. Use the secret key (sb_secret_...) here.');
    process.exit(1);
  }
  return key;
}

export const config = {
  supabaseUrl: required('SUPABASE_URL'),
  supabaseServiceKey: serverKey(),
  port: Number(process.env.PORT || 4000),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
  readingsRateLimitPerMin: Number(process.env.READINGS_RATE_LIMIT_PER_MIN || 120),
  // Sent to devices by GET /api/device/config. Keep it well below the offline timeout.
  deviceReadingIntervalSeconds: Number(process.env.DEVICE_READING_INTERVAL_SECONDS || 5),
  offlineCheckIntervalSeconds: Number(process.env.OFFLINE_CHECK_INTERVAL_SECONDS || 30),
};
