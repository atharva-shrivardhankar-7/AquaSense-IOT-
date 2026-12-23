// AquaSense ESP32 firmware
//
// Two jobs run side by side:
//   loop()        every few seconds: read the sensors, detect faults, show the
//                 result on the OLED and put the reading in a queue
//   uploadTask()  keeps Wi-Fi connected and sends queued readings to the API
// So a slow or missing network never stops the measurements, and a short
// outage loses nothing (see QUEUE_LENGTH in config.h).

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
#include "root_ca.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "Missing include/secrets.h. Copy include/secrets.example.h to include/secrets.h and fill it in."
#endif
#ifndef API_BASE_URL
#error "secrets.h is from an older version: replace API_URL with API_BASE_URL (see secrets.example.h)."
#endif
#ifndef API_ROOT_CA
#define API_ROOT_CA ROOT_CA_BUNDLE
#endif

static const WaterConfig WATER_CONFIG = {
  TDS_K_VALUE, TDS_FACTOR, TEMP_COEFFICIENT,
  (float)TDS_MIN_VALID_MV, (float)TDS_SATURATED_MV, TDS_MAX_VALID_PPM,
  TEMP_MIN_VALID_C, TEMP_MAX_VALID_C,
};

struct QueuedReading {
  WaterReading reading;
  uint32_t seq;
  uint32_t measuredAt;  // millis()
};

OneWire oneWire(PIN_DS18B20);
DallasTemperature tempSensor(&oneWire);
Adafruit_SSD1306 display(OLED_WIDTH, OLED_HEIGHT, &Wire, -1);
bool displayOk = false;

QueueHandle_t uploadQueue = nullptr;
uint32_t bootId = 0;

// Written by uploadTask, read by loop(). Both are single 32-bit values, and
// the texts are constants, so no lock is needed.
volatile uint32_t readingIntervalMs = READING_INTERVAL_MS;
const char* volatile apiStatus = "starting";
const char* volatile waterStatus = "-";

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
  float t = tempSensor.getTempCByIndex(0);   // -127 if disconnected
  if (t <= -126.0f) {                        // look again, so a re-plugged probe is found
    tempSensor.begin();
    tempSensor.setResolution(12);
  }
  return t;
}

// ---------------------------------------------------------------- OLED
// Lists every I2C device and returns the display's address, or 0.
uint8_t findDisplay() {
  uint8_t found = 0;
  for (uint8_t addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() != 0) continue;
    Serial.printf("[i2c] device at 0x%02X\n", addr);
    if (!found && (addr == 0x3C || addr == 0x3D)) found = addr;
  }
  return found;
}

void startDisplay() {
  Wire.begin(PIN_OLED_SDA, PIN_OLED_SCL);
  uint8_t addr = findDisplay();
  displayOk = addr != 0 && display.begin(SSD1306_SWITCHCAPVCC, addr);
  if (!displayOk) {
    Serial.printf("[oled] not found: check VCC, GND, SDA=GPIO%d, SCL=GPIO%d\n", PIN_OLED_SDA, PIN_OLED_SCL);
    return;
  }
  Serial.printf("[oled] ok at 0x%02X\n", addr);
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);
  display.printf("AquaSense %s\nstarting...", FIRMWARE_VERSION);
  display.display();
}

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
  else display.printf("Water: %s\n", waterStatus);
  display.setCursor(0, 56);
  display.printf("%s | %s", WiFi.status() == WL_CONNECTED ? "WiFi ok" : "No WiFi", apiStatus);
  display.display();
}

// ---------------------------------------------------------------- Wi-Fi
// Starts a connection attempt and returns at once; retried every 15 s.
void ensureWifi() {
  static uint32_t lastAttempt = 0;
  static bool wasConnected = false;
  bool connected = WiFi.status() == WL_CONNECTED;
  if (connected && !wasConnected) Serial.printf("[wifi] connected, IP %s, signal %d dBm\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
  if (!connected && wasConnected) Serial.println("[wifi] connection lost");
  wasConnected = connected;
  if (connected || (lastAttempt != 0 && millis() - lastAttempt < WIFI_CONNECT_TIMEOUT_MS)) return;
  lastAttempt = millis();
  Serial.printf("[wifi] connecting to %s ... (2.4 GHz only)\n", WIFI_SSID);
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

// ---------------------------------------------------------------- API
// Used by uploadTask only. Kept between requests so the HTTPS connection can
// be reused instead of a new handshake for every reading.
WiFiClientSecure secureClient;
WiFiClient plainClient;
HTTPClient http;

// Sends one request. body == nullptr means GET. Returns the HTTP status, or a
// negative number if the server was not reached.
int apiRequest(const String& url, const char* body, String& response) {
  bool https = url.startsWith("https://");
  bool begun = https ? http.begin(secureClient, url) : http.begin(plainClient, url);
  if (!begun) return HTTPC_ERROR_CONNECTION_REFUSED;
  http.setReuse(true);
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);  // never printed
  int code;
  if (body) {
    http.addHeader("Content-Type", "application/json");
    code = http.POST((uint8_t*)body, strlen(body));
  } else {
    code = http.GET();
  }
  response = code > 0 ? http.getString() : "";
  http.end();
  if (code < 0) {
    Serial.printf("[api] server not reached: %s\n", HTTPClient::errorToString(code).c_str());
    if (https) {
      char why[100];
      if (secureClient.lastError(why, sizeof why) != 0) Serial.printf("[api] HTTPS: %s\n", why);
      secureClient.stop();
    }
  }
  return code;
}

enum class Outcome { DONE, RETRY, AUTH_FAILED };

// Turns an HTTP status into what to do next, and sets the OLED text.
Outcome judge(int code, const String& response) {
  if (code >= 200 && code < 300) {
    apiStatus = "sent";
    return Outcome::DONE;
  }
  if (code == 401 || code == 403) {
    Serial.printf("[api] %s Check DEVICE_ID/DEVICE_TOKEN, or activate the device in Admin.\n", response.c_str());
    apiStatus = code == 401 ? "bad token" : "disabled";
    return Outcome::AUTH_FAILED;
  }
  if (code == 400 || code == 413) {  // sending the same thing again cannot help
    Serial.printf("[api] rejected: %s\n", response.c_str());
    apiStatus = "rejected";
    return Outcome::DONE;
  }
  apiStatus = code < 0 ? "net err" : (code == 429 ? "slow down" : "srv err");
  return Outcome::RETRY;
}

// Checks the token and gets the reading interval. Runs once after boot.
Outcome checkIn() {
  String response;
  int code = apiRequest(String(API_BASE_URL) + "/api/device/config?device_id=" + DEVICE_ID, nullptr, response);
  Serial.printf("[api] check-in -> %d\n", code);
  if (code == 404) return Outcome::DONE;  // older server without this endpoint
  Outcome result = judge(code, response);
  JsonDocument doc;
  if (code == 200 && !deserializeJson(doc, response)) {
    uint32_t seconds = doc["reading_interval_seconds"] | (uint32_t)(READING_INTERVAL_MS / 1000);
    readingIntervalMs = constrain(seconds, 5UL, 300UL) * 1000UL;
    Serial.printf("[api] token ok, reading every %lu s\n", (unsigned long)(readingIntervalMs / 1000));
  }
  return result;
}

Outcome sendReading(const QueuedReading& item, uint32_t ageSeconds) {
  UploadMeta meta = {bootId, item.seq, ageSeconds, FIRMWARE_VERSION, WiFi.RSSI(), (uint32_t)(esp_timer_get_time() / 1000000)};
  char body[400];
  formatReadingJson(body, sizeof body, DEVICE_ID, item.reading, meta);
  String response;
  int code = apiRequest(String(API_BASE_URL) + "/api/readings", body, response);
  Serial.printf("[api] POST %s -> %d\n", body, code);
  JsonDocument doc;
  if ((code == 200 || code == 201) && !deserializeJson(doc, response)) {
    const char* status = doc["water_status"] | "";
    waterStatus = !strcmp(status, "Normal") ? "Normal" : !strcmp(status, "Check water") ? "Check water" : "-";
  }
  return judge(code, response);
}

void uploadTask(void*) {
  secureClient.setCACert(API_ROOT_CA);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);

  bool checkedIn = false;
  bool holding = false;  // `item` is waiting to be sent
  QueuedReading item;
  uint32_t backoff = 0;

  for (;;) {
    ensureWifi();
    if (WiFi.status() != WL_CONNECTED) {
      apiStatus = "offline";
      vTaskDelay(pdMS_TO_TICKS(500));
      continue;
    }

    Outcome result;
    if (!checkedIn) {
      result = checkIn();
      checkedIn = result == Outcome::DONE;
    } else {
      // Take the reading out of the queue, so loop() can drop old entries
      // from a full queue without touching the one being sent.
      if (!holding) holding = xQueueReceive(uploadQueue, &item, pdMS_TO_TICKS(500)) == pdTRUE;
      if (!holding) continue;
      uint32_t age = (millis() - item.measuredAt) / 1000;
      if (age > QUEUE_MAX_AGE_S) {
        holding = false;
        continue;
      }
      result = sendReading(item, age);
      if (result == Outcome::DONE) holding = false;
    }

    if (result == Outcome::DONE) {
      backoff = 0;
    } else {
      backoff = result == Outcome::AUTH_FAILED ? AUTH_FAIL_BACKOFF_MS : nextBackoff(backoff, RETRY_MIN_MS, RETRY_MAX_MS);
      Serial.printf("[api] trying again in %lu s, %u readings waiting\n", (unsigned long)(backoff / 1000),
                    (unsigned)uxQueueMessagesWaiting(uploadQueue) + (holding ? 1 : 0));
      vTaskDelay(pdMS_TO_TICKS(backoff));
    }
  }
}

// Adds a reading; if the queue is full, the oldest one makes room.
void enqueue(const WaterReading& r) {
  static uint32_t seq = 0;
  QueuedReading item = {r, ++seq, (uint32_t)millis()};
  if (xQueueSend(uploadQueue, &item, 0) == pdTRUE) return;
  QueuedReading oldest;
  xQueueReceive(uploadQueue, &oldest, 0);
  xQueueSend(uploadQueue, &item, 0);
  Serial.println("[queue] full, oldest reading dropped");
}

// ---------------------------------------------------------------- setup/loop
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.printf("\nAquaSense firmware %s starting, device %s\n", FIRMWARE_VERSION, DEVICE_ID);
  Serial.printf("[board] %s rev %d\n", ESP.getChipModel(), ESP.getChipRevision());

  analogReadResolution(12);
  analogSetPinAttenuation(PIN_TDS_ADC, ADC_11db);  // ~0–3.1 V input range

  tempSensor.begin();
  tempSensor.setResolution(12);
  Serial.printf("[temp] DS18B20 sensors found: %d\n", tempSensor.getDeviceCount());

  startDisplay();

#ifndef DIAGNOSTIC_MODE
  bootId = esp_random();
  uploadQueue = xQueueCreate(QUEUE_LENGTH, sizeof(QueuedReading));
  // 12 KB stack: the HTTPS handshake needs far more than a normal task.
  if (!uploadQueue || xTaskCreate(uploadTask, "upload", 12288, nullptr, 1, nullptr) != pdPASS) {
    Serial.println("[fatal] not enough memory, restarting");
    delay(5000);
    ESP.restart();
  }
#endif
}

void loop() {
  float mv = readTdsMillivolts();
  int raw = analogRead(PIN_TDS_ADC);
  float t = readTemperatureC();
  WaterReading r = computeReading(mv, t, WATER_CONFIG);
  Serial.printf("[read] raw=%4d  mV=%6.1f  T=%.2f  TDS=%s  err=%s\n", raw, mv, t,
                r.tdsValid ? String(r.tds, 1).c_str() : "invalid", r.error ? r.error : "none");
#ifdef DIAGNOSTIC_MODE
  // TDS investigation mode: values every ~2 s, no Wi-Fi, no upload.
  apiStatus = "DIAG";
  showOnDisplay(r);
  delay(1000);
#else
  enqueue(r);
  // Redraw while waiting, so the upload result appears soon after it arrives.
  static uint32_t cycleStart = 0;
  do {
    showOnDisplay(r);
    delay(500);
  } while (millis() - cycleStart < readingIntervalMs);
  cycleStart = millis();
#endif
}
