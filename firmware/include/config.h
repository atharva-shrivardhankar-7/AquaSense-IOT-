// AquaSense firmware settings (no secrets here — those go in secrets.h).
#pragma once

// ---------------- Wiring (current hardware plan) ----------------
#define PIN_TDS_ADC        34   // TDS module analog output -> GPIO34 (ADC1, input only)
#define PIN_DS18B20        4    // DS18B20 data, with 4.7 kΩ pull-up to 3.3 V
#define PIN_OLED_SDA       21
#define PIN_OLED_SCL       22
#define OLED_I2C_ADDRESS   0x3C // most 128x64 SSD1306 modules; some use 0x3D
#define OLED_WIDTH         128
#define OLED_HEIGHT        64

// ---------------- Timing ----------------
#define READING_INTERVAL_MS      5000UL   // how often to measure + upload
#define HTTP_TIMEOUT_MS          5000UL   // per request; loop never blocks long
#define WIFI_CONNECT_TIMEOUT_MS  15000UL
#define AUTH_FAIL_BACKOFF_MS     60000UL  // after 401/403, wait before retrying

// ---------------- TDS conversion assumptions ----------------
// Formula: DFRobot Gravity Analog TDS Sensor (SEN0244) documented cubic fit.
// If your module is a different brand, the curve may differ — calibrate!
//   EC25 (µS/cm) = (133.42 V³ − 255.86 V² + 857.39 V) × K / (1 + 0.02 (T − 25))
//   TDS (ppm)    = EC25 × TDS_FACTOR
// K is 1.0 (UNCALIBRATED) until you calibrate with a known solution.
#define TDS_K_VALUE              1.0f
#define TDS_FACTOR               0.5f     // NaCl-ish conversion; 0.5 is the common default
#define TEMP_COEFFICIENT         0.02f    // 2 %/°C, standard linear compensation

// ---------------- ADC / fault detection ----------------
// ESP32 ADC with 11 dB attenuation is only reliable from ~150 mV to ~2450 mV
// (Espressif datasheet). Outside this window we refuse to report a value.
#define TDS_SAMPLES              30
#define TDS_MIN_VALID_MV         50       // below: probe dry / disconnected / no signal
#define TDS_SATURATED_MV         3000     // above: ADC near full scale — check wiring/supply
#define TDS_MAX_VALID_PPM        1000.0f  // SEN0244 rated range 0–1000 ppm
#define TEMP_MIN_VALID_C         -5.0f    // aquarium sanity range
#define TEMP_MAX_VALID_C         60.0f
