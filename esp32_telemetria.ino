/*
 * METROPOLITANO-BLE: ESP32-C3, ESP32 core 3.0.7,
 * NimBLE-Arduino 2.x, TinyGPSPlus and EspSoftwareSerial.
 *
 * GPS: TX -> GPIO6, RX -> GPIO7. CC3D telemetry: TX -> GPIO20,
 * RX -> GPIO21. All signals must be 3.3 V and share ground.
 * GPIO2 and GPIO8 are boot strapping pins: external circuitry must not
 * force an incompatible level during reset. The onboard LED is active-low
 * on the usual ESP32-C3 SuperMini.
 *
 * Configure the CC3D port for UAVTalk telemetry and periodic, unacknowledged
 * AttitudeState, AccelState and GyroState updates. Some firmware/configurations
 * require a GCS handshake or use different object IDs: this passive receiver
 * does not implement that handshake. Add the corresponding IDs and layouts
 * below when using a different firmware. CC3D yaw is not necessarily a
 * magnetic heading. Temperature and voltage hardware is not specified.
 */
#include <Arduino.h>
#include <NimBLEDevice.h>
#include <TinyGPSPlus.h>
#include <SoftwareSerial.h>
#include <esp_random.h>
#include <esp_timer.h>
#include <math.h>
#if ARDUINO_USB_CDC_ON_BOOT
#define Monitor Serial
#else
#include <HWCDC.h>
static HWCDC Monitor;
#endif

static const char *SERVICE_UUID = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
static const char *TX_UUID = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
static const uint8_t LED_PIN = 8;
static const uint8_t PWM_PINS[] = {2, 3, 4};
static const uint32_t SAMPLE_MS = 250;
static const float MISSING = -999.0f;
static const uint32_t SENSOR_TIMEOUT_MS = 3000;

struct Pulse {
  volatile uint32_t start;
  volatile uint32_t last;
  volatile uint16_t width;
};
static Pulse pulses[3] = {};
static portMUX_TYPE pulseMux = portMUX_INITIALIZER_UNLOCKED;

void IRAM_ATTR pulseEdge(void *arg) {
  Pulse *p = static_cast<Pulse *>(arg);
  uint32_t now = micros();
  portENTER_CRITICAL_ISR(&pulseMux);
  if (digitalRead(PWM_PINS[p - pulses])) {
    p->start = now;
  } else {
    uint32_t width = now - p->start;
    if (p->start && width >= 900 && width <= 2100) {
      p->width = width;
      p->last = now;
    } else {
      p->width = 0;
    }
  }
  portEXIT_CRITICAL_ISR(&pulseMux);
}

int pwmValue(size_t channel) {
  uint32_t last;
  uint16_t width;
  portENTER_CRITICAL(&pulseMux);
  last = pulses[channel].last;
  width = pulses[channel].width;
  portEXIT_CRITICAL(&pulseMux);
  if (!width || (uint32_t)(micros() - last) > 250000) return -999;
  if (channel == 2) return constrain((int)((width - 1000L) / 10), 0, 100);
  return constrain((int)((width - 1500L) / 5), -100, 100);
}

struct Sample {
  uint64_t ts;
  int s, g, fb;
  float roll, pitch, yaw, gx, gy, spd, lat, lon, hdg;
  bool buffered;
};
void enqueue(const Sample &sample);
void restoreFront(Sample sample);
Sample captureSample(uint32_t now, bool buffered);
void beginSending(const Sample &sample);
static Sample queueSamples[80];
static size_t queueHead = 0, queueCount = 0;
static uint32_t droppedSamples = 0;

void enqueue(const Sample &sample) {
  if (queueCount == 80) {
    queueHead = (queueHead + 1) % 80;
    --queueCount;
    Monitor.printf("BLE buffer full, discarded oldest sample (%lu total)\n",
                  (unsigned long)++droppedSamples);
  }
  queueSamples[(queueHead + queueCount) % 80] = sample;
  ++queueCount;
}

void restoreFront(Sample sample) {
  sample.buffered = true;
  if (queueCount == 80) {
    --queueCount;
    Monitor.printf("BLE buffer full, discarded newest sample (%lu total)\n",
                  (unsigned long)++droppedSamples);
  }
  queueHead = (queueHead + 79) % 80;
  queueSamples[queueHead] = sample;
  ++queueCount;
}

static SoftwareSerial gpsSerial;
static TinyGPSPlus gps;
static NimBLECharacteristic *txCharacteristic;
static volatile bool subscribed = false;
static uint32_t bootId;

class ServerCallbacks : public NimBLEServerCallbacks {
  void onDisconnect(NimBLEServer *, NimBLEConnInfo &, int) override {
    subscribed = false;
  }
};

class TxCallbacks : public NimBLECharacteristicCallbacks {
  void onSubscribe(NimBLECharacteristic *, NimBLEConnInfo &, uint16_t value) override {
    subscribed = (value & 1) != 0;
  }
};
static ServerCallbacks serverCallbacks;
static TxCallbacks txCallbacks;

// All listed UAVObjects are single-instance and contain little-endian floats.
static const uint32_t ATTITUDE_IDS[] = {0xD7E0D964, 0x7421C7BA};
static const uint32_t ACCEL_IDS[] = {0xAD3C0E06};
static const uint32_t GYRO_IDS[] = {0x8C2D810A};
static float attitudeRoll = MISSING, attitudePitch = MISSING, attitudeHeading = MISSING;
static float accelX = MISSING, accelY = MISSING, gyroZ = MISSING;
static uint32_t attitudeAt = 0, accelAt = 0, gyroAt = 0, lastValidFrame = 0;
static bool haveAttitude = false, haveAccel = false, haveGyro = false, haveFrame = false;
static uint8_t frame[266];
static size_t frameCount = 0, frameLength = 0;
static uint32_t baudStarted = 0, baudRate = 57600;

uint8_t crc8(const uint8_t *bytes, size_t length) {
  uint8_t crc = 0;
  for (size_t i = 0; i < length; ++i) {
    crc ^= bytes[i];
    for (int bit = 0; bit < 8; ++bit)
      crc = (crc & 0x80) ? (uint8_t)((crc << 1) ^ 0x07) : (uint8_t)(crc << 1);
  }
  return crc;
}

uint32_t readU32(const uint8_t *p) {
  return (uint32_t)p[0] | ((uint32_t)p[1] << 8) |
         ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

float readFloat(const uint8_t *p) {
  uint32_t bits = readU32(p);
  float value;
  memcpy(&value, &bits, sizeof(value));
  return isfinite(value) ? value : MISSING;
}

bool matchesId(uint32_t id, const uint32_t *ids, size_t count) {
  for (size_t i = 0; i < count; ++i) if (ids[i] == id) return true;
  return false;
}

void processFrame(uint32_t now) {
  uint8_t type = frame[1];
  if ((type & 0x7f) != 0x20 && (type & 0x7f) != 0x22) return;
  uint32_t id = readU32(frame + 4);
  size_t offset = 8 + ((type & 0x80) ? 2 : 0);
  if (frameLength < offset) return;
  size_t payload = frameLength - offset;
  if (matchesId(id, ATTITUDE_IDS, sizeof(ATTITUDE_IDS) / sizeof(ATTITUDE_IDS[0])) && payload == 28) {
    attitudeRoll = readFloat(frame + offset + 16);
    attitudePitch = readFloat(frame + offset + 20);
    attitudeHeading = readFloat(frame + offset + 24);
    if (attitudeHeading != MISSING && attitudeHeading < 0) attitudeHeading += 360;
    attitudeAt = now;
    haveAttitude = true;
  } else if (matchesId(id, ACCEL_IDS, sizeof(ACCEL_IDS) / sizeof(ACCEL_IDS[0])) && payload == 12) {
    accelX = readFloat(frame + offset);
    accelY = readFloat(frame + offset + 4);
    if (accelX != MISSING) accelX /= 9.80665f;
    if (accelY != MISSING) accelY /= 9.80665f;
    accelAt = now;
    haveAccel = true;
  } else if (matchesId(id, GYRO_IDS, sizeof(GYRO_IDS) / sizeof(GYRO_IDS[0])) && (payload == 12 || payload == 16)) {
    gyroZ = readFloat(frame + offset + 8);
    gyroAt = now;
    haveGyro = true;
  }
}

void receiveUavByte(uint8_t byte, uint32_t now) {
  if (!frameCount) {
    if (byte != 0x3c) return;
    frame[frameCount++] = byte;
    return;
  }
  frame[frameCount++] = byte;
  if (frameCount == 2 && (byte & 0x78) != 0x20) {
    frameCount = 0;
    return;
  }
  if (frameCount == 4) {
    frameLength = frame[2] | ((size_t)frame[3] << 8);
    if (frameLength < 8 || frameLength >= sizeof(frame)) {
      frameCount = 0;
      return;
    }
  }
  if (frameCount >= 4 && frameCount == frameLength + 1) {
    if (crc8(frame, frameLength) == frame[frameLength]) {
      lastValidFrame = now;
      haveFrame = true;
      processFrame(now);
    }
    frameCount = 0;
  }
}

void serviceCc3d(uint32_t now) {
  while (Serial1.available()) receiveUavByte((uint8_t)Serial1.read(), now);
  if ((!haveFrame && (uint32_t)(now - baudStarted) > 5000) ||
      (haveFrame && (uint32_t)(now - lastValidFrame) > 6000)) {
    baudRate = baudRate == 57600 ? 115200 : 57600;
    Serial1.end();
    Serial1.begin(baudRate, SERIAL_8N1, 20, 21);
    baudStarted = now;
    haveFrame = false;
    frameCount = 0;
    Monitor.printf("CC3D: searching at %lu baud\n", (unsigned long)baudRate);
  }
}

Sample captureSample(uint32_t now, bool buffered) {
  Sample sample = {};
  sample.ts = (uint64_t)(esp_timer_get_time() / 1000);
  sample.s = pwmValue(0);
  sample.g = pwmValue(1);
  sample.fb = pwmValue(2);
  bool attitudeValid = haveAttitude && (uint32_t)(now - attitudeAt) <= SENSOR_TIMEOUT_MS;
  bool accelValid = haveAccel && (uint32_t)(now - accelAt) <= SENSOR_TIMEOUT_MS;
  bool gyroValid = haveGyro && (uint32_t)(now - gyroAt) <= SENSOR_TIMEOUT_MS;
  sample.roll = attitudeValid ? attitudeRoll : MISSING;
  sample.pitch = attitudeValid ? attitudePitch : MISSING;
  sample.hdg = attitudeValid ? attitudeHeading : MISSING;
  sample.gx = accelValid ? accelX : MISSING;
  sample.gy = accelValid ? accelY : MISSING;
  sample.yaw = gyroValid ? gyroZ : MISSING;
  sample.spd = gps.speed.isValid() && gps.speed.age() <= SENSOR_TIMEOUT_MS ? gps.speed.kmph() : MISSING;
  bool gpsValid = gps.location.isValid() && gps.location.age() <= SENSOR_TIMEOUT_MS;
  sample.lat = gpsValid ? gps.location.lat() : MISSING;
  sample.lon = gpsValid ? gps.location.lng() : MISSING;
  sample.buffered = buffered;
  return sample;
}

static Sample sending;
static Sample pendingLive;
static bool sendingActive = false, wasSubscribed = false, needLive = false, livePending = false;
static char jsonLine[400];
static size_t jsonLength = 0, jsonOffset = 0;
static uint32_t lastFragmentAt = 0, lastSampleAt = 0;

void beginSending(const Sample &sample) {
  sending = sample;
  int n = snprintf(jsonLine, sizeof(jsonLine),
    "{\"boot\":%lu,\"buf\":%d,\"ts\":%llu,\"t1\":-999,\"t2\":-999,\"t3\":-999,\"v\":-999,"
    "\"s\":%d,\"g\":%d,\"fb\":%d,\"roll\":%.2f,\"pitch\":%.2f,\"yaw\":%.2f,"
    "\"gx\":%.3f,\"gy\":%.3f,\"spd\":%.2f,\"lat\":%.6f,\"lon\":%.6f,\"hdg\":%.2f}\n",
    (unsigned long)bootId, sample.buffered ? 1 : 0, (unsigned long long)sample.ts,
    sample.s, sample.g, sample.fb, sample.roll, sample.pitch, sample.yaw,
    sample.gx, sample.gy, sample.spd, sample.lat, sample.lon, sample.hdg);
  if (n < 0 || (size_t)n >= sizeof(jsonLine)) {
    Monitor.println("BLE JSON encoding failed; sample discarded");
    sendingActive = false;
    return;
  }
  jsonLength = (size_t)n;
  jsonOffset = 0;
  sendingActive = true;
}

void serviceBle(uint32_t now) {
  bool ready = subscribed;
  if (ready != wasSubscribed) {
    if (!ready && sendingActive) {
      restoreFront(sending);
      sendingActive = false;
    }
    if (livePending) {
      pendingLive.buffered = true;
      enqueue(pendingLive);
      livePending = false;
    }
    if (ready) needLive = true;
    wasSubscribed = ready;
  }
  if (!ready) return;
  if (!sendingActive && needLive) {
    beginSending(captureSample(now, false));
    needLive = false;
  } else if (!sendingActive && livePending) {
    beginSending(pendingLive);
    livePending = false;
  } else if (!sendingActive && queueCount) {
    Sample sample = queueSamples[queueHead];
    queueHead = (queueHead + 1) % 80;
    --queueCount;
    beginSending(sample);
  }
  if (!sendingActive || (uint32_t)(now - lastFragmentAt) < 5) return;
  size_t remaining = jsonLength - jsonOffset;
  size_t chunk = remaining < 20 ? remaining : 20;
  if (txCharacteristic->notify((const uint8_t *)jsonLine + jsonOffset, chunk)) {
    jsonOffset += chunk;
    lastFragmentAt = now;
    if (jsonOffset == jsonLength) sendingActive = false;
  } else {
    lastFragmentAt = now;
  }
}

void setup() {
  Monitor.begin(115200);
  bootId = esp_random();
  NimBLEDevice::init("METROPOLITANO-BLE");
  if (!NimBLEDevice::setPower(0)) Monitor.println("BLE: could not set 0 dBm power");
  NimBLEServer *server = NimBLEDevice::createServer();
  server->setCallbacks(&serverCallbacks);
  server->advertiseOnDisconnect(true);
  NimBLEService *service = server->createService(SERVICE_UUID);
  txCharacteristic = service->createCharacteristic(TX_UUID, NIMBLE_PROPERTY::NOTIFY);
  txCharacteristic->setCallbacks(&txCallbacks);
  server->start();
  NimBLEAdvertising *advertising = NimBLEDevice::getAdvertising();
  advertising->enableScanResponse(true);
  if (!advertising->addServiceUUID(SERVICE_UUID)) Monitor.println("BLE: service advertising failed");
  if (!advertising->setName("METROPOLITANO-BLE")) Monitor.println("BLE: advertising name failed");
  if (!advertising->start()) Monitor.println("BLE: advertising failed");

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, HIGH);
  for (size_t i = 0; i < 3; ++i) {
    pinMode(PWM_PINS[i], INPUT);
    attachInterruptArg(PWM_PINS[i], pulseEdge, &pulses[i], CHANGE);
  }
  gpsSerial.begin(9600, SWSERIAL_8N1, 6, 7, false, 256);
  Serial1.begin(baudRate, SERIAL_8N1, 20, 21);
  baudStarted = millis();
  lastSampleAt = millis();
  Monitor.println("METROPOLITANO-BLE ready");
}

void loop() {
  uint32_t now = millis();
  while (gpsSerial.available()) gps.encode((char)gpsSerial.read());
  if (gpsSerial.overflow()) Monitor.println("GPS software UART overflow");
  serviceCc3d(now);
  if ((uint32_t)(now - lastSampleAt) >= SAMPLE_MS) {
    lastSampleAt = now;
    Sample sample = captureSample(now, !subscribed);
    if (subscribed && wasSubscribed) {
      if (livePending) {
        pendingLive.buffered = true;
        enqueue(pendingLive);
      }
      pendingLive = sample;
      livePending = true;
    } else {
      sample.buffered = true;
      enqueue(sample);
    }
    static bool led = false;
    led = subscribed ? !led : false;
    digitalWrite(LED_PIN, led ? LOW : HIGH);
  }
  serviceBle(now);
  delay(1);
}
