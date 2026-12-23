// Pure calculation + fault-detection functions (no Arduino code), so they can
// be unit-tested on a PC: see firmware/test/host/.
#pragma once
#include <math.h>
#include <stdio.h>
#include <stdint.h>
#include <string.h>

// Error codes — must match backend/src/lib/readings.js SENSOR_ERRORS.
#define ERR_NONE              nullptr
#define ERR_TDS_NO_RESPONSE   "TDS_NO_RESPONSE"
#define ERR_TDS_OUT_OF_RANGE  "TDS_OUT_OF_RANGE"
#define ERR_TDS_ADC_SATURATED "TDS_ADC_SATURATED"
#define ERR_TEMP_DISCONNECTED "TEMP_DISCONNECTED"
#define ERR_TEMP_OUT_OF_RANGE "TEMP_OUT_OF_RANGE"
#define ERR_MULTIPLE          "MULTIPLE"

struct WaterReading {
  bool tempValid;
  float temperatureC;   // valid only if tempValid
  bool tdsValid;
  float voltage;        // measured probe voltage (V), always filled
  float ec;             // µS/cm at 25 °C, valid only if tdsValid
  float tds;            // ppm, valid only if tdsValid
  const char* error;    // nullptr if everything is valid
};

struct WaterConfig {
  float kValue, tdsFactor, tempCoefficient;
  float minValidMv, saturatedMv, maxValidPpm;
  float tempMinC, tempMaxC;
};

// Median of n samples (sorts the array in place). Robust against ADC spikes.
inline float medianOf(float* v, int n) {
  for (int i = 1; i < n; i++) {
    float x = v[i];
    int j = i - 1;
    while (j >= 0 && v[j] > x) { v[j + 1] = v[j]; j--; }
    v[j + 1] = x;
  }
  return (n % 2) ? v[n / 2] : (v[n / 2 - 1] + v[n / 2]) / 2.0f;
}

// DS18B20 returns -127 when disconnected and exactly 85.0 at power-on reset.
inline const char* checkTemperature(float t, const WaterConfig& c) {
  if (t <= -126.0f || isnan(t)) return ERR_TEMP_DISCONNECTED;
  if (t == 85.0f) return ERR_TEMP_DISCONNECTED;  // conversion not done / reset value
  if (t < c.tempMinC || t > c.tempMaxC) return ERR_TEMP_OUT_OF_RANGE;
  return ERR_NONE;
}

// EC at 25 °C (µS/cm) from probe voltage, with linear temperature compensation.
inline float ecFromVoltage(float v, float tempC, const WaterConfig& c) {
  float raw = (133.42f * v * v * v - 255.86f * v * v + 857.39f * v) * c.kValue;
  float comp = 1.0f + c.tempCoefficient * (tempC - 25.0f);
  return raw / comp;
}

// Builds a complete reading. Invalid values are flagged, never faked as 0.
inline WaterReading computeReading(float millivolts, float tempC, const WaterConfig& c) {
  WaterReading r;
  r.voltage = millivolts / 1000.0f;
  r.ec = NAN;
  r.tds = NAN;

  const char* tempErr = checkTemperature(tempC, c);
  r.tempValid = (tempErr == ERR_NONE);
  r.temperatureC = r.tempValid ? tempC : NAN;

  const char* tdsErr = ERR_NONE;
  if (millivolts >= c.saturatedMv) tdsErr = ERR_TDS_ADC_SATURATED;
  else if (millivolts < c.minValidMv) tdsErr = ERR_TDS_NO_RESPONSE;
  else if (r.tempValid) {
    float ec = ecFromVoltage(r.voltage, tempC, c);
    float tds = ec * c.tdsFactor;
    if (tds < 0 || tds > c.maxValidPpm) tdsErr = ERR_TDS_OUT_OF_RANGE;
    else { r.ec = ec; r.tds = tds; }
  }
  // Without a valid temperature we cannot compensate, so TDS is not reported.
  r.tdsValid = r.tempValid && tdsErr == ERR_NONE;

  if (tempErr && tdsErr) r.error = ERR_MULTIPLE;
  else if (tempErr) r.error = tempErr;
  else r.error = tdsErr;
  return r;
}

// Details sent along with a reading.
struct UploadMeta {
  uint32_t bootId;         // random per boot; with seq it identifies a measurement
  uint32_t seq;            // counts measurements since boot
  uint32_t ageSeconds;     // how long the reading waited in the queue
  const char* firmware;
  int rssiDbm;
  uint32_t uptimeSeconds;
};

// Wait before the next retry: doubles each time, limited to maxMs.
inline uint32_t nextBackoff(uint32_t currentMs, uint32_t minMs, uint32_t maxMs) {
  if (currentMs < minMs) return minMs;
  return currentMs >= maxMs / 2 ? maxMs : currentMs * 2;
}

// Writes the JSON body for POST /api/readings into buf. Invalid values -> null.
// Returns the length, or a value >= size if buf was too small (like snprintf).
inline int formatReadingJson(char* buf, int size, const char* deviceId, const WaterReading& r, const UploadMeta& m) {
  char t[16], tds[16], ec[16], err[32];
  if (r.tempValid) snprintf(t, sizeof t, "%.2f", r.temperatureC); else strcpy(t, "null");
  if (r.tdsValid) snprintf(tds, sizeof tds, "%.1f", r.tds); else strcpy(tds, "null");
  if (r.tdsValid) snprintf(ec, sizeof ec, "%.1f", r.ec); else strcpy(ec, "null");
  if (r.error) snprintf(err, sizeof err, "\"%s\"", r.error); else strcpy(err, "null");
  return snprintf(buf, size,
                  "{\"device_id\":\"%s\",\"temperature\":%s,\"tds\":%s,\"ec\":%s,\"sensor_error\":%s,"
                  "\"message_id\":\"%08lx-%lu\",\"age_seconds\":%lu,"
                  "\"device\":{\"firmware_version\":\"%s\",\"wifi_rssi_dbm\":%d,\"uptime_seconds\":%lu}}",
                  deviceId, t, tds, ec, err,
                  (unsigned long)m.bootId, (unsigned long)m.seq, (unsigned long)m.ageSeconds,
                  m.firmware, m.rssiDbm, (unsigned long)m.uptimeSeconds);
}
