# ESP32 firmware (version 1.1.0)

Step-by-step USB upload in Hinglish: [HARDWARE_HINGLISH.md](HARDWARE_HINGLISH.md).

PlatformIO project in `firmware/`. Arduino framework, ESP32 DevKit (`esp32dev`).

## Wiring

| Part | Pin on part | ESP32 pin | Notes |
|---|---|---|---|
| TDS module | Analog out (A) | **GPIO 34** | ADC1, input-only pin. Output must stay **below 3.3 V** (see warning) |
| TDS module | VCC | 3.3 V (or 5 V, see warning) | |
| TDS module | GND | GND | common ground |
| DS18B20 | Data (yellow) | **GPIO 4** | **4.7 kΩ pull-up** between data and 3.3 V |
| DS18B20 | VDD (red) | 3.3 V | |
| DS18B20 | GND (black) | GND | |
| SSD1306 OLED | SDA | **GPIO 21** | I²C address usually 0x3C |
| SSD1306 OLED | SCL | **GPIO 22** | |
| SSD1306 OLED | VCC / GND | 3.3 V / GND | |

> **Warning (TDS module voltage).** Many TDS boards (for example the DFRobot SEN0244) accept 3.3–5.5 V and output 0–2.3 V. Some cheaper boards output up to the supply voltage. **Check your module's datasheet.** If it is powered from 5 V and can output more than 3.3 V, power it from 3.3 V or add a voltage divider. More than 3.3 V on GPIO 34 can damage the ESP32. The firmware reports `TDS_ADC_SATURATED` if the input is near the top of the range.

### Parts list (BOM)

| Qty | Part |
|---|---|
| 1 | ESP32 DevKit (ESP32-WROOM-32) |
| 1 | Analog TDS sensor module + probe |
| 1 | DS18B20 waterproof temperature probe |
| 1 | 4.7 kΩ resistor (DS18B20 pull-up) |
| 1 | SSD1306 0.96" 128×64 I²C OLED |
| 1 | **0.1 µF ceramic capacitor** — include it if it is in your PCB design/BOM (decoupling across the sensor supply, placed close to the module) |
| — | PCB/perfboard, headers, wires, 5 V USB supply |

## Libraries (pinned in `platformio.ini`)

| Library | Version | Use |
|---|---|---|
| pioarduino platform-espressif32 | 61.04.00 (Arduino core 4.0.0) | ESP32 toolchain + Arduino |
| OneWire | 2.3.8 | DS18B20 bus |
| DallasTemperature | 4.1.0 | DS18B20 |
| Adafruit BusIO / GFX / SSD1306 | 1.17.4 / 2.0.1 / 2.5.18 | OLED |
| ArduinoJson | 7.4.3 | read `water_status` from API reply |

## Build and upload

1. Install VS Code + the **PlatformIO IDE** extension (or `pip install platformio`).
2. Open the `firmware` folder in VS Code.
3. Copy `include/secrets.example.h` to `include/secrets.h` and fill in:
   - Wi-Fi name/password
   - `DEVICE_ID` and `DEVICE_TOKEN` from **Admin → Device Management** (the token is shown once)
   - `API_BASE_URL`: already set to the live server. For local testing use your PC's IP, e.g. `http://192.168.1.50:4000` (find it with `ipconfig` on Windows).
   `secrets.h` is in `.gitignore`; never commit it.
4. Connect the ESP32 by USB. Build and upload:
   ```bash
   pio run -t upload
   pio device monitor        # 115200 baud, Ctrl+C to exit
   ```
   In VS Code: the ✓ (Build), → (Upload) and plug (Monitor) icons in the bottom bar.
5. If upload fails with "Failed to connect", hold the **BOOT** button on the ESP32 while it says "Connecting…".

For local testing the backend must listen on your network, and Windows Firewall must allow Node.js on port 4000.

## What you should see

Serial monitor (values are an illustration of the format, not real measurements):
```
AquaSense firmware 1.1.0 starting, device AQ-001
[board] ESP32-D0WD-V3 rev 301
[temp] DS18B20 sensors found: 1
[i2c] device at 0x3C
[oled] ok at 0x3C
[wifi] connecting to MyWifi ... (2.4 GHz only)
[read] raw= 912  mV= 812.0  T=25.31  TDS=275.4  err=none
[wifi] connected, IP 192.168.1.23, signal -58 dBm
[api] check-in -> 200
[api] token ok, reading every 5 s
[api] POST {"device_id":"AQ-001","temperature":25.31,...} -> 201
```
With the TDS fault:
```
[read] raw=   3  mV=   4.0  T=25.30  TDS=invalid  err=TDS_NO_RESPONSE
```
API reply on success: `{"ok":true,"id":123,"water_status":"Normal","created_at":"..."}`.

`-> 200` with `"duplicate":true` means the server already had that reading, which is fine.

OLED shows device ID, temperature, TDS, EC, water status (or the error code), Wi-Fi state and the last upload result (`sent`, `net err`, `srv err`, `bad token`, `disabled`, `offline`).

## Verify in the database

1. Supabase → **SQL Editor**:
   ```sql
   select r.created_at, r.temperature, r.tds, r.ec, r.water_status, r.sensor_error
   from public.readings r join public.devices d on d.id = r.device_id
   where d.device_id = 'AQ-001' order by r.created_at desc limit 10;
   ```
   New rows should appear every ~5 s, and `devices.last_seen` should update.
2. Log in as the customer who owns the device → **Live Monitoring** should update every 2 s.
3. Unplug the ESP32 → after the offline timeout (60 s default) the device shows **Offline** and an offline alert appears. Plug it back in → it goes Online and the alert is resolved.

## HTTPS certificates

`include/root_ca.h` holds the public root certificates of Google Trust Services and Let's Encrypt, the two authorities Render uses. The server is always verified; there is no insecure mode. If the serial monitor shows an `[api] HTTPS:` certificate error, get the current root with `openssl s_client -showcerts -connect <host>:443 </dev/null` and define it as `API_ROOT_CA` in `secrets.h`.

## How the numbers are calculated (assumptions)

- Voltage: median of 30 `analogReadMilliVolts()` samples (uses the ESP32's factory ADC calibration), 11 dB attenuation.
- EC at 25 °C (µS/cm) = (133.42 V³ − 255.86 V² + 857.39 V) × K ÷ (1 + 0.02 × (T − 25)). This is the **DFRobot SEN0244** curve. Other modules may differ.
- TDS (ppm) = EC × 0.5.
- K = 1.0 means **uncalibrated**. Accuracy is **not claimed**.
- No valid temperature → no TDS is reported (cannot compensate).
- Values outside the reliable window are reported as errors, never as 0:
  `TDS_NO_RESPONSE` (< 50 mV), `TDS_ADC_SATURATED` (≥ 3000 mV), `TDS_OUT_OF_RANGE` (> 1000 ppm), `TEMP_DISCONNECTED` (−127 or 85.0 °C), `TEMP_OUT_OF_RANGE`, `MULTIPLE`.
- Failed uploads wait in a queue of 120 readings (10 minutes at 5 s; the oldest is dropped when full) and are retried after 2 s, 4 s, … up to 60 s. Each carries its age, so the server stores the right time, and a unique ID, so nothing is stored twice. A power cut empties the queue.

## TDS fault investigation (UNRESOLVED — do this before trusting TDS)

Earlier tests reportedly gave the **same voltage in air, tap water and salt water**. A working probe gives ~0 V in air, a clearly higher value in tap water, and much higher in salt water. Until this is fixed, TDS values must not be trusted.

1. Build the diagnostic firmware: `pio run -e esp32dev-diagnostic -t upload`, then `pio device monitor`. It prints raw ADC and millivolts every second and uploads nothing.
2. Record about 10 lines for each: probe **in air (dry)**, **tap water**, **tap water + 1 teaspoon salt per glass**.
3. Interpret:
   | What you see | Likely cause |
   |---|---|
   | ~0 mV in all three | Signal wire not on GPIO 34, module unpowered, probe not plugged into the module, or broken probe cable |
   | Same mid value (e.g. 1500 mV) in all three | Analog pin floating / wrong pin, or module output not connected (ADC reads noise) |
   | ~3100 mV+ in all three (`TDS_ADC_SATURATED`) | Module output at supply rail: wrong wiring, 5 V output without divider, or short in probe |
   | Values change but all similar | Probe connector loose or module faulty |
   | Clear increase air < tap < salt | Sensor works — continue with calibration |
4. Also measure the module output pin with a multimeter (DC volts, black probe on GND) in the same three conditions. If the multimeter changes but the ESP32 reading doesn't, the problem is wiring to GPIO 34. If the multimeter doesn't change either, the problem is the module/probe.
5. **Calibration** once it responds: put the probe in a known solution (e.g. a 707 ppm / 1413 µS/cm calibration solution) at ~25 °C. Note the reported TDS. Set `TDS_K_VALUE = known_ppm / reported_ppm` in `include/config.h` and re-upload. Re-check with a second solution.

## Tests done here

| Test | Result |
|---|---|
| `test/host/test_water_math.cpp` (calculation, compensation, fault detection, JSON with nulls) | **20/20 pass** (compiled with g++ on PC) |
| Full ESP32 build, both environments (`pio run`) | **Compiles** (pioarduino 61.04.00, Arduino core 4.0.0): RAM 16.3 %, flash 1.17 MB of 3 MB. Compiled with the example `secrets.h`. |
| Upload, serial output, OLED, real sensor readings | **NOT TESTED** — needs your hardware |
| TDS accuracy | **NOT TESTED / NOT CLAIMED** — fault unresolved |
