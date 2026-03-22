#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <TinyGPS++.h>
#include <HardwareSerial.h>

// ─────────────────────────────────────────────────────
// !! FILL IN YOUR CREDENTIALS BEFORE FLASHING !!
// ─────────────────────────────────────────────────────
const char* WIFI_SSID     = "Your_WiFi_SSID";
const char* WIFI_PASSWORD = "Your_WiFi_Password";
// ─────────────────────────────────────────────────────

const char* MQTT_BROKER   = "broker.hivemq.com";
const int   MQTT_PORT     = 1883;
const char* VEHICLE_ID    = "KL01AB1234";

// Crash threshold: ~30 m/s² (~3G)
const float CRASH_THRESHOLD = 30.0f;

// How often to send telemetry pings (ms)
const unsigned long TELEMETRY_INTERVAL = 2000;

// ─── Hardware ─────────────────────────────────────────
Adafruit_MPU6050 mpu;
TinyGPSPlus      gps;
HardwareSerial   gpsSerial(2);  // RX=16, TX=17
WiFiClient       espClient;
PubSubClient     mqttClient(espClient);

// ─── State ────────────────────────────────────────────
bool          crashDetected    = false;
unsigned long lastTelemetryMs  = 0;

// ─── Helpers ──────────────────────────────────────────
void setupWiFi() {
  Serial.print("[WiFi] Connecting to ");
  Serial.print(WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n[WiFi] Connected. IP: " + WiFi.localIP().toString());
}

void reconnectMQTT() {
  while (!mqttClient.connected()) {
    Serial.print("[MQTT] Connecting...");
    String clientId = String(VEHICLE_ID) + "-" + String(random(0xffff), HEX);
    if (mqttClient.connect(clientId.c_str())) {
      Serial.println(" Connected.");
    } else {
      Serial.print(" Failed (rc=");
      Serial.print(mqttClient.state());
      Serial.println("), retrying in 5s.");
      delay(5000);
    }
  }
}

void publishJson(const char* topic, const String& json) {
  if (mqttClient.publish(topic, json.c_str())) {
    Serial.print("[MQTT] Published to "); Serial.println(topic);
  } else {
    Serial.println("[MQTT] Publish failed.");
  }
}

float getLatitude() {
  return gps.location.isValid() ? (float)gps.location.lat() : 8.5241f;
}

float getLongitude() {
  return gps.location.isValid() ? (float)gps.location.lng() : 76.9366f;
}

// ─── Setup ────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  gpsSerial.begin(9600, SERIAL_8N1, 16, 17);

  if (!mpu.begin()) {
    Serial.println("[MPU6050] Sensor not found! Check wiring.");
    while (true) { delay(100); }
  }
  mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
  mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
  Serial.println("[MPU6050] Initialized.");

  setupWiFi();

  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setKeepAlive(30);
}

// ─── Loop ─────────────────────────────────────────────
void loop() {
  // Keep MQTT alive
  if (!mqttClient.connected()) reconnectMQTT();
  mqttClient.loop();

  // Feed GPS parser
  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  // Read IMU
  sensors_event_t accelEvent, gyroEvent, tempEvent;
  mpu.getEvent(&accelEvent, &gyroEvent, &tempEvent);

  float ax = accelEvent.acceleration.x;
  float ay = accelEvent.acceleration.y;
  float az = accelEvent.acceleration.z;
  float gForce = sqrt(ax * ax + ay * ay + az * az);

  float lat = getLatitude();
  float lng = getLongitude();

  // ── Crash Detection ──────────────────────────────────
  if (gForce > CRASH_THRESHOLD && !crashDetected) {
    crashDetected = true;
    Serial.printf("[CRASH] DETECTED! G-Force: %.2f m/s²\n", gForce);

    String crashTopic = "vehicle/" + String(VEHICLE_ID) + "/crash";
    String crashJson  = "{\"vehicle_id\":\"" + String(VEHICLE_ID) + "\","
                        "\"crash\":true,"
                        "\"g_force\":" + String(gForce, 2) + ","
                        "\"latitude\":" + String(lat, 6) + ","
                        "\"longitude\":" + String(lng, 6) + "}";
    publishJson(crashTopic.c_str(), crashJson);

    // 10-second debounce
    delay(10000);
    crashDetected = false;
  }

  // ── Periodic Telemetry (every 2s) ───────────────────
  unsigned long now = millis();
  if (now - lastTelemetryMs >= TELEMETRY_INTERVAL) {
    lastTelemetryMs = now;

    String telemetryTopic = "vehicle/" + String(VEHICLE_ID) + "/telemetry";
    String telemetryJson  = "{\"vehicle_id\":\"" + String(VEHICLE_ID) + "\","
                            "\"g_force\":" + String(gForce, 2) + ","
                            "\"temp\":" + String(tempEvent.temperature, 1) + ","
                            "\"gps_valid\":" + String(gps.location.isValid() ? "true" : "false") + ","
                            "\"latitude\":" + String(lat, 6) + ","
                            "\"longitude\":" + String(lng, 6) + ","
                            "\"satellites\":" + String(gps.satellites.isValid() ? (int)gps.satellites.value() : 0) + "}";
    publishJson(telemetryTopic.c_str(), telemetryJson);
  }

  delay(10);
}
