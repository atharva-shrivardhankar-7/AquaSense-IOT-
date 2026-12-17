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

function isNumberOrNull(v) {
  return v === null || v === undefined || (typeof v === 'number' && Number.isFinite(v));
}

// Returns { ok: true, value } or { ok: false, error }.
export function validateReading(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Body must be a JSON object.' };
  }
  const { device_id, temperature, tds, ec, sensor_error } = body;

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

  return {
    ok: true,
    value: {
      device_id,
      temperature: temperature ?? null,
      tds: tds ?? null,
      ec: ec ?? null,
      sensor_error: sensor_error ?? null,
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
