/*
 * WaveGuard ESP32 Telemetry & Wi-Fi Positioning Firmware
 * Sensors: HC-SR04 (Ultrasonic), MPU6050 (IMU), INA219 (Voltage/Current/Power)
 * Libraries needed in Arduino IDE:
 *   - Adafruit INA219
 *   - Adafruit MPU6050
 *   - Adafruit Unified Sensor
 *
 * NOTE: Wi-Fi positioning scans real nearby BSSID/RSSI values asynchronously
 *       and uploads them to your authenticated FastAPI backend.
 *       The Google Geolocation API key MUST NEVER be placed in this firmware!
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <time.h>
#include <Adafruit_INA219.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include "wifi_positioning.h"

// 1. Wi-Fi Credentials (configure before flashing; never commit real passwords)
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";

// 2. Existing Supabase Telemetry Endpoint & Shared Device Key
const char* INGEST_URL = "https://abwlcdqvbyreqxascmaj.supabase.co/functions/v1/ingest-telemetry";
const char* DEVICE_API_KEY = "YOUR_CHOSEN_DEVICE_API_KEY";
const char* DEVICE_ID = "WAVEGUARD_001";

// 3. FastAPI Wi-Fi Positioning Endpoint (HTTPS in production!)
// Example local dev: "http://192.168.1.50:8008/api/v1/device/location/wifi-scan"
const char* WIFI_LOCATION_URL = "http://192.168.1.50:8008/api/v1/device/location/wifi-scan";
const unsigned long LOCATION_SCAN_INTERVAL_MS = 120000UL; // Every 2 minutes

// Prints unique ESP32 hardware eFuse Chip ID over USB Serial for Web Serial detection
String getEsp32ChipId() {
  uint64_t chip = ESP.getEfuseMac();
  char buf[20];
  snprintf(buf, sizeof(buf), "ESP32_%04X%08X", (uint16_t)(chip >> 32), (uint32_t)chip);
  return String(buf);
}

// 4. Ultrasonic Pins (HC-SR04) & Tank Baseline Distance
const int TRIG_PIN = 5;
const int ECHO_PIN = 18;
const float CALM_WATER_DIST_CM = 20.0; // Distance from sensor to calm water surface

Adafruit_INA219 ina219;
Adafruit_MPU6050 mpu;
WaveGuardWifiPositioning wifiLocator;

unsigned long lastSendMs = 0;
unsigned long lastReconnectAttemptMs = 0;
float energyWh = 0.0;

float readUltrasonicCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH, 25000);
  if (duration == 0) return CALM_WATER_DIST_CM;
  return (duration * 0.0343f) / 2.0f;
}

void ensureWifiConnected(unsigned long nowMs) {
  if (WiFi.status() == WL_CONNECTED) return;
  if (nowMs - lastReconnectAttemptMs < 10000UL) return;
  lastReconnectAttemptMs = nowMs;
  Serial.println("[WIFI] Reconnecting without restarting ESP32...");
  WiFi.disconnect(false);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  Wire.begin();

  if (!ina219.begin()) {
    Serial.println("INA219 not found!");
  }
  if (!mpu.begin()) {
    Serial.println("MPU6050 not found!");
  } else {
    mpu.setAccelerometerRange(MPU6050_RANGE_4_G);
    mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting to Wi-Fi");
  unsigned long waitStart = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - waitStart < 15000UL) {
    delay(500);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWi-Fi connected! IP: " + WiFi.localIP().toString());
    configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  } else {
    Serial.println("\nWi-Fi not ready yet; sensor loop will continue & retry safely.");
  }

  // Initialize non-blocking Wi-Fi positioning module
  wifiLocator.begin(WIFI_LOCATION_URL, DEVICE_ID, DEVICE_API_KEY, LOCATION_SCAN_INTERVAL_MS);
}

void loop() {
  unsigned long now = millis();
  bool wifiOk = (WiFi.status() == WL_CONNECTED);

  // Non-blocking reconnect (never reboots ESP32 for temporary network loss)
  ensureWifiConnected(now);

  // Non-blocking async Wi-Fi BSSID scan & upload (independent of 1 Hz sensor loop)
  wifiLocator.update(now, wifiOk);

  // Emit unique ESP32 hardware ID over USB Serial (detected automatically by Location page!)
  static unsigned long lastUsbIdMs = 0;
  if (now - lastUsbIdMs >= 3000UL) {
    lastUsbIdMs = now;
    Serial.printf("{\"type\":\"usb_id\",\"device_id\":\"%s\",\"esp32_id\":\"%s\",\"wifi\":%s}\n",
                  DEVICE_ID, getEsp32ChipId().c_str(), wifiOk ? "true" : "false");
  }

  if (now - lastSendMs < 1000) return; // 1 Hz telemetry sampling
  lastSendMs = now;

  // Read Ultrasonic -> Wave Height (cm)
  float distCm = readUltrasonicCm();
  float waveHeightCm = fabs(CALM_WATER_DIST_CM - distCm);
  float wavePeriodS = 1.80; // Replace with zero-crossing period calculation if desired

  // Read MPU6050 -> Accel Z & Tilt (deg)
  sensors_event_t a, g, temp;
  mpu.getEvent(&a, &g, &temp);
  float accelZ = a.acceleration.z - 9.81f; // Dynamic vertical acceleration (m/s^2)
  float tiltDeg = atan2(a.acceleration.x, a.acceleration.z) * 180.0f / PI;

  // Read INA219 -> Voltage (V), Current (A), Power (W)
  float voltageV = ina219.getBusVoltage_V();
  float currentA = ina219.getCurrent_mA() / 1000.0f;
  if (currentA < 0) currentA = 0;
  float powerW = voltageV * currentA;
  energyWh += powerW / 3600.0f;

  if (wifiOk) {
    WiFiClientSecure client;
    client.setInsecure(); // Use root CA cert in production

    HTTPClient http;
    http.setTimeout(5000);
    http.begin(client, INGEST_URL);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-device-key", DEVICE_API_KEY);

    String json = "{";
    json += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
    json += "\"wave_height_cm\":" + String(waveHeightCm, 2) + ",";
    json += "\"wave_period_s\":" + String(wavePeriodS, 2) + ",";
    json += "\"accel_z\":" + String(accelZ, 2) + ",";
    json += "\"tilt_deg\":" + String(tiltDeg, 1) + ",";
    json += "\"voltage_v\":" + String(voltageV, 2) + ",";
    json += "\"current_a\":" + String(currentA, 2) + ",";
    json += "\"power_w\":" + String(powerW, 2) + ",";
    json += "\"energy_wh\":" + String(energyWh, 4);
    json += "}";

    int code = http.POST(json);
    Serial.printf("POST %d -> %s\n", code, http.getString().c_str());
    http.end();
  }
}
