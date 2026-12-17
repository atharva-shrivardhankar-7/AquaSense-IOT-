// Unit tests: no database needed.  Run: node --test test/readings-validation.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateReading, waterStatus } from '../src/lib/readings.js';
import { hashDeviceToken, tokenMatches, generateDeviceToken } from '../src/lib/deviceToken.js';

const settings = { tds_max: 500, temp_min: 22, temp_max: 30 };

test('valid reading passes', () => {
  const r = validateReading({ device_id: 'AQ-001', temperature: 25.1, tds: 300, ec: 600, sensor_error: null });
  assert.equal(r.ok, true);
});

test('missing tds without sensor_error is rejected (no fake zeros)', () => {
  assert.equal(validateReading({ device_id: 'AQ-001', temperature: 25 }).ok, false);
});

test('null tds WITH sensor_error is accepted', () => {
  const r = validateReading({ device_id: 'AQ-001', temperature: 25, tds: null, ec: null, sensor_error: 'TDS_NO_RESPONSE' });
  assert.equal(r.ok, true);
  assert.equal(r.value.tds, null);
});

test('rejects strings, out of range, unknown errors, bad device ids, arrays', () => {
  assert.equal(validateReading({ device_id: 'AQ-001', temperature: '25', tds: 1 }).ok, false);
  assert.equal(validateReading({ device_id: 'AQ-001', temperature: 200, tds: 1 }).ok, false);
  assert.equal(validateReading({ device_id: 'AQ-001', temperature: 25, tds: -1 }).ok, false);
  assert.equal(validateReading({ device_id: 'AQ-001', temperature: 25, tds: 1, sensor_error: 'LOL' }).ok, false);
  assert.equal(validateReading({ device_id: 'a b', temperature: 25, tds: 1 }).ok, false);
  assert.equal(validateReading([]).ok, false);
  assert.equal(validateReading(null).ok, false);
});

test('water status uses thresholds', () => {
  assert.equal(waterStatus({ temperature: 25, tds: 300 }, settings), 'Normal');
  assert.equal(waterStatus({ temperature: 25, tds: 600 }, settings), 'Check water');
  assert.equal(waterStatus({ temperature: 35, tds: 300 }, settings), 'Check water');
  assert.equal(waterStatus({ temperature: 25, tds: null, sensor_error: 'TDS_NO_RESPONSE' }, settings), 'Sensor error');
});

test('device token hashing', () => {
  const t = generateDeviceToken();
  assert.equal(t.length, 64);
  const h = hashDeviceToken(t);
  assert.notEqual(h, t);
  assert.equal(tokenMatches(t, h), true);
  assert.equal(tokenMatches(t + 'x', h), false);
  assert.equal(tokenMatches(undefined, h), false);
});
