#include <Arduino.h>
#include <DHT.h>
#include <WiFi.h>

#define DHT_PIN 15
#define DHT_TYPE DHT22
#define PM25_PIN 34
#define CO2_PIN 35

const char *DEVICE_ID = "VA-FAC-A01";
const char *WIFI_SSID = "Wokwi-GUEST";
const char *WIFI_PASSWORD = "";

const int PM25_THRESHOLD = 75;
const int CO2_THRESHOLD = 1000;
const unsigned long SAMPLE_INTERVAL_MS = 3000;

DHT dht(DHT_PIN, DHT_TYPE);
unsigned long lastSampleMs = 0;

int mapAnalogToRange(int pin, int minValue, int maxValue) {
  int raw = analogRead(pin);
  return map(raw, 0, 4095, minValue, maxValue);
}

String getAqiStatus(int aqi) {
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Unhealthy";
  return "Hazardous";
}

int calculateAqi(int pm25, int co2) {
  int aqi = round(pm25 * 1.65);

  if (co2 > CO2_THRESHOLD) {
    aqi += 22;
  }

  return constrain(aqi, 0, 200);
}

void connectWifi() {
  Serial.print("Connecting to WiFi");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD, 6);

  unsigned long startedAt = millis();
  while (WiFi.status() != WL_CONNECTED) {
    delay(100);
    Serial.print(".");

    if (millis() - startedAt > 5000) {
      Serial.println(" skipped");
      Serial.println("WiFi unavailable; continuing local serial demo");
      return;
    }
  }

  Serial.println(" connected");
  Serial.print("IP: ");
  Serial.println(WiFi.localIP());
}

void printSensorPacket() {
  int pm25 = mapAnalogToRange(PM25_PIN, 5, 150);
  int co2 = mapAnalogToRange(CO2_PIN, 400, 1400);
  float temperature = dht.readTemperature();
  float humidity = dht.readHumidity();

  if (isnan(temperature) || isnan(humidity)) {
    temperature = 31.0;
    humidity = 68.0;
  }

  int aqi = calculateAqi(pm25, co2);
  bool alert = pm25 > PM25_THRESHOLD || co2 > CO2_THRESHOLD;

  Serial.print("{");
  Serial.print("\"deviceId\":\"");
  Serial.print(DEVICE_ID);
  Serial.print("\",\"pm25\":");
  Serial.print(pm25);
  Serial.print(",\"co2\":");
  Serial.print(co2);
  Serial.print(",\"temperature\":");
  Serial.print(temperature, 1);
  Serial.print(",\"humidity\":");
  Serial.print(humidity, 1);
  Serial.print(",\"aqi\":");
  Serial.print(aqi);
  Serial.print(",\"status\":\"");
  Serial.print(getAqiStatus(aqi));
  Serial.print("\",\"alert\":");
  Serial.print(alert ? "true" : "false");
  Serial.println("}");

  if (alert) {
    Serial.print("ALERT: ");
    if (pm25 > PM25_THRESHOLD) {
      Serial.print("PM2.5 high ");
      Serial.print(pm25);
      Serial.print(" ug/m3 ");
    }
    if (co2 > CO2_THRESHOLD) {
      Serial.print("CO2 high ");
      Serial.print(co2);
      Serial.print(" ppm");
    }
    Serial.println();
  }
}

void setup() {
  Serial.begin(115200);
  delay(300);

  dht.begin();
  analogReadResolution(12);

  Serial.println("VeriAir ESP32 Air Quality Simulator");
  Serial.println("PM2.5 knob: GPIO34, CO2 knob: GPIO35, DHT22: GPIO15");
  connectWifi();
}

void loop() {
  unsigned long now = millis();

  if (now - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = now;
    printSensorPacket();
  }
}
