# ESP32 ko laptop se jodo aur live website pe data bhejo

USB cable sirf power aur programming ke liye hai. Website pe data **Wi-Fi** se jaata hai.

## Shuru karne se pehle

- [ ] `https://aquasense-api-dp78.onrender.com/api/health` kholo. `"status":"ok"` aana chahiye. Nahi aaya to pehle Render theek karo.
- [ ] Supabase SQL Editor mein `supabase/migrations/20261223000006_device_health.sql` Run karo.
- [ ] Website → Admin → **Device Management** → device register karo (jaise `AQ-001`) aur customer assign karo. **Token sirf ek baar dikhta hai**, turant copy karo.
- [ ] Wi-Fi **2.4 GHz** hona chahiye. ESP32 ko 5 GHz nahi dikhta. Phone hotspot bhi chalega (2.4 GHz band chuno).

## Wiring check (box khol ke, USB nikaal ke)

| Part | Pin | ESP32 pin |
|---|---|---|
| TDS module | A (signal) | GPIO 34 |
| TDS module | + / − | 3.3V / GND |
| DS18B20 | Data (aksar yellow) | GPIO 4, aur 4.7 kΩ resistor Data aur 3.3V ke beech |
| DS18B20 | VCC (aksar red) / GND (aksar black) | 3.3V / GND |
| OLED | SDA / SCL | GPIO 21 / GPIO 22 |
| OLED | VCC / GND | 3.3V / GND |

Tumhari wiring alag hai to wire mat kheencho. `firmware/include/config.h` mein pin number badal do.
**Dhyan do:** GPIO 34 pe 3.3V se zyada gaya to ESP32 kharab ho sakta hai. TDS module ko 5V nahi, 3.3V do.

## 1. Software lagao

1. [VS Code](https://code.visualstudio.com) install karo → Extensions → **PlatformIO IDE** install karo → VS Code restart karo.
2. [Git](https://git-scm.com/downloads) install karo (sab default options), phir VS Code band karke dobara kholo. Firmware ki libraries Git se download hoti hain.
3. **Sirf Windows:** Start → **PowerShell** pe right click → **Run as administrator**, ye chalao, phir laptop restart karo:
   ```powershell
   New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force
   ```
   Iske bina build `WindowsLongPathError` pe ruk jaata hai.
4. GitHub se repo download karke chhote path pe rakho, jaise `C:\aquasense`. VS Code → **Open Folder** → `firmware` folder chuno (poora repo nahi).

## 2. Apni details daalo

`firmware/include/secrets.example.h` ki copy banao, naam rakho `secrets.h`. Usme bharo:
- `WIFI_SSID` aur `WIFI_PASSWORD`
- `DEVICE_ID` (jaise `AQ-001`) aur `DEVICE_TOKEN`

`API_BASE_URL` pehle se live server pe set hai. `secrets.h` GitHub pe mat daalna aur uski photo mat bhejna.

## 3. USB lagao, port dhundo

- **Windows:** Device Manager → **Ports (COM & LPT)**. USB lagane pe naya `COM` port aana chahiye.
- **Mac:** Terminal mein `ls /dev/cu.*`. `usbserial` ya `wchusbserial` wala naam aana chahiye.

Port nahi aaya?
1. Doosri cable lagao. Kai cables sirf charging ki hoti hain. Jis cable se phone ki files laptop pe copy hoti hain, woh sahi hai.
2. ESP32 pe USB ke paas wali chhoti chip dekho: `CP2102` ho to Silicon Labs CP210x driver, `CH340` ho to WCH CH340 driver install karo.

## 4. Pehle TDS sensor check karo

VS Code ke Terminal mein:
```
pio run -e esp32dev-diagnostic -t upload
pio device monitor
```
Probe ko hawa, nal ke paani, aur namak wale paani mein rakho. Teeno ka `mV` note karo. Har baar badhna chahiye. Teeno same aaye to problem wiring ya module mein hai. Reasons ki table: [FIRMWARE.md](FIRMWARE.md) → "TDS fault investigation".

## 5. Asli firmware daalo

```
pio run -e esp32dev -t upload
pio device monitor
```
Monitor ki speed 115200 hai (apne aap set hoti hai). Band karne ke liye `Ctrl+C`. Upload se pehle monitor band karo.

| Monitor mein ye dikhe | Matlab |
|---|---|
| `DS18B20 sensors found: 1` | Temperature sensor mil gaya |
| `[oled] ok at 0x3C` | Screen mil gayi |
| `[wifi] connected` | Wi-Fi chal gaya |
| `[api] token ok` | Device ID aur token sahi hain |
| `POST ... -> 201` | **Reading website pe pahunch gayi** |

Ab website pe **Live Monitoring** kholo. Wahan wahi number aana chahiye jo OLED pe hai.

## 6. Final test

- [ ] OLED aur website ka temperature same hai
- [ ] Probe haath mein pakdo → temperature badhta hai
- [ ] DS18B20 nikaalo → website pe "Sensor error", number nahi. Wapas lagao → theek
- [ ] Wi-Fi 2 minute band karo → website pe **Offline**. Chalu karo → Online, aur beech ki readings bhi History mein aa jaati hain
- [ ] USB nikaalo → ~1 minute mein **Offline**
- [ ] Doosre customer ke login mein ye device **nahi** dikhta

## Problem aaye to

| Problem | Fix |
|---|---|
| Upload pe `Failed to connect` | "Connecting…" aate hi ESP32 ka **BOOT** button dabaye rakho |
| `Port busy` / `Access denied` | Serial monitor ya Arduino IDE band karo |
| `Missing include/secrets.h` | Step 2 karo |
| `WindowsLongPathError` | Step 1.3 karo, laptop restart karo, dobara build karo |
| Library download pe `git` not found | Git install karo (Step 1.2), VS Code dobara kholo |
| Monitor mein ulte-seedhe akshar | Speed 115200 karo |
| `[wifi] connecting` baar-baar | Naam/password galat, ya Wi-Fi 5 GHz hai |
| `check-in -> 401` (OLED: `bad token`) | Device Management → **New token** lo, `secrets.h` mein daalo, dobara upload karo |
| `check-in -> 403` (OLED: `disabled`) | Admin mein device ko Active karo |
| `server not reached` (OLED: `net err`) | `/api/health` browser mein kholo. Render so raha ho to 1 minute ruko, ESP32 khud dobara try karta hai |
| Shuru mein `-> 502` (OLED: `srv err`) | Render free server so raha tha. ESP32 khud dobara bhejta hai, 1 minute ruko |
| `DS18B20 sensors found: 0` | Data wire, GND, aur 4.7 kΩ resistor check karo |
| `[oled] not found` | SDA/SCL ulte to nahi? VCC aur GND check karo |
| OLED mila par screen pe kachra dikhta hai | Shayad SSD1306 nahi, SH1106 chip hai. Photo bhejo |
