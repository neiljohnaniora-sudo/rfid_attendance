# ESP32 Server-Pull Configuration Guide

Change Wi-Fi, reader behavior, and front-display settings **from the website** — no Arduino IDE edits after the first flash, once the firmware supports the matching config fields.

## How it works

```
┌────────────┐  GET esp32_config.php?key=...   ┌──────────────────────┐
│   ESP32    │ ──────────────────────────────► │ Cloudflare Worker    │
│ (reader)   │ ◄────────────────────────────── │ + D1 database        │
└────────────┘   JSON: wifi_ssid, server_url…  └──────────────────────┘
      │                                              ▲
      │  GET rfid_endpoint.php?rfid=… / ?ping=1      │
      └──────────────────────────────────────────────┘
```

1. The ESP32 fetches `esp32_config.php?key=<device_key>` every `config_poll_sec` seconds.
2. The Worker checks the device key against its hash in D1 and returns JSON **without** the key.
3. The device applies Wi-Fi/server changes immediately; scans keep going to `rfid_endpoint.php`.
4. Admin edits the network, reader, and screen configuration in **Device Settings** (`device.php`, Admin only).

Security layers:

- The device key is stored as a hash in D1; the Worker checks it before returning configuration.
- Device settings are served over HTTPS and the response never includes the device key.
- Keep Wi-Fi credentials and the device key private. Do not put them in Git or screenshots.

---

## One-time setup

1. **Website:** sign in to the Cloudflare site as Admin → **Device Settings**.
   Set the current device key, Wi-Fi details, and reader/display settings, then save.
2. **Arduino IDE:** set `DEFAULT_CONFIG_URL` in the sketch to the Cloudflare URL below and include the same device key used in Device Settings.
   Keep the key private; do not send it in chat or commit it to GitHub.
3. Flash the sketch once. After it connects, the ESP32 can fetch the Wi-Fi, reader, and display settings from the Cloudflare site.

> **Key rotation:** if you rotate the device key on the website, the old key stops working
> immediately — the firmware constant must be updated and re-flashed (that is the only
> time the IDE is needed again).

## Website-controlled display settings

The Device Settings page saves a `display` object with the config. The authenticated config endpoint returns this object unchanged, along with `scan_debounce_ms`. The display object includes:

| Setting | What it controls |
|---|---|
| `enabled` | Turns the display on or off in firmware |
| `type` | `lcd_i2c_16x2`, `lcd_i2c_20x4`, or `oled_ssd1306_128x64` profile |
| `i2c_address` | Display bus address, for example `0x27` or `0x3C` |
| `brightness`, `rotation` | Driver options where the chosen display supports them |
| `result_timeout_sec` | How long a scan result stays on screen |
| `idle_line_1`, `idle_line_2` | Ready / tap-a-card message |
| `success_line_1`, `success_line_2` | Recognized-card result |
| `unknown_line_1`, `unknown_line_2` | Unregistered-card result |
| `error_line_1`, `error_line_2` | Rejected or failed scan result |
| `scan_debounce_ms` | Minimum pause between accepted scans |

The message editor accepts `{name}`, `{action}`, `{time}`, `{status}`, `{device_name}`, and `{location}` placeholders. Replace these in the firmware immediately before drawing each line. Limit the text to what fits your physical screen. Display type, brightness, and rotation only work when the firmware has a driver for that hardware. This workspace does not include the actual `.ino` sketch or a display-library choice, so connect `applyDisplaySettings()` and the message renderer to the library used by your board.

---

## Drop-in firmware code

Requires: **Arduino ESP32 core with built-in CA-bundle support**, libraries **HTTPClient**, **Preferences** (bundled) and
**ArduinoJson** (Library Manager → "ArduinoJson" by Benoit Blanchon, v6 or v7).
HTTPS certificate checks must stay enabled. The helper below uses the ESP32 core's built-in
CA bundle; if the installed core does not provide `useBuiltinCACertBundle()`, upgrade the
Arduino ESP32 core or use `NetworkClientSecure` with a trusted root CA as shown in the
[official Espressif HTTPS example](https://github.com/espressif/arduino-esp32/blob/master/libraries/HTTPClient/examples/BasicHttpsClient/BasicHttpsClient.ino).

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <ArduinoJson.h>

// ============================================================
// ONE-TIME CONSTANTS — edit before the FIRST flash only
// ============================================================
const char* DEFAULT_CONFIG_URL =
    "https://smart-rfid-attendance.neiljohn-aniora.workers.dev/esp32_config.php?key=PUT_YOUR_DEVICE_KEY_HERE";

// Fallback Wi-Fi used only until the first successful config fetch
const char* FALLBACK_WIFI_SSID = "YourWifiName";
const char* FALLBACK_WIFI_PASS = "YourWifiPassword";

Preferences prefs;
String configUrl;        // where we poll for config
String serverUrl;        // base URL for rfid_endpoint.php
String wifiSsid, wifiPass;
String deviceName = "Main Gate Reader", deviceLocation = "Main Entrance";
int  pingIntervalSec  = 10;
int  configPollSec    = 300;
int  scanDebounceMs   = 1500;
bool deviceEnabled    = true;

// Values read from the website's nested `display` object. Pass these to the
// display library in your applyDisplaySettings()/renderMessage() functions.
bool displayEnabled = true;
String displayType = "lcd_i2c_16x2", displayI2cAddress = "0x27";
int displayBrightness = 255, displayRotation = 0, displayResultTimeoutSec = 4;
String idleLine1 = "Smart Attendance", idleLine2 = "Tap your ID card";
String successLine1 = "{name}", successLine2 = "Attendance saved";
String unknownLine1 = "Card not found", unknownLine2 = "Ask office staff";
String errorLine1 = "Please try again", errorLine2 = "Check the reader";

unsigned long lastPingMs = 0, lastConfigMs = 0;

// ---------- helpers ----------
String httpGet(const String& url, int timeoutMs = 8000) {
  if (WiFi.status() != WL_CONNECTED) return "";
  HTTPClient http;
  http.setTimeout(timeoutMs);
  http.useBuiltinCACertBundle();
  if (!http.begin(url)) return "";
  int code = http.GET();
  String body = (code > 0) ? http.getString() : "";
  http.end();
  return body;
}

void connectWifi(int timeoutMs = 15000) {
  if (wifiSsid.isEmpty()) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < timeoutMs) {
    delay(250);
  }
}

void saveConfigToNvs() {
  prefs.putString("config_url", configUrl);
  prefs.putString("server_url", serverUrl);
  prefs.putString("wifi_ssid",  wifiSsid);
  prefs.putString("wifi_pass",  wifiPass);
  prefs.putString("device_name", deviceName);
  prefs.putString("location", deviceLocation);
  prefs.putInt("ping_sec",  pingIntervalSec);
  prefs.putInt("poll_sec",  configPollSec);
  prefs.putInt("debounce_ms", scanDebounceMs);
  prefs.putBool("enabled",  deviceEnabled);
  prefs.putBool("display_on", displayEnabled);
  prefs.putString("display_type", displayType);
  prefs.putString("display_addr", displayI2cAddress);
  prefs.putInt("display_bright", displayBrightness);
  prefs.putInt("display_rotate", displayRotation);
  prefs.putInt("display_timeout", displayResultTimeoutSec);
  prefs.putString("idle_line_1", idleLine1);
  prefs.putString("idle_line_2", idleLine2);
  prefs.putString("success_line_1", successLine1);
  prefs.putString("success_line_2", successLine2);
  prefs.putString("unknown_line_1", unknownLine1);
  prefs.putString("unknown_line_2", unknownLine2);
  prefs.putString("error_line_1", errorLine1);
  prefs.putString("error_line_2", errorLine2);
}

void loadConfigFromNvs() {
  configUrl       = prefs.getString("config_url", DEFAULT_CONFIG_URL);
  serverUrl       = prefs.getString("server_url", "");
  wifiSsid        = prefs.getString("wifi_ssid", FALLBACK_WIFI_SSID);
  wifiPass        = prefs.getString("wifi_pass", FALLBACK_WIFI_PASS);
  deviceName      = prefs.getString("device_name", "Main Gate Reader");
  deviceLocation  = prefs.getString("location", "Main Entrance");
  pingIntervalSec = prefs.getInt("ping_sec", 10);
  configPollSec   = prefs.getInt("poll_sec", 300);
  scanDebounceMs  = prefs.getInt("debounce_ms", 1500);
  deviceEnabled   = prefs.getBool("enabled", true);
  displayEnabled  = prefs.getBool("display_on", true);
  displayType     = prefs.getString("display_type", "lcd_i2c_16x2");
  displayI2cAddress = prefs.getString("display_addr", "0x27");
  displayBrightness = prefs.getInt("display_bright", 255);
  displayRotation = prefs.getInt("display_rotate", 0);
  displayResultTimeoutSec = prefs.getInt("display_timeout", 4);
  idleLine1 = prefs.getString("idle_line_1", "Smart Attendance");
  idleLine2 = prefs.getString("idle_line_2", "Tap your ID card");
  successLine1 = prefs.getString("success_line_1", "{name}");
  successLine2 = prefs.getString("success_line_2", "Attendance saved");
  unknownLine1 = prefs.getString("unknown_line_1", "Card not found");
  unknownLine2 = prefs.getString("unknown_line_2", "Ask office staff");
  errorLine1 = prefs.getString("error_line_1", "Please try again");
  errorLine2 = prefs.getString("error_line_2", "Check the reader");
}

// ---------- server-pull config ----------
bool fetchConfig() {
  String body = httpGet(configUrl);
  if (body.isEmpty()) return false;

  JsonDocument doc;                      // ArduinoJson v7
  // If you use ArduinoJson v6: DynamicJsonDocument doc(1024);
  if (deserializeJson(doc, body) != DeserializationError::Ok) return false;
  if (doc["error"].is<const char*>()) return false;   // { "error": "invalid_key" } etc.

  String newSsid  = doc["wifi_ssid"]       | wifiSsid;
  String newPass  = doc["wifi_password"]   | wifiPass;
  String newSrv   = doc["server_url"]      | serverUrl;
  String newName  = doc["device_name"]     | deviceName;
  String newLocation = doc["location"]     | deviceLocation;
  int    newPing  = doc["ping_interval_sec"] | pingIntervalSec;
  int    newPoll  = doc["config_poll_sec"]   | configPollSec;
  int    newDebounce = doc["scan_debounce_ms"] | scanDebounceMs;
  bool   newEn    = doc["enabled"] | deviceEnabled;

  bool wifiChanged = (newSsid != wifiSsid) || (newPass != wifiPass);

  wifiSsid = newSsid;
  wifiPass = newPass;
  serverUrl = newSrv;
  deviceName = newName;
  deviceLocation = newLocation;
  pingIntervalSec = constrain(newPing, 5, 300);
  configPollSec   = constrain(newPoll, 60, 86400);
  scanDebounceMs  = constrain(newDebounce, 250, 10000);
  deviceEnabled   = newEn;

  JsonObject screen = doc["display"].as<JsonObject>();
  if (!screen.isNull()) {
    displayEnabled = screen["enabled"] | displayEnabled;
    displayType = screen["type"] | displayType.c_str();
    displayI2cAddress = screen["i2c_address"] | displayI2cAddress.c_str();
    displayBrightness = constrain((int)(screen["brightness"] | displayBrightness), 0, 255);
    displayRotation = screen["rotation"] | displayRotation;
    displayResultTimeoutSec = constrain((int)(screen["result_timeout_sec"] | displayResultTimeoutSec), 1, 30);
    idleLine1 = screen["idle_line_1"] | idleLine1.c_str();
    idleLine2 = screen["idle_line_2"] | idleLine2.c_str();
    successLine1 = screen["success_line_1"] | successLine1.c_str();
    successLine2 = screen["success_line_2"] | successLine2.c_str();
    unknownLine1 = screen["unknown_line_1"] | unknownLine1.c_str();
    unknownLine2 = screen["unknown_line_2"] | unknownLine2.c_str();
    errorLine1 = screen["error_line_1"] | errorLine1.c_str();
    errorLine2 = screen["error_line_2"] | errorLine2.c_str();
  }

  // Keep polling config from the (possibly new) server base
  configUrl = serverUrl + "/esp32_config.php?key=" +
              prefs.getString("device_key", "");

  saveConfigToNvs();

  if (wifiChanged) {
    Serial.printf("[config] Wi-Fi changed -> reconnecting to '%s'\n", wifiSsid.c_str());
    connectWifi();
  }
  Serial.printf("[config] server=%s ping=%ds poll=%ds enabled=%d\n",
                serverUrl.c_str(), pingIntervalSec, configPollSec, deviceEnabled);
  return true;
}

// Call this before drawing any configured line. The final write-to-screen call
// depends on your LCD/OLED library and its supported character set.
String applyDisplayPlaceholders(String text, const String& studentName,
                               const String& action, const String& scanTime,
                               const String& status) {
  text.replace("{name}", studentName);
  text.replace("{action}", action);
  text.replace("{time}", scanTime);
  text.replace("{status}", status);
  text.replace("{device_name}", deviceName);
  text.replace("{location}", deviceLocation);
  return text;
}

// ---------- heartbeat ----------
void sendPing() {
  String url = serverUrl + "/rfid_endpoint.php?ping=1";
  String res = httpGet(url, 4000);
  if (res == "PING_OK") Serial.println("[ping] OK");
}

// ---------- RFID scan ----------
void sendScan(const String& rfid) {
  if (!deviceEnabled || rfid.isEmpty()) return;
  String url = serverUrl + "/rfid_endpoint.php?rfid=" + rfid;
  String res = httpGet(url, 6000);
  Serial.println("[scan] " + rfid + " -> " + res);   // show on serial/LCD as needed
}

// ============================================================
void setup() {
  Serial.begin(115200);
  prefs.begin("attendance", false);

  // First boot: seed the device key so configUrl can be rebuilt later
  if (!prefs.isKey("device_key")) {
    // Extract key from DEFAULT_CONFIG_URL (?key=XXXX)
    String u = DEFAULT_CONFIG_URL;
    int i = u.indexOf("?key=");
    prefs.putString("device_key", i >= 0 ? u.substring(i + 5) : "");
  }

  loadConfigFromNvs();
  connectWifi();

  // Try live config immediately; NVS cache is the offline fallback
  if (fetchConfig()) {
    Serial.println("[boot] live config applied");
  } else {
    Serial.println("[boot] config fetch failed, using cached values");
  }

  lastPingMs = lastConfigMs = millis();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWifi();

  unsigned long now = millis();

  if (now - lastPingMs >= (unsigned long)pingIntervalSec * 1000UL) {
    sendPing();
    lastPingMs = now;
  }

  if (now - lastConfigMs >= (unsigned long)configPollSec * 1000UL) {
    fetchConfig();
    lastConfigMs = now;
  }

  // --- Your existing RC522 read loop ---
  // if (mfrc522.PICC_IsNewCardPresent() && mfrc522.PICC_ReadCardSerial()) {
  //   String uid = "";
  //   for (byte i = 0; i < mfrc522.uid.size; i++) {
  //     uid += String(mfrc522.uid.uidByte[i], HEX);
  //   }
  //   sendScan(uid);
  //   delay(scanDebounceMs);  // website-controlled debounce
  // }
}
```

---

## Endpoint reference

| Endpoint | Method | Params | Response |
|---|---|---|---|
| `esp32_config.php` | GET | `key` | JSON config (never includes the key) or `{"error": ...}` |
| `rfid_endpoint.php` | GET | `ping=1` | `PING_OK` (also writes `esp32_ping.txt`) |
| `rfid_endpoint.php` | GET | `rfid=<uid>` | Plain text: `SUCCESS: Time In - …`, `WARNING: …`, `REGISTERED: …` |

Error responses from `esp32_config.php`:

| HTTP | `error` | Meaning |
|---|---|---|
| 400 | `missing_key` | No `?key=` parameter |
| 403 | `invalid_key` | Key mismatch (or still the placeholder) |
| 503 | `config_unavailable` | Device settings have not been saved yet — save them in Device Settings |

---

## Troubleshooting

- **Device shows Offline on the dashboard** — check the Wi-Fi SSID/password on Device
  Settings; watch Serial for `config fetch failed` (wrong key or server URL unreachable).
- **403 invalid_key** — the key in the firmware does not match the stored one (rotated?).
  Copy the current key from Device Settings and re-flash.
- **Config edits have no effect** — device polls every `config_poll_sec` (default 300 s);
  power-cycle the ESP32 to force an immediate poll.
- **HTTPS connection fails** — confirm the board has internet access, correct date/time,
  an up-to-date Arduino ESP32 core with a CA bundle, and certificate checks enabled. Do not
  use `setInsecure()` for deployment.
