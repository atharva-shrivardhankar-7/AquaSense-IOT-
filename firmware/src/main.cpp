// AquaSense ESP32 firmware
//
// Every READING_INTERVAL_MS:
//   1. read DS18B20 temperature and the TDS probe voltage (median of 30 samples)
//   2. compute temperature-compensated EC and TDS (see config.h for assumptions)
//   3. detect sensor faults; invalid values are sent as null + sensor_error
//   4. show the result on the OLED
//   5. POST JSON to the API with the device token
// Network problems never block the loop for more than a few seconds.

#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <Wire.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <ArduinoJson.h>

#include "config.h"
#include "water_math.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "Missing include/secrets.h. Copy include/secrets.example.h to include/secrets.h and fill it in."
#endif

static const WaterConfig WATER_CONFIG = {
  TDS_K_VALUE, TDS_FACTOR, TEMP_COEFFICIENT,
  (float)TDS_MIN_VALID_MV, (float)TDS_SATURATED_MV, TDS_MAX_VALID_PPM,
  TEMP_MIN_VALID_C, TEMP_MAX_VALID_C,
};

OneWire oneWire(PIN_DS18B20);
DallasTemperature tempSensor(&oneWire);
Adafruit_SSD1306 display(OLED_WIDTH, OLED_HEIGHT, &Wire, -1);
bool displayOk = false;

unsigned long lastReadingAt = 0;
unsigned long pauseUploadsUntil = 0;
unsigned long lastWifiAttempt = 0;
String lastApiStatus = "starting";
String lastWaterStatus = "-";

// ---------------------------------------------------------------- sensors
float readTdsMillivolts() {
  float samples[TDS_SAMPLES];
  for (int i = 0; i < TDS_SAMPLES; i++) {
    samples[i] = (float)analogReadMilliVolts(PIN_TDS_ADC);  // uses factory ADC calibration
    delay(10);
  }
  return medianOf(samples, TDS_SAMPLES);
}

float readTemperatureC() {
  tempSensor.requestTemperatures();          // blocks ~750 ms at 12-bit resolution
  return tempSensor.getTempCByIndex(0);      // -127 if disconnected
}

// ---------------------------------------------------------------- OLED
void showOnDisplay(const WaterReading& r) {
  if (!displayOk) return;
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);
  display.printf("AquaSense %s\n", DEVICE_ID);
  display.drawLine(0, 9, OLED_WIDTH, 9, SSD1306_WHITE);
  display.setCursor(0, 13);
  if (r.tempValid) display.printf("Temp: %.1f C\n", r.temperatureC);
  else display.println("Temp: ERROR");
  if (r.tdsValid) display.printf("TDS : %.0f ppm\nEC  : %.0f uS/cm\n", r.tds, r.ec);
  else display.println("TDS : ERROR\nEC  : --");
  if (r.error) display.printf("! %s\n", r.error);
  else display.printf("Water: %s\n", lastWaterStatus.c_str());
  display.setCursor(0, 56);
  display.printf("%s | %s", WiFi.status() == WL_CONNECTED ? "WiFi ok" : "No WiFi", lastApiStatus.c_str());
  display.display();
}

// ---------------------------------------------------------------- Wi-Fi
// Non-blocking: starts a connection attempt and returns; retried every 15 s.
void ensureWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - lastWifiAttempt < WIFI_CONNECT_TIMEOUT_MS && lastWifiAttempt != 0) return;
  lastWifiAttempt = millis();
  Serial.printf("[wifi] connecting to %s ...\n", WIFI_SSID);
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

// ---------------------------------------------------------------- upload
void upload(const WaterReading& r) {
  if (WiFi.status() != WL_CONNECTED) { lastApiStatus = "offline"; return; }
  if (millis() < pauseUploadsUntil) { lastApiStatus = "auth wait"; return; }

  char body[256];
  formatReadingJson(body, sizeof body, DEVICE_ID, r);

  HTTPClient http;
  WiFiClientSecure secureClient;
  WiFiClient plainClient;
  bool https = strncmp(API_URL, "https://", 8) == 0;
  bool begun;
  if (https) {
    if (strlen(API_ROOT_CA) == 0) {
      // Refuse to send the token over an unverified connection.
      Serial.println("[api] HTTPS URL but API_ROOT_CA is empty. Add the root certificate in secrets.h.");
      lastApiStatus = "no CA";
      return;
    }
    secureClient.setCACert(API_ROOT_CA);
    begun = http.begin(secureClient, API_URL);
  } else {
    begun = http.begin(plainClient, API_URL);
  }
  if (!begun) { lastApiStatus = "bad URL"; return; }

  http.setTimeout(HTTP_TIMEOUT_MS);
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);  // never printed

  int code = http.POST((uint8_t*)body, strlen(body));
  String resp = code > 0 ? http.getString() : "";
  http.end();

  Serial.printf("[api] POST %s -> %d\n", body, code);
  if (code == 201) {
    JsonDocument doc;
    if (!deserializeJson(doc, resp)) lastWaterStatus = doc["water_status"] | "-";
    lastApiStatus = "sent";
  } else if (code == 401 || code == 403) {
    // Wrong token or device deactivated: back off instead of hammering the server.
    Serial.printf("[api] %s — check DEVICE_ID/DEVICE_TOKEN or ask admin to activate the device.\n", resp.c_str());
    lastApiStatus = code == 401 ? "bad token" : "disabled";
    pauseUploadsUntil = millis() + AUTH_FAIL_BACKOFF_MS;
  } else if (code == 400) {
    Serial.printf("[api] rejected: %s\n", resp.c_str());
    lastApiStatus = "rejected";
  } else {
    // Network error (<0), 429 or 5xx: just try again next cycle.
    lastApiStatus = code < 0 ? "net err" : ("HTTP " + String(code));
  }
}

// ---------------------------------------------------------------- setup/loop
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\nAquaSense firmware starting");

  analogReadResolution(12);
  analogSetPinAttenuation(PIN_TDS_ADC, ADC_11db);  // ~0–3.1 V input range

  tempSensor.begin();
  tempSensor.setResolution(12);
  Serial.printf("[temp] DS18B20 sensors found: %d\n", tempSensor.getDeviceCount());

  Wire.begin(PIN_OLED_SDA, PIN_OLED_SCL);
  displayOk = display.begin(SSD1306_SWITCHCAPVCC, OLED_I2C_ADDRESS);
  if (!displayOk) Serial.println("[oled] SSD1306 not found (check address 0x3C/0x3D and wiring)");
  else { display.clearDisplay(); display.setTextColor(SSD1306_WHITE); display.setCursor(0, 0); display.println("AquaSense starting..."); display.display(); }

#ifndef DIAGNOSTIC_MODE
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  ensureWifi();
#endif
}

void loop() {
#ifdef DIAGNOSTIC_MODE
  // TDS investigation mode: raw values every second, no Wi-Fi, no upload.
  float mv = readTdsMillivolts();
  int raw = analogRead(PIN_TDS_ADC);
  float t = readTemperatureC();
  WaterReading r = computeReading(mv, t, WATER_CONFIG);
  Serial.printf("[diag] raw=%4d  mV=%7.1f  temp=%6.2f  ->  tds=%s  error=%s\n", raw, mv, t,
                r.tdsValid ? String(r.tds, 1).c_str() : "invalid", r.error ? r.error : "none");
  lastApiStatus = "DIAG";
  showOnDisplay(r);
  delay(1000);
#else
  ensureWifi();
  if (lastReadingAt == 0 || millis() - lastReadingAt >= READING_INTERVAL_MS) {
    lastReadingAt = millis();
    float mv = readTdsMillivolts();
    float t = readTemperatureC();
    WaterReading r = computeReading(mv, t, WATER_CONFIG);
    Serial.printf("[read] V=%.3f  T=%.2f  TDS=%s  err=%s\n", r.voltage, t,
                  r.tdsValid ? String(r.tds, 1).c_str() : "invalid", r.error ? r.error : "none");
    upload(r);
    showOnDisplay(r);
  }
  delay(20);
#endif
}
