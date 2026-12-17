// =====================================================================
// DEMO DATA — for UI development only (Phase 1).
// None of these values are real sensor readings. They will be replaced
// by real API / Supabase data in Phase 4.
// =====================================================================

// Example thresholds only. NOT scientifically validated.
// Must be calibrated for the intended aquarium and water type (Phase 5).
export const EXAMPLE_THRESHOLDS = {
  tdsMax: 500, // ppm (example)
  tempMin: 22, // °C (example)
  tempMax: 30, // °C (example)
  offlineAfterSeconds: 60, // example
};

// Fixed "now" so the demo looks the same every time it is opened.
const NOW = new Date();

function minutesAgo(min) {
  return new Date(NOW.getTime() - min * 60 * 1000).toISOString();
}

export const demoUsers = [
  { id: 'u1', full_name: 'Ravi Patil', email: 'ravi@example.com', role: 'customer', created_at: '2026-10-02T09:12:00Z', devices: 2 },
  { id: 'u2', full_name: 'Sneha Kulkarni', email: 'sneha@example.com', role: 'customer', created_at: '2026-10-15T14:40:00Z', devices: 1 },
  { id: 'u3', full_name: 'Amit Deshmukh', email: 'amit@example.com', role: 'customer', created_at: '2026-11-21T08:05:00Z', devices: 0 },
  { id: 'a1', full_name: 'AquaSense Admin', email: 'admin@example.com', role: 'admin', created_at: '2026-09-30T10:00:00Z', devices: 0 },
];

// The logged-in demo customer is Ravi (u1).
export const DEMO_CUSTOMER_ID = 'u1';

export const demoDevices = [
  {
    id: 'd1', device_id: 'AQ-001', user_id: 'u1', owner: 'Ravi Patil',
    device_name: 'Living Room Tank', location: 'Pune', is_active: true,
    online: true, last_seen: minutesAgo(0.1),
    latest: { temperature: 26.4, tds: 312, ec: 624, water_status: 'Normal', sensor_error: null },
  },
  {
    id: 'd2', device_id: 'AQ-002', user_id: 'u1', owner: 'Ravi Patil',
    device_name: 'Office Tank', location: 'Pune', is_active: true,
    online: true, last_seen: minutesAgo(0.2),
    // Example of an invalid measurement: TDS is null, NOT zero.
    latest: { temperature: 25.1, tds: null, ec: null, water_status: 'Sensor error', sensor_error: 'TDS_NO_RESPONSE' },
  },
  {
    id: 'd3', device_id: 'AQ-003', user_id: 'u2', owner: 'Sneha Kulkarni',
    device_name: 'Shrimp Tank', location: 'Nashik', is_active: true,
    online: false, last_seen: minutesAgo(95),
    latest: { temperature: 24.8, tds: 548, ec: 1096, water_status: 'Check water', sensor_error: null },
  },
  {
    id: 'd4', device_id: 'AQ-004', user_id: null, owner: null,
    device_name: 'Unassigned unit', location: '—', is_active: false,
    online: false, last_seen: null,
    latest: null,
  },
];

// Simple seeded random so charts don't change on every render.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// Generate demo history: `points` readings, `stepMinutes` apart.
export function makeDemoHistory(deviceId, points = 48, stepMinutes = 30) {
  const rand = seeded(deviceId.charCodeAt(deviceId.length - 1) * 17);
  const rows = [];
  for (let i = points - 1; i >= 0; i--) {
    const t = new Date(NOW.getTime() - i * stepMinutes * 60 * 1000);
    const temperature = +(25 + Math.sin(i / 6) * 1.2 + rand() * 0.4).toFixed(1);
    const tds = Math.round(300 + Math.sin(i / 9) * 40 + rand() * 20);
    rows.push({
      time: t.toISOString(),
      label: t.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      temperature,
      tds,
      ec: tds * 2, // demo conversion only (EC ≈ 2 × TDS); real factor set in Phase 6
    });
  }
  return rows;
}

export const demoAlerts = [
  { id: 'al1', device_id: 'AQ-002', alert_type: 'sensor_error', message: 'TDS sensor not responding (TDS_NO_RESPONSE)', severity: 'high', is_read: false, created_at: minutesAgo(4) },
  { id: 'al2', device_id: 'AQ-003', alert_type: 'offline', message: 'Device offline for more than 60 seconds', severity: 'medium', is_read: false, created_at: minutesAgo(94) },
  { id: 'al3', device_id: 'AQ-003', alert_type: 'water_status', message: 'Water status changed: Normal → Check water', severity: 'medium', is_read: true, created_at: minutesAgo(180) },
  { id: 'al4', device_id: 'AQ-001', alert_type: 'water_status', message: 'Water status changed: Check water → Normal', severity: 'low', is_read: true, created_at: minutesAgo(1440) },
];

export const demoActivity = [
  { id: 'l1', user: 'AquaSense Admin', action: 'device.assign', description: 'Assigned AQ-003 to Sneha Kulkarni', created_at: minutesAgo(2880) },
  { id: 'l2', user: 'Ravi Patil', action: 'auth.login', description: 'Customer logged in', created_at: minutesAgo(30) },
  { id: 'l3', user: 'AquaSense Admin', action: 'device.create', description: 'Registered new device AQ-004', created_at: minutesAgo(600) },
  { id: 'l4', user: 'Sneha Kulkarni', action: 'report.export', description: 'Exported weekly CSV report for AQ-003', created_at: minutesAgo(1500) },
];

export const demoReports = [
  { id: 'r1', name: 'Daily summary', period: 'Last 24 hours', format: 'CSV / PDF' },
  { id: 'r2', name: 'Weekly summary', period: 'Last 7 days', format: 'CSV / PDF' },
  { id: 'r3', name: 'Monthly summary', period: 'Last 30 days', format: 'CSV / PDF' },
];

// Devices visible to a scope: the demo customer sees only their own.
// (Phase 4: this filtering is enforced by the server and RLS, not React.)
export function devicesFor(scope) {
  return scope === 'customer' ? demoDevices.filter((d) => d.user_id === DEMO_CUSTOMER_ID) : demoDevices;
}
