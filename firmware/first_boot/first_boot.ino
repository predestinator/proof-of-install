// First-boot reporter for ESP32-C3.
// On the bench: the first power-up makes an Ed25519 key, keeps it in flash and
// prints the public key for the office to paste into the Jira panel.
// At the site: once WiFi and NTP time are up, it measures load current,
// signs "poi1|device|issue|firmware|mA|unix time" and posts it to the Forge
// web trigger. It stops trying once the app answers 200 or 409.

#include <Ed25519.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <esp_random.h>
#include <time.h>

#if __has_include("config.h")
#include "config.h"
#else
#include "config.example.h"
#endif

const int CURRENT_PIN = 2;          // ACS712-05B output through a 2:3 divider
const float MV_PER_AMP = 185.0f * 2 / 3;

Preferences prefs;
uint8_t priv[32], pub[32];

void hex(const uint8_t* b, size_t n, char* out) {
  for (size_t i = 0; i < n; i++) sprintf(out + 2 * i, "%02x", b[i]);
}

void loadOrMakeKey() {
  if (prefs.getBytes("priv", priv, 32) != 32) {
    esp_fill_random(priv, 32);
    prefs.putBytes("priv", priv, 32);
  }
  Ed25519::derivePublicKey(pub, priv);
  char h[65];
  hex(pub, 32, h);
  Serial.printf("device %s\npublic key %s\n", DEVICE_ID, h);
}

// Average distance from the zero-current midpoint over one second.
// Good enough to tell "pump running" from "sitting on a desk".
int loadMilliamps() {
  long zero = 0;
  for (int i = 0; i < 200; i++) zero += analogReadMilliVolts(CURRENT_PIN);
  zero /= 200;
  long sum = 0;
  for (int i = 0; i < 1000; i++) {
    sum += labs(analogReadMilliVolts(CURRENT_PIN) - zero);
    delayMicroseconds(1000);
  }
  return (int)(sum / 1000.0f / MV_PER_AMP * 1000 * 1.11f);  // 1.11: mean |sin| to RMS
}

bool report() {
  int mA = loadMilliamps();
  long bootedAt = (long)time(nullptr);
  char text[160];
  snprintf(text, sizeof text, "poi1|%s|%s|%s|%d|%ld", DEVICE_ID, ISSUE_KEY, FIRMWARE, mA, bootedAt);

  uint8_t sig[64];
  Ed25519::sign(sig, priv, pub, text, strlen(text));
  char sigHex[129];
  hex(sig, 64, sigHex);

  char body[400];
  snprintf(body, sizeof body,
           "{\"record\":{\"deviceId\":\"%s\",\"issueKey\":\"%s\",\"firmware\":\"%s\",\"currentMa\":%d,\"bootedAt\":%ld},\"signature\":\"%s\"}",
           DEVICE_ID, ISSUE_KEY, FIRMWARE, mA, bootedAt, sigHex);

  WiFiClientSecure tls;
  tls.setInsecure();  // the record carries its own signature; TLS only hides it in transit
  HTTPClient http;
  http.begin(tls, WEBTRIGGER_URL);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(body);
  Serial.printf("%s -> %d %s\n", text, code, http.getString().c_str());
  http.end();
  return code == 200 || code == 409;
}

void setup() {
  Serial.begin(115200);
  prefs.begin("poi");
  loadOrMakeKey();
  if (prefs.getBool("reported")) return;
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  configTime(19800, 0, "pool.ntp.org", "time.google.com");
}

void loop() {
  if (prefs.getBool("reported")) {
    delay(60000);
    return;
  }
  if (WiFi.status() == WL_CONNECTED && time(nullptr) > 1700000000 && report()) {
    prefs.putBool("reported", true);
    return;
  }
  delay(30000);
}
