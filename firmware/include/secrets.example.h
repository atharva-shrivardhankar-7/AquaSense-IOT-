// Copy this file to secrets.h (same folder) and fill in your values.
// secrets.h is in .gitignore — NEVER commit it or share a photo of it.
#pragma once

// 2.4 GHz Wi-Fi only: the ESP32 cannot see 5 GHz networks.
#define WIFI_SSID      "your-wifi-name"
#define WIFI_PASSWORD  "your-wifi-password"

// From Admin → Device Management after registering the device.
#define DEVICE_ID      "AQ-001"
#define DEVICE_TOKEN   "paste-the-64-character-token-shown-once"

// Your API address, without a "/" or "/api/..." at the end.
//   Live website:                 "https://aquasense-api-dp78.onrender.com"
//   Local testing on your Wi-Fi:  "http://192.168.1.50:4000"  (your PC's IP)
#define API_BASE_URL   "https://aquasense-api-dp78.onrender.com"

// Optional. The root certificates for Render are built in (root_ca.h). Only for
// a host that uses another certificate authority, define its root here:
/*
#define API_ROOT_CA \
  "-----BEGIN CERTIFICATE-----\n" \
  "...\n" \
  "-----END CERTIFICATE-----\n"
*/
