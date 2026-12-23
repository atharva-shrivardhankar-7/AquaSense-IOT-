// PC unit tests for include/water_math.h (no ESP32 needed).
// Run from the firmware folder:
//   g++ -std=c++17 -Wall -I include test/host/test_water_math.cpp -o /tmp/wm && /tmp/wm
#include <cassert>
#include <cstdio>
#include <cmath>
#include <cstring>
#include "water_math.h"

static const WaterConfig C = {1.0f, 0.5f, 0.02f, 50.0f, 3000.0f, 1000.0f, -5.0f, 60.0f};
static int passed = 0;
#define CHECK(cond) do { if (!(cond)) { printf("FAIL line %d: %s\n", __LINE__, #cond); return 1; } passed++; } while (0)

int main() {
  // Median ignores a spike
  float s[] = {1000, 1002, 3000, 998, 1001};
  CHECK(medianOf(s, 5) == 1001);

  // Known point of the DFRobot curve: 1.0 V at 25 °C -> EC 734.95, TDS 367.5
  WaterReading r = computeReading(1000, 25.0f, C);
  CHECK(r.error == nullptr && r.tdsValid && r.tempValid);
  CHECK(fabsf(r.ec - 734.95f) < 0.1f);
  CHECK(fabsf(r.tds - 367.475f) < 0.1f);

  // Temperature compensation: warmer water -> lower compensated value
  WaterReading warm = computeReading(1000, 30.0f, C);
  CHECK(fabsf(warm.ec - 734.95f / 1.1f) < 0.1f);

  // Disconnected DS18B20 (-127) -> no temperature AND no TDS (can't compensate)
  r = computeReading(1000, -127.0f, C);
  CHECK(!r.tempValid && !r.tdsValid && strcmp(r.error, "TEMP_DISCONNECTED") == 0);

  // 85.0 power-on value treated as not a real reading
  r = computeReading(1000, 85.0f, C);
  CHECK(!r.tempValid && strcmp(r.error, "TEMP_DISCONNECTED") == 0);

  // Out-of-range temperature
  r = computeReading(1000, 70.0f, C);
  CHECK(strcmp(r.error, "TEMP_OUT_OF_RANGE") == 0);

  // No signal (dry probe / disconnected) -> error, NOT 0 ppm
  r = computeReading(10, 25.0f, C);
  CHECK(!r.tdsValid && strcmp(r.error, "TDS_NO_RESPONSE") == 0 && std::isnan(r.tds));

  // ADC saturated
  r = computeReading(3100, 25.0f, C);
  CHECK(!r.tdsValid && strcmp(r.error, "TDS_ADC_SATURATED") == 0);

  // Above sensor's rated range (2.3 V ≈ 1130 ppm > 1000)
  r = computeReading(2300, 25.0f, C);
  CHECK(!r.tdsValid && strcmp(r.error, "TDS_OUT_OF_RANGE") == 0);

  // Both broken -> MULTIPLE
  r = computeReading(10, -127.0f, C);
  CHECK(strcmp(r.error, "MULTIPLE") == 0);

  // JSON: valid, with message ID, age and device health
  char buf[400];
  UploadMeta m = {0xBEEF, 7, 0, "1.1.0", -58, 3600};
#define TAIL(age) "\"message_id\":\"0000beef-7\",\"age_seconds\":" age ",\"device\":{\"firmware_version\":\"1.1.0\",\"wifi_rssi_dbm\":-58,\"uptime_seconds\":3600}}"
  r = computeReading(1000, 25.0f, C);
  int n = formatReadingJson(buf, sizeof buf, "AQ-001", r, m);
  CHECK(n == (int)strlen(buf));
  CHECK(strcmp(buf, "{\"device_id\":\"AQ-001\",\"temperature\":25.00,\"tds\":367.5,\"ec\":735.0,\"sensor_error\":null," TAIL("0")) == 0);

  // JSON: invalid values are null, never 0; a queued reading carries its age
  m.ageSeconds = 125;
  r = computeReading(10, 25.0f, C);
  formatReadingJson(buf, sizeof buf, "AQ-001", r, m);
  CHECK(strcmp(buf, "{\"device_id\":\"AQ-001\",\"temperature\":25.00,\"tds\":null,\"ec\":null,\"sensor_error\":\"TDS_NO_RESPONSE\"," TAIL("125")) == 0);

  // JSON: the largest possible message fits the firmware's buffer
  UploadMeta big = {0xFFFFFFFF, 0xFFFFFFFF, 0xFFFFFFFF, "10.10.10", -120, 0xFFFFFFFF};
  r = computeReading(3100, 25.0f, C);
  CHECK(formatReadingJson(buf, sizeof buf, "1234567890123456789012345678901234567890", r, big) < (int)sizeof buf);

  // Retry wait: 2 s, 4 s, ... capped at 60 s
  CHECK(nextBackoff(0, 2000, 60000) == 2000);
  CHECK(nextBackoff(2000, 2000, 60000) == 4000);
  CHECK(nextBackoff(32000, 2000, 60000) == 60000);
  CHECK(nextBackoff(60000, 2000, 60000) == 60000);

  printf("%d/%d checks passed\n", passed, passed);
  return 0;
}
