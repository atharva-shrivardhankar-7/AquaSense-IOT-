// SIMULATED device for testing without hardware. The values it sends are
// fake and are only for checking the API and dashboards.
//
//   npm run simulate-device -- <device_id> <token> [interval_seconds] [mode]
//
// mode: normal (default) | tds-error | high-tds
// API address: API_URL env var, default http://localhost:4000
const [deviceId, token, intervalArg = '5', mode = 'normal'] = process.argv.slice(2);
if (!deviceId || !token) {
  console.log('Usage: npm run simulate-device -- <device_id> <token> [interval_seconds] [normal|tds-error|high-tds]');
  process.exit(1);
}
const API = process.env.API_URL || 'http://localhost:4000';
const intervalMs = Math.max(1, Number(intervalArg)) * 1000;
let t = 0;

async function send() {
  t += 1;
  const temperature = +(25 + Math.sin(t / 10) + Math.random() * 0.2).toFixed(2);
  let tds = Math.round(300 + Math.sin(t / 15) * 30 + Math.random() * 5);
  if (mode === 'high-tds') tds += 400;
  const body =
    mode === 'tds-error'
      ? { device_id: deviceId, temperature, tds: null, ec: null, sensor_error: 'TDS_NO_RESPONSE' }
      : { device_id: deviceId, temperature, tds, ec: tds * 2, sensor_error: null };
  try {
    const res = await fetch(`${API}/api/readings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const json = await res.json().catch(() => ({}));
    console.log(`[simulated] ${res.status}`, JSON.stringify(body), '→', JSON.stringify(json));
  } catch (e) {
    console.log('[simulated] network error:', e.message, '(will retry)');
  }
}

console.log(`Simulating ${deviceId} every ${intervalMs / 1000}s (mode: ${mode}). Ctrl+C to stop.`);
send();
setInterval(send, intervalMs);
