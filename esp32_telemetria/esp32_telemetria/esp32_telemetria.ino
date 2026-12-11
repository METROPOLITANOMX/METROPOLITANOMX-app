/*
 * METROPOLITANO-BLE: ESP32-C3, ESP32 core 3.0.7,
 * NimBLE-Arduino 2.x, TinyGPSPlus and EspSoftwareSerial.
 *
 * GPS: TX -> GPIO6, RX -> GPIO7. CC3D telemetry: TX -> GPIO20,
 * RX -> GPIO21. All signals must be 3.3 V and share ground.
 * Set the CC3D MainPort or FlexiPort to Telemetry and disconnect its USB
 * data cable: on these firmware versions USB takes priority over UART.
 * GPIO2 and GPIO8 are boot strapping pins: external circuitry must not
 * force an incompatible level during reset. The onboard LED is active-low
 * on the usual ESP32-C3 SuperMini.
 *
 * UAVObject IDs and layouts below are for OpenPilot 15.02.02 and LibrePilot
 * 16.09. Other firmware may use different IDs. Attitude yaw is not necessarily
 * magnetic north. Temperature and voltage hardware is not specified.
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
static const uint32_t GPS_TIMEOUT_MS = 6000;
static const uint8_t PULSE_FILTER_SIZE = 5;

struct Pulse {
  uint8_t pin;
  volatile uint32_t start;
  volatile uint32_t fallAt;
  volatile uint32_t last;
  volatile uint32_t rawLast;
  volatile uint16_t width;
  volatile uint32_t rawWidth;
  volatile uint8_t mode;
  volatile uint16_t history[PULSE_FILTER_SIZE];
  volatile uint8_t historyCount;
  volatile uint8_t historyNext;
};
static Pulse pulses[3] = {};
static portMUX_TYPE pulseMux = portMUX_INITIALIZER_UNLOCKED;
enum PulseMode : uint8_t { PULSE_NONE, PULSE_STANDARD, PULSE_FAST_HIGH, PULSE_FAST_LOW };
static uint8_t gpio3CalibrationMode = PULSE_NONE;
static uint16_t gpio3NeutralUs = 150;
static uint16_t gpio3MinUs = 0, gpio3MaxUs = 0, gpio3NeutralCandidateUs = 0;
static uint32_t gpio3NeutralCandidateSince = 0, gpio3NeutralCandidateSum = 0;
static uint8_t gpio3NeutralCandidateCount = 0;
static bool gpio3NeutralReady = false;

uint16_t medianPulseWidth(uint16_t *samples, uint8_t count) {
  for (uint8_t i = 1; i < count; ++i) {
    uint16_t value = samples[i];
    int8_t j = (int8_t)i - 1;
    while (j >= 0 && samples[j] > value) {
      samples[j + 1] = samples[j];
      --j;
    }
    samples[j + 1] = value;
  }
  return count ? samples[count / 2] : 0;
}

void IRAM_ATTR recordPulse(Pulse *p, uint32_t width, uint8_t mode) {
  if (p->mode != mode) {
    p->historyCount = 0;
    p->historyNext = 0;
  }
  p->width = (uint16_t)width;
  p->rawWidth = width;
  p->history[p->historyNext] = (uint16_t)width;
  p->historyNext = (p->historyNext + 1) % PULSE_FILTER_SIZE;
  if (p->historyCount < PULSE_FILTER_SIZE) ++p->historyCount;
  p->mode = mode;
}

void IRAM_ATTR pulseEdge(void *arg) {
  Pulse *p = static_cast<Pulse *>(arg);
  uint32_t now = micros();
  portENTER_CRITICAL_ISR(&pulseMux);
  if (digitalRead(p->pin)) {
    if (p->pin == 3 && p->fallAt) {
      uint32_t lowWidth = now - p->fallAt;
      if (lowWidth >= 5 && lowWidth <= 300) {
        recordPulse(p, lowWidth, PULSE_FAST_LOW);
        p->last = now;
        p->rawLast = now;
      }
    }
    p->start = now;
  } else {
    p->fallAt = now;
    if (p->start) {
      uint32_t width = now - p->start;
      bool pulsoInvertidoReciente = p->pin == 3 && p->mode == PULSE_FAST_LOW &&
        p->rawLast && (uint32_t)(now - p->rawLast) <= 12000;
      if (width >= 800 && width <= 2200 && !pulsoInvertidoReciente) {
        recordPulse(p, width, PULSE_STANDARD);
        p->last = now;
        p->rawLast = now;
      } else if (p->pin == 3 && width >= 5 && width <= 300) {
        recordPulse(p, width, PULSE_FAST_HIGH);
        p->last = now;
        p->rawLast = now;
      } else if (p->pin != 3) {
        p->width = 0;
      }
    }
  }
  portEXIT_CRITICAL_ISR(&pulseMux);
}

int pwmValue(size_t channel) {
  uint32_t last;
  uint16_t width;
  uint16_t history[PULSE_FILTER_SIZE];
  uint8_t historyCount;
  uint8_t mode;
  portENTER_CRITICAL(&pulseMux);
  last = pulses[channel].last;
  width = pulses[channel].width;
  mode = pulses[channel].mode;
  historyCount = pulses[channel].historyCount;
  for (uint8_t i = 0; i < historyCount; ++i) history[i] = pulses[channel].history[i];
  portEXIT_CRITICAL(&pulseMux);
  if (!width || (uint32_t)(micros() - last) > 250000) return -999;
  width = medianPulseWidth(history, historyCount);
  if (channel == 2) return constrain((int)((width - 1000L) / 10), 0, 100);
  if (channel == 1) {
    int32_t neutral = gpio3NeutralReady ? gpio3NeutralUs :
      (mode == PULSE_STANDARD ? 1500 : 150);
    int32_t delta = (int32_t)width - neutral;
    if (mode == PULSE_FAST_LOW) delta = -delta;
    if (delta >= -3 && delta <= 3) return 0;
    if (mode == PULSE_FAST_HIGH || mode == PULSE_FAST_LOW) {
      int32_t span = delta > 0 ? 300 - neutral : neutral - 5;
      if (span <= 0) return 0;
      return constrain((int)(delta * 100 / span), -100, 100);
    }
    return constrain((int)(delta * 100 / 500), -100, 100);
  }
  return constrain((int)((width - 1500L) / 5), -100, 100);
}

static uint32_t lastGpio3DiagnosticAt = 0;
const char *gpio3PulseModeName(uint8_t mode) {
  switch (mode) {
    case PULSE_STANDARD: return "standard";
    case PULSE_FAST_HIGH: return "rapido-alto";
    case PULSE_FAST_LOW: return "rapido-invertido";
    default: return "sin-clasificar";
  }
}

void printGpio3Pulse(uint32_t now) {
  if ((uint32_t)(now - lastGpio3DiagnosticAt) < 100) return;
  lastGpio3DiagnosticAt = now;

  uint32_t rawWidth, rawLast;
  uint16_t history[PULSE_FILTER_SIZE];
  uint8_t historyCount;
  uint8_t mode;
  portENTER_CRITICAL(&pulseMux);
  rawWidth = pulses[1].rawWidth;
  rawLast = pulses[1].rawLast;
  mode = pulses[1].mode;
  historyCount = pulses[1].historyCount;
  for (uint8_t i = 0; i < historyCount; ++i) history[i] = pulses[1].history[i];
  portEXIT_CRITICAL(&pulseMux);

  if (!rawLast || (uint32_t)(micros() - rawLast) > 250000) {
    gpio3NeutralCandidateCount = 0;
    if (gpio3NeutralReady) {
      Monitor.printf("GPIO3 sin senal; modo=%s min=%u us neutral=%u us max=%u us\n",
        gpio3PulseModeName(mode), (unsigned)gpio3MinUs, (unsigned)gpio3NeutralUs, (unsigned)gpio3MaxUs);
    } else {
      Monitor.printf("GPIO3 sin senal; modo=%s min=-- neutral=aprendiendo max=--\n",
        gpio3PulseModeName(mode));
    }
    return;
  }

  uint16_t filteredWidth = medianPulseWidth(history, historyCount);
  if (mode != gpio3CalibrationMode) {
    gpio3CalibrationMode = mode;
    gpio3NeutralUs = mode == PULSE_STANDARD ? 1500 : 150;
    gpio3MinUs = gpio3MaxUs = 0;
    gpio3NeutralCandidateCount = 0;
    gpio3NeutralReady = false;
  }
  if (!gpio3NeutralReady) {
    uint32_t diferencia = filteredWidth > gpio3NeutralCandidateUs ?
      filteredWidth - gpio3NeutralCandidateUs : gpio3NeutralCandidateUs - filteredWidth;
    if (!gpio3NeutralCandidateCount || diferencia > 3) {
      gpio3NeutralCandidateUs = filteredWidth;
      gpio3NeutralCandidateSince = now;
      gpio3NeutralCandidateSum = filteredWidth;
      gpio3NeutralCandidateCount = 1;
    } else {
      gpio3NeutralCandidateSum += filteredWidth;
      if (gpio3NeutralCandidateCount < 250) ++gpio3NeutralCandidateCount;
      gpio3NeutralCandidateUs = (uint16_t)(gpio3NeutralCandidateSum / gpio3NeutralCandidateCount);
      if ((uint32_t)(now - gpio3NeutralCandidateSince) >= 1000) {
        gpio3NeutralUs = gpio3NeutralCandidateUs;
        gpio3MinUs = gpio3MaxUs = gpio3NeutralUs;
        gpio3NeutralReady = true;
      }
    }
  } else {
    if (filteredWidth < gpio3MinUs) gpio3MinUs = filteredWidth;
    if (filteredWidth > gpio3MaxUs) gpio3MaxUs = filteredWidth;
  }

  if (gpio3NeutralReady) {
    Monitor.printf("GPIO3 raw=%lu us filtrado=%u us modo=%s min=%u us neutral=%u us max=%u us\n",
      (unsigned long)rawWidth, (unsigned)filteredWidth, gpio3PulseModeName(mode),
      (unsigned)gpio3MinUs, (unsigned)gpio3NeutralUs, (unsigned)gpio3MaxUs);
  } else {
    Monitor.printf("GPIO3 raw=%lu us filtrado=%u us modo=%s min=aprendiendo neutral=aprendiendo max=aprendiendo\n",
      (unsigned long)rawWidth, (unsigned)filteredWidth, gpio3PulseModeName(mode));
  }
}

struct Sample {
  uint64_t ts;
  int s, g, fb, sats;
  float roll, pitch, yaw, gx, gy, gz, rx, ry, spd, hdg;
  double lat, lon;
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
    ++droppedSamples;
  }
  queueSamples[(queueHead + queueCount) % 80] = sample;
  ++queueCount;
}

void restoreFront(Sample sample) {
  sample.buffered = true;
  if (queueCount == 80) {
    --queueCount;
    ++droppedSamples;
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

// IDs generated from the official 15.02.02 and 16.09 UAVObject definitions.
static const uint32_t ATTITUDE_ID = 0xD7E0D964;
static const uint32_t ACCEL_ID = 0xAD3C0E06;
static const uint32_t GYRO_OP_ID = 0x8C2D810A;
static const uint32_t GYRO_LP_ID = 0x1A163914;
static const uint32_t FLIGHT_STATS_ID = 0x6737BB5A;
static const uint32_t GCS_STATS_ID = 0xCAD1DC0A;
static float attitudeRoll = MISSING, attitudePitch = MISSING, attitudeHeading = MISSING;
static float accelX = MISSING, accelY = MISSING, accelZ = MISSING, gyroX = MISSING, gyroY = MISSING, gyroZ = MISSING;
static uint32_t attitudeAt = 0, accelAt = 0, gyroAt = 0, lastValidFrame = 0;
static bool haveAttitude = false, haveAccel = false, haveGyro = false, haveFrame = false;
static uint8_t frame[266];
static size_t frameCount = 0, frameLength = 0;
static uint32_t baudStarted = 0, baudRate = 57600;
static uint32_t lastFrameByteAt = 0, lastHandshakeAt = 0, lastRequestAt = 0;
static uint8_t flightStatus = 255, gcsStatus = 1;
static uint32_t ccBytes = 0, ccFrames = 0, ccBadCrc = 0, ccBadHeader = 0;
static uint32_t ccAttitude = 0, ccAccel = 0, ccGyro = 0, ccUnknown = 0;
static uint32_t lastUnknownId = 0;
static size_t lastUnknownSize = 0;
static uint32_t gpsOverflows = 0, lastDiagnosticAt = 0, lastDroppedReported = 0, lastGpsByteAt = 0;
static bool haveGpsBytes = false;
static const uint32_t GPS_BAUDS[] = {9600, 38400, 4800};
static uint8_t gpsBaudIndex = 0;
static uint32_t gpsRestartAt = 0;
static uint8_t ccPreview[16], gpsPreview[16];
static size_t ccPreviewCount = 0, gpsPreviewCount = 0;
static char gpsSentence[7] = "";
static uint8_t gpsSentencePos = 0;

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

bool sendUav(uint8_t type, uint32_t id, const uint8_t *payload, size_t payloadLength) {
  uint8_t packet[48] = {};
  size_t length = 10 + payloadLength;
  if (length + 1 > sizeof(packet) || Serial1.availableForWrite() < (int)(length + 1)) {
    return false;
  }
  packet[0] = 0x3c;
  packet[1] = type;
  packet[2] = (uint8_t)length;
  packet[3] = (uint8_t)(length >> 8);
  for (int i = 0; i < 4; ++i) packet[4 + i] = (uint8_t)(id >> (8 * i));
  if (payloadLength) memcpy(packet + 10, payload, payloadLength);
  packet[length] = crc8(packet, length);
  return Serial1.write(packet, length + 1) == length + 1;
}

void sendHandshake() {
  // Nine 32-bit statistics followed by the status byte, in wire order.
  uint8_t payload[37] = {};
  payload[36] = gcsStatus;
  if (!sendUav(0x20, GCS_STATS_ID, payload, sizeof(payload))) {
    Monitor.println("CC3D: no se pudo enviar handshake por UART");
  }
}

void requestObject(uint32_t id) {
  if (!sendUav(0x21, id, nullptr, 0)) {
    Monitor.printf("CC3D: no se pudo solicitar objeto %08lX\n", (unsigned long)id);
  }
}

void processFrame(uint32_t now) {
  uint8_t type = frame[1];
  if ((type & 0x7f) != 0x20 && (type & 0x7f) != 0x22) return;
  uint32_t id = readU32(frame + 4);
  // OpenPilot 15.02 and LibrePilot 16.09 send an instance ID even for
  // single-instance objects; timestamp, if present, follows that ID.
  size_t offset = 10 + ((type & 0x80) ? 2 : 0);
  if (frameLength < offset) return;
  size_t payload = frameLength - offset;
  if (frame[8] || frame[9]) {
    ++ccUnknown;
    lastUnknownId = id;
    lastUnknownSize = payload;
    return;
  }
  bool known = false;
  if (id == FLIGHT_STATS_ID && payload == 37 && frame[offset + 36] <= 3) {
    flightStatus = frame[offset + 36];
    gcsStatus = (flightStatus == 2 || flightStatus == 3) ? 3 : 1;
    known = true;
  } else if (id == ATTITUDE_ID && payload == 28) {
    attitudeRoll = readFloat(frame + offset + 16);
    attitudePitch = readFloat(frame + offset + 20);
    attitudeHeading = readFloat(frame + offset + 24);
    if (attitudeHeading != MISSING && attitudeHeading < 0) attitudeHeading += 360;
    attitudeAt = now;
    haveAttitude = true;
    ++ccAttitude;
    known = true;
  } else if (id == ACCEL_ID && payload == 12) {
    accelX = readFloat(frame + offset);
    accelY = readFloat(frame + offset + 4);
    accelZ = readFloat(frame + offset + 8);
    if (accelX != MISSING) accelX /= 9.80665f;
    if (accelY != MISSING) accelY /= 9.80665f;
    if (accelZ != MISSING) accelZ /= 9.80665f;
    accelAt = now;
    haveAccel = true;
    ++ccAccel;
    known = true;
  } else if ((id == GYRO_OP_ID && payload == 12) || (id == GYRO_LP_ID && payload == 16)) {
    gyroX = readFloat(frame + offset);
    gyroY = readFloat(frame + offset + 4);
    gyroZ = readFloat(frame + offset + 8);
    gyroAt = now;
    haveGyro = true;
    ++ccGyro;
    known = true;
  }
  if (!known) {
    ++ccUnknown;
    lastUnknownId = id;
    lastUnknownSize = payload;
  } else if ((type & 0x7f) == 0x22 && !sendUav(0x23, id, nullptr, 0)) {
    Monitor.printf("CC3D: no se pudo confirmar objeto %08lX\n", (unsigned long)id);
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
    ++ccBadHeader;
    frameCount = 0;
    return;
  }
  if (frameCount == 4) {
    frameLength = frame[2] | ((size_t)frame[3] << 8);
    if (frameLength < 10 || frameLength >= sizeof(frame)) {
      ++ccBadHeader;
      frameCount = 0;
      return;
    }
  }
  if (frameCount >= 4 && frameCount == frameLength + 1) {
    if (crc8(frame, frameLength) == frame[frameLength]) {
      lastValidFrame = now;
      haveFrame = true;
      ++ccFrames;
      processFrame(now);
    } else {
      ++ccBadCrc;
    }
    frameCount = 0;
  }
}

void serviceCc3d(uint32_t now) {
  if (frameCount && (uint32_t)(now - lastFrameByteAt) > 250) {
    ++ccBadHeader;
    frameCount = 0;
  }
  while (Serial1.available()) {
    uint8_t byte = (uint8_t)Serial1.read();
    ++ccBytes;
    if (ccPreviewCount < sizeof(ccPreview)) ccPreview[ccPreviewCount++] = byte;
    receiveUavByte(byte, now);
    lastFrameByteAt = now;
  }
  if ((!haveFrame && (uint32_t)(now - baudStarted) > 10000) ||
      (haveFrame && (uint32_t)(now - lastValidFrame) > 10000)) {
    baudRate = baudRate == 57600 ? 115200 : 57600;
    Serial1.end();
    Serial1.begin(baudRate, SERIAL_8N1, 20, 21);
    baudStarted = now;
    haveFrame = false;
    frameCount = 0;
    flightStatus = 255;
    gcsStatus = 1;
    Monitor.printf("CC3D: sin tramas validas; probando %lu baudios\n", (unsigned long)baudRate);
  }
  if ((uint32_t)(now - lastHandshakeAt) >= 1000) {
    lastHandshakeAt = now;
    sendHandshake();
  }
  if (haveFrame && gcsStatus == 3 && (uint32_t)(now - lastRequestAt) >= 2000) {
    lastRequestAt = now;
    if (!haveAttitude || (uint32_t)(now - attitudeAt) > SENSOR_TIMEOUT_MS) requestObject(ATTITUDE_ID);
    if (!haveAccel || (uint32_t)(now - accelAt) > SENSOR_TIMEOUT_MS) requestObject(ACCEL_ID);
    if (!haveGyro || (uint32_t)(now - gyroAt) > SENSOR_TIMEOUT_MS) {
      requestObject(GYRO_OP_ID);
      requestObject(GYRO_LP_ID);
    }
  }
}

void serviceGps() {
  uint32_t now = millis();
  if (!gpsSerial.isListening() ||
      (now - gpsRestartAt >= 12000 && (!haveGpsBytes || (uint32_t)(now - lastGpsByteAt) >= 12000))) {
    gpsSerial.end();
    gpsBaudIndex = (gpsBaudIndex + 1) % (sizeof(GPS_BAUDS) / sizeof(GPS_BAUDS[0]));
    gpsSerial.begin(GPS_BAUDS[gpsBaudIndex], SWSERIAL_8N1, 6, 7, false, 512);
    gpsRestartAt = now;
    haveGpsBytes = false;
    lastGpsByteAt = 0;
    Monitor.printf("GPS: reinicio automático a %lu baud\n", (unsigned long)GPS_BAUDS[gpsBaudIndex]);
  }
  while (gpsSerial.available()) {
    uint8_t byte = (uint8_t)gpsSerial.read();
    lastGpsByteAt = millis();
    haveGpsBytes = true;
    if (gpsPreviewCount < sizeof(gpsPreview)) gpsPreview[gpsPreviewCount++] = byte;
    if (byte == '$') {
      gpsSentencePos = 1;
      gpsSentence[0] = '$';
      gpsSentence[1] = '\0';
    } else if (gpsSentencePos > 0 && gpsSentencePos < sizeof(gpsSentence) - 1) {
      if (byte >= 'A' && byte <= 'Z') {
        gpsSentence[gpsSentencePos++] = (char)byte;
        gpsSentence[gpsSentencePos] = '\0';
      } else {
        gpsSentencePos = 0;
      }
    }
    gps.encode((char)byte);
  }
  if (gpsSerial.overflow()) ++gpsOverflows;
}

void printPreview(const uint8_t *bytes, size_t count) {
  if (!count) {
    Monitor.print("--");
    return;
  }
  for (size_t i = 0; i < count; ++i) Monitor.printf("%02X%s", bytes[i], i + 1 == count ? "" : " ");
}

void printDiagnostics(uint32_t now) {
  if ((uint32_t)(now - lastDiagnosticAt) < 5000) return;
  lastDiagnosticAt = now;
  Monitor.printf("CC3D GPIO20 RX / GPIO21 TX: baud=%lu bytes=%lu tramas=%lu CRC_error=%lu cabecera_error=%lu estado=%d\n",
    (unsigned long)baudRate, (unsigned long)ccBytes, (unsigned long)ccFrames,
    (unsigned long)ccBadCrc, (unsigned long)ccBadHeader, flightStatus == 255 ? -1 : flightStatus);
  Monitor.print("CC3D RX hex (muestra): ");
  printPreview(ccPreview, ccPreviewCount);
  Monitor.printf(" | actitud=%lu acelerometro=%lu giroscopio=%lu otros=%lu ultimo=%08lX/%u bytes\n",
    (unsigned long)ccAttitude, (unsigned long)ccAccel, (unsigned long)ccGyro,
    (unsigned long)ccUnknown, (unsigned long)lastUnknownId, (unsigned)lastUnknownSize);
  if (!ccPreviewCount) {
    Monitor.println("CC3D: sin bytes recientes; revisar alimentacion, TX->20, GND, puerto Telemetry y USB de CC3D desconectado.");
  } else if (!haveFrame) {
    Monitor.println("CC3D: llegan bytes pero no tramas UAVTalk validas; revisar baud, protocolo y cableado.");
  } else if (flightStatus == 255) {
    Monitor.println("CC3D: hay tramas pero no FlightTelemetryStats compatible; revisar version/IDs.");
  } else if (flightStatus != 3) {
    Monitor.println("CC3D: handshake sin completar; comprobar GPIO21->RX CC3D y puerto bidireccional.");
  }
  if (haveAttitude && (uint32_t)(now - attitudeAt) <= SENSOR_TIMEOUT_MS) {
    Monitor.printf("CC3D actual: roll=%.2f pitch=%.2f\n", attitudeRoll, attitudePitch);
  } else {
    Monitor.println("CC3D: sin actitud reciente; comprobar objeto AttitudeState y version del firmware.");
  }
  if (haveAccel && (uint32_t)(now - accelAt) <= SENSOR_TIMEOUT_MS)
    Monitor.printf("CC3D actual: gx=%.3f gy=%.3f gz=%.3f G\n", accelX, accelY, accelZ);
  if (haveGyro && (uint32_t)(now - gyroAt) <= SENSOR_TIMEOUT_MS)
    Monitor.printf("CC3D actual: rx=%.1f ry=%.1f yaw=%.1f grados/s\n", gyroX, gyroY, gyroZ);

  Monitor.printf("GPS GPIO6 RX / GPIO7 TX: 9600 baud bytes=%lu checksum_ok=%lu checksum_error=%lu fix=%lu overflow=%lu tipo=%s\n",
    (unsigned long)gps.charsProcessed(), (unsigned long)gps.passedChecksum(),
    (unsigned long)gps.failedChecksum(), (unsigned long)gps.sentencesWithFix(),
    (unsigned long)gpsOverflows, gpsSentence[0] ? gpsSentence : "--");
  Monitor.print("GPS RX hex (muestra): ");
  printPreview(gpsPreview, gpsPreviewCount);
  Monitor.printf(" | posicion=%s velocidad=%s\n",
    gps.location.isValid() && gps.location.age() <= GPS_TIMEOUT_MS ? "actual" : "sin fix reciente",
    gps.speed.isValid() && gps.speed.age() <= GPS_TIMEOUT_MS ? "actual" : "sin RMC reciente");
  if (!gpsPreviewCount) {
    Monitor.println("GPS: sin bytes recientes; revisar alimentacion, TX->GPIO6 y GND.");
  } else if (!gps.passedChecksum()) {
    Monitor.println("GPS: sin NMEA valido; revisar baud 9600, formato NMEA y nivel 3.3V.");
  } else if (!gps.location.isValid() || gps.location.age() > GPS_TIMEOUT_MS) {
    Monitor.println("GPS: NMEA recibido, sin posicion reciente; comprobar fix y antena al aire libre.");
  } else if (!gps.speed.isValid() || gps.speed.age() > GPS_TIMEOUT_MS) {
    Monitor.println("GPS: posicion recibida, falta velocidad; habilitar mensajes RMC en el GPS.");
  }
  if (gps.location.isValid() && gps.location.age() <= GPS_TIMEOUT_MS)
    Monitor.printf("GPS actual: lat=%.6f lon=%.6f\n", gps.location.lat(), gps.location.lng());
  if (gps.speed.isValid() && gps.speed.age() <= GPS_TIMEOUT_MS)
    Monitor.printf("GPS actual: velocidad=%.2f km/h\n", gps.speed.kmph());
  if (droppedSamples != lastDroppedReported) {
    Monitor.printf("BLE: muestras descartadas por buffer lleno=%lu\n", (unsigned long)droppedSamples);
    lastDroppedReported = droppedSamples;
  }
  ccPreviewCount = 0;
  gpsPreviewCount = 0;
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
  sample.gz = accelValid ? accelZ : MISSING;
  sample.rx = gyroValid ? gyroX : MISSING;
  sample.ry = gyroValid ? gyroY : MISSING;
  sample.yaw = gyroValid ? gyroZ : MISSING;
  bool gpsReceiving = haveGpsBytes && (uint32_t)(millis() - lastGpsByteAt) <= GPS_TIMEOUT_MS;
  bool gpsValid = gps.location.isValid() && gps.location.age() <= GPS_TIMEOUT_MS;
  sample.sats = gpsReceiving ? (gps.satellites.isValid() ? (int)gps.satellites.value() : 0) : -1;
  sample.spd = gpsValid ? (gps.speed.isValid() && gps.speed.age() <= GPS_TIMEOUT_MS ? gps.speed.kmph() : 0.0f) : MISSING;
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
    "\"gx\":%.3f,\"gy\":%.3f,\"gz\":%.2f,\"rx\":%.1f,\"ry\":%.1f,\"sats\":%d,\"spd\":%.2f,\"lat\":%.6f,\"lon\":%.6f,\"hdg\":%.2f}\n",
    (unsigned long)bootId, sample.buffered ? 1 : 0, (unsigned long long)sample.ts,
    sample.s, sample.g, sample.fb, sample.roll, sample.pitch, sample.yaw,
    sample.gx, sample.gy, sample.gz, sample.rx, sample.ry, sample.sats, sample.spd, sample.lat, sample.lon, sample.hdg);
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
    pulses[i].pin = PWM_PINS[i];
    pinMode(PWM_PINS[i], INPUT_PULLUP);
    attachInterruptArg(digitalPinToInterrupt(PWM_PINS[i]), pulseEdge, &pulses[i], CHANGE);
  }
  gpsBaudIndex = 0;
  gpsSerial.begin(GPS_BAUDS[gpsBaudIndex], SWSERIAL_8N1, 6, 7, false, 512);
  gpsRestartAt = millis();
  if (!gpsSerial || !gpsSerial.isListening()) Monitor.println("GPS: error al iniciar SoftwareSerial en GPIO6/7");
  if (Serial1.setRxBufferSize(2048) < 2048) Monitor.println("CC3D: no se pudo ampliar buffer UART");
  Serial1.begin(baudRate, SERIAL_8N1, 20, 21);
  if (!Serial1) Monitor.println("CC3D: error al iniciar Serial1 en GPIO20/21");
  baudStarted = millis();
  lastSampleAt = millis();
  Monitor.println("METROPOLITANO-BLE ready");
  Monitor.println("Diagnostico cada 5 segundos; GPIO3: deja el gatillo neutro 1 s; min/neutro/max cada 100 ms; USB 115200 baud.");
}

void loop() {
  uint32_t now = millis();
  serviceGps();
  serviceCc3d(now);
  printGpio3Pulse(now);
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
  printDiagnostics(now);
  delay(1);
}
