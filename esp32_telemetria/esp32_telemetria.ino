/*
 * METROPOLITANO-BLE: ESP32-C3, ESP32 core 3.0.7,
 * NimBLE-Arduino 2.x, TinyGPSPlus and EspSoftwareSerial.
 *
 * GPS: TX -> GPIO6, RX -> GPIO7. CC3D telemetry: TX -> GPIO20,
 * RX -> GPIO21. SRXL2 throttle CH1: RX -> GPIO3 at 115200 baud.
 * Steering PWM -> GPIO2; front-brake PWM -> GPIO4. All signals must be 3.3 V and share ground.
 * Keep the transmitter neutral at startup so GPIO4 can capture its brake baseline.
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
#include <Preferences.h>
#include <TinyGPSPlus.h>
#include <SoftwareSerial.h>
#include <string>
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
static const char *RX_UUID = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
static const char *TX_UUID = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
static const uint8_t LED_PIN = 8;
static const uint8_t PWM_PINS[] = {2, 4};
static const size_t PWM_CHANNEL_COUNT = sizeof(PWM_PINS) / sizeof(PWM_PINS[0]);
static const uint32_t SAMPLE_MS = 100;
static const float MISSING = -999.0f;
static const uint32_t SENSOR_TIMEOUT_MS = 3000;
static const uint32_t GPS_TIMEOUT_MS = 6000;
static const uint8_t PULSE_FILTER_SIZE = 5;
static const uint8_t SRXL2_RX_PIN = 3;
static const uint32_t SRXL2_BAUD = 115200;
static const uint32_t SRXL2_TIMEOUT_MS = 100;
static const uint8_t SRXL2_FRAME_HEADER = 0xA6;
static const uint8_t SRXL2_CONTROL_PACKET = 0xCD;
static const uint8_t SRXL2_CHANNEL_CMD = 0x00;
static const uint8_t SRXL2_FAILSAFE_CMD = 0x01;
static const uint8_t SRXL2_THROTTLE_CHANNEL = 0; // Spektrum CH1, zero-based.
static const uint16_t SRXL2_THROTTLE_MIN = 13664;
static const uint16_t SRXL2_THROTTLE_CENTER = 33056;
static const uint16_t SRXL2_THROTTLE_MAX = 53968;
static const uint16_t SRXL2_THROTTLE_DEADBAND = 500;
static const uint16_t FRONT_BRAKE_FULL_SCALE_US = 500;
static const uint8_t SRXL2_MAX_FRAME_LENGTH = 80;
static const bool SRXL2_THROTTLE_INVERTED = false;

struct Pulse {
  uint8_t pin;
  volatile uint32_t start;
  volatile uint32_t last;
  volatile uint16_t width;
  volatile uint16_t history[PULSE_FILTER_SIZE];
  volatile uint8_t historyCount;
  volatile uint8_t historyNext;
};
static Pulse pulses[2] = {};
static portMUX_TYPE pulseMux = portMUX_INITIALIZER_UNLOCKED;
static uint8_t srxl2Frame[SRXL2_MAX_FRAME_LENGTH] = {};
static uint8_t srxl2FrameLength = 0, srxl2ExpectedLength = 0;
static uint32_t srxl2LastByteAt = 0, srxl2LastThrottleAt = 0, srxl2ValidFrames = 0;
static uint16_t srxl2RawThrottle = 0;
static uint16_t srxl2ChannelRaw[32] = {};
static uint32_t srxl2ChannelMask = 0;
static uint8_t srxl2LastCommand = 0xFF;
static int srxl2Throttle = -999;
static bool srxl2HasThrottle = false;
static uint16_t frontBrakeNeutralWidth = 0;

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

void IRAM_ATTR recordPulse(Pulse *p, uint32_t width) {
  p->width = (uint16_t)width;
  p->history[p->historyNext] = (uint16_t)width;
  p->historyNext = (p->historyNext + 1) % PULSE_FILTER_SIZE;
  if (p->historyCount < PULSE_FILTER_SIZE) ++p->historyCount;
}

void IRAM_ATTR pulseEdge(void *arg) {
  Pulse *p = static_cast<Pulse *>(arg);
  uint32_t now = micros();
  portENTER_CRITICAL_ISR(&pulseMux);
  if (digitalRead(p->pin)) {
    p->start = now;
  } else {
    if (p->start) {
      uint32_t width = now - p->start;
      if (width >= 800 && width <= 2200) {
        recordPulse(p, width);
        p->last = now;
      } else {
        p->width = 0;
      }
      p->start = 0;
    }
  }
  portEXIT_CRITICAL_ISR(&pulseMux);
}

uint16_t pwmPulseWidth(size_t channel) {
  uint32_t last;
  uint16_t width;
  uint16_t history[PULSE_FILTER_SIZE];
  uint8_t historyCount;
  portENTER_CRITICAL(&pulseMux);
  last = pulses[channel].last;
  width = pulses[channel].width;
  historyCount = pulses[channel].historyCount;
  for (uint8_t i = 0; i < historyCount; ++i) history[i] = pulses[channel].history[i];
  portEXIT_CRITICAL(&pulseMux);
  if (!width || (uint32_t)(micros() - last) > 250000) return 0;
  width = medianPulseWidth(history, historyCount);
  return width;
}

int pwmValue(size_t channel) {
  uint16_t width = pwmPulseWidth(channel);
  if (!width) return -999;
  return constrain((int)((width - 1500L) / 5), -100, 100);
}

int frontBrakeValue(int throttle) {
  uint16_t width = pwmPulseWidth(1);
  if (!width || throttle == -999) return -999;
  if (!frontBrakeNeutralWidth && throttle == 0) {
    frontBrakeNeutralWidth = width;
    Monitor.printf("Freno delantero GPIO4: neutro calibrado en %u us\n",
      (unsigned)frontBrakeNeutralWidth);
  }
  if (!frontBrakeNeutralWidth || throttle >= 0) return 0;
  int32_t delta = (int32_t)width - frontBrakeNeutralWidth;
  if (delta < 0) delta = -delta;
  return constrain((int)(delta * 100 / FRONT_BRAKE_FULL_SCALE_US), 0, 100);
}

uint16_t srxl2ReadU16(const uint8_t *data) {
  return (uint16_t)data[0] | ((uint16_t)data[1] << 8);
}

uint32_t srxl2ReadU32(const uint8_t *data) {
  return (uint32_t)data[0] | ((uint32_t)data[1] << 8) |
    ((uint32_t)data[2] << 16) | ((uint32_t)data[3] << 24);
}

uint16_t srxl2Crc16(const uint8_t *data, uint8_t length) {
  uint16_t crc = 0;
  for (uint8_t i = 0; i < length - 2; ++i) {
    crc ^= (uint16_t)data[i] << 8;
    for (uint8_t bit = 0; bit < 8; ++bit)
      crc = crc & 0x8000 ? (uint16_t)((crc << 1) ^ 0x1021) : (uint16_t)(crc << 1);
  }
  return crc;
}

bool srxl2DecodeFrame(const uint8_t *frame, uint8_t length, uint32_t now) {
  if (length < 14 || frame[0] != SRXL2_FRAME_HEADER ||
      frame[1] != SRXL2_CONTROL_PACKET || frame[2] != length) return false;
  uint16_t crc = srxl2Crc16(frame, length);
  if ((((uint16_t)frame[length - 2] << 8) | frame[length - 1]) != crc) return false;

  uint8_t command = frame[3];
  if (command != SRXL2_CHANNEL_CMD && command != SRXL2_FAILSAFE_CMD) return false;

  uint32_t channelMask = srxl2ReadU32(frame + 8);
  srxl2LastCommand = command;
  srxl2ChannelMask = channelMask;
  for (uint8_t channel = 0; channel < 32; ++channel) srxl2ChannelRaw[channel] = 0;
  uint8_t channelCount = 0;
  for (uint8_t channel = 0; channel < 32; ++channel)
    if (channelMask & ((uint32_t)1 << channel)) ++channelCount;
  if (length != (uint8_t)(14 + 2 * channelCount)) return false;
  if (command == SRXL2_FAILSAFE_CMD) {
    srxl2Throttle = 0;
    srxl2RawThrottle = 32768;
    srxl2LastThrottleAt = now;
    srxl2HasThrottle = true;
    ++srxl2ValidFrames;
    return true;
  }

  uint8_t valueOffset = 12;
  for (uint8_t channel = 0; channel < 32; ++channel) {
    if (!(channelMask & ((uint32_t)1 << channel))) continue;
    uint16_t raw = srxl2ReadU16(frame + valueOffset);
    srxl2ChannelRaw[channel] = raw;
    if (channel == SRXL2_THROTTLE_CHANNEL) {
      int32_t delta = (int32_t)raw - SRXL2_THROTTLE_CENTER;
      if (SRXL2_THROTTLE_INVERTED) delta = -delta;
      if (delta > SRXL2_THROTTLE_DEADBAND) {
        int32_t span = SRXL2_THROTTLE_MAX - SRXL2_THROTTLE_CENTER - SRXL2_THROTTLE_DEADBAND;
        srxl2Throttle = (int)((delta - SRXL2_THROTTLE_DEADBAND) * 100 / span);
      } else if (delta < -(int32_t)SRXL2_THROTTLE_DEADBAND) {
        int32_t span = SRXL2_THROTTLE_CENTER - SRXL2_THROTTLE_MIN - SRXL2_THROTTLE_DEADBAND;
        srxl2Throttle = -(int)((-delta - SRXL2_THROTTLE_DEADBAND) * 100 / span);
      } else {
        srxl2Throttle = 0;
      }
      srxl2Throttle = constrain(srxl2Throttle, -100, 100);
      srxl2RawThrottle = raw;
      srxl2LastThrottleAt = now;
      srxl2HasThrottle = true;
    }
    valueOffset += 2;
  }
  ++srxl2ValidFrames;
  return true;
}

void srxl2ReceiveByte(uint8_t byte, uint32_t now) {
  if (srxl2FrameLength && (uint32_t)(now - srxl2LastByteAt) > 20) {
    srxl2FrameLength = 0;
    srxl2ExpectedLength = 0;
  }
  srxl2LastByteAt = now;
  if (!srxl2FrameLength) {
    if (byte != SRXL2_FRAME_HEADER) return;
    srxl2Frame[0] = byte;
    srxl2FrameLength = 1;
    return;
  }
  if (srxl2FrameLength >= SRXL2_MAX_FRAME_LENGTH) {
    srxl2FrameLength = 0;
    srxl2ExpectedLength = 0;
    return;
  }
  srxl2Frame[srxl2FrameLength++] = byte;
  if (srxl2FrameLength == 3) {
    srxl2ExpectedLength = srxl2Frame[2];
    if (srxl2ExpectedLength < 5 || srxl2ExpectedLength > SRXL2_MAX_FRAME_LENGTH) {
      srxl2FrameLength = byte == SRXL2_FRAME_HEADER ? 1 : 0;
      srxl2ExpectedLength = 0;
      if (srxl2FrameLength) srxl2Frame[0] = byte;
    }
  } else if (srxl2ExpectedLength && srxl2FrameLength == srxl2ExpectedLength) {
    srxl2DecodeFrame(srxl2Frame, srxl2FrameLength, now);
    srxl2FrameLength = 0;
    srxl2ExpectedLength = 0;
  }
}

void serviceSrxl2(uint32_t now) {
  while (Serial0.available()) {
    int byte = Serial0.read();
    if (byte >= 0) srxl2ReceiveByte((uint8_t)byte, now);
  }
}

int srxl2ThrottleValue(uint32_t now) {
  return srxl2HasThrottle && (uint32_t)(now - srxl2LastThrottleAt) <= SRXL2_TIMEOUT_MS ?
    srxl2Throttle : -999;
}

struct Sample {
  uint64_t ts;
  uint64_t gpsTs;
  int s, g, fb, sats;
  float roll, pitch, yaw, gx, gy, gz, rx, ry, spd, hdg, hdop;
  double lat, lon;
  bool buffered, gpsTimeValid, gpsFixFresh;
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
static NimBLECharacteristic *txCharacteristic, *rxCharacteristic;
static NimBLEServer *bleServer;
static uint16_t activeConnHandle = BLE_HS_CONN_HANDLE_NONE;
static Preferences telemetryPrefs;
static volatile bool subscribed = false;
static uint32_t bootId;
static portMUX_TYPE commandMux = portMUX_INITIALIZER_UNLOCKED;
static char rxCommand[384];
static volatile bool rxCommandPending = false;

struct GpsLine {
  double lat, lon;
  float heading, width;
  bool valid;
};
struct TrackConfig {
  uint32_t version;
  GpsLine meta, sector1, sector2;
};
struct RecorderRecord {
  uint32_t seq;
  uint8_t kind, sector;
  uint16_t reserved;
  uint64_t timestampGpsMs;
  uint32_t lapMs, sector1Ms, sector2Ms, sector3Ms;
  uint32_t fullThrottleMs, brakingMs, timeLostMs;
  float vmaxKmh, rollMaxLeft, rollMaxRight, brakingMaxG, accelerationMaxG;
  float fullThrottlePct;
  double lat, lon;
};
static const size_t RECORDER_CAPACITY = 50;
static TrackConfig trackConfig = {};
static RecorderRecord recorderRecords[RECORDER_CAPACITY] = {};
static size_t recorderHead = 0, recorderCount = 0;
static uint32_t recorderSequence = 0, recorderAckSequence = 0;
static bool recorderReady = false;
static float manualRollOffset = 0, manualPitchOffset = 0;
static bool manualTareSet = false;
static uint64_t gpsEpochAtReception = 0, gpsMonotonicAtReception = 0;
static bool gpsUtcSynced = false;
static uint32_t gpsPvtAt = 0, gpsDopAt = 0;
static double gpsPvtLatitude = 0, gpsPvtLongitude = 0;
static float gpsPvtSpeedKmh = MISSING, gpsPvtHeading = MISSING, gpsHdop = MISSING;
static int gpsPvtSatellites = -1;
static bool gpsPvtFix = false;
static bool previousTrackSampleValid = false, lapActive = false;
static Sample previousTrackSample = {};
static RecorderRecord activeLap = {};
static uint64_t lastMetaCrossTs = 0, lapStartTs = 0, sector1CrossTs = 0, sector2CrossTs = 0;
static uint64_t lastMetricTs = 0, rollHighSinceTs = 0, fallStartedTs = 0, impactStartedTs = 0, impactStoppedTs = 0;
static size_t currentFallRecord = 0;
static bool fallActive = false, rollFallRecordedUntilRecovery = false;
static size_t guardarEvento(RecorderRecord record);
static const RecorderRecord *siguienteEventoPendiente();
static bool lineaValida(const GpsLine &line);
static bool interseccionGps(const Sample &anterior, const Sample &actual,
  const GpsLine &line, uint64_t &timestamp, double &latitude, double &longitude);
static void updateLapMetrics(const Sample &sample);
static void registrarCaida(uint64_t timestamp, const Sample &sample);
static void procesarCrucesGps(const Sample &sample);

class ServerCallbacks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer *server, NimBLEConnInfo &connectionInfo) override {
    activeConnHandle = connectionInfo.getConnHandle();
    server->updateConnParams(activeConnHandle, 12, 24, 0, 300);
  }
  void onDisconnect(NimBLEServer *, NimBLEConnInfo &, int) override {
    subscribed = false;
    activeConnHandle = BLE_HS_CONN_HANDLE_NONE;
  }
};

class TxCallbacks : public NimBLECharacteristicCallbacks {
  void onSubscribe(NimBLECharacteristic *, NimBLEConnInfo &, uint16_t value) override {
    subscribed = (value & 1) != 0;
  }
};
class RxCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *characteristic, NimBLEConnInfo &) override {
    std::string value = characteristic->getValue();
    if (value.empty() || value.size() >= sizeof(rxCommand)) {
      Monitor.println("RX BLE: comando vacio o demasiado largo.");
      return;
    }
    portENTER_CRITICAL(&commandMux);
    if (rxCommandPending) {
      portEXIT_CRITICAL(&commandMux);
      Monitor.println("RX BLE: comando anterior aun pendiente; comando nuevo rechazado.");
      return;
    }
    memcpy(rxCommand, value.data(), value.size());
    rxCommand[value.size()] = '\0';
    rxCommandPending = true;
    portEXIT_CRITICAL(&commandMux);
  }
};
static ServerCallbacks serverCallbacks;
static TxCallbacks txCallbacks;
static RxCallbacks rxCallbacks;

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
static const uint32_t GPS_BAUDS[] = {115200, 9600, 38400, 57600, 4800};
static uint8_t gpsBaudIndex = 0;
static uint32_t gpsRestartAt = 0;
static uint32_t gpsCurrentBaud = 9600;
static double ubxLatitude = 0, ubxLongitude = 0;
static uint32_t ubxPositionAt = 0;
static bool ubxPositionValid = false;
static uint8_t ubxState = 0, ubxClass = 0, ubxId = 0, ubxChecksumA = 0, ubxChecksumB = 0;
static uint16_t ubxPayloadLength = 0, ubxPayloadPosition = 0;
static uint8_t ubxPayload[96];
static bool ubxChecksumOk = false;
static uint8_t ccPreview[16], gpsPreview[16];
static size_t ccPreviewCount = 0, gpsPreviewCount = 0;
static char gpsSentence[7] = "";
static uint8_t gpsSentencePos = 0;
uint32_t readU32(const uint8_t *p);

static uint16_t readU16(const uint8_t *p) {
  return (uint16_t)p[0] | ((uint16_t)p[1] << 8);
}

static int32_t readI32(const uint8_t *p) {
  return (int32_t)readU32(p);
}

static int64_t daysFromCivil(int year, unsigned month, unsigned day) {
  year -= month <= 2;
  const int era = (year >= 0 ? year : year - 399) / 400;
  const unsigned yearOfEra = (unsigned)(year - era * 400);
  const unsigned adjustedMonth = month > 2 ? month - 3 : month + 9;
  const unsigned dayOfYear = (153 * adjustedMonth + 2) / 5 + day - 1;
  const unsigned dayOfEra = yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear;
  return (int64_t)era * 146097 + (int64_t)dayOfEra - 719468;
}

static uint64_t utcMillis(int year, unsigned month, unsigned day, unsigned hour,
    unsigned minute, unsigned second, int32_t nano) {
  if (year < 2020 || month < 1 || month > 12 || day < 1 || day > 31 ||
      hour > 23 || minute > 59 || second > 60) return 0;
  int64_t value = ((daysFromCivil(year, month, day) * 24 + hour) * 60 + minute) * 60000 +
    (int64_t)second * 1000 + nano / 1000000;
  return value > 0 ? (uint64_t)value : 0;
}

static void feedUbx(uint8_t value) {
  switch (ubxState) {
    case 0: if (value == 0xB5) ubxState = 1; break;
    case 1: ubxState = value == 0x62 ? 2 : value == 0xB5 ? 1 : 0; break;
    case 2: ubxClass = value; ubxChecksumA = value; ubxChecksumB = value; ubxState = 3; break;
    case 3: ubxId = value; ubxChecksumA += value; ubxChecksumB += ubxChecksumA; ubxState = 4; break;
    case 4: ubxPayloadLength = value; ubxChecksumA += value; ubxChecksumB += ubxChecksumA; ubxState = 5; break;
    case 5:
      ubxPayloadLength |= (uint16_t)value << 8;
      ubxChecksumA += value; ubxChecksumB += ubxChecksumA;
      ubxPayloadPosition = 0;
      if (ubxPayloadLength > sizeof(ubxPayload)) ubxState = 0;
      else ubxState = ubxPayloadLength ? 6 : 7;
      break;
    case 6:
      ubxPayload[ubxPayloadPosition++] = value;
      ubxChecksumA += value; ubxChecksumB += ubxChecksumA;
      if (ubxPayloadPosition == ubxPayloadLength) ubxState = 7;
      break;
    case 7: ubxChecksumOk = value == ubxChecksumA; ubxState = 8; break;
    case 8:
      if (ubxChecksumOk && value == ubxChecksumB && ubxClass == 0x01 && ubxId == 0x02 &&
          ubxPayloadLength >= 28) {
        ubxLongitude = (double)(int32_t)readU32(ubxPayload + 4) / 10000000.0;
        ubxLatitude = (double)(int32_t)readU32(ubxPayload + 8) / 10000000.0;
        ubxPositionAt = millis();
        ubxPositionValid = fabs(ubxLatitude) <= 90 && fabs(ubxLongitude) <= 180;
      } else if (ubxChecksumOk && value == ubxChecksumB && ubxClass == 0x01 &&
          ubxId == 0x07 && ubxPayloadLength >= 92) {
        uint32_t now = millis();
        uint8_t fixType = ubxPayload[20], flags = ubxPayload[21], valid = ubxPayload[11];
        int year = readU16(ubxPayload + 4);
        double lon = (double)readI32(ubxPayload + 24) / 10000000.0;
        double lat = (double)readI32(ubxPayload + 28) / 10000000.0;
        gpsPvtFix = fixType >= 2 && fixType <= 4 && (flags & 0x01) &&
          fabs(lat) <= 90 && fabs(lon) <= 180;
        gpsPvtLatitude = lat;
        gpsPvtLongitude = lon;
        gpsPvtSatellites = ubxPayload[23];
        gpsPvtSpeedKmh = (float)readI32(ubxPayload + 60) * 0.0036f;
        gpsPvtHeading = (float)readI32(ubxPayload + 64) / 100000.0f;
        if (gpsPvtHeading < 0) gpsPvtHeading += 360.0f;
        gpsPvtAt = now;
        ubxPositionAt = now;
        ubxPositionValid = gpsPvtFix;
        if ((valid & 0x03) == 0x03) {
          uint64_t epoch = utcMillis(year, ubxPayload[6], ubxPayload[7],
            ubxPayload[8], ubxPayload[9], ubxPayload[10], readI32(ubxPayload + 16));
          if (epoch) {
            gpsEpochAtReception = epoch;
            gpsMonotonicAtReception = (uint64_t)(esp_timer_get_time() / 1000);
            gpsUtcSynced = true;
          }
        }
      } else if (ubxChecksumOk && value == ubxChecksumB && ubxClass == 0x01 &&
          ubxId == 0x04 && ubxPayloadLength >= 18) {
        gpsHdop = (float)readU16(ubxPayload + 12) / 100.0f;
        gpsDopAt = millis();
      }
      ubxState = value == 0xB5 ? 1 : 0;
      break;
  }
}

static bool iniciarGps(uint32_t baud) {
  gpsSerial.end();
  gpsSerial.begin(baud, SWSERIAL_8N1, 6, 7, false, 512);
  bool iniciado = gpsSerial.isListening();
  if (iniciado) gpsCurrentBaud = baud;
  return iniciado;
}

static bool detectarGpsBaud(uint32_t baud, uint32_t timeoutMs) {
  if (!iniciarGps(baud)) return false;
  uint32_t checksumsIniciales = gps.passedChecksum();
  uint32_t inicio = millis();
  while ((uint32_t)(millis() - inicio) < timeoutMs) {
    while (gpsSerial.available()) {
      int byte = gpsSerial.read();
      if (byte < 0) continue;
      gps.encode((char)byte);
      feedUbx((uint8_t)byte);
    }
    if (gps.passedChecksum() > checksumsIniciales) return true;
    delay(1);
  }
  return gps.passedChecksum() > checksumsIniciales;
}

static bool enviarUbx(uint8_t msgClass, uint8_t msgId, const uint8_t *payload, uint16_t length) {
  if (length > 64 || !gpsSerial.isListening()) return false;
  uint8_t ckA = 0, ckB = 0;
  gpsSerial.write((uint8_t)0xB5); gpsSerial.write((uint8_t)0x62);
  const uint8_t cabecera[] = {msgClass, msgId, (uint8_t)(length & 0xFF), (uint8_t)(length >> 8)};
  for (uint8_t byte : cabecera) { gpsSerial.write(byte); ckA += byte; ckB += ckA; }
  for (uint16_t i = 0; i < length; ++i) { gpsSerial.write(payload[i]); ckA += payload[i]; ckB += ckA; }
  gpsSerial.write(ckA); gpsSerial.write(ckB);
  gpsSerial.flush();
  return true;
}

static bool esperarAckUbx(uint8_t msgClass, uint8_t msgId, uint32_t timeoutMs) {
  uint8_t ventana[10] = {};
  size_t usados = 0;
  uint32_t inicio = millis();
  while ((uint32_t)(millis() - inicio) < timeoutMs) {
    while (gpsSerial.available()) {
      int recibido = gpsSerial.read();
      if (recibido < 0) continue;
      if (usados < sizeof(ventana)) ventana[usados++] = (uint8_t)recibido;
      else {
        memmove(ventana, ventana + 1, sizeof(ventana) - 1);
        ventana[sizeof(ventana) - 1] = (uint8_t)recibido;
      }
      if (usados == sizeof(ventana) && ventana[0] == 0xB5 && ventana[1] == 0x62 &&
          ventana[2] == 0x05 && ventana[3] == 0x01 && ventana[4] == 0x02 &&
          ventana[5] == 0x00 && ventana[6] == msgClass && ventana[7] == msgId) {
        uint8_t ckA = 0, ckB = 0;
        for (size_t i = 2; i < 8; ++i) { ckA += ventana[i]; ckB += ckA; }
        if (ventana[8] == ckA && ventana[9] == ckB) return true;
      }
    }
    delay(1);
  }
  return false;
}

static bool configurarPuertoGps(uint32_t baud) {
  uint8_t payload[20] = {};
  payload[0] = 1;
  payload[4] = 0xD0; payload[5] = 0x08;
  payload[8] = (uint8_t)baud; payload[9] = (uint8_t)(baud >> 8);
  payload[10] = (uint8_t)(baud >> 16); payload[11] = (uint8_t)(baud >> 24);
  payload[12] = 0x03; payload[14] = 0x03;
  return enviarUbx(0x06, 0x00, payload, sizeof(payload));
}

static bool configurarGps(uint8_t msgClass, uint8_t msgId, const uint8_t *payload, uint16_t length) {
  return enviarUbx(msgClass, msgId, payload, length) && esperarAckUbx(msgClass, msgId, 700);
}

static bool configurarMensajeGps(uint8_t msgClass, uint8_t msgId, uint8_t rate) {
  uint8_t payload[] = {msgClass, msgId, 0, rate, 0, rate, 0, 0};
  return configurarGps(0x06, 0x01, payload, sizeof(payload));
}

static void configurarReceptorGps() {
  const uint32_t baudios[] = {115200, 9600, 38400, 57600, 4800};
  bool detectado = false;
  for (uint32_t baud : baudios) {
    if (detectarGpsBaud(baud, 1500)) { detectado = true; break; }
  }
  if (!detectado) {
    iniciarGps(9600);
    gpsBaudIndex = 1;
    Monitor.println("GPS: no se detecto NMEA; se conserva 9600 baud como fallback.");
    return;
  }

  uint32_t baudDetectado = gpsCurrentBaud;
  bool puertoEnviado = configurarPuertoGps(115200);
  if (puertoEnviado) {
    delay(30);
    iniciarGps(115200);
    bool ack = esperarAckUbx(0x06, 0x00, 900);
    bool nmea = ack || detectarGpsBaud(115200, 1400);
    if (!nmea) {
      iniciarGps(baudDetectado);
      bool fallbackEnviado=baudDetectado!=9600 && configurarPuertoGps(9600);
      if(fallbackEnviado) {
        delay(30);
        iniciarGps(9600);
        bool fallbackAck=esperarAckUbx(0x06,0x00,900);
        if(fallbackAck || detectarGpsBaud(9600,1400))gpsCurrentBaud=9600;
        else iniciarGps(baudDetectado);
      } else if(baudDetectado==9600)iniciarGps(9600);
      Monitor.printf("GPS: no confirmo 115200 baud; fallback en %lu baud.\n",(unsigned long)gpsCurrentBaud);
    } else {
      gpsCurrentBaud = 115200;
      Monitor.println("GPS: UART configurada a 115200 baud.");
    }
  } else {
    Monitor.println("GPS: no se pudo enviar CFG-PRT; manteniendo el baud detectado.");
  }
  for (uint8_t i = 0; i < sizeof(GPS_BAUDS) / sizeof(GPS_BAUDS[0]); ++i) {
    if (GPS_BAUDS[i] == gpsCurrentBaud) gpsBaudIndex = i;
  }

  uint8_t rate[] = {100, 0, 1, 0, 1, 0};
  Monitor.printf("GPS: CFG-RATE %s\n", configurarGps(0x06, 0x08, rate, sizeof(rate)) ? "ACK" : "sin ACK");
  uint8_t nav5[36] = {};
  nav5[0] = 0x05; nav5[2] = 4; nav5[3] = 3;
  Monitor.printf("GPS: CFG-NAV5 Automotive %s\n", configurarGps(0x06, 0x24, nav5, sizeof(nav5)) ? "ACK" : "sin ACK");
  uint8_t sbas[] = {1, 3, 3, 0, 0, 0, 0, 0};
  Monitor.printf("GPS: CFG-SBAS EGNOS %s\n", configurarGps(0x06, 0x16, sbas, sizeof(sbas)) ? "ACK" : "no compatible o sin ACK");
  uint8_t gnss[60] = {};
  gnss[0] = 0; gnss[1] = 0; gnss[2] = 0; gnss[3] = 7;
  const uint8_t bloques[7][8] = {
    {0, 8, 16, 0, 1, 0, 0, 0}, {1, 1, 3, 0, 1, 0, 0, 0},
    {2, 4, 8, 0, 1, 0, 0, 0}, {3, 0, 8, 0, 0, 0, 0, 0},
    {4, 0, 8, 0, 0, 0, 0, 0}, {5, 0, 3, 0, 0, 0, 0, 0},
    {6, 8, 14, 0, 1, 0, 0, 0}
  };
  memcpy(gnss + 4, bloques, sizeof(bloques));
  Monitor.printf("GPS: CFG-GNSS GPS/Galileo/GLONASS %s\n",
    configurarGps(0x06, 0x3E, gnss, sizeof(gnss)) ? "ACK" : "no compatible o sin ACK");
  Monitor.printf("GPS: NAV-PVT 10 Hz %s\n", configurarMensajeGps(0x01, 0x07, 1) ? "ACK" : "no compatible; se usara NMEA");
  Monitor.printf("GPS: NAV-DOP 10 Hz %s\n", configurarMensajeGps(0x01, 0x04, 1) ? "ACK" : "sin ACK; HDOP por NMEA");
  Monitor.printf("GPS: NAV-POSLLH 10 Hz %s\n", configurarMensajeGps(0x01, 0x02, 1) ? "ACK" : "sin ACK; posicion PVT/NMEA");
  Monitor.printf("GPS: RMC/GGA 10 Hz %s/%s\n",
    configurarMensajeGps(0xF0, 0x04, 1) ? "ACK" : "sin ACK",
    configurarMensajeGps(0xF0, 0x00, 1) ? "ACK" : "sin ACK");
}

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
    iniciarGps(GPS_BAUDS[gpsBaudIndex]);
    gpsRestartAt = now;
    haveGpsBytes = false;
    lastGpsByteAt = 0;
    Monitor.printf("GPS: reinicio automático a %lu baud\n", (unsigned long)GPS_BAUDS[gpsBaudIndex]);
  }
  while (gpsSerial.available()) {
    uint8_t byte = (uint8_t)gpsSerial.read();
    lastGpsByteAt = millis();
    haveGpsBytes = true;
    feedUbx(byte);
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
  Monitor.printf("SRXL2 GPIO3 RX: 115200 baud tramas=%lu CH1 gas raw=%u acelerador/freno=%d%%\n",
    (unsigned long)srxl2ValidFrames, (unsigned)srxl2RawThrottle, srxl2ThrottleValue(now));
  Monitor.printf("SRXL2 canales: cmd=0x%02X mask=0x%08lX", srxl2LastCommand,
    (unsigned long)srxl2ChannelMask);
  if (srxl2LastCommand == SRXL2_CHANNEL_CMD) {
    for (uint8_t channel = 0; channel < 32; ++channel) {
      if (srxl2ChannelMask & ((uint32_t)1 << channel))
        Monitor.printf(" CH%u=%u", channel + 1, (unsigned)srxl2ChannelRaw[channel]);
    }
  }
  Monitor.println();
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

  Monitor.printf("GPS GPIO6 RX / GPIO7 TX: %lu baud bytes=%lu checksum_ok=%lu checksum_error=%lu fix=%lu overflow=%lu tipo=%s\n",
    (unsigned long)gpsCurrentBaud,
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
    Monitor.printf("GPS actual: lat=%.7f lon=%.7f\n", gps.location.lat(), gps.location.lng());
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
  sample.g = srxl2ThrottleValue(now);
  sample.fb = frontBrakeValue(sample.g);
  bool attitudeValid = haveAttitude && (uint32_t)(now - attitudeAt) <= SENSOR_TIMEOUT_MS;
  bool accelValid = haveAccel && (uint32_t)(now - accelAt) <= SENSOR_TIMEOUT_MS;
  bool gyroValid = haveGyro && (uint32_t)(now - gyroAt) <= SENSOR_TIMEOUT_MS;
  sample.roll = attitudeValid ? attitudeRoll - (manualTareSet ? manualRollOffset : 0) : MISSING;
  sample.pitch = attitudeValid ? attitudePitch - (manualTareSet ? manualPitchOffset : 0) : MISSING;
  sample.gx = accelValid ? accelX : MISSING;
  sample.gy = accelValid ? accelY : MISSING;
  sample.gz = accelValid ? accelZ : MISSING;
  sample.rx = gyroValid ? gyroX : MISSING;
  sample.ry = gyroValid ? gyroY : MISSING;
  sample.yaw = gyroValid ? gyroZ : MISSING;
  uint32_t edadPvt = (uint32_t)(millis() - gpsPvtAt);
  bool pvtActual = gpsPvtFix && gpsPvtAt && edadPvt <= 1500;
  bool ubxPosActual = ubxPositionValid && ubxPositionAt && (uint32_t)(millis() - ubxPositionAt) <= 1500;
  bool nmeaActual = gps.location.isValid() && gps.location.age() <= GPS_TIMEOUT_MS;
  bool gpsValid = pvtActual || nmeaActual;
  sample.sats = pvtActual ? gpsPvtSatellites :
    (haveGpsBytes && (uint32_t)(millis() - lastGpsByteAt) <= GPS_TIMEOUT_MS &&
      gps.satellites.isValid() ? (int)gps.satellites.value() : -1);
  sample.spd = pvtActual ? gpsPvtSpeedKmh :
    (nmeaActual && gps.speed.isValid() && gps.speed.age() <= GPS_TIMEOUT_MS ? gps.speed.kmph() : MISSING);
  sample.lat = gpsValid ? (pvtActual ? gpsPvtLatitude :
    (ubxPosActual ? ubxLatitude : gps.location.lat())) : MISSING;
  sample.lon = gpsValid ? (pvtActual ? gpsPvtLongitude :
    (ubxPosActual ? ubxLongitude : gps.location.lng())) : MISSING;
  sample.hdg = pvtActual && gpsPvtHeading != MISSING ? gpsPvtHeading :
    (gps.speed.isValid() && gps.speed.age() <= GPS_TIMEOUT_MS && gps.speed.kmph() >= 2.0 &&
      gps.course.isValid() && gps.course.age() <= GPS_TIMEOUT_MS ? gps.course.deg() :
      (attitudeValid ? attitudeHeading : MISSING));
  sample.hdop = gpsDopAt && (uint32_t)(millis() - gpsDopAt) <= GPS_TIMEOUT_MS ? gpsHdop :
    (gps.hdop.isValid() && gps.hdop.age() <= GPS_TIMEOUT_MS ? (float)gps.hdop.hdop() / 100.0f : MISSING);
  sample.gpsFixFresh = pvtActual || (gps.location.isValid() && gps.location.age() <= 1500 &&
    gps.satellites.isValid() && gps.satellites.age() <= 1500 && sample.sats >= 5);
  uint32_t edadUtc = (uint32_t)(millis() - gpsPvtAt);
  if (gpsUtcSynced && pvtActual && edadUtc <= 1500) {
    sample.gpsTs = gpsEpochAtReception + ((uint64_t)(esp_timer_get_time() / 1000) - gpsMonotonicAtReception);
    sample.gpsTimeValid = true;
  } else if (gps.date.isValid() && gps.time.isValid() &&
      gps.date.age() <= GPS_TIMEOUT_MS && gps.time.age() <= GPS_TIMEOUT_MS) {
    sample.gpsTs = utcMillis(gps.date.year(), gps.date.month(), gps.date.day(),
      gps.time.hour(), gps.time.minute(), gps.time.second(),
      (int32_t)gps.time.centisecond() * 10000000L);
    sample.gpsTimeValid = sample.gpsTs > 0;
  }
  if (!sample.gpsTimeValid && gpsUtcSynced && gpsPvtAt &&
      (uint32_t)(millis() - gpsPvtAt) <= GPS_TIMEOUT_MS) {
    uint64_t elapsed = (uint64_t)(esp_timer_get_time() / 1000) - gpsMonotonicAtReception;
    sample.gpsTs = gpsEpochAtReception + elapsed;
    sample.gpsTimeValid = true;
  }
  sample.buffered = buffered;
  return sample;
}

static bool jsonNumber(const char *json, const char *key, double &number) {
  char quotedKey[32];
  int keyLength = snprintf(quotedKey, sizeof(quotedKey), "\"%s\"", key);
  if (keyLength < 0 || (size_t)keyLength >= sizeof(quotedKey)) return false;
  const char *position = strstr(json, quotedKey);
  if (!position || !(position = strchr(position + keyLength, ':'))) return false;
  char *end = nullptr;
  number = strtod(position + 1, &end);
  return end != position + 1 && isfinite(number) &&
    (*end == '\0' || *end == ',' || *end == '}' || *end == ' ' || *end == '\r' || *end == '\n');
}

static bool jsonCommandIs(const char *json, const char *command) {
  const char *position = strstr(json, "\"cmd\"");
  if (!position || !(position = strchr(position, ':'))) return false;
  ++position;
  while (*position == ' ' || *position == '\t') ++position;
  if (*position++ != '"') return false;
  return strncmp(position, command, strlen(command)) == 0 &&
    position[strlen(command)] == '"';
}

static void loadRecorderStorage() {
  recorderReady = telemetryPrefs.begin("mxtelemetry", false);
  if (!recorderReady) {
    Monitor.println("Caja negra: no se pudo abrir Preferences.");
    return;
  }
  if (telemetryPrefs.getBytesLength("track") == sizeof(trackConfig))
    telemetryPrefs.getBytes("track", &trackConfig, sizeof(trackConfig));
  if (trackConfig.version != 1) trackConfig = {};
  if (telemetryPrefs.getBytesLength("events") == sizeof(recorderRecords)) {
    telemetryPrefs.getBytes("events", recorderRecords, sizeof(recorderRecords));
    recorderHead = telemetryPrefs.getUInt("head", 0) % RECORDER_CAPACITY;
    recorderCount = telemetryPrefs.getUInt("count", 0);
    if (recorderCount > RECORDER_CAPACITY) recorderCount = RECORDER_CAPACITY;
    recorderSequence = telemetryPrefs.getUInt("seq", 0);
    recorderAckSequence = telemetryPrefs.getUInt("ack", 0);
  }
  Monitor.printf("Caja negra: restauradas %u/50 vueltas/eventos; ACK=%lu; meta=%s.\n",
    (unsigned)recorderCount, (unsigned long)recorderAckSequence,
    trackConfig.meta.valid ? "activa" : "sin configurar");
}

static void persistRecorder() {
  if (!recorderReady) return;
  bool saved = telemetryPrefs.putBytes("events", recorderRecords, sizeof(recorderRecords)) == sizeof(recorderRecords);
  saved = telemetryPrefs.putUInt("head", (uint32_t)recorderHead) > 0 && saved;
  saved = telemetryPrefs.putUInt("count", (uint32_t)recorderCount) > 0 && saved;
  saved = telemetryPrefs.putUInt("seq", recorderSequence) > 0 && saved;
  if (!saved) Monitor.println("Caja negra: fallo al persistir vueltas/eventos.");
}

static size_t guardarEvento(RecorderRecord record) {
  record.seq = ++recorderSequence;
  recorderRecords[recorderHead] = record;
  size_t writtenAt = recorderHead;
  recorderHead = (recorderHead + 1) % RECORDER_CAPACITY;
  if (recorderCount < RECORDER_CAPACITY) ++recorderCount;
  persistRecorder();
  return writtenAt;
}

static const RecorderRecord *siguienteEventoPendiente() {
  size_t first = (recorderHead + RECORDER_CAPACITY - recorderCount) % RECORDER_CAPACITY;
  for (size_t i = 0; i < recorderCount; ++i) {
    const RecorderRecord &record = recorderRecords[(first + i) % RECORDER_CAPACITY];
    if (record.seq > recorderAckSequence) return &record;
  }
  return nullptr;
}

static bool lineaValida(const GpsLine &line) {
  return line.valid && isfinite(line.lat) && isfinite(line.lon) &&
    fabs(line.lat) <= 90 && fabs(line.lon) <= 180 &&
    isfinite(line.heading) && line.heading >= 0 && line.heading <= 360 &&
    isfinite(line.width) && line.width >= 0.5f && line.width <= 100.0f;
}

static bool aplicarConfiguracionPista(const char *json) {
  TrackConfig nueva = {};
  double lat, lon, heading, width;
  if (!jsonNumber(json, "latMeta", lat) || !jsonNumber(json, "lonMeta", lon) ||
      !jsonNumber(json, "rumboMeta", heading) || !jsonNumber(json, "anchoMetaMetros", width) ||
      fabs(lat) > 90 || fabs(lon) > 180 || heading < 0 || heading > 360 || width < 0.5 || width > 100) {
    Monitor.println("GPS meta: comando incompleto o fuera de rango.");
    return false;
  }
  nueva.version = 1;
  nueva.meta = {lat, lon, (float)heading, (float)width, true};
  const char *keys[2][3] = {{"latS1", "lonS1", "rumboS1"}, {"latS2", "lonS2", "rumboS2"}};
  GpsLine *lines[2] = {&nueva.sector1, &nueva.sector2};
  for (size_t i = 0; i < 2; ++i) {
    double values[3];
    bool present[3];
    for (size_t j = 0; j < 3; ++j) present[j] = jsonNumber(json, keys[i][j], values[j]);
    bool any = present[0] || present[1] || present[2];
    if (any && (!present[0] || !present[1] || !present[2] ||
        fabs(values[0]) > 90 || fabs(values[1]) > 180 || values[2] < 0 || values[2] > 360)) {
      Monitor.println("GPS meta: configuracion incompleta o invalida de sector.");
      return false;
    }
    if (any) *lines[i] = {values[0], values[1], (float)values[2], (float)width, true};
  }
  if (!recorderReady || telemetryPrefs.putBytes("track", &nueva, sizeof(nueva)) != sizeof(nueva)) {
    Monitor.println("GPS meta: error guardando geometria en Preferences.");
    return false;
  }
  trackConfig = nueva;
  previousTrackSampleValid = false;
  lapActive = false;
  lastMetaCrossTs = lapStartTs = sector1CrossTs = sector2CrossTs = 0;
  Monitor.printf("GPS meta guardada: %.7f, %.7f rumbo %.1f ancho %.2f m.\n",
    lat, lon, heading, width);
  return true;
}

static void procesarComandoRx() {
  char command[sizeof(rxCommand)];
  portENTER_CRITICAL(&commandMux);
  if (!rxCommandPending) {
    portEXIT_CRITICAL(&commandMux);
    return;
  }
  memcpy(command, rxCommand, sizeof(command));
  rxCommandPending = false;
  portEXIT_CRITICAL(&commandMux);

  if (jsonCommandIs(command, "track") || jsonCommandIs(command, "meta")) {
    aplicarConfiguracionPista(command);
  } else if (jsonCommandIs(command, "ack")) {
    double sequence;
    if (jsonNumber(command, "lapSeq", sequence) && sequence >= recorderAckSequence &&
        sequence <= recorderSequence && floor(sequence) == sequence) {
      recorderAckSequence = (uint32_t)sequence;
      if (recorderReady && !telemetryPrefs.putUInt("ack", recorderAckSequence))
        Monitor.println("ACK: no se pudo persistir la confirmacion.");
    } else Monitor.println("ACK: lapSeq invalido o fuera del rango guardado.");
  } else if (jsonCommandIs(command, "tara")) {
    uint32_t now = millis();
    if (!haveAttitude || (uint32_t)(now - attitudeAt) > SENSOR_TIMEOUT_MS ||
        attitudeRoll == MISSING || attitudePitch == MISSING) {
      Monitor.println("Tara manual rechazada: falta actitud CC3D reciente.");
    } else {
      manualRollOffset = attitudeRoll;
      manualPitchOffset = attitudePitch;
      manualTareSet = true;
      Monitor.println("Tara manual aplicada; no se ejecuta al arrancar.");
    }
  } else Monitor.println("RX BLE: comando no reconocido.");
}

static double productoCruz(double ax, double ay, double bx, double by) {
  return ax * by - ay * bx;
}

static bool rumboCompatible(float actual, float esperado) {
  if (!isfinite(actual) || actual == MISSING) return false;
  float diferencia = fabsf(actual - esperado);
  if (diferencia > 180.0f) diferencia = 360.0f - diferencia;
  return diferencia <= 35.0f;
}

static bool interseccionGps(const Sample &anterior, const Sample &actual,
    const GpsLine &line, uint64_t &timestamp, double &latitude, double &longitude) {
  if (!lineaValida(line) || !anterior.gpsTimeValid || !actual.gpsTimeValid ||
      actual.gpsTs <= anterior.gpsTs || anterior.sats < 5 || actual.sats < 5 ||
      actual.gpsTs - anterior.gpsTs > 300 || anterior.spd <= 5.0f || actual.spd <= 5.0f ||
      !rumboCompatible(anterior.hdg, line.heading) || !rumboCompatible(actual.hdg, line.heading))
    return false;
  const double radians = line.heading * 0.017453292519943295;
  const double cosLatitude = cos(line.lat * 0.017453292519943295);
  const double px = (anterior.lon - line.lon) * 111320.0 * cosLatitude;
  const double py = (anterior.lat - line.lat) * 110540.0;
  const double qx = (actual.lon - line.lon) * 111320.0 * cosLatitude;
  const double qy = (actual.lat - line.lat) * 110540.0;
  const double nx = cos(radians), ny = -sin(radians);
  const double cx = nx * line.width * 0.5, cy = ny * line.width * 0.5;
  const double sx = -2.0 * cx, sy = -2.0 * cy;
  const double rx = qx - px, ry = qy - py;
  const double denominator = productoCruz(rx, ry, sx, sy);
  if (fabs(denominator) < 1e-9) return false;
  const double t = productoCruz(cx - px, cy - py, sx, sy) / denominator;
  const double u = productoCruz(cx - px, cy - py, rx, ry) / denominator;
  if (t < 0 || t > 1 || u < 0 || u > 1) return false;
  timestamp = anterior.gpsTs + (uint64_t)llround(t * (actual.gpsTs - anterior.gpsTs));
  latitude = anterior.lat + t * (actual.lat - anterior.lat);
  longitude = anterior.lon + t * (actual.lon - anterior.lon);
  return true;
}

static void resetActiveLap(uint64_t start) {
  activeLap = {};
  activeLap.rollMaxLeft = 0;
  activeLap.rollMaxRight = 0;
  activeLap.timestampGpsMs = start;
  lapStartTs = start;
  sector1CrossTs = sector2CrossTs = 0;
  lastMetricTs = start;
}

static void updateLapMetrics(const Sample &sample) {
  if (!lapActive) return;
  uint64_t delta = sample.gpsTs > lastMetricTs ? sample.gpsTs - lastMetricTs : 0;
  if (delta > 300) delta = 0;
  if (sample.spd != MISSING && isfinite(sample.spd))
    activeLap.vmaxKmh = fmaxf(activeLap.vmaxKmh, sample.spd);
  if (sample.roll != MISSING && isfinite(sample.roll)) {
    if (sample.roll < 0) activeLap.rollMaxLeft = fmaxf(activeLap.rollMaxLeft, -sample.roll);
    else activeLap.rollMaxRight = fmaxf(activeLap.rollMaxRight, sample.roll);
  }
  if (sample.gx != MISSING && isfinite(sample.gx)) {
    activeLap.brakingMaxG = fmaxf(activeLap.brakingMaxG, -sample.gx);
    activeLap.accelerationMaxG = fmaxf(activeLap.accelerationMaxG, sample.gx);
  }
  if (delta && sample.g > 85) activeLap.fullThrottleMs += (uint32_t)delta;
  if (delta && ((sample.g != -999 && sample.g < 0) || sample.fb > 0))
    activeLap.brakingMs += (uint32_t)delta;
  lastMetricTs = sample.gpsTs;
}

static void guardarEventoSector(uint8_t sector, uint64_t timestamp, uint32_t segmentMs,
    double latitude, double longitude) {
  RecorderRecord event = activeLap;
  event.kind = 2;
  event.sector = sector;
  event.timestampGpsMs = timestamp;
  event.lapMs = 0;
  event.sector1Ms = sector == 1 ? segmentMs : activeLap.sector1Ms;
  event.sector2Ms = sector == 2 ? segmentMs : activeLap.sector2Ms;
  event.sector3Ms = 0;
  event.lat = latitude;
  event.lon = longitude;
  guardarEvento(event);
}

static void registrarCaida(uint64_t timestamp, const Sample &sample) {
  if (fallActive) return;
  RecorderRecord event = {};
  event.kind = 3;
  event.timestampGpsMs = timestamp;
  event.lat = sample.lat;
  event.lon = sample.lon;
  currentFallRecord = guardarEvento(event);
  fallActive = true;
  rollFallRecordedUntilRecovery = true;
  Monitor.printf("CAIDA registrada GPS %.7f, %.7f.\n", sample.lat, sample.lon);
}

static void finalizarCaida(uint64_t timestamp) {
  if (!fallActive || currentFallRecord >= RECORDER_CAPACITY) return;
  RecorderRecord &event = recorderRecords[currentFallRecord];
  if (timestamp > fallStartedTs) event.timeLostMs = (uint32_t)min((uint64_t)UINT32_MAX, timestamp - fallStartedTs);
  persistRecorder();
  fallActive = false;
  fallStartedTs = impactStartedTs = impactStoppedTs = 0;
}

static void procesarCrucesGps(const Sample &sample) {
  updateLapMetrics(sample);
  bool posicionValida = sample.gpsFixFresh && sample.gpsTimeValid &&
    sample.lat != MISSING && sample.lon != MISSING &&
    isfinite(sample.lat) && isfinite(sample.lon) && sample.sats >= 5;
  if (previousTrackSampleValid && posicionValida && lineaValida(trackConfig.meta)) {
    uint64_t cruzaMeta = 0, cruzaS1 = 0, cruzaS2 = 0;
    double latMeta = 0, lonMeta = 0, latS1 = 0, lonS1 = 0, latS2 = 0, lonS2 = 0;
    bool meta = interseccionGps(previousTrackSample, sample, trackConfig.meta, cruzaMeta, latMeta, lonMeta);
    bool s1 = lapActive && !sector1CrossTs &&
      interseccionGps(previousTrackSample, sample, trackConfig.sector1, cruzaS1, latS1, lonS1);
    bool s2 = lapActive && sector1CrossTs && !sector2CrossTs &&
      interseccionGps(previousTrackSample, sample, trackConfig.sector2, cruzaS2, latS2, lonS2);
    if (s1 && cruzaS1 > lapStartTs + 1000) {
      sector1CrossTs = cruzaS1;
      activeLap.sector1Ms = (uint32_t)(cruzaS1 - lapStartTs);
      guardarEventoSector(1, cruzaS1, activeLap.sector1Ms, latS1, lonS1);
    }
    if (s2 && cruzaS2 > sector1CrossTs) {
      sector2CrossTs = cruzaS2;
      activeLap.sector2Ms = (uint32_t)(cruzaS2 - sector1CrossTs);
      guardarEventoSector(2, cruzaS2, activeLap.sector2Ms, latS2, lonS2);
    }
    if (meta && (!lastMetaCrossTs || cruzaMeta >= lastMetaCrossTs + 8000)) {
      if (!lapActive) {
        lapActive = true;
        resetActiveLap(cruzaMeta);
      } else if (cruzaMeta > lapStartTs) {
        activeLap.kind = 1;
        activeLap.sector = 0;
        activeLap.timestampGpsMs = cruzaMeta;
        activeLap.lapMs = (uint32_t)(cruzaMeta - lapStartTs);
        activeLap.sector3Ms = sector2CrossTs && cruzaMeta > sector2CrossTs ?
          (uint32_t)(cruzaMeta - sector2CrossTs) : 0;
        activeLap.fullThrottlePct = activeLap.lapMs ?
          fminf(100.0f, activeLap.fullThrottleMs * 100.0f / activeLap.lapMs) : 0;
        activeLap.lat = latMeta;
        activeLap.lon = lonMeta;
        guardarEvento(activeLap);
        Monitor.printf("Vuelta GPS #%lu: %lu ms Vmax %.1f km/h.\n",
          (unsigned long)recorderSequence, (unsigned long)activeLap.lapMs, activeLap.vmaxKmh);
        resetActiveLap(cruzaMeta);
      }
      lastMetaCrossTs = cruzaMeta;
    }
  }
  if (sample.roll != MISSING && fabsf(sample.roll) < 35.0f) rollFallRecordedUntilRecovery = false;
  if (posicionValida && sample.roll != MISSING && fabsf(sample.roll) > 70.0f) {
    if (!rollHighSinceTs) rollHighSinceTs = sample.gpsTs;
    if (sample.gpsTs >= rollHighSinceTs + 1200 && !fallActive && !rollFallRecordedUntilRecovery) {
      fallStartedTs = rollHighSinceTs;
      registrarCaida(sample.gpsTs, sample);
    }
  } else rollHighSinceTs = 0;

  if (!impactStartedTs && posicionValida && sample.gx != MISSING && sample.gy != MISSING &&
      hypotf(sample.gx, sample.gy) >= 3.0f) impactStartedTs = sample.gpsTs;
  if (impactStartedTs && posicionValida && sample.gpsTimeValid &&
      sample.spd != MISSING && sample.spd < 1.0f) {
    if (!impactStoppedTs) impactStoppedTs = sample.gpsTs;
    if (sample.gpsTs >= impactStoppedTs + 1200 && sample.gpsTs - impactStartedTs <= 5000) {
      if (!fallActive) {
        fallStartedTs = impactStartedTs;
        registrarCaida(sample.gpsTs, sample);
      }
      impactStartedTs = impactStoppedTs = 0;
    }
  } else if (sample.spd == MISSING || sample.spd >= 1.0f || !sample.gpsTimeValid) {
    impactStoppedTs = 0;
    if (sample.spd != MISSING && sample.spd > 5.0f) impactStartedTs = 0;
  }
  if (impactStartedTs && sample.gpsTimeValid && sample.gpsTs > impactStartedTs + 5000) {
    impactStartedTs = 0;
    impactStoppedTs = 0;
  }
  if (fallActive && sample.gpsTimeValid && sample.spd != MISSING && sample.spd > 5.0f)
    finalizarCaida(sample.gpsTs);

  previousTrackSampleValid = posicionValida;
  if (posicionValida) previousTrackSample = sample;
}

static Sample sending;
static Sample pendingLive;
static bool sendingActive = false, wasSubscribed = false, needLive = false, livePending = false;
static char jsonLine[960];
static size_t jsonLength = 0, jsonOffset = 0;
static uint32_t lastFragmentAt = 0, lastSampleAt = 0;

void beginSending(const Sample &sample) {
  sending = sample;
  int n = snprintf(jsonLine, sizeof(jsonLine),
    "{\"boot\":%lu,\"buf\":%d,\"ts\":%llu,\"gpsTs\":%llu,\"gpsTimeValid\":%s,\"hdop\":%.2f,"
    "\"t1\":-999,\"t2\":-999,\"t3\":-999,\"v\":-999,"
    "\"s\":%d,\"g\":%d,\"fb\":%d,\"roll\":%.2f,\"pitch\":%.2f,\"yaw\":%.2f,"
    "\"gx\":%.3f,\"gy\":%.3f,\"gz\":%.2f,\"rx\":%.1f,\"ry\":%.1f,\"sats\":%d,\"spd\":%.2f,\"lat\":%.7f,\"lon\":%.7f,\"hdg\":%.2f}\n",
    (unsigned long)bootId, sample.buffered ? 1 : 0, (unsigned long long)sample.ts,
    (unsigned long long)sample.gpsTs, sample.gpsTimeValid ? "true" : "false", sample.hdop,
    sample.s, sample.g, sample.fb, sample.roll, sample.pitch, sample.yaw,
    sample.gx, sample.gy, sample.gz, sample.rx, sample.ry, sample.sats, sample.spd, sample.lat, sample.lon, sample.hdg);
  if (n < 0 || (size_t)n >= sizeof(jsonLine)) {
    Monitor.println("BLE JSON encoding failed; sample discarded");
    sendingActive = false;
    return;
  }
  jsonLength = (size_t)n;
  const RecorderRecord *event = siguienteEventoPendiente();
  if (event) {
    const char *kind = event->kind == 1 ? "lap" : event->kind == 2 ? "sector" : "fall";
    size_t baseLength = jsonLength >= 2 ? jsonLength - 2 : 0;
    int extra = snprintf(jsonLine + baseLength, sizeof(jsonLine) - baseLength,
      ",\"event\":{\"kind\":\"%s\",\"lapSeq\":%lu,\"sector\":%u,\"timestampGpsMs\":%llu,"
      "\"tiempoVueltaMs\":%lu,\"tSector1Ms\":%lu,\"tSector2Ms\":%lu,\"tSector3Ms\":%lu,"
      "\"vmaxKmh\":%.2f,\"rollMaxIzq\":%.2f,\"rollMaxDer\":%.2f,\"frenadaMaxG\":%.3f,"
      "\"acelMaxG\":%.3f,\"gasFondoPct\":%.2f,\"msFrenando\":%lu,\"tiempoPerdidoMs\":%lu,"
      "\"lat\":%.7f,\"lon\":%.7f}}\n",
      kind, (unsigned long)event->seq, event->sector, (unsigned long long)event->timestampGpsMs,
      (unsigned long)event->lapMs, (unsigned long)event->sector1Ms, (unsigned long)event->sector2Ms,
      (unsigned long)event->sector3Ms, event->vmaxKmh, event->rollMaxLeft, event->rollMaxRight,
      event->brakingMaxG, event->accelerationMaxG, event->fullThrottlePct,
      (unsigned long)event->brakingMs, (unsigned long)event->timeLostMs, event->lat, event->lon);
    if (extra < 0 || (size_t)extra >= sizeof(jsonLine) - baseLength) {
      Monitor.println("BLE: evento de caja negra excede el paquete disponible.");
      sendingActive = false;
      return;
    }
    jsonLength = baseLength + (size_t)extra;
  }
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
  uint16_t mtu = activeConnHandle != BLE_HS_CONN_HANDLE_NONE && bleServer ?
    bleServer->getPeerMTU(activeConnHandle) : 23;
  size_t maxChunk = mtu > 3 ? mtu - 3 : 20;
  if (maxChunk > 244) maxChunk = 244;
  size_t chunk = remaining < maxChunk ? remaining : maxChunk;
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
  loadRecorderStorage();
  NimBLEDevice::init("METROPOLITANO-BLE");
  NimBLEDevice::setMTU(256);
  if (!NimBLEDevice::setPower(20)) Monitor.println("BLE: no se pudo fijar la potencia maxima solicitada (+20 dBm).");
  bleServer = NimBLEDevice::createServer();
  bleServer->setCallbacks(&serverCallbacks);
  bleServer->advertiseOnDisconnect(true);
  NimBLEService *service = bleServer->createService(SERVICE_UUID);
  txCharacteristic = service->createCharacteristic(TX_UUID, NIMBLE_PROPERTY::NOTIFY);
  txCharacteristic->setCallbacks(&txCallbacks);
  rxCharacteristic = service->createCharacteristic(RX_UUID,
    NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  rxCharacteristic->setCallbacks(&rxCallbacks);
  bleServer->start();
  NimBLEAdvertising *advertising = NimBLEDevice::getAdvertising();
  advertising->setMinInterval(0x20);
  advertising->setMaxInterval(0x30);
  advertising->enableScanResponse(true);
  if (!advertising->addServiceUUID(SERVICE_UUID)) Monitor.println("BLE: service advertising failed");
  if (!advertising->setName("METROPOLITANO-BLE")) Monitor.println("BLE: advertising name failed");
  if (!advertising->start()) Monitor.println("BLE: advertising failed");

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, HIGH);
  for (size_t i = 0; i < PWM_CHANNEL_COUNT; ++i) {
    pulses[i].pin = PWM_PINS[i];
    pinMode(PWM_PINS[i], INPUT_PULLUP);
    attachInterruptArg(digitalPinToInterrupt(PWM_PINS[i]), pulseEdge, &pulses[i], CHANGE);
  }
  if (Serial0.setRxBufferSize(512) < 512) Monitor.println("SRXL2: no se pudo ampliar buffer UART");
  Serial0.begin(SRXL2_BAUD, SERIAL_8N1, SRXL2_RX_PIN, -1, false);
  if (!Serial0) Monitor.println("SRXL2: error al iniciar UART0 RX en GPIO3");
  gpsBaudIndex = 1;
  iniciarGps(9600);
  gpsRestartAt = millis();
  if (!gpsSerial || !gpsSerial.isListening()) Monitor.println("GPS: error al iniciar SoftwareSerial en GPIO6/7");
  configurarReceptorGps();
  gpsRestartAt = millis();
  if (Serial1.setRxBufferSize(2048) < 2048) Monitor.println("CC3D: no se pudo ampliar buffer UART");
  Serial1.begin(baudRate, SERIAL_8N1, 20, 21);
  if (!Serial1) Monitor.println("CC3D: error al iniciar Serial1 en GPIO20/21");
  baudStarted = millis();
  lastSampleAt = millis();
  Monitor.println("METROPOLITANO-BLE ready");
  Monitor.println("SRXL2 en GPIO3 RX 115200, CH1=acelerador/freno; Direccion GPIO2 y freno delantero GPIO4 por PWM.");
  Monitor.println("GPS: UBX auto-configuracion; muestreo 10 Hz. Tara IMU exclusivamente manual desde la app.");
  Monitor.println("Diagnostico cada 5 segundos; Monitor USB 115200 baud.");
}

void loop() {
  uint32_t now = millis();
  serviceSrxl2(now);
  serviceGps();
  serviceCc3d(now);
  procesarComandoRx();
  if ((uint32_t)(now - lastSampleAt) >= SAMPLE_MS) {
    lastSampleAt = now;
    Sample sample = captureSample(now, !subscribed);
    procesarCrucesGps(sample);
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
