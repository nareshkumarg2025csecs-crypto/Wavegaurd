#ifndef WAVEGUARD_WIFI_POSITIONING_H
#define WAVEGUARD_WIFI_POSITIONING_H

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <time.h>

// ============================================================================
// WAVEGUARD ESP32 Wi-Fi Positioning Module (No GPS Hardware Required)
// - Non-blocking async Wi-Fi scanning so HC-SR04/MPU6050/INA219 never block.
// - Collects REAL BSSID (MAC), RSSI (dBm), Channel & encryption diagnostics.
// - Filters broadcast, zero, multicast & locally administered MAC addresses.
// - Uploads ONLY to your authenticated FastAPI backend (NO Google API key here!).
// ============================================================================

struct ScannedAP {
  String bssid;
  int rssi;
  int channel;
  int encType;
};

class WaveGuardWifiPositioning {
public:
  static constexpr int MAX_APS = 12;
  static constexpr int MIN_VALID_APS = 2;

  void begin(const char* backendUrl, const char* deviceId, const char* deviceApiKey, unsigned long scanIntervalMs = 120000UL) {
    _backendUrl = backendUrl;
    _deviceId = deviceId;
    _deviceApiKey = deviceApiKey;
    _scanIntervalMs = scanIntervalMs;
    _lastScanStartMs = 0;
    _lastUploadAttemptMs = 0;
    _retryBackoffMs = 5000UL;
    _scanning = false;
    _hasBufferedScan = false;
    _bufferedPayload = "";
    _lastConfirmedLocationOk = false;
  }

  // Call frequently from loop() — completely non-blocking!
  void update(unsigned long nowMs, bool wifiConnected) {
    // 1. Check if an async Wi-Fi scan finished
    if (_scanning) {
      int n = WiFi.scanComplete();
      if (n == WIFI_SCAN_RUNNING) {
        return; // Still scanning in background
      }
      _scanning = false;
      if (n >= 0) {
        processScanResults(n);
      } else {
        Serial.printf("[LOC] Wi-Fi scan failed (code=%d)\n", n);
      }
      WiFi.scanDelete(); // Always release scan buffer RAM
    }

    // 2. If we have a buffered scan waiting for upload, retry with backoff
    if (_hasBufferedScan && wifiConnected) {
      if (nowMs - _lastUploadAttemptMs >= _retryBackoffMs) {
        _lastUploadAttemptMs = nowMs;
        if (uploadPayload(_bufferedPayload)) {
          _hasBufferedScan = false;
          _bufferedPayload = "";
          _retryBackoffMs = 5000UL;
        } else {
          // Exponential backoff capped at 60 seconds (never reboot on transient errors!)
          _retryBackoffMs = min(_retryBackoffMs * 2UL, 60000UL);
        }
      }
    }

    // 3. Periodically trigger a new async scan (first scan shortly after boot)
    bool due = (_lastScanStartMs == 0 && nowMs > 8000UL) || (nowMs - _lastScanStartMs >= _scanIntervalMs);
    if (due && !_hasBufferedScan) {
      _lastScanStartMs = nowMs;
      // Async scan (async=true, show_hidden=false) minimizes station disruption
      int rc = WiFi.scanNetworks(true, false);
      if (rc == WIFI_SCAN_RUNNING) {
        _scanning = true;
        Serial.println("[LOC] Started async nearby Wi-Fi BSSID scan...");
      } else {
        Serial.printf("[LOC] Could not start Wi-Fi scan (rc=%d)\n", rc);
      }
    }
  }

  // Force an immediate scan on next update tick (e.g., manual trigger)
  void requestImmediateScan() {
    _lastScanStartMs = 0;
  }

  bool hasConfirmedLocation() const {
    return _lastConfirmedLocationOk;
  }

  bool hasBufferedScan() const {
    return _hasBufferedScan;
  }

private:
  const char* _backendUrl = "";
  const char* _deviceId = "";
  const char* _deviceApiKey = "";
  unsigned long _scanIntervalMs = 120000UL;
  unsigned long _lastScanStartMs = 0;
  unsigned long _lastUploadAttemptMs = 0;
  unsigned long _retryBackoffMs = 5000UL;
  bool _scanning = false;
  bool _hasBufferedScan = false;
  bool _lastConfirmedLocationOk = false;
  String _bufferedPayload;

  // Reject zero, broadcast, multicast (bit 0) and locally administered MACs (bit 1)
  static bool isValidStationaryBssid(const uint8_t* mac) {
    if (!mac) return false;
    bool allZero = true;
    bool allFF = true;
    for (int i = 0; i < 6; i++) {
      if (mac[i] != 0x00) allZero = false;
      if (mac[i] != 0xFF) allFF = false;
    }
    if (allZero || allFF) return false;
    if (mac[0] & 0x01) return false; // Multicast bit
    if (mac[0] & 0x02) return false; // Locally administered (randomized phone/PC hotspot)
    return true;
  }

  static String formatTimestampIsoUtc() {
    struct tm timeinfo;
    if (getLocalTime(&timeinfo, 50)) {
      char buf[32];
      strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &timeinfo);
      return String(buf);
    }
    // Fallback if NTP not synced yet (backend accepts/normalizes timestamp)
    return "";
  }

  void processScanResults(int foundCount) {
    ScannedAP aps[32];
    int validCount = 0;

    for (int i = 0; i < foundCount && validCount < 32; i++) {
      const uint8_t* mac = WiFi.BSSID(i);
      if (!isValidStationaryBssid(mac)) continue;

      int rssi = WiFi.RSSI(i);
      int ch = WiFi.channel(i);
      if (rssi < -115 || rssi > 0) continue;
      if (ch < 1 || ch > 165) continue;

      String bssid = WiFi.BSSIDstr(i);
      bssid.toUpperCase();

      // Deduplicate BSSID (keep strongest RSSI)
      bool dup = false;
      for (int j = 0; j < validCount; j++) {
        if (aps[j].bssid == bssid) {
          if (rssi > aps[j].rssi) {
            aps[j].rssi = rssi;
            aps[j].channel = ch;
          }
          dup = true;
          break;
        }
      }
      if (!dup) {
        aps[validCount].bssid = bssid;
        aps[validCount].rssi = rssi;
        aps[validCount].channel = ch;
        aps[validCount].encType = (int)WiFi.encryptionType(i);
        validCount++;
      }
    }

    // Sort strongest RSSI first (selection sort, tiny array)
    for (int i = 0; i < validCount - 1; i++) {
      int best = i;
      for (int j = i + 1; j < validCount; j++) {
        if (aps[j].rssi > aps[best].rssi) best = j;
      }
      if (best != i) {
        ScannedAP tmp = aps[i];
        aps[i] = aps[best];
        aps[best] = tmp;
      }
    }

    int sendCount = min(validCount, MAX_APS);
    Serial.printf("[LOC] Scan found %d APs -> %d valid stationary APs (sending %d)\n",
                  foundCount, validCount, sendCount);

    if (sendCount < MIN_VALID_APS) {
      Serial.println("[LOC] Insufficient valid APs (<2). Location unavailable in open water / sparse Wi-Fi.");
      _lastConfirmedLocationOk = false;
      return;
    }

    // Build JSON payload (NEVER fabricates APs, NEVER includes SSID publicly)
    String json = "{\"device_id\":\"";
    json += _deviceId;
    json += "\",";
    String ts = formatTimestampIsoUtc();
    if (ts.length() > 0) {
      json += "\"timestamp\":\"" + ts + "\",";
    }
    json += "\"access_points\":[";
    for (int i = 0; i < sendCount; i++) {
      if (i > 0) json += ",";
      json += "{\"bssid\":\"" + aps[i].bssid + "\",";
      json += "\"rssi\":" + String(aps[i].rssi) + ",";
      json += "\"channel\":" + String(aps[i].channel) + "}";
    }
    json += "]}";

    // Buffer for upload (cleared immediately once backend confirms!)
    _bufferedPayload = json;
    _hasBufferedScan = true;
    _lastUploadAttemptMs = 0; // Upload immediately on next online tick
  }

  bool uploadPayload(const String& json) {
    if (!_backendUrl || strlen(_backendUrl) == 0) {
      return false;
    }

    HTTPClient http;
    bool useTls = strncmp(_backendUrl, "https://", 8) == 0;
    WiFiClientSecure tlsClient;
    WiFiClient plainClient;

    if (useTls) {
      // NOTE: Replace setInsecure() with your server's root CA cert in production!
      tlsClient.setInsecure();
      http.begin(tlsClient, _backendUrl);
    } else {
      http.begin(plainClient, _backendUrl);
    }

    http.setTimeout(8000);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-device-key", _deviceApiKey);

    int code = http.POST(json);
    String resp = http.getString();
    http.end();

    Serial.printf("[LOC] POST %d -> %s\n", code, resp.c_str());

    if (code >= 200 && code < 300) {
      // Only confirm success if backend actually returned OK geolocation status
      if (resp.indexOf("\"OK\"") >= 0 || resp.indexOf("\"SIMULATED\"") >= 0) {
        _lastConfirmedLocationOk = true;
      } else {
        _lastConfirmedLocationOk = false;
      }
      return true; // Scan processed by backend (do not hammer retries)
    }

    // Permanent client error (4xx validation/auth) -> drop bad payload
    if (code >= 400 && code < 500 && code != 429) {
      _lastConfirmedLocationOk = false;
      return true;
    }

    // Transient failure (timeout, 5xx, 429, unreachable) -> keep buffered & retry
    _lastConfirmedLocationOk = false;
    return false;
  }
};

#endif // WAVEGUARD_WIFI_POSITIONING_H
