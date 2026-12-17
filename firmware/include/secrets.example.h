// Copy this file to secrets.h (same folder) and fill in your values.
// secrets.h is in .gitignore — NEVER commit it.
#pragma once

#define WIFI_SSID      "your-wifi-name"
#define WIFI_PASSWORD  "your-wifi-password"

// From Admin → Device Management after registering the device.
#define DEVICE_ID      "AQ-001"
#define DEVICE_TOKEN   "paste-the-64-character-token-shown-once"

// Your API address.
//   Local testing on your Wi-Fi:  "http://192.168.1.50:4000/api/readings"  (your PC's IP)
//   Production (must be HTTPS):   "https://your-api.onrender.com/api/readings"
#define API_URL        "http://192.168.1.50:4000/api/readings"

// Root certificate of your HTTPS host, used to verify the server.
// Leave empty ("") for local http:// testing. For production, get it with:
//   openssl s_client -showcerts -connect your-api.onrender.com:443 </dev/null
// and paste the LAST certificate in the chain (the root), including the
// BEGIN/END lines, as a C string like below.
#define API_ROOT_CA    ""
/* Example format (replace the whole #define above with this shape):
#define API_ROOT_CA \
  "-----BEGIN CERTIFICATE-----\n" \
  "MIIFazCCA1OgAwIBAgIRAIIQz7DSQONZRGPgu2OCiwAwDQYJKoZIhvcNAQELBQAw\n" \
  "...\n" \
  "-----END CERTIFICATE-----\n"
*/
