// Validation of incoming device readings and water status calculation.

export const LIMITS = {
  temperature: [-55, 125], // DS18B20 range, °C
  tds: [0, 10000], // ppm
  ec: [0, 20000], // µS/cm
};

// Error codes the firmware may send. Keep in sync with firmware/src/main.cpp.
export const SENSOR_ERRORS = [
  'TDS_NO_RESPONSE',
  'TDS_OUT_OF_RANGE',
  'TDS_ADC_SATURATED',
  'TEMP_DISCONNECTED',
  'TEMP_OUT_OF_RANGE',
  'MULTIPLE',
];

// Oldest measurement accepted from the device's retry queue.
export const MAX_AGE_SECONDS = 3600;

function isNumberOrNull(v) {
  return v === null || v === undefined || (typeof v === 'number' && Number.isFinite(v));
}

// Optional device health. It is only for diagnostics, so a bad value is
// dropped instead of losing the measurement that came with it.
function cleanHealth(device) {
  if (!device || typeof device !== 'object' || Array.isArray(device)) return null;
  const { firmware_version: fw, wifi_rssi_dbm: rssi, uptime_seconds: uptime } = device;
  const health = {};
  if (typeof fw === 'string' && /^[A-Za-z0-9._-]{1,20}$/.test(fw)) health.firmware_version = fw;
  if (Number.isInteger(rssi) && rssi >= -120 && rssi <= 0) health.wifi_rssi_dbm = rssi;
  if (Number.isInteger(uptime) && uptime >= 0 && uptime <= 4294967295) health.uptime_seconds = uptime;
  return Object.keys(health).length ? health : null;
}

// Returns { ok: true, value } or { ok: false, error }.
export function validateReading(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Body must be a JSON object.' };
  }
  const { device_id, temperature, tds, ec, sensor_error, message_id, age_seconds, device } = body;

  if (typeof device_id !== 'string' || !/^[A-Za-z0-9_-]{3,40}$/.test(device_id)) {
    return { ok: false, error: 'device_id is missing or invalid.' };
  }
  for (const [name, v] of [['temperature', temperature], ['tds', tds], ['ec', ec]]) {
    if (!isNumberOrNull(v)) return { ok: false, error: `${name} must be a number or null.` };
    if (v != null && (v < LIMITS[name][0] || v > LIMITS[name][1])) {
      return { ok: false, error: `${name} is outside the allowed range ${LIMITS[name][0]}..${LIMITS[name][1]}.` };
    }
  }
  if (sensor_error != null && !SENSOR_ERRORS.includes(sensor_error)) {
    return { ok: false, error: `sensor_error must be null or one of: ${SENSOR_ERRORS.join(', ')}.` };
  }
  // Without an error, both main measurements are required. No fake zeros.
  if (sensor_error == null && (temperature == null || tds == null)) {
    return { ok: false, error: 'temperature and tds are required unless sensor_error is set.' };
  }
  if (message_id != null && (typeof message_id !== 'string' || !/^[A-Za-z0-9-]{1,40}$/.test(message_id))) {
    return { ok: false, error: 'message_id must be 1–40 letters, numbers or -.' };
  }
  // How long ago the value was measured. The device sends an age rather than
  // a clock time because the ESP32 has no trustworthy clock.
  if (age_seconds != null && (!Number.isInteger(age_seconds) || age_seconds < 0 || age_seconds > MAX_AGE_SECONDS)) {
    return { ok: false, error: `age_seconds must be a whole number 0..${MAX_AGE_SECONDS}.` };
  }

  return {
    ok: true,
    value: {
      device_id,
      temperature: temperature ?? null,
      tds: tds ?? null,
      ec: ec ?? null,
      sensor_error: sensor_error ?? null,
      message_id: message_id ?? null,
      age_seconds: age_seconds ?? 0,
      health: cleanHealth(device),
    },
  };
}

// Water status from configurable thresholds (example defaults in app_settings).
export function waterStatus(reading, settings) {
  if (reading.sensor_error) return 'Sensor error';
  const { temperature, tds } = reading;
  if (tds > settings.tds_max) return 'Check water';
  if (temperature < settings.temp_min || temperature > settings.temp_max) return 'Check water';
  return 'Normal';
}
