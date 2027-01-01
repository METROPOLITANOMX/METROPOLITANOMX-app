/*
 * METROPOLITANO telemetry: ESP32-C3, ESP32 core 3.1.x,
 * NimBLE-Arduino 2.x, TinyGPSPlus and EspSoftwareSerial.
 *
 * MPU I2C: SDA GPIO8, SCL GPIO9 at 400 kHz. GPS UART: TX -> GPIO6,
 * RX -> GPIO7. SRXL2 channel data RX -> GPIO3 at 115200 baud,
 * steering PWM -> GPIO2, front-brake PWM -> GPIO4, piezo -> GPIO10.
 * All signals must be 3.3 V and share ground.
 */
#include <Arduino.h>
#include <NimBLEDevice.h>
#include <Preferences.h>
#include <LittleFS.h>
#include <TinyGPSPlus.h>
#include <SoftwareSerial.h>
#include <Wire.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <DNSServer.h>
#include <WebServer.h>
#include <esp_wifi.h>
#include <string>
#include <esp_random.h>
#include <esp_timer.h>
#include <math.h>
struct Sample;
struct RecorderRecord;
struct BlackboxTransfer;
#if ARDUINO_USB_CDC_ON_BOOT
#define Monitor Serial
#else
#include <HWCDC.h>
static HWCDC Monitor;
#endif

static const char *SERVICE_UUID = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
static const char *RX_UUID = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
static const char *TX_UUID = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
static const uint8_t MPU_ADDRESS = 0x68;
static uint8_t mpuAddress = MPU_ADDRESS;
static const uint8_t MPU_SDA_PIN = 8, MPU_SCL_PIN = 9;
static const uint8_t BUZZER_PIN = 10;
static const uint8_t LED_RED_PIN = 0, LED_GREEN_PIN = 1;
static const char *WIFI_DEFAULT_SSID = "Richi";
static const uint32_t MPU_SAMPLE_US = 10000;
static const uint32_t MPU_DLPF_HZ = 42;
static const uint8_t PWM_PINS[] = {2, 4};
static const size_t PWM_CHANNEL_COUNT = sizeof(PWM_PINS) / sizeof(PWM_PINS[0]);
static const uint32_t SAMPLE_MS = 100;
static const uint32_t WIFI_LIVE_MS = 600;
static const uint32_t WIFI_COMMAND_MS = 4000;
static const uint32_t WIFI_RETRY_MS = 10000;
static const uint32_t WIFI_PUBLISH_LEASE_MS = 60000;
static const uint32_t FIREBASE_TIMEOUT_MS = 5000;
static const uint32_t FIREBASE_MIN_REQUEST_GAP_MS = 100;
static const char *FIREBASE_ROOT = "https://metropolitano2-fb8ff-default-rtdb.europe-west1.firebasedatabase.app/mx_pro";
static const char GTS_ROOT_R1[] =
  "-----BEGIN CERTIFICATE-----\n"
  "MIIFVzCCAz+gAwIBAgINAgPlk28xsBNJiGuiFzANBgkqhkiG9w0BAQwFADBHMQsw\n"
  "CQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEU\n"
  "MBIGA1UEAxMLR1RTIFJvb3QgUjEwHhcNMTYwNjIyMDAwMDAwWhcNMzYwNjIyMDAw\n"
  "MDAwWjBHMQswCQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZp\n"
  "Y2VzIExMQzEUMBIGA1UEAxMLR1RTIFJvb3QgUjEwggIiMA0GCSqGSIb3DQEBAQUA\n"
  "A4ICDwAwggIKAoICAQC2EQKLHuOhd5s73L+UPreVp0A8of2C+X0yBoJx9vaMf/vo\n"
  "27xqLpeXo4xL+Sv2sfnOhB2x+cWX3u+58qPpvBKJXqeqUqv4IyfLpLGcY9vXmX7w\n"
  "Cl7raKb0xlpHDU0QM+NOsROjyBhsS+z8CZDfnWQpJSMHobTSPS5g4M/SCYe7zUjw\n"
  "TcLCeoiKu7rPWRnWr4+wB7CeMfGCwcDfLqZtbBkOtdh+JhpFAz2weaSUKK0Pfybl\n"
  "qAj+lug8aJRT7oM6iCsVlgmy4HqMLnXWnOunVmSPlk9orj2XwoSPwLxAwAtcvfaH\n"
  "szVsrBhQf4TgTM2S0yDpM7xSma8ytSmzJSq0SPly4cpk9+aCEI3oncKKiPo4Zor8\n"
  "Y/kB+Xj9e1x3+naH+uzfsQ55lVe0vSbv1gHR6xYKu44LtcXFilWr06zqkUspzBmk\n"
  "MiVOKvFlRNACzqrOSbTqn3yDsEB750Orp2yjj32JgfpMpf/VjsPOS+C12LOORc92\n"
  "wO1AK/1TD7Cn1TsNsYqiA94xrcx36m97PtbfkSIS5r762DL8EGMUUXLeXdYWk70p\n"
  "aDPvOmbsB4om3xPXV2V4J95eSRQAogB/mqghtqmxlbCluQ0WEdrHbEg8QOB+DVrN\n"
  "VjzRlwW5y0vtOUucxD/SVRNuJLDWcfr0wbrM7Rv1/oFB2ACYPTrIrnqYNxgFlQID\n"
  "AQABo0IwQDAOBgNVHQ8BAf8EBAMCAYYwDwYDVR0TAQH/BAUwAwEB/zAdBgNVHQ4E\n"
  "FgQU5K8rJnEaK0gnhS9SZizv8IkTcT4wDQYJKoZIhvcNAQEMBQADggIBAJ+qQibb\n"
  "C5u+/x6Wki4+omVKapi6Ist9wTrYggoGxval3sBOh2Z5ofmmWJyq+bXmYOfg6LEe\n"
  "QkEzCzc9zolwFcq1JKjPa7XSQCGYzyI0zzvFIoTgxQ6KfF2I5DUkzps+GlQebtuy\n"
  "h6f88/qBVRRiClmpIgUxPoLW7ttXNLwzldMXG+gnoot7TiYaelpkttGsN/H9oPM4\n"
  "7HLwEXWdyzRSjeZ2axfG34arJ45JK3VmgRAhpuo+9K4l/3wV3s6MJT/KYnAK9y8J\n"
  "ZgfIPxz88NtFMN9iiMG1D53Dn0reWVlHxYciNuaCp+0KueIHoI17eko8cdLiA6Ef\n"
  "MgfdG+RCzgwARWGAtQsgWSl4vflVy2PFPEz0tv/bal8xa5meLMFrUKTX5hgUvYU/\n"
  "Z6tGn6D/Qqc6f1zLXbBwHSs09dR2CQzreExZBfMzQsNhFRAbd03OIozUhfJFfbdT\n"
  "6u9AWpQKXCBfTkBdYiJ23//OYb2MI3jSNwLgjt7RETeJ9r/tSQdirpLsQBqvFAnZ\n"
  "0E6yove+7u7Y/9waLd64NnHi/Hm3lCXRSHNboTXns5lndcEZOitHTtNCjv0xyBZm\n"
  "2tIMPNuzjsmhDYAPexZ3FL//2wmUspO8IFgV6dtxQ/PeEMMA3KgqlbbC1j+Qa3bb\n"
  "bP6MvPJwNQzcmRk13NfIRmPVNnGuV/u3gm3c\n"
  "-----END CERTIFICATE-----\n";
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
static const uint8_t SRXL2_THROTTLE_CHANNEL = 1;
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
static uint32_t srxl2RxBytes = 0, srxl2BadCrc = 0, srxl2BadFrame = 0;
static uint16_t srxl2RawThrottle = 0;
static uint16_t srxl2ChannelRaw[32] = {};
static uint32_t srxl2ChannelMask = 0;
static int srxl2Throttle = -999;
static bool srxl2HasThrottle = false;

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
  if (channel == 1) return constrain((int)(((int32_t)width - 1000) / 10), 0, 100);
  return constrain((int)((width - 1500L) / 5), -100, 100);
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
      frame[1] != SRXL2_CONTROL_PACKET || frame[2] != length) {
    ++srxl2BadFrame;
    return false;
  }
  uint16_t crc = srxl2Crc16(frame, length);
  if ((((uint16_t)frame[length - 2] << 8) | frame[length - 1]) != crc) {
    ++srxl2BadCrc;
    return false;
  }
  uint8_t command = frame[3];
  if (command != SRXL2_CHANNEL_CMD && command != SRXL2_FAILSAFE_CMD) {
    ++srxl2BadFrame;
    return false;
  }

  uint32_t channelMask = srxl2ReadU32(frame + 8);
  uint8_t channelCount = 0;
  for (uint8_t channel = 0; channel < 32; ++channel)
    if (channelMask & ((uint32_t)1 << channel)) ++channelCount;
  if (length != (uint8_t)(14 + 2 * channelCount)) {
    ++srxl2BadFrame;
    return false;
  }
  srxl2ChannelMask = channelMask;
  memset(srxl2ChannelRaw, 0, sizeof(srxl2ChannelRaw));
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
      int32_t delta = (int32_t)raw - 32768;
      if (SRXL2_THROTTLE_INVERTED) delta = -delta;
      if (delta >= -327 && delta <= 327) delta = 0;
      srxl2Throttle = delta >= 0 ?
        (int)(delta * 100 / 32767) : (int)(delta * 100 / 32768);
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
  uint8_t bytesRead = 0;
  while (Serial0.available() && bytesRead < 64) {
    ++bytesRead;
    int byte = Serial0.read();
    if (byte >= 0) {
      ++srxl2RxBytes;
      srxl2ReceiveByte((uint8_t)byte, now);
    }
  }
}

int srxl2ThrottleValue(uint32_t now) {
  return srxl2HasThrottle && (uint32_t)(now - srxl2LastThrottleAt) <= SRXL2_TIMEOUT_MS ?
    srxl2Throttle : -999;
}

enum HwStatusReason : uint8_t {
  HW_OK,
  HW_WAIT_SATELLITES,
  HW_WAIT_HDOP,
  HW_WAIT_POSITION,
  HW_WAIT_TRACK,
  HW_WAIT_LINK
};
struct Sample {
  uint64_t ts;
  uint64_t gpsTs;
  int s, g, fb, sats;
  float roll, pitch, yaw, gx, gy, gz, rx, ry, spd, hdg, hdop;
  double lat, lon;
  bool buffered, gpsTimeValid, gpsFixFresh, hwOk, hasTrack, wifiFirebase, bleConnected, linkActive;
  HwStatusReason hwReason;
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
static const size_t RX_FRAGMENT_CAPACITY = 512;
static uint8_t rxFragmentQueue[RX_FRAGMENT_CAPACITY] = {};
static size_t rxFragmentHead = 0, rxFragmentCount = 0;
static bool rxFragmentOverflow = false;
static String rxBuffer;
static uint32_t rxBufferLastByteAt = 0;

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
#pragma pack(push, 1)
struct BlackboxHeader {
  char magic[4];
  uint16_t version;
  uint16_t sampleSize;
  uint64_t startTimestampMs;
  uint32_t reserved;
};
struct BlackboxSample {
  uint64_t timestampMs;
  int32_t latitudeE7, longitudeE7;
  uint16_t speedCentiKmh;
  int16_t rollCentiDeg, pitchCentiDeg;
  int16_t gxMilli, gyMilli, gzMilli;
  uint8_t gasPct, rearBrakePct, frontBrakePct;
  int8_t directionPct;
  uint8_t eventFlags;
};
#pragma pack(pop)
static_assert(sizeof(BlackboxSample) == 33, "Blackbox sample format changed");
static const uint8_t BLACKBOX_EVENT_META = 1, BLACKBOX_EVENT_FALL = 2,
  BLACKBOX_EVENT_JUMP = 4;
static const size_t BLACKBOX_WIFI_RECORDS_PER_CHUNK = 24;
static const size_t BLACKBOX_BLE_RECORDS_PER_CHUNK = 4;
static const uint32_t BLACKBOX_STOP_MS = 30000;
static const uint32_t BLACKBOX_JUMP_CONFIRM_MS = 200;
static const uint32_t BLACKBOX_RETRY_MS = 30000;
static const uint32_t BLACKBOX_WIFI_CHUNK_MS = 200;
static const size_t RECORDER_CAPACITY = 50;
static TrackConfig trackConfig = {};
static RecorderRecord recorderRecords[RECORDER_CAPACITY] = {};
static Sample firebaseLatestSample = {};
static size_t recorderHead = 0, recorderCount = 0;
static uint32_t recorderSequence = 0, recorderAckSequence = 0;
static bool recorderReady = false;
struct BlackboxTransfer {
  bool active, metaSent, waitingAck;
  String id, path;
  uint32_t sampleCount, chunkCount, nextChunk, lastActivityAt;
  uint64_t startTimestampMs, endTimestampMs;
  File file;
};
static bool blackboxFsReady = false, blackboxRecording = false;
static bool blackboxJumpLatched = false;
static uint32_t blackboxStoppedAt = 0, blackboxLowGStartedAt = 0,
  blackboxLastFlushAt = 0, blackboxWifiNextAt = 0, blackboxLastStatusAt = 0;
static uint32_t blackboxSessionRecords = 0;
static uint64_t blackboxLastTimestampMs = 0;
static String blackboxActivePath, blackboxDeleteCloudId;
static File blackboxActiveFile;
static BlackboxTransfer blackboxWifiTransfer = {}, blackboxBleTransfer = {};
static bool blackboxSyncEmptyPending = false, sendingBlackboxChunk = false;
static uint8_t blackboxPendingEvents = 0;
static double blackboxEventLatitude = MISSING, blackboxEventLongitude = MISSING;
static bool blackboxBleTurn = true;
static uint8_t blackboxBleFrameKind = 0;
static bool sendingActive = false;
static char jsonLine[1280];
static size_t jsonLength = 0, jsonOffset = 0;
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
static uint32_t sessionBestLapMs = 0;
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
    if (value.empty()) {
      Monitor.println("RX BLE: fragmento vacio.");
      return;
    }
    bool notifyOverflow = false;
    portENTER_CRITICAL(&commandMux);
    if (rxFragmentOverflow || value.size() > RX_FRAGMENT_CAPACITY - rxFragmentCount) {
      notifyOverflow = !rxFragmentOverflow;
      rxFragmentOverflow = true;
      rxFragmentHead = 0;
      rxFragmentCount = 0;
    } else {
      for (size_t i = 0; i < value.size(); ++i) {
        rxFragmentQueue[(rxFragmentHead + rxFragmentCount) % RX_FRAGMENT_CAPACITY] =
          (uint8_t)value[i];
        ++rxFragmentCount;
      }
    }
    portEXIT_CRITICAL(&commandMux);
    if (notifyOverflow)
      Monitor.println("RX BLE: cola de fragmentos llena; se descarta el comando parcial.");
  }
};
static ServerCallbacks serverCallbacks;
static TxCallbacks txCallbacks;
static RxCallbacks rxCallbacks;

static float attitudeRoll = MISSING, attitudePitch = MISSING;
static float accelX = MISSING, accelY = MISSING, accelZ = MISSING;
static float gyroX = MISSING, gyroY = MISSING, gyroZ = MISSING;
static uint32_t attitudeAt = 0, accelAt = 0, gyroAt = 0, lastMpuReadAt = 0;
static bool mpuReady = false, haveAttitude = false, haveAccel = false, haveGyro = false, imuFilterReady = false;
static Preferences wifiPrefs;
static DNSServer wifiSetupDns;
static WebServer wifiSetupServer(80);
static bool wifiSetupPortalReady = false;
static WiFiClientSecure firebaseTls;
static HTTPClient firebaseHttp;
static String firebaseToken, firebaseUid, firebaseDeviceToken, firebaseUrl, firebaseEventsUrl,
  firebaseCommandsUrl, firebaseStatusUrl, firebaseActiveUrl, wifiSsid, wifiPassword;
static String firebaseName = "Piloto", firebaseDisc = "MX", firebaseCircuit;
static bool firebaseAuthReady = false, firebaseDeviceReady = false,
  firebaseHttpReady = false, firebaseServerReady = false;
static bool firebaseFirstWriteReported = false;
static int firebaseLiveHttpStatus = 0;
static bool bleVinculacionAckPending = false, bleWifiConfigAckPending = false;
static bool wifiPasswordConfigurada = false;
static bool firebasePublishEnabled = false, firebaseHideLocation = true, firebaseGpsReadyBeeped = false;
static bool firebaseClearPublicPending = false;
static uint16_t firebaseTokenExpected = 0;
static uint32_t firebasePublishLeaseAt = 0, lastWifiLiveAt = 0, lastWifiCommandAt = 0,
  lastWifiReconnectAt = 0, firebaseRetryAt = 0, lastFirebaseOkLogAt = 0,
  lastFirebaseRequestAt = 0;
static char lastCloudCommandId[48] = "";
static bool buzzerReady = false, buzzerActive = false;
static uint32_t lastRedLedToggleAt = 0, nextGreenLapToggleAt = 0;
static uint8_t greenLapTransitionsLeft = 0;
static bool redLedBlinkOn = true, greenLapLedOn = false;
struct BeepStep { uint16_t frequency, duration, pause; };
static BeepStep beepQueue[12] = {};
static uint8_t beepHead = 0, beepCount = 0;
static uint32_t beepEndsAt = 0, beepNextAt = 0;
static uint32_t gpsOverflows = 0, lastDiagnosticAt = 0, lastHeapDiagnosticAt = 0,
  lastDroppedReported = 0, lastGpsByteAt = 0;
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
static uint8_t gpsPreview[16];
static size_t gpsPreviewCount = 0;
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

static bool mpuWrite(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(mpuAddress);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}

static bool mpuRead(uint8_t reg, uint8_t *destination, size_t length) {
  Wire.beginTransmission(mpuAddress);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) return false;
  size_t received = Wire.requestFrom((uint8_t)mpuAddress, (uint8_t)length, (uint8_t)true);
  if (received != length) {
    while (Wire.available()) Wire.read();
    return false;
  }
  for (size_t i = 0; i < length; ++i) destination[i] = (uint8_t)Wire.read();
  return true;
}

static void escanearCombinacionI2c(uint8_t sda, uint8_t scl) {
  Wire.begin(sda, scl, 100000);
  Wire.setClock(100000);
  Wire.setTimeOut(5);
  Monitor.printf("Escaneo I2C: SDA=GPIO%u, SCL=GPIO%u, 100 kHz (0x01-0x7F):\n", sda, scl);
  bool encontrada = false;
  for (uint8_t address = 0x01; address <= 0x7F; ++address) {
    Wire.beginTransmission(address);
    if (Wire.endTransmission() == 0) {
      Monitor.printf("I2C detectado en SDA=%u/SCL=%u: 0x%02X\n", sda, scl, address);
      encontrada = true;
    }
  }
  if (!encontrada)
    Monitor.printf("Sin dispositivos en SDA=GPIO%u, SCL=GPIO%u.\n", sda, scl);
  Wire.end();
}

static void escanearBusI2c() {
  pinMode(MPU_SDA_PIN, INPUT_PULLUP);
  pinMode(MPU_SCL_PIN, INPUT_PULLUP);
  delay(5);
  Monitor.printf("Nivel previo a Wire: GPIO8=%s, GPIO9=%s (INPUT_PULLUP).\n",
    digitalRead(MPU_SDA_PIN) ? "HIGH" : "LOW",
    digitalRead(MPU_SCL_PIN) ? "HIGH" : "LOW");
  escanearCombinacionI2c(8, 9);
  escanearCombinacionI2c(9, 8);
  Wire.begin(MPU_SDA_PIN, MPU_SCL_PIN, 400000);
  Wire.setClock(400000);
}

static bool iniciarMpu() {
  Wire.setClock(400000);
  const uint8_t addresses[] = {0x68, 0x69};
  for (uint8_t address : addresses) {
    mpuAddress = address;
    uint8_t identity = 0;
    if (!mpuRead(0x75, &identity, 1)) continue;
    if (identity != 0x68 && identity != 0x70 && identity != 0x71 && identity != 0x73) {
      Monitor.printf("MPU: WHO_AM_I=0x%02X inesperado en I2C 0x%02X.\n", identity, address);
      continue;
    }
    if (!mpuWrite(0x6B, 0x01)) continue;
    delay(100);
    const bool configurado = mpuWrite(0x1A, 0x03) && mpuWrite(0x1B, 0x08) &&
      mpuWrite(0x1C, 0x08) && mpuWrite(0x1D, 0x03) &&
      mpuWrite(0x19, 9) && mpuWrite(0x6A, 0x00);
    if (!configurado) {
      Monitor.printf("MPU: fallo de configuracion en I2C 0x%02X.\n", address);
      continue;
    }
    Monitor.printf("MPU: I2C 0x%02X responde, WHO_AM_I=0x%02X; DLPF 42 Hz, 100 Hz.\n",
      address, identity);
    return true;
  }
  mpuAddress = MPU_ADDRESS;
  Monitor.println("MPU: no responde o no se pudo configurar en I2C 0x68 ni 0x69 (SDA 8, SCL 9).");
  return false;
}

static void serviceMpu(uint32_t now) {
  const uint32_t nowUs = micros();
  if (!mpuReady || (uint32_t)(nowUs - lastMpuReadAt) < MPU_SAMPLE_US) return;
  const uint32_t previousReadAt = lastMpuReadAt;
  lastMpuReadAt = nowUs;
  uint8_t data[14];
  if (!mpuRead(0x3B, data, sizeof(data))) {
    haveAttitude = haveAccel = haveGyro = false;
    return;
  }
  const int16_t ax = (int16_t)(((uint16_t)data[0] << 8) | data[1]);
  const int16_t ay = (int16_t)(((uint16_t)data[2] << 8) | data[3]);
  const int16_t az = (int16_t)(((uint16_t)data[4] << 8) | data[5]);
  const int16_t gx = (int16_t)(((uint16_t)data[8] << 8) | data[9]);
  const int16_t gy = (int16_t)(((uint16_t)data[10] << 8) | data[11]);
  const int16_t gz = (int16_t)(((uint16_t)data[12] << 8) | data[13]);
  accelX = ax / 8192.0f;
  accelY = ay / 8192.0f;
  accelZ = az / 8192.0f;
  gyroX = gx / 65.5f;
  gyroY = gy / 65.5f;
  gyroZ = gz / 65.5f;
  const float rollAcc = atan2f(accelY, accelZ) * 57.2957795f;
  const float pitchAcc = atan2f(-accelX, sqrtf(accelY * accelY + accelZ * accelZ)) * 57.2957795f;
  const float dt = previousReadAt ? (uint32_t)(nowUs - previousReadAt) / 1000000.0f : 0.01f;
  if (!imuFilterReady || dt <= 0 || dt > 0.05f) {
    attitudeRoll = rollAcc;
    attitudePitch = pitchAcc;
    imuFilterReady = true;
  } else {
    attitudeRoll = 0.98f * (attitudeRoll + gyroX * dt) + 0.02f * rollAcc;
    attitudePitch = 0.98f * (attitudePitch + gyroY * dt) + 0.02f * pitchAcc;
  }
  attitudeAt = accelAt = gyroAt = now;
  haveAttitude = haveAccel = haveGyro = true;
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
  uint8_t bytesRead = 0;
  while (gpsSerial.available() && bytesRead < 128) {
    ++bytesRead;
    int value = gpsSerial.read();
    if (value < 0) continue;
    uint8_t byte = (uint8_t)value;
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

static void queueBeep(uint16_t frequency, uint16_t duration, uint16_t pause = 50) {
  if (beepCount == sizeof(beepQueue) / sizeof(beepQueue[0])) {
    Monitor.println("Buzzer: cola saturada; se omitio un aviso.");
    return;
  }
  uint8_t index = (beepHead + beepCount) % (sizeof(beepQueue) / sizeof(beepQueue[0]));
  beepQueue[index] = {frequency, duration, pause};
  ++beepCount;
}

static void serviceBuzzer(uint32_t now) {
  if (!buzzerReady) return;
  if (buzzerActive && (int32_t)(now - beepEndsAt) >= 0) {
    ledcWriteTone(BUZZER_PIN, 0);
    ledcWrite(BUZZER_PIN, 0);
    buzzerActive = false;
    beepNextAt = now + beepQueue[beepHead].pause;
    beepHead = (beepHead + 1) % (sizeof(beepQueue) / sizeof(beepQueue[0]));
    --beepCount;
  }
  if (!buzzerActive && beepCount && (int32_t)(now - beepNextAt) >= 0) {
    BeepStep step = beepQueue[beepHead];
    ledcWriteTone(BUZZER_PIN, step.frequency);
    ledcWrite(BUZZER_PIN, 128);
    beepEndsAt = now + step.duration;
    buzzerActive = true;
  }
}

static void beepLap(bool personalBest) {
  if (personalBest) {
    queueBeep(2700, 140, 35);
    queueBeep(3100, 140, 35);
    queueBeep(3600, 140, 45);
  } else queueBeep(3000, 220, 45);
}

void printDiagnostics(uint32_t now) {
  if ((uint32_t)(now - lastDiagnosticAt) < 5000) return;
  lastDiagnosticAt = now;
  Monitor.printf("SRXL2 GPIO3 RX 115200: bytes=%lu tramas_ok=%lu CRC_error=%lu trama_error=%lu CH2_raw=%u gas/freno=%d%%\n",
    (unsigned long)srxl2RxBytes, (unsigned long)srxl2ValidFrames,
    (unsigned long)srxl2BadCrc, (unsigned long)srxl2BadFrame,
    (unsigned)srxl2RawThrottle, srxl2ThrottleValue(now));
  Monitor.printf("Mandos: direccion GPIO2=%d%% freno delantero GPIO4=%d%%\n",
    pwmValue(0), pwmValue(1));
  const bool imuActual = mpuReady && haveAttitude &&
    (uint32_t)(now - attitudeAt) <= SENSOR_TIMEOUT_MS;
  Monitor.printf("MPU I2C 0x%02X SDA8/SCL9: %s DLPF=%lu Hz muestreo=100 Hz roll=%.2f pitch=%.2f gx=%.3f gy=%.3f gz=%.3f G\n",
    mpuAddress,
    imuActual ? "OK" : "SIN DATOS", (unsigned long)MPU_DLPF_HZ,
    imuActual ? attitudeRoll - (manualTareSet ? manualRollOffset : 0) : MISSING,
    imuActual ? attitudePitch - (manualTareSet ? manualPitchOffset : 0) : MISSING,
    haveAccel ? accelX : MISSING, haveAccel ? accelY : MISSING, haveAccel ? accelZ : MISSING);
  Monitor.printf("Wi-Fi: %s RSSI=%d dBm Firebase=%s buzzer GPIO10=%s\n",
    WiFi.status() == WL_CONNECTED ? WiFi.SSID().c_str() : "desconectado",
    WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0,
    !firebaseDeviceReady ? "sin vincular" :
      firebaseServerReady ? "OK (200)" : "ruta vinculada; pendiente",
    buzzerReady ? "listo" : "no disponible");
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
  gpsPreviewCount = 0;
}

static bool coordenadasValidas(const Sample &sample) {
  return sample.gpsFixFresh && sample.lat != MISSING && sample.lon != MISSING &&
    isfinite(sample.lat) && isfinite(sample.lon) &&
    fabs(sample.lat) <= 90 && fabs(sample.lon) <= 180;
}

static void actualizarEstadoHardware(Sample &sample, uint32_t now) {
  sample.hasTrack = lineaValida(trackConfig.meta);
  sample.bleConnected = activeConnHandle != BLE_HS_CONN_HANDLE_NONE;
  sample.wifiFirebase = WiFi.status() == WL_CONNECTED && firebaseServerReady &&
    lastWifiLiveAt && (uint32_t)(now - lastWifiLiveAt) <= 1500;
  sample.linkActive = sample.bleConnected || sample.wifiFirebase;

  if (sample.sats < 6) sample.hwReason = HW_WAIT_SATELLITES;
  else if (!isfinite(sample.hdop) || sample.hdop == MISSING || sample.hdop >= 2.5f)
    sample.hwReason = HW_WAIT_HDOP;
  else if (!coordenadasValidas(sample)) sample.hwReason = HW_WAIT_POSITION;
  else if (!sample.hasTrack) sample.hwReason = HW_WAIT_TRACK;
  else if (!sample.linkActive) sample.hwReason = HW_WAIT_LINK;
  else sample.hwReason = HW_OK;
  sample.hwOk = sample.hwReason == HW_OK;
}

static void formatoEstadoHardware(const Sample &sample, char *salida, size_t capacidad) {
  switch (sample.hwReason) {
    case HW_OK:
      snprintf(salida, capacidad, "OK: %d sats + Meta lista", sample.sats);
      break;
    case HW_WAIT_SATELLITES:
      if (sample.sats >= 0)
        snprintf(salida, capacidad, "ESPERA: Buscando satelites (%d sats)", sample.sats);
      else
        snprintf(salida, capacidad, "ESPERA: Buscando satelites");
      break;
    case HW_WAIT_HDOP:
      if (isfinite(sample.hdop) && sample.hdop != MISSING)
        snprintf(salida, capacidad, "ESPERA: HDOP %.1f (max. 2.5)", sample.hdop);
      else
        snprintf(salida, capacidad, "ESPERA: Esperando HDOP valido");
      break;
    case HW_WAIT_POSITION:
      snprintf(salida, capacidad, "ESPERA: Esperando coordenadas GPS validas");
      break;
    case HW_WAIT_TRACK:
      snprintf(salida, capacidad, "ESPERA: Falta marcar Meta GPS");
      break;
    case HW_WAIT_LINK:
    default:
      snprintf(salida, capacidad, "ESPERA: Telemetria desconectada");
      break;
  }
}

Sample captureSample(uint32_t now, bool buffered) {
  Sample sample = {};
  sample.ts = (uint64_t)(esp_timer_get_time() / 1000);
  sample.s = pwmValue(0);
  sample.g = srxl2ThrottleValue(now);
  sample.fb = pwmValue(1);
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
      gps.course.isValid() && gps.course.age() <= GPS_TIMEOUT_MS ? gps.course.deg() : MISSING);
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
  actualizarEstadoHardware(sample, now);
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

static bool jsonStringField(const char *json, const char *key, char *output, size_t capacity) {
  if (!capacity) return false;
  char quotedKey[32];
  int keyLength = snprintf(quotedKey, sizeof(quotedKey), "\"%s\"", key);
  if (keyLength < 0 || (size_t)keyLength >= sizeof(quotedKey)) return false;
  const char *position = strstr(json, quotedKey);
  if (!position || !(position = strchr(position + keyLength, ':'))) return false;
  while (*++position == ' ' || *position == '\t') {}
  if (*position++ != '"') return false;
  size_t written = 0;
  while (*position && *position != '"') {
    char value = *position++;
    if (value == '\\') {
      if (!*position) return false;
      char escaped = *position++;
      switch (escaped) {
        case '"': value = '"'; break;
        case '\\': value = '\\'; break;
        case '/': value = '/'; break;
        case 'b': value = '\b'; break;
        case 'f': value = '\f'; break;
        case 'n': value = '\n'; break;
        case 'r': value = '\r'; break;
        case 't': value = '\t'; break;
        default: return false;
      }
    }
    if (written + 1 >= capacity) return false;
    output[written++] = value;
  }
  if (*position != '"') return false;
  output[written] = '\0';
  return true;
}

static bool jsonObjectField(const char *json, const char *key, char *output, size_t capacity) {
  if (!capacity) return false;
  char quotedKey[32];
  int keyLength = snprintf(quotedKey, sizeof(quotedKey), "\"%s\"", key);
  if (keyLength < 0 || (size_t)keyLength >= sizeof(quotedKey)) return false;
  const char *position = strstr(json, quotedKey);
  if (!position || !(position = strchr(position + keyLength, ':'))) return false;
  while (*++position == ' ' || *position == '\t') {}
  if (*position != '{') return false;
  const char *start = position;
  int depth = 0;
  bool inString = false, escaped = false;
  do {
    char value = *position;
    if (!value) return false;
    if (inString) {
      if (escaped) escaped = false;
      else if (value == '\\') escaped = true;
      else if (value == '"') inString = false;
    } else if (value == '"') inString = true;
    else if (value == '{') ++depth;
    else if (value == '}') --depth;
    ++position;
  } while (depth > 0);
  size_t length = position - start;
  if (length + 1 > capacity) return false;
  memcpy(output, start, length);
  output[length] = '\0';
  return true;
}

static bool jsonBoolField(const char *json, const char *key, bool &value) {
  char quotedKey[32];
  int keyLength = snprintf(quotedKey, sizeof(quotedKey), "\"%s\"", key);
  if (keyLength < 0 || (size_t)keyLength >= sizeof(quotedKey)) return false;
  const char *position = strstr(json, quotedKey);
  if (!position || !(position = strchr(position + keyLength, ':'))) return false;
  while (*++position == ' ' || *position == '\t') {}
  if (strncmp(position, "true", 4) == 0) { value = true; return true; }
  if (strncmp(position, "false", 5) == 0) { value = false; return true; }
  return false;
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

static String jsonEscaped(const String &value) {
  String escaped;
  escaped.reserve(value.length() + 8);
  for (size_t i = 0; i < value.length(); ++i) {
    char c = value[i];
    if (c == '"' || c == '\\') escaped += '\\';
    if ((uint8_t)c >= 0x20) escaped += c;
  }
  return escaped;
}

static bool uidFirebaseValido(const char *value) {
  size_t length = strlen(value);
  if (!length || length > 64) return false;
  for (size_t i = 0; i < length; ++i) {
    char c = value[i];
    if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
        (c >= '0' && c <= '9') || c == '_' || c == '-')) return false;
  }
  return true;
}

static bool deviceTokenValido(const char *value) {
  if (strlen(value) != 64) return false;
  for (size_t i = 0; i < 64; ++i) {
    char c = value[i];
    if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
  }
  return true;
}

static bool blackboxGpsValido(const Sample &sample) {
  return sample.gpsFixFresh && sample.sats >= 5 &&
    sample.lat != MISSING && sample.lon != MISSING &&
    isfinite(sample.lat) && isfinite(sample.lon) &&
    fabs(sample.lat) <= 90 && fabs(sample.lon) <= 180;
}

static String blackboxNombreArchivo(uint64_t timestampMs) {
  char nombre[48];
  if (timestampMs >= 1700000000000ULL) {
    time_t seconds = (time_t)(timestampMs / 1000);
    struct tm utc = {};
    if (gmtime_r(&seconds, &utc)) {
      snprintf(nombre, sizeof(nombre), "/bb_%04d%02d%02d_%02d%02d%02d.bin",
        utc.tm_year + 1900, utc.tm_mon + 1, utc.tm_mday,
        utc.tm_hour, utc.tm_min, utc.tm_sec);
      return String(nombre);
    }
  }
  snprintf(nombre, sizeof(nombre), "/bb_utc_unknown_%010lu.bin", (unsigned long)millis());
  return String(nombre);
}

static void blackboxLimpiarDescargados() {
  if (!blackboxFsReady) return;
  size_t total = LittleFS.totalBytes();
  if (!total) return;
  size_t usado = LittleFS.usedBytes();
  while (usado * 100 / total > 80) {
    File root = LittleFS.open("/");
    if (!root) return;
    String masAntiguo;
    File entry = root.openNextFile();
    while (entry) {
      String nombre = String(entry.name());
      entry.close();
      if (nombre.endsWith(".done") && (!masAntiguo.length() || nombre < masAntiguo))
        masAntiguo = nombre;
      entry = root.openNextFile();
    }
    root.close();
    if (!masAntiguo.length()) break;
    if (!LittleFS.remove(masAntiguo)) {
      Monitor.printf("Caja negra: no se pudo borrar archivo descargado %s.\n",
        masAntiguo.c_str());
      break;
    }
    usado = LittleFS.usedBytes();
  }
}

static bool blackboxIniciarFS() {
  blackboxFsReady = LittleFS.begin(true);
  if (!blackboxFsReady) {
    Monitor.println("Caja negra LittleFS: error al montar/crear el sistema de archivos.");
    return false;
  }
  blackboxLimpiarDescargados();
  size_t total = LittleFS.totalBytes(), usado = LittleFS.usedBytes();
  Monitor.printf("LittleFS montado: %u/%u bytes usados; grabacion autonoma lista.\n",
    (unsigned)usado, (unsigned)total);
  return true;
}

static bool blackboxBuscarPendiente(String &salida) {
  if (!blackboxFsReady) return false;
  File root = LittleFS.open("/");
  if (!root) return false;
  String masAntiguo;
  File entry = root.openNextFile();
  while (entry) {
    String nombre = String(entry.name());
    entry.close();
    if (nombre.startsWith("/bb_") && nombre.endsWith(".bin") &&
        nombre != blackboxActivePath &&
        (!masAntiguo.length() || nombre < masAntiguo)) masAntiguo = nombre;
    entry = root.openNextFile();
  }
  root.close();
  if (!masAntiguo.length()) return false;
  salida = masAntiguo;
  return true;
}

static bool blackboxInspeccionar(const String &path, uint32_t &cantidad,
    uint64_t &inicio, uint64_t &fin) {
  File file = LittleFS.open(path, "r");
  if (!file) return false;
  BlackboxHeader header = {};
  bool valido = file.read((uint8_t *)&header, sizeof(header)) == sizeof(header) &&
    memcmp(header.magic, "MXBB", 4) == 0 && header.version == 1 &&
    header.sampleSize == sizeof(BlackboxSample);
  if (!valido || file.size() < sizeof(header) + sizeof(BlackboxSample)) {
    file.close();
    return false;
  }
  cantidad = (uint32_t)((file.size() - sizeof(header)) / sizeof(BlackboxSample));
  inicio = header.startTimestampMs;
  BlackboxSample ultimo = {};
  size_t offset = sizeof(header) + (size_t)(cantidad - 1) * sizeof(BlackboxSample);
  valido = file.seek(offset) &&
    file.read((uint8_t *)&ultimo, sizeof(ultimo)) == sizeof(ultimo);
  file.close();
  if (!valido || !cantidad) return false;
  if (!inicio) inicio = ultimo.timestampMs;
  fin = ultimo.timestampMs;
  return true;
}

static String blackboxIdDeRuta(const String &path) {
  if (!path.startsWith("/bb_") || !path.endsWith(".bin")) return "";
  return path.substring(1, path.length() - 4);
}

static void blackboxCerrarTransferencia(BlackboxTransfer &transfer) {
  transfer.file.close();
  transfer.active = transfer.metaSent = transfer.waitingAck = false;
  transfer.id = "";
  transfer.path = "";
  transfer.sampleCount = transfer.chunkCount = transfer.nextChunk = 0;
  transfer.lastActivityAt = 0;
  transfer.startTimestampMs = transfer.endTimestampMs = 0;
}

static bool blackboxAbrirTransferencia(BlackboxTransfer &transfer, size_t recordsPerChunk) {
  String path;
  if (!blackboxBuscarPendiente(path)) return false;
  uint32_t cantidad = 0;
  uint64_t inicio = 0, fin = 0;
  if (!blackboxInspeccionar(path, cantidad, inicio, fin)) {
    Monitor.printf("Caja negra: archivo pendiente invalido: %s.\n", path.c_str());
    LittleFS.rename(path, path + ".corrupt");
    return false;
  }
  transfer.file = LittleFS.open(path, "r");
  if (!transfer.file) return false;
  transfer.active = true;
  transfer.metaSent = false;
  transfer.waitingAck = false;
  transfer.path = path;
  transfer.id = blackboxIdDeRuta(path);
  transfer.sampleCount = cantidad;
  transfer.chunkCount = (cantidad + recordsPerChunk - 1) / recordsPerChunk;
  transfer.nextChunk = 0;
  transfer.startTimestampMs = inicio;
  transfer.endTimestampMs = fin;
  transfer.lastActivityAt = millis();
  return true;
}

static bool blackboxIdValido(const char *id) {
  if (strncmp(id, "bb_", 3) != 0 || strlen(id) > 40) return false;
  for (const char *c = id; *c; ++c)
    if (!((*c >= 'a' && *c <= 'z') || (*c >= '0' && *c <= '9') || *c == '_')) return false;
  return true;
}

static bool blackboxConfirmarDescarga(const char *id) {
  if (!blackboxFsReady || !blackboxIdValido(id)) return false;
  String path = String("/") + id + ".bin";
  String descargado = String("/") + id + ".done";
  blackboxCerrarTransferencia(blackboxWifiTransfer);
  blackboxCerrarTransferencia(blackboxBleTransfer);
  bool confirmado = LittleFS.exists(descargado) ||
    (LittleFS.exists(path) && LittleFS.rename(path, descargado));
  if (!confirmado) return false;
  blackboxDeleteCloudId = id;
  blackboxLimpiarDescargados();
  Monitor.printf("Caja negra: %s confirmada como descargada; archivo local conservado.\n", id);
  return true;
}

static int16_t blackboxEscalar(float value, float scale) {
  if (!isfinite(value) || value == MISSING) return INT16_MIN;
  float scaled = roundf(value * scale);
  if (scaled < -32767) scaled = -32767;
  if (scaled > 32767) scaled = 32767;
  return (int16_t)scaled;
}

static bool blackboxAbrirSesion(const Sample &sample) {
  if (!blackboxFsReady || !blackboxGpsValido(sample)) return false;
  blackboxLimpiarDescargados();
  size_t total = LittleFS.totalBytes(), usado = LittleFS.usedBytes();
  if (!total || usado * 100 / total >= 95) {
    Monitor.println("Caja negra: sin espacio seguro; no se inicio una tanda nueva.");
    return false;
  }
  String path = blackboxNombreArchivo(sample.gpsTs);
  String base = path.substring(0, path.length() - 4);
  for (uint16_t indice = 1; LittleFS.exists(path) && indice < 1000; ++indice)
    path = base + "_" + String(indice) + ".bin";
  BlackboxHeader header = {{'M','X','B','B'}, 1, sizeof(BlackboxSample),
    sample.gpsTs, 0};
  File file = LittleFS.open(path, "w");
  if (!file || file.write((const uint8_t *)&header, sizeof(header)) != sizeof(header)) {
    if (file) file.close();
    LittleFS.remove(path);
    Monitor.println("Caja negra: no se pudo crear el archivo de tanda.");
    return false;
  }
  file.flush();
  file.close();
  blackboxActiveFile = LittleFS.open(path, "a");
  if (!blackboxActiveFile) {
    LittleFS.remove(path);
    Monitor.println("Caja negra: no se pudo abrir el archivo para grabacion.");
    return false;
  }
  blackboxActivePath = path;
  blackboxRecording = true;
  blackboxSessionRecords = 0;
  blackboxLastTimestampMs = 0;
  blackboxStoppedAt = 0;
  blackboxLastFlushAt = millis();
  blackboxJumpLatched = false;
  blackboxLowGStartedAt = 0;
  Monitor.printf("Caja negra: grabando %s a 10 Hz.\n", path.c_str());
  return true;
}

static void blackboxCerrarSesion() {
  if (!blackboxRecording) return;
  blackboxActiveFile.flush();
  blackboxActiveFile.close();
  blackboxRecording = false;
  blackboxStoppedAt = 0;
  Monitor.printf("Caja negra: tanda cerrada; %lu muestras pendientes de descarga (%s).\n",
    (unsigned long)blackboxSessionRecords, blackboxActivePath.c_str());
  blackboxActivePath = "";
  blackboxLimpiarDescargados();
}

static void blackboxGrabarMuestra(const Sample &sample, uint32_t now, uint8_t eventFlags) {
  if (!blackboxFsReady) return;
  bool gpsValido = blackboxGpsValido(sample);
  bool movimientoReal = gpsValido && sample.spd != MISSING &&
    isfinite(sample.spd) && sample.spd >= 10.0f;
  if (!blackboxRecording && movimientoReal && !blackboxAbrirSesion(sample)) return;
  if (!blackboxRecording) return;

  bool aceleracionValida = sample.gx != MISSING && sample.gy != MISSING &&
    sample.gz != MISSING && isfinite(sample.gx) && isfinite(sample.gy) && isfinite(sample.gz);
  float magnitudG = aceleracionValida ?
    sqrtf(sample.gx * sample.gx + sample.gy * sample.gy + sample.gz * sample.gz) : 1.0f;
  bool posibleSalto = aceleracionValida && sample.spd != MISSING &&
    sample.spd >= 10.0f && magnitudG < 0.45f;
  if (posibleSalto) {
    if (!blackboxLowGStartedAt) blackboxLowGStartedAt = now;
    if (!blackboxJumpLatched &&
        (uint32_t)(now - blackboxLowGStartedAt) >= BLACKBOX_JUMP_CONFIRM_MS) {
      eventFlags |= BLACKBOX_EVENT_JUMP;
      blackboxJumpLatched = true;
    }
  } else if (!aceleracionValida || magnitudG > 0.7f || sample.spd < 3.0f) {
    blackboxLowGStartedAt = 0;
    blackboxJumpLatched = false;
  }

  BlackboxSample record = {};
  record.timestampMs = sample.gpsTs ? sample.gpsTs :
    (blackboxLastTimestampMs ? blackboxLastTimestampMs + SAMPLE_MS :
      (uint64_t)(esp_timer_get_time() / 1000));
  if (record.timestampMs <= blackboxLastTimestampMs)
    record.timestampMs = blackboxLastTimestampMs + SAMPLE_MS;
  blackboxLastTimestampMs = record.timestampMs;
  if (gpsValido) {
    double latitude = (eventFlags & BLACKBOX_EVENT_META) &&
      isfinite(blackboxEventLatitude) && isfinite(blackboxEventLongitude) ?
      blackboxEventLatitude : sample.lat;
    double longitude = (eventFlags & BLACKBOX_EVENT_META) &&
      isfinite(blackboxEventLatitude) && isfinite(blackboxEventLongitude) ?
      blackboxEventLongitude : sample.lon;
    record.latitudeE7 = (int32_t)llround(latitude * 10000000.0);
    record.longitudeE7 = (int32_t)llround(longitude * 10000000.0);
  } else record.latitudeE7 = record.longitudeE7 = INT32_MIN;
  record.speedCentiKmh = sample.spd != MISSING && isfinite(sample.spd) ?
    (uint16_t)constrain((int)roundf(sample.spd * 100.0f), 0, 40000) : UINT16_MAX;
  record.rollCentiDeg = blackboxEscalar(sample.roll, 100.0f);
  record.pitchCentiDeg = blackboxEscalar(sample.pitch, 100.0f);
  record.gxMilli = blackboxEscalar(sample.gx, 1000.0f);
  record.gyMilli = blackboxEscalar(sample.gy, 1000.0f);
  record.gzMilli = blackboxEscalar(sample.gz, 1000.0f);
  record.gasPct = sample.g == MISSING ? UINT8_MAX :
    (uint8_t)constrain(sample.g, 0, 100);
  record.rearBrakePct = sample.g == MISSING ? UINT8_MAX :
    (uint8_t)constrain(-sample.g, 0, 100);
  record.frontBrakePct = sample.fb == MISSING ? UINT8_MAX :
    (uint8_t)constrain(sample.fb, 0, 100);
  record.directionPct = sample.s == MISSING ? INT8_MIN :
    (int8_t)constrain(sample.s, -100, 100);
  record.eventFlags = eventFlags;
  if (blackboxActiveFile.write((const uint8_t *)&record, sizeof(record)) != sizeof(record)) {
    Monitor.println("Caja negra: error escribiendo Flash; se cerro la tanda incompleta.");
    blackboxCerrarSesion();
    return;
  }
  ++blackboxSessionRecords;
  if ((uint32_t)(now - blackboxLastFlushAt) >= 1000) {
    blackboxActiveFile.flush();
    blackboxLastFlushAt = now;
  }
  if (sample.spd != MISSING && isfinite(sample.spd) && sample.spd < 3.0f) {
    if (!blackboxStoppedAt) blackboxStoppedAt = now;
    if ((uint32_t)(now - blackboxStoppedAt) >= BLACKBOX_STOP_MS) blackboxCerrarSesion();
  } else blackboxStoppedAt = 0;
}

static bool procesarComandoTexto(const char *command) {
  if (jsonCommandIs(command, "firebase_device_config")) {
    char uid[80], token[80];
    if (!jsonStringField(command, "uid", uid, sizeof(uid)) ||
        !jsonStringField(command, "deviceToken", token, sizeof(token)) ||
        !uidFirebaseValido(uid) || !deviceTokenValido(token)) {
      Monitor.println("Firebase: vinculacion de dispositivo invalida.");
      return false;
    }
    if (!wifiPrefs.begin("mx_telemetria", false)) {
      Monitor.println("Firebase: no se pudo abrir Preferences para la vinculacion.");
      return false;
    }
    bool saved = true;
    if (wifiPrefs.getString("firebaseUid", "") != uid)
      saved = wifiPrefs.putString("firebaseUid", uid) > 0 && saved;
    if (wifiPrefs.getString("deviceToken", "") != token)
      saved = wifiPrefs.putString("deviceToken", token) > 0 && saved;
    if (!wifiPrefs.getBool("fbEnabled", false))
      saved = wifiPrefs.putBool("fbEnabled", true) > 0 && saved;
    wifiPrefs.end();
    if (!saved) {
      Monitor.println("Firebase: no se pudo persistir la vinculacion segura.");
      return false;
    }
    firebaseUid = uid;
    firebaseDeviceToken = token;
    firebaseDeviceReady = true;
    firebasePublishEnabled = true;
    firebasePublishLeaseAt = 0;
    firebaseClearPublicPending = false;
    firebaseServerReady = false;
    firebaseFirstWriteReported = false;
    firebaseLiveHttpStatus = 0;
    lastWifiLiveAt = 0;
    firebaseRetryAt = 0;
    firebaseUrl = "";
    firebaseEventsUrl = "";
    firebaseCommandsUrl = "";
    firebaseStatusUrl = "";
    Monitor.println("Firebase: ruta hardware vinculada; UID y deviceToken guardados en Preferences.");
    Monitor.printf("Firebase: VINCULACION_OK UID=%s; deviceToken guardado en NVS.\n",
      firebaseUid.c_str());
    bleVinculacionAckPending = true;
    return true;
  }
  if (jsonCommandIs(command, "wifi_config")) {
    char ssid[64], password[64];
    if (!jsonStringField(command, "ssid", ssid, sizeof(ssid)) ||
        !jsonStringField(command, "password", password, sizeof(password)) ||
        !ssid[0] || strlen(ssid) > 32 || strlen(password) > 63) {
      Monitor.println("Wi-Fi: configuracion rechazada; revisa SSID y contrasena.");
      return false;
    }
    wifiSsid = ssid;
    wifiPassword = password;
    if (!wifiPrefs.begin("mx_telemetria", false)) {
      Monitor.println("Wi-Fi: no se pudo abrir Preferences.");
      return false;
    }
    bool saved = wifiPrefs.putString("ssid", wifiSsid) > 0;
    saved = wifiPrefs.putString("password", wifiPassword) > 0 && saved;
    wifiPrefs.end();
    if (!saved) {
      Monitor.println("Wi-Fi: no se pudieron guardar las credenciales.");
      return false;
    }
    wifiPasswordConfigurada = true;
    WiFi.disconnect();
    WiFi.begin(wifiSsid.c_str(), wifiPassword.c_str());
    lastWifiReconnectAt = millis();
    Monitor.println("Wi-Fi: credenciales guardadas en Preferences; conectando.");
    bleWifiConfigAckPending = true;
    return true;
  }
  if (jsonCommandIs(command, "firebase_auth_start")) {
    char uid[80];
    double length;
    if (!jsonStringField(command, "uid", uid, sizeof(uid)) ||
        !uid[0] || strlen(uid) >= sizeof(lastCloudCommandId) ||
        !jsonNumber(command, "length", length) || length < 100 ||
        length >= 2048 || floor(length) != length) {
      Monitor.println("Firebase: inicio de autenticacion invalido.");
      return false;
    }
    firebaseUid = uid;
    firebaseToken = "";
    firebaseToken.reserve((size_t)length);
    firebaseTokenExpected = (uint16_t)length;
    firebaseAuthReady = false;
    return true;
  }
  if (jsonCommandIs(command, "firebase_auth_chunk")) {
    double offset;
    char chunk[160];
    if (!jsonNumber(command, "offset", offset) || floor(offset) != offset ||
        !jsonStringField(command, "data", chunk, sizeof(chunk))) {
      Monitor.println("Firebase: fragmento de token invalido.");
      return false;
    }
    if ((size_t)offset != firebaseToken.length() ||
        firebaseToken.length() + strlen(chunk) > firebaseTokenExpected) {
      Monitor.println("Firebase: fragmento de token fuera de secuencia.");
      return false;
    }
    firebaseToken.concat(chunk);
    return true;
  }
  if (jsonCommandIs(command, "firebase_auth_finish")) {
    if (!firebaseTokenExpected) return false;
    if (firebaseToken.length() != (size_t)firebaseTokenExpected) {
      Monitor.println("Firebase: token incompleto; se conserva BLE.");
      firebaseToken = "";
      return false;
    }
    firebaseAuthReady = true;
    firebaseServerReady = false;
    firebaseRetryAt = 0;
    firebaseUrl = "";
    firebaseEventsUrl = "";
    Monitor.println("Firebase: token activo recibido en RAM; no se persiste.");
    return true;
  }
  if (jsonCommandIs(command, "fb_session")) {
    bool share, hideGps;
    if (!jsonBoolField(command, "share", share) ||
        !jsonBoolField(command, "hideGps", hideGps)) return false;
    if (!firebaseDeviceReady) {
      if (firebasePublishEnabled && !share) firebaseClearPublicPending = true;
      firebasePublishEnabled = share;
      firebasePublishLeaseAt = millis() + WIFI_PUBLISH_LEASE_MS;
    }
    if (firebaseHideLocation != hideGps) {
      firebaseHideLocation = hideGps;
      if (wifiPrefs.begin("mx_telemetria", false)) {
        wifiPrefs.putBool("hideGps", firebaseHideLocation);
        wifiPrefs.end();
      }
    }
    char text[64];
    if (jsonStringField(command, "name", text, sizeof(text))) firebaseName = text;
    if (jsonStringField(command, "disc", text, sizeof(text))) firebaseDisc = text;
    if (jsonStringField(command, "circuit", text, sizeof(text))) firebaseCircuit = text;
    return true;
  }
  if (jsonCommandIs(command, "blackbox_sync")) {
    blackboxCerrarTransferencia(blackboxBleTransfer);
    blackboxSyncEmptyPending = true;
    return true;
  }
  if (jsonCommandIs(command, "blackbox_ack")) {
    char id[48];
    return jsonStringField(command, "id", id, sizeof(id)) &&
      blackboxConfirmarDescarga(id);
  }
  if (jsonCommandIs(command, "track") || jsonCommandIs(command, "meta")) {
    char blackboxAck[48];
    bool blackboxSync = false;
    if (jsonStringField(command, "blackboxAck", blackboxAck, sizeof(blackboxAck)))
      return blackboxConfirmarDescarga(blackboxAck);
    if (jsonBoolField(command, "blackboxSync", blackboxSync) && blackboxSync) {
      blackboxCerrarTransferencia(blackboxWifiTransfer);
      return true;
    }
    return aplicarConfiguracionPista(command);
  }
  if (jsonCommandIs(command, "ack")) {
    double sequence;
    if (jsonNumber(command, "lapSeq", sequence) && sequence >= recorderAckSequence &&
        sequence <= recorderSequence && floor(sequence) == sequence) {
      recorderAckSequence = (uint32_t)sequence;
      if (recorderReady && !telemetryPrefs.putUInt("ack", recorderAckSequence))
        Monitor.println("ACK: no se pudo persistir la confirmacion.");
      return true;
    }
    Monitor.println("ACK: lapSeq invalido o fuera del rango guardado.");
    return false;
  }
  if (jsonCommandIs(command, "tara")) {
    uint32_t now = millis();
    if (!haveAttitude || (uint32_t)(now - attitudeAt) > SENSOR_TIMEOUT_MS ||
        attitudeRoll == MISSING || attitudePitch == MISSING) {
      Monitor.println("Tara manual rechazada: falta actitud MPU reciente.");
      return false;
    }
    manualRollOffset = attitudeRoll;
    manualPitchOffset = attitudePitch;
    manualTareSet = true;
    Monitor.println("Tara manual aplicada; no se ejecuta al arrancar.");
    return true;
  }
  Monitor.println("RX: comando no reconocido.");
  return false;
}

static bool rxJsonCompleto() {
  if (!rxBuffer.length()) return false;
  size_t position = 0;
  while (position < rxBuffer.length() &&
      (rxBuffer[position] == ' ' || rxBuffer[position] == '\t' ||
       rxBuffer[position] == '\r' || rxBuffer[position] == '\n')) ++position;
  if (position >= rxBuffer.length() || rxBuffer[position] != '{') return false;
  int depth = 0;
  bool inString = false, escaped = false, started = false;
  for (; position < rxBuffer.length(); ++position) {
    char c = rxBuffer[position];
    if (inString) {
      if (escaped) escaped = false;
      else if (c == '\\') escaped = true;
      else if (c == '"') inString = false;
      continue;
    }
    if (c == '"') inString = true;
    else if (c == '{') { ++depth; started = true; }
    else if (c == '}' && started && --depth == 0) {
      for (++position; position < rxBuffer.length(); ++position)
        if (rxBuffer[position] != ' ' && rxBuffer[position] != '\t' &&
            rxBuffer[position] != '\r' && rxBuffer[position] != '\n') return false;
      return true;
    }
  }
  return false;
}

static void procesarComandoRx() {
  uint8_t fragmentos[RX_FRAGMENT_CAPACITY];
  size_t cantidad = 0;
  bool desbordamiento = false;
  portENTER_CRITICAL(&commandMux);
  while (rxFragmentCount && cantidad < sizeof(fragmentos)) {
    fragmentos[cantidad++] = rxFragmentQueue[rxFragmentHead];
    rxFragmentHead = (rxFragmentHead + 1) % RX_FRAGMENT_CAPACITY;
    --rxFragmentCount;
  }
  desbordamiento = rxFragmentOverflow;
  rxFragmentOverflow = false;
  portEXIT_CRITICAL(&commandMux);

  if (desbordamiento) {
    rxBuffer = "";
    rxBufferLastByteAt = 0;
    Monitor.println("RX BLE: se descarto el comando incompleto por desbordamiento.");
  }
  if (!cantidad) return;

  uint32_t now = millis();
  for (size_t i = 0; i < cantidad; ++i) {
    char byte = (char)fragmentos[i];
    if (rxBuffer.length() && rxBufferLastByteAt &&
        (uint32_t)(now - rxBufferLastByteAt) > 2500) {
      rxBuffer = "";
      Monitor.println("RX BLE: se descarto un comando incompleto por timeout.");
    }
    if (byte == '\r') continue;
    if (byte == '\n') {
      String command = rxBuffer;
      rxBuffer = "";
      rxBufferLastByteAt = 0;
      command.trim();
      if (command.length()) procesarComandoTexto(command.c_str());
      continue;
    }
    if (rxBuffer.length() >= sizeof(rxCommand) - 1) {
      rxBuffer = "";
      rxBufferLastByteAt = 0;
      Monitor.println("RX BLE: comando supera el limite de 383 bytes.");
      continue;
    }
    rxBuffer += byte;
    rxBufferLastByteAt = now;
    if (rxJsonCompleto()) {
      String command = rxBuffer;
      rxBuffer = "";
      rxBufferLastByteAt = 0;
      command.trim();
      if (command.length()) procesarComandoTexto(command.c_str());
    }
  }
}

static void cerrarFirebaseHttp() {
  if (firebaseHttpReady) firebaseHttp.end();
  firebaseHttpReady = false;
  firebaseActiveUrl = "";
}

static bool prepararFirebaseHttp(const String &endpoint) {
  if (!firebaseDeviceReady || WiFi.status() != WL_CONNECTED) return false;
  String baseUrl = String(FIREBASE_ROOT) + "/telemetria_esp/devices/" +
    firebaseDeviceToken;
  String liveUrl = baseUrl + "/live.json";
  String eventsUrl = baseUrl + "/events.json";
  String commandsUrl = baseUrl + "/commands.json";
  String statusUrl = baseUrl + "/status.json";
  if (liveUrl != firebaseUrl || eventsUrl != firebaseEventsUrl ||
      commandsUrl != firebaseCommandsUrl || statusUrl != firebaseStatusUrl) {
    cerrarFirebaseHttp();
    firebaseUrl = liveUrl;
    firebaseEventsUrl = eventsUrl;
    firebaseCommandsUrl = commandsUrl;
    firebaseStatusUrl = statusUrl;
  }
  if (firebaseHttpReady && endpoint != firebaseActiveUrl) cerrarFirebaseHttp();
  if (!firebaseHttpReady) {
    firebaseTls.setCACert(GTS_ROOT_R1);
    firebaseTls.setTimeout(FIREBASE_TIMEOUT_MS);
    firebaseHttp.setReuse(true);
    firebaseHttp.setTimeout(FIREBASE_TIMEOUT_MS);
    if (!firebaseHttp.begin(firebaseTls, endpoint)) {
      Monitor.println("Firebase: no se pudo abrir el canal RTDB.");
      firebaseRetryAt = millis() + 10000;
      return false;
    }
    firebaseHttp.addHeader("Content-Type", "application/json");
    firebaseHttpReady = true;
    firebaseActiveUrl = endpoint;
  }
  return true;
}

static int enviarFirebase(HTTPClient &http, bool &ready, const char *method,
    const String &body, String *response = nullptr) {
  int code = body.length() ? http.sendRequest(method, body) : http.sendRequest(method);
  lastFirebaseRequestAt = millis();
  if (code < 0) {
    Monitor.printf("Firebase %s: error de transporte %d (%s).\n",
      method, code, http.errorToString(code).c_str());
    http.end();
    ready = false;
    firebaseServerReady = false;
    firebaseRetryAt = millis() + 10000;
    return code;
  }
  if (response) *response = http.getString();
  else if (http.getSize() != -1) http.getString();
  if (code < 200 || code >= 300) {
    Monitor.printf("Firebase %s: HTTP %d.\n", method, code);
    firebaseServerReady = false;
    firebaseRetryAt = millis() + 10000;
  } else {
    firebaseServerReady = true;
    firebaseRetryAt = 0;
  }
  return code;
}

static const char BLACKBOX_BASE64[] =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
static uint8_t blackboxTransferBytes[BLACKBOX_WIFI_RECORDS_PER_CHUNK * sizeof(BlackboxSample)];
static char blackboxEncodedData[((sizeof(blackboxTransferBytes) + 2) / 3) * 4 + 1];
static char blackboxFirebaseBody[1400];

static size_t blackboxBase64(const uint8_t *input, size_t length, char *output, size_t capacity) {
  size_t required = ((length + 2) / 3) * 4;
  if (capacity <= required) return 0;
  size_t in = 0, out = 0;
  while (in < length) {
    uint32_t value = (uint32_t)input[in++] << 16;
    bool hasSecond = in < length;
    if (hasSecond) value |= (uint32_t)input[in++] << 8;
    bool hasThird = in < length;
    if (hasThird) value |= input[in++];
    output[out++] = BLACKBOX_BASE64[(value >> 18) & 63];
    output[out++] = BLACKBOX_BASE64[(value >> 12) & 63];
    output[out++] = hasSecond ? BLACKBOX_BASE64[(value >> 6) & 63] : '=';
    output[out++] = hasThird ? BLACKBOX_BASE64[value & 63] : '=';
  }
  output[out] = '\0';
  return out;
}

static bool blackboxLeerChunk(BlackboxTransfer &transfer, size_t recordsPerChunk,
    size_t &recordsInChunk, size_t &bytesInChunk) {
  if (!transfer.active || transfer.nextChunk >= transfer.chunkCount) return false;
  size_t first = (size_t)transfer.nextChunk * recordsPerChunk;
  recordsInChunk = min(recordsPerChunk, (size_t)transfer.sampleCount - first);
  bytesInChunk = recordsInChunk * sizeof(BlackboxSample);
  size_t offset = sizeof(BlackboxHeader) + first * sizeof(BlackboxSample);
  if (!transfer.file.seek(offset) ||
      transfer.file.read(blackboxTransferBytes, bytesInChunk) != bytesInChunk) return false;
  return blackboxBase64(blackboxTransferBytes, bytesInChunk,
    blackboxEncodedData, sizeof(blackboxEncodedData)) > 0;
}

static String blackboxFirebaseBase(const String &id) {
  return String(FIREBASE_ROOT) + "/telemetria_esp/devices/" +
    firebaseDeviceToken + "/status/blackbox/" + id;
}

static int blackboxEnviarFirebase(const String &path, const char *method, const String &body) {
  String endpoint = blackboxFirebaseBase(path) + ".json";
  if (!prepararFirebaseHttp(endpoint)) return -1;
  return enviarFirebase(firebaseHttp, firebaseHttpReady, method, body);
}

static void blackboxSubirFirebase(uint32_t now) {
  if (!blackboxFsReady || !firebaseDeviceReady || WiFi.status() != WL_CONNECTED) return;
  if (!blackboxLastStatusAt || (uint32_t)(now - blackboxLastStatusAt) >= 5000) {
    String pendiente;
    bool hayPendiente = blackboxBuscarPendiente(pendiente);
    snprintf(blackboxFirebaseBody, sizeof(blackboxFirebaseBody),
      "{\"recording\":%s,\"pending\":%s,\"fsReady\":true,\"usedBytes\":%u,"
      "\"totalBytes\":%u,\"ts\":{\".sv\":\"timestamp\"}}",
      blackboxRecording ? "true" : "false", hayPendiente ? "true" : "false",
      (unsigned)LittleFS.usedBytes(), (unsigned)LittleFS.totalBytes());
    blackboxLastStatusAt = now;
    blackboxEnviarFirebase("_state", "PUT", String(blackboxFirebaseBody));
    return;
  }
  if (blackboxDeleteCloudId.length()) {
    if (blackboxEnviarFirebase(blackboxDeleteCloudId, "DELETE", "") == 200) {
      Monitor.printf("Caja negra: copia Firebase %s retirada tras confirmacion.\n",
        blackboxDeleteCloudId.c_str());
      blackboxDeleteCloudId = "";
    }
    return;
  }
  if ((int32_t)(now - blackboxWifiNextAt) < 0) return;
  blackboxWifiNextAt = now + BLACKBOX_WIFI_CHUNK_MS;

  String pendiente;
  bool hayPendiente = blackboxBuscarPendiente(pendiente);
  if (blackboxSyncEmptyPending && !hayPendiente) {
    blackboxSyncEmptyPending = false;
    snprintf(blackboxFirebaseBody, sizeof(blackboxFirebaseBody),
      "{\"pending\":0,\"ts\":{\".sv\":\"timestamp\"}}");
    blackboxEnviarFirebase("_sync", "PUT", String(blackboxFirebaseBody));
    return;
  }
  if (!blackboxWifiTransfer.active) {
    if (!blackboxAbrirTransferencia(blackboxWifiTransfer, BLACKBOX_WIFI_RECORDS_PER_CHUNK)) return;
    hayPendiente = true;
  }
  BlackboxTransfer &transfer = blackboxWifiTransfer;
  if (transfer.waitingAck) {
    if ((uint32_t)(now - transfer.lastActivityAt) < BLACKBOX_RETRY_MS) return;
    transfer.waitingAck = false;
    transfer.metaSent = false;
    transfer.nextChunk = 0;
    Monitor.printf("Caja negra: reintentando transferencia Firebase de %s.\n",
      transfer.id.c_str());
  }
  if (!transfer.metaSent) {
    snprintf(blackboxFirebaseBody, sizeof(blackboxFirebaseBody),
      "{\"id\":\"%s\",\"format\":\"mxbb1\",\"startMs\":%llu,\"endMs\":%llu,"
      "\"sampleCount\":%lu,\"chunkCount\":%lu,\"complete\":false}",
      transfer.id.c_str(), (unsigned long long)transfer.startTimestampMs,
      (unsigned long long)transfer.endTimestampMs, (unsigned long)transfer.sampleCount,
      (unsigned long)transfer.chunkCount);
    if (blackboxEnviarFirebase(transfer.id + "/meta", "PUT",
        String(blackboxFirebaseBody)) == 200) {
      transfer.metaSent = true;
      transfer.lastActivityAt = now;
      Monitor.printf("Caja negra: enviando %s por Firebase (%lu muestras).\n",
        transfer.id.c_str(), (unsigned long)transfer.sampleCount);
    }
    return;
  }
  if (transfer.nextChunk < transfer.chunkCount) {
    size_t recordsInChunk = 0, bytesInChunk = 0;
    if (!blackboxLeerChunk(transfer, BLACKBOX_WIFI_RECORDS_PER_CHUNK,
        recordsInChunk, bytesInChunk)) {
      Monitor.println("Caja negra: no se pudo leer un bloque para Firebase.");
      return;
    }
    snprintf(blackboxFirebaseBody, sizeof(blackboxFirebaseBody),
      "{\"data\":\"%s\"}", blackboxEncodedData);
    String path = transfer.id + "/chunks/" + String(transfer.nextChunk);
    if (blackboxEnviarFirebase(path, "PUT", String(blackboxFirebaseBody)) == 200) {
      ++transfer.nextChunk;
      transfer.lastActivityAt = now;
    }
    return;
  }
  snprintf(blackboxFirebaseBody, sizeof(blackboxFirebaseBody),
    "{\"id\":\"%s\",\"format\":\"mxbb1\",\"startMs\":%llu,\"endMs\":%llu,"
    "\"sampleCount\":%lu,\"chunkCount\":%lu,\"complete\":true}",
    transfer.id.c_str(), (unsigned long long)transfer.startTimestampMs,
    (unsigned long long)transfer.endTimestampMs, (unsigned long)transfer.sampleCount,
    (unsigned long)transfer.chunkCount);
  if (blackboxEnviarFirebase(transfer.id + "/meta", "PUT",
      String(blackboxFirebaseBody)) == 200) {
    transfer.waitingAck = true;
    transfer.lastActivityAt = now;
    Monitor.printf("Caja negra: %s completa en Firebase; esperando ACK del piloto.\n",
      transfer.id.c_str());
  }
}

static bool blackboxPrepararFrameBle(uint32_t now) {
  if (!subscribed) return false;
  if (!blackboxBleTransfer.active) {
    String path;
    if (!blackboxBuscarPendiente(path)) {
      if (!blackboxSyncEmptyPending) return false;
      blackboxSyncEmptyPending = false;
      int n = snprintf(jsonLine, sizeof(jsonLine), "{\"blackbox\":{\"kind\":\"empty\"}}\n");
      if (n < 0 || (size_t)n >= sizeof(jsonLine)) return false;
      jsonLength = (size_t)n;
      blackboxBleFrameKind = 4;
    } else if (!blackboxAbrirTransferencia(blackboxBleTransfer,
        BLACKBOX_BLE_RECORDS_PER_CHUNK)) {
      return false;
    }
    if (blackboxBleFrameKind == 4) {
      jsonOffset = 0;
      sendingActive = sendingBlackboxChunk = true;
      return true;
    }
  }

  BlackboxTransfer &transfer = blackboxBleTransfer;
  if (transfer.waitingAck) {
    if ((uint32_t)(now - transfer.lastActivityAt) < BLACKBOX_RETRY_MS) return false;
    transfer.waitingAck = false;
    transfer.metaSent = false;
    transfer.nextChunk = 0;
  }
  int n = -1;
  if (!transfer.metaSent) {
    n = snprintf(jsonLine, sizeof(jsonLine),
      "{\"blackbox\":{\"kind\":\"meta\",\"id\":\"%s\",\"format\":\"mxbb1\","
      "\"startMs\":%llu,\"endMs\":%llu,\"sampleCount\":%lu,\"chunkCount\":%lu}}\n",
      transfer.id.c_str(), (unsigned long long)transfer.startTimestampMs,
      (unsigned long long)transfer.endTimestampMs, (unsigned long)transfer.sampleCount,
      (unsigned long)transfer.chunkCount);
    blackboxBleFrameKind = 1;
  } else if (transfer.nextChunk < transfer.chunkCount) {
    size_t recordsInChunk = 0, bytesInChunk = 0;
    if (!blackboxLeerChunk(transfer, BLACKBOX_BLE_RECORDS_PER_CHUNK,
        recordsInChunk, bytesInChunk)) return false;
    n = snprintf(jsonLine, sizeof(jsonLine),
      "{\"blackbox\":{\"kind\":\"chunk\",\"id\":\"%s\",\"index\":%lu,\"data\":\"%s\"}}\n",
      transfer.id.c_str(), (unsigned long)transfer.nextChunk, blackboxEncodedData);
    blackboxBleFrameKind = 2;
  } else {
    n = snprintf(jsonLine, sizeof(jsonLine),
      "{\"blackbox\":{\"kind\":\"complete\",\"id\":\"%s\"}}\n", transfer.id.c_str());
    blackboxBleFrameKind = 3;
  }
  if (n < 0 || (size_t)n >= sizeof(jsonLine)) {
    blackboxBleFrameKind = 0;
    Monitor.println("Caja negra: paquete BLE excede el buffer disponible.");
    return false;
  }
  jsonLength = (size_t)n;
  jsonOffset = 0;
  sendingActive = sendingBlackboxChunk = true;
  return true;
}

static void cargarPreferenciasTelemetria() {
  wifiSsid = WIFI_DEFAULT_SSID;
  wifiPassword = "";
  wifiPasswordConfigurada = false;
  if (!wifiPrefs.begin("mx_telemetria", false)) {
    firebaseDeviceReady = false;
    firebasePublishEnabled = false;
    Monitor.println("Preferences: no se pudo abrir mx_telemetria.");
    return;
  }

  bool tieneSsid = wifiPrefs.isKey("ssid");
  bool tienePassword = wifiPrefs.isKey("password");
  bool tieneUid = wifiPrefs.isKey("firebaseUid");
  bool tieneToken = wifiPrefs.isKey("deviceToken");
  bool tienePrivacidad = wifiPrefs.isKey("hideGps");
  if (tieneSsid) {
    wifiSsid = wifiPrefs.getString("ssid", "");
    tieneSsid = wifiSsid.length() > 0;
  }
  if (tienePassword) wifiPassword = wifiPrefs.getString("password", "");
  wifiPasswordConfigurada = tienePassword;
  if (tieneUid) {
    firebaseUid = wifiPrefs.getString("firebaseUid", "");
    tieneUid = firebaseUid.length() > 0;
  }
  if (tieneToken) {
    firebaseDeviceToken = wifiPrefs.getString("deviceToken", "");
    tieneToken = firebaseDeviceToken.length() > 0;
  }
  if (tienePrivacidad) firebaseHideLocation = wifiPrefs.getBool("hideGps", true);

  String previousCommand = wifiPrefs.getString("lastCmd", "");
  Preferences legacyPrefs;
  if (legacyPrefs.begin("mxwifi", true)) {
    if (!tieneSsid && legacyPrefs.isKey("ssid"))
      wifiSsid = legacyPrefs.getString("ssid", WIFI_DEFAULT_SSID);
    if (!tienePassword) {
      if (legacyPrefs.isKey("password")) {
        wifiPassword = legacyPrefs.getString("password", "");
        tienePassword = true;
      } else if (legacyPrefs.isKey("pass")) {
        wifiPassword = legacyPrefs.getString("pass", "");
        tienePassword = true;
      }
    }
    if (!tieneUid) firebaseUid = legacyPrefs.getString("authUid", "");
    if (!tieneToken) firebaseDeviceToken = legacyPrefs.getString("devToken", "");
    if (!tienePrivacidad && legacyPrefs.isKey("hideGps")) {
      firebaseHideLocation = legacyPrefs.getBool("hideGps", true);
      tienePrivacidad = true;
    }
    if (!previousCommand.length()) previousCommand = legacyPrefs.getString("lastCmd", "");
    legacyPrefs.end();
  }

  wifiPasswordConfigurada = tienePassword;
  if (!wifiSsid.length()) wifiSsid = WIFI_DEFAULT_SSID;
  if (!tienePassword) wifiPassword = "";
  firebaseDeviceReady = uidFirebaseValido(firebaseUid.c_str()) &&
    deviceTokenValido(firebaseDeviceToken.c_str());
  firebasePublishEnabled = firebaseDeviceReady;
  strlcpy(lastCloudCommandId, previousCommand.c_str(), sizeof(lastCloudCommandId));

  bool guardado = true;
  if (wifiPrefs.getString("ssid", "") != wifiSsid)
    guardado = wifiPrefs.putString("ssid", wifiSsid) > 0 && guardado;
  if (tienePassword && (!wifiPrefs.isKey("password") ||
      wifiPrefs.getString("password", "") != wifiPassword))
    guardado = wifiPrefs.putString("password", wifiPassword) > 0 && guardado;
  if (firebaseUid.length() && wifiPrefs.getString("firebaseUid", "") != firebaseUid)
    guardado = wifiPrefs.putString("firebaseUid", firebaseUid) > 0 && guardado;
  if (firebaseDeviceToken.length() &&
      wifiPrefs.getString("deviceToken", "") != firebaseDeviceToken)
    guardado = wifiPrefs.putString("deviceToken", firebaseDeviceToken) > 0 && guardado;
  if (firebaseDeviceReady && !wifiPrefs.getBool("fbEnabled", false))
    guardado = wifiPrefs.putBool("fbEnabled", true) && guardado;
  if (!tienePrivacidad)
    guardado = wifiPrefs.putBool("hideGps", firebaseHideLocation) && guardado;
  if (previousCommand.length() && wifiPrefs.getString("lastCmd", "") != previousCommand)
    guardado = wifiPrefs.putString("lastCmd", previousCommand) > 0 && guardado;
  wifiPrefs.end();

  Monitor.printf("NVS telemetria: SSID=%s (%u caracteres); password=%s (%u caracteres, oculta); UID=%s; deviceToken=%s\n",
    wifiSsid.length() ? wifiSsid.c_str() : "ausente",
    (unsigned)wifiSsid.length(),
    wifiPasswordConfigurada ? "guardada" : "ausente",
    (unsigned)wifiPassword.length(),
    firebaseUid.length() ? firebaseUid.c_str() : "ausente",
    deviceTokenValido(firebaseDeviceToken.c_str()) ? "guardado (64 hex)" :
      firebaseDeviceToken.length() ? "presente pero invalido" : "ausente");
  if (firebaseDeviceReady)
    Monitor.println("Firebase: UID y token recuperados; publicacion automatica preparada.");
  else
    Monitor.println("Firebase: falta vincular el dispositivo desde Telemetria.");
  if (!guardado) Monitor.println("Preferences: no se pudieron persistir todos los valores migrados.");
}

static void iniciarPortalWifi() {
  WiFi.mode(WIFI_AP_STA);
  if (!WiFi.softAP("METROPOLITANO-SETUP", "metropilot")) {
    Monitor.println("Wi-Fi setup: no se pudo iniciar el punto de acceso.");
    return;
  }
  IPAddress portalIp = WiFi.softAPIP();
  wifiSetupDns.start(53, "*", portalIp);
  wifiSetupServer.on("/", HTTP_GET, []() {
    static const char page[] =
      "<!doctype html><html lang='es'><meta name='viewport' content='width=device-width,initial-scale=1'>"
      "<meta charset='utf-8'><title>Configurar METROPOLITANO</title>"
      "<body style='font:16px system-ui;max-width:520px;margin:2rem auto;padding:0 1rem;background:#10151b;color:#f5f7fa'>"
      "<h1>Configurar Wi-Fi del ESP32</h1><p>Desde Telemetría, usa «Guardar Wi-Fi en ESP32». "
      "También puedes completar estos campos manualmente.</p>"
      "<form method='post' action='/configure'>"
      "<label>Red Wi-Fi (SSID)<br><input name='ssid' maxlength='32' required></label><br><br>"
      "<label>Contraseña Wi-Fi<br><input name='password' type='password' maxlength='63'></label><br><br>"
      "<label>UID Firebase<br><input name='uid' maxlength='64' required></label><br><br>"
      "<label>Token del dispositivo<br><input name='deviceToken' minlength='64' maxlength='64' required></label><br><br>"
      "<button type='submit'>Guardar y conectar</button></form></body></html>";
    wifiSetupServer.send(200, "text/html; charset=utf-8", page);
  });
  wifiSetupServer.on("/configure", HTTP_POST, []() {
    String ssid = wifiSetupServer.arg("ssid");
    String password = wifiSetupServer.arg("password");
    String uid = wifiSetupServer.arg("uid");
    String token = wifiSetupServer.arg("deviceToken");
    if (!ssid.length() || ssid.length() > 32 || password.length() > 63 ||
        !uidFirebaseValido(uid.c_str()) || !deviceTokenValido(token.c_str())) {
      wifiSetupServer.send(400, "text/plain; charset=utf-8",
        "Configuracion invalida: revisa red, UID y token.");
      return;
    }
    if (!wifiPrefs.begin("mx_telemetria", false)) {
      wifiSetupServer.send(500, "text/plain; charset=utf-8",
        "No se pudo abrir el almacenamiento del ESP32.");
      return;
    }
    bool saved = wifiPrefs.putString("ssid", ssid) > 0;
    saved = wifiPrefs.putString("password", password) > 0 && saved;
    saved = wifiPrefs.putString("firebaseUid", uid) > 0 && saved;
    saved = wifiPrefs.putString("deviceToken", token) > 0 && saved;
    saved = wifiPrefs.putBool("fbEnabled", true) && saved;
    wifiPrefs.end();
    if (!saved) {
      wifiSetupServer.send(500, "text/plain; charset=utf-8",
        "No se pudieron guardar todas las credenciales.");
      return;
    }
    wifiSsid = ssid;
    wifiPassword = password;
    wifiPasswordConfigurada = true;
    firebaseUid = uid;
    firebaseDeviceToken = token;
    firebaseDeviceReady = true;
    firebasePublishEnabled = true;
    firebaseServerReady = false;
    firebaseFirstWriteReported = false;
    firebaseLiveHttpStatus = 0;
    lastWifiLiveAt = 0;
    firebaseRetryAt = 0;
    firebaseUrl = "";
    firebaseEventsUrl = "";
    firebaseCommandsUrl = "";
    firebaseStatusUrl = "";
    cerrarFirebaseHttp();
    wifiSetupServer.send(200, "text/html; charset=utf-8",
      "<!doctype html><meta charset='utf-8'><meta name='viewport' content='width=device-width'>"
      "<h1>Configuracion guardada</h1><p>El ESP32 se conectara a la red indicada. "
      "Puedes volver a Telemetria.</p>");
    WiFi.disconnect();
    WiFi.begin(wifiSsid.c_str(), wifiPassword.c_str());
    lastWifiReconnectAt = millis();
    Monitor.println("Wi-Fi setup: SSID y acceso Firebase recibidos por el portal local.");
  });
  wifiSetupServer.onNotFound([]() {
    wifiSetupServer.sendHeader("Location", "http://192.168.4.1/");
    wifiSetupServer.send(302, "text/plain", "");
  });
  wifiSetupServer.begin();
  wifiSetupPortalReady = true;
  Monitor.printf("Wi-Fi setup: AP METROPOLITANO-SETUP, clave metropilot, portal http://%u.%u.%u.%u/.\n",
    portalIp[0], portalIp[1], portalIp[2], portalIp[3]);
}

static void iniciarWiFi() {
  WiFi.onEvent([](WiFiEvent_t event, WiFiEventInfo_t info) {
    if (event == ARDUINO_EVENT_WIFI_STA_GOT_IP) {
      IPAddress ip = WiFi.localIP();
      lastWifiReconnectAt = millis();
      Monitor.printf("Wi-Fi GOT_IP: %u.%u.%u.%u RSSI=%d dBm.\n",
        ip[0], ip[1], ip[2], ip[3], WiFi.RSSI());
    } else if (event == ARDUINO_EVENT_WIFI_STA_DISCONNECTED) {
      Monitor.printf("Wi-Fi STA desconectado: reason=%u\n",
        (unsigned)info.wifi_sta_disconnected.reason);
    }
  });
  WiFi.mode(WIFI_AP_STA);
  WiFi.setSleep(false);
  WiFi.setTxPower(WIFI_POWER_11dBm);
  WiFi.setAutoReconnect(true);
  if (!wifiSsid.length()) {
    Monitor.println("Wi-Fi: configura el SSID desde Ajustes de Telemetria.");
    return;
  }
  if (!wifiPasswordConfigurada) {
    Monitor.println("Wi-Fi: no hay contraseña guardada; configúrala una vez desde Telemetría.");
    return;
  }
  WiFi.begin(wifiSsid.c_str(), wifiPassword.c_str());
  lastWifiReconnectAt = millis();
  Monitor.printf("Wi-Fi: conectando a SSID guardado (%u caracteres).\n",
    (unsigned)wifiSsid.length());
}

static void enviarMuestraFirebase(const Sample &sample) {
  char lat[24], lon[24];
  bool gpsVisible = !firebaseHideLocation && sample.gpsFixFresh &&
    sample.lat != MISSING && sample.lon != MISSING;
  snprintf(lat, sizeof(lat), gpsVisible ? "%.7f" : "null", sample.lat);
  snprintf(lon, sizeof(lon), gpsVisible ? "%.7f" : "null", sample.lon);
  char hwStatus[80];
  formatoEstadoHardware(sample, hwStatus, sizeof(hwStatus));
  String nombre = jsonEscaped(firebaseName);
  String disc = jsonEscaped(firebaseDisc);
  String circuito = jsonEscaped(firebaseCircuit);
  char body[1200];
  int length = snprintf(body, sizeof(body),
    "{\"ts\":{\".sv\":\"timestamp\"},\"nombre\":\"%s\",\"disc\":\"%s\",\"circuito\":\"%s\","
    "\"wifi\":true,\"firebase\":true,\"ble\":%s,\"linkActive\":%s,\"hasTrack\":%s,"
    "\"hwOk\":%s,\"hwStatus\":\"%s\",\"lat\":%s,\"lon\":%s,\"vel\":%.2f,\"roll\":%.2f,\"pitch\":%.2f,"
    "\"g\":%d,\"gas\":%d,\"freno\":%d,\"sats\":%d,\"hdop\":%.2f,\"gpsTs\":%llu,"
    "\"muestra\":{\"ts\":%llu,\"gpsTs\":%llu,\"gpsTimeValid\":%s,\"wifi\":true,"
    "\"firebase\":true,\"wifiFirebase\":%s,\"ble\":%s,\"linkActive\":%s,\"hasTrack\":%s,"
    "\"hwOk\":%s,\"hwStatus\":\"%s\","
    "\"sats\":%d,\"hdop\":%.2f,\"spd\":%.2f,\"vel\":%.2f,\"lat\":%s,\"lon\":%s,"
    "\"roll\":%.2f,\"pitch\":%.2f,\"s\":%d,\"g\":%d,\"gas\":%d,\"fb\":%d,\"freno\":%d,"
    "\"gx\":%.3f,\"gy\":%.3f,\"gz\":%.3f,\"rx\":%.2f,\"ry\":%.2f,\"yaw\":%.2f}}",
    nombre.c_str(), disc.c_str(), circuito.c_str(),
    sample.bleConnected ? "true" : "false", sample.linkActive ? "true" : "false",
    sample.hasTrack ? "true" : "false", sample.hwOk ? "true" : "false", hwStatus,
    lat, lon, sample.spd, sample.roll,
    sample.pitch, sample.g, sample.g, sample.fb, sample.sats, sample.hdop,
    (unsigned long long)sample.gpsTs, (unsigned long long)sample.ts,
    (unsigned long long)sample.gpsTs, sample.gpsTimeValid ? "true" : "false",
    sample.wifiFirebase ? "true" : "false", sample.bleConnected ? "true" : "false",
    sample.linkActive ? "true" : "false", sample.hasTrack ? "true" : "false",
    sample.hwOk ? "true" : "false", hwStatus,
    sample.sats, sample.hdop, sample.spd, sample.spd, lat, lon, sample.roll,
    sample.pitch, sample.s, sample.g, sample.g, sample.fb, sample.fb, sample.gx, sample.gy,
    sample.gz, sample.rx, sample.ry, sample.yaw);
  if (length < 0 || (size_t)length >= sizeof(body)) {
    Monitor.println("Firebase: muestra demasiado larga; se omite.");
    return;
  }
  String payload(body);
  int code = enviarFirebase(firebaseHttp, firebaseHttpReady, "PATCH", payload);
  firebaseLiveHttpStatus = code;
  if (!firebaseFirstWriteReported) {
    firebaseFirstWriteReported = true;
    if (code >= 0)
      Monitor.printf("Firebase primer PATCH canal de dispositivo: HTTP %d.\n", code);
    else
      Monitor.printf("Firebase primer PATCH canal de dispositivo: transporte %d.\n", code);
  }
  if (code == 200) {
    lastWifiLiveAt = millis();
    if ((uint32_t)(lastWifiLiveAt - lastFirebaseOkLogAt) >= 5000) {
      lastFirebaseOkLogAt = lastWifiLiveAt;
      Monitor.println("Firebase OK (200): telemetria Wi-Fi guardada en ruta privada.");
    }
  }
}

static void retirarMuestraFirebase() {
  const String body =
    "{\"nombre\":null,\"disc\":null,\"circuito\":null,\"muestra\":null,"
    "\"lat\":null,\"lon\":null,\"vel\":null,\"roll\":null,\"pitch\":null,"
    "\"g\":null,\"gas\":null,\"freno\":null,\"sats\":null,\"hdop\":null,\"gpsTs\":null}";
  if (enviarFirebase(firebaseHttp, firebaseHttpReady, "PATCH", body) == 200)
    firebaseClearPublicPending = false;
}

static void publicarEventoFirebase(const RecorderRecord &event) {
  const char *kind = event.kind == 1 ? "lap" : event.kind == 2 ? "sector" : "fall";
  char lat[24], lon[24];
  if (firebaseHideLocation || !isfinite(event.lat) || !isfinite(event.lon) ||
      fabs(event.lat) > 90 || fabs(event.lon) > 180) {
    strcpy(lat, "null");
    strcpy(lon, "null");
  } else {
    snprintf(lat, sizeof(lat), "%.7f", event.lat);
    snprintf(lon, sizeof(lon), "%.7f", event.lon);
  }
  char body[640];
  int length = snprintf(body, sizeof(body),
    "{\"%lu\":{\"kind\":\"%s\",\"lapSeq\":%lu,\"sector\":%u,"
    "\"timestampGpsMs\":%llu,\"tiempoVueltaMs\":%lu,\"tSector1Ms\":%lu,"
    "\"tSector2Ms\":%lu,\"tSector3Ms\":%lu,\"vmaxKmh\":%.2f,"
    "\"rollMaxIzq\":%.2f,\"rollMaxDer\":%.2f,\"frenadaMaxG\":%.3f,"
    "\"acelMaxG\":%.3f,\"gasFondoPct\":%.2f,\"msFrenando\":%lu,"
    "\"tiempoPerdidoMs\":%lu,\"lat\":%s,\"lon\":%s}}",
    (unsigned long)event.seq, kind, (unsigned long)event.seq, event.sector,
    (unsigned long long)event.timestampGpsMs, (unsigned long)event.lapMs,
    (unsigned long)event.sector1Ms, (unsigned long)event.sector2Ms,
    (unsigned long)event.sector3Ms, event.vmaxKmh, event.rollMaxLeft,
    event.rollMaxRight, event.brakingMaxG, event.accelerationMaxG,
    event.fullThrottlePct, (unsigned long)event.brakingMs,
    (unsigned long)event.timeLostMs, lat, lon);
  if (length < 0 || (size_t)length >= sizeof(body)) return;
  if (!prepararFirebaseHttp(firebaseEventsUrl)) return;
  if (enviarFirebase(firebaseHttp, firebaseHttpReady, "PATCH", String(body)) == 200) {
    recorderAckSequence = event.seq;
    if (recorderReady && !telemetryPrefs.putUInt("ack", recorderAckSequence))
      Monitor.println("Firebase: no se pudo guardar el ACK del evento.");
  }
}

static void serviceFirebase(uint32_t now, const Sample &sample) {
  wl_status_t wifiStatus = WiFi.status();
  if (wifiStatus != WL_CONNECTED) {
    if (wifiSsid.length() && wifiPasswordConfigurada &&
        (uint32_t)(now - lastWifiReconnectAt) >= WIFI_RETRY_MS) {
      bool retryStarted = WiFi.reconnect();
      lastWifiReconnectAt = now;
      Monitor.printf("Wi-Fi: reintento explícito de asociación %s.\n",
        retryStarted ? "iniciado" : "fallido");
    }
    if (firebaseHttpReady) cerrarFirebaseHttp();
    firebaseServerReady = false;
    return;
  }
  if (firebaseRetryAt && (int32_t)(now - firebaseRetryAt) < 0) return;
  if (lastFirebaseRequestAt &&
      (uint32_t)(now - lastFirebaseRequestAt) < FIREBASE_MIN_REQUEST_GAP_MS) return;
  if (!firebaseDeviceReady && firebasePublishEnabled &&
      (int32_t)(now - firebasePublishLeaseAt) >= 0) {
    firebasePublishEnabled = false;
    firebaseClearPublicPending = true;
    Monitor.println("Firebase: expiró el permiso temporal para compartir.");
  }
  if (firebaseClearPublicPending) {
    if (prepararFirebaseHttp(firebaseUrl)) retirarMuestraFirebase();
    return;
  }
  if (firebasePublishEnabled && (uint32_t)(now - lastWifiLiveAt) >= WIFI_LIVE_MS) {
    if (prepararFirebaseHttp(firebaseUrl)) enviarMuestraFirebase(sample);
    return;
  }
  if (firebaseDeviceReady && firebasePublishEnabled) {
    const RecorderRecord *event = siguienteEventoPendiente();
    if (event) {
      publicarEventoFirebase(*event);
      return;
    }
  }
  if (firebaseDeviceReady) {
    uint32_t requestBeforeBlackbox = lastFirebaseRequestAt;
    blackboxSubirFirebase(now);
    if (lastFirebaseRequestAt != requestBeforeBlackbox) return;
    if (firebaseRetryAt && (int32_t)(now - firebaseRetryAt) < 0) return;
  }
  if (!firebaseDeviceReady ||
      (uint32_t)(now - lastWifiCommandAt) < WIFI_COMMAND_MS) return;
  if (!prepararFirebaseHttp(firebaseCommandsUrl)) return;
  lastWifiCommandAt = now;
  String response;
  if (enviarFirebase(firebaseHttp, firebaseHttpReady, "GET", "", &response) != 200) return;
  char command[sizeof(rxCommand)], commandId[sizeof(lastCloudCommandId)];
  if (!jsonObjectField(response.c_str(), "command", command, sizeof(command)) ||
      !jsonStringField(command, "id", commandId, sizeof(commandId)) || !commandId[0]) return;
  if (strcmp(commandId, lastCloudCommandId) != 0) {
    if (!procesarComandoTexto(command)) return;
    strncpy(lastCloudCommandId, commandId, sizeof(lastCloudCommandId) - 1);
    lastCloudCommandId[sizeof(lastCloudCommandId) - 1] = '\0';
    if (wifiPrefs.begin("mx_telemetria", false)) {
      wifiPrefs.putString("lastCmd", lastCloudCommandId);
      wifiPrefs.end();
    }
  }
  String ack = "{\"ack\":\"" + jsonEscaped(String(commandId)) +
    "\",\"wifi\":true,\"firebase\":true,\"ts\":{\".sv\":\"timestamp\"}}";
  if (prepararFirebaseHttp(firebaseStatusUrl))
    enviarFirebase(firebaseHttp, firebaseHttpReady, "PATCH", ack);
  if (prepararFirebaseHttp(firebaseCommandsUrl))
    enviarFirebase(firebaseHttp, firebaseHttpReady, "PATCH", "{\"command\":null}");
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
  queueBeep(2600, 70, 35);
}

static void registrarCaida(uint64_t timestamp, const Sample &sample) {
  if (fallActive) return;
  RecorderRecord event = {};
  event.kind = 3;
  event.timestampGpsMs = timestamp;
  event.lat = sample.lat;
  event.lon = sample.lon;
  currentFallRecord = guardarEvento(event);
  blackboxPendingEvents |= BLACKBOX_EVENT_FALL;
  blackboxEventLatitude = sample.lat;
  blackboxEventLongitude = sample.lon;
  queueBeep(2700, 250, 80);
  queueBeep(3300, 250, 60);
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

static void iniciarParpadeoMeta() {
  greenLapTransitionsLeft = 8;
  greenLapLedOn = false;
  nextGreenLapToggleAt = millis();
}

static void actualizarLedsSemaforo(bool todoOk, bool enlaceActivo, uint32_t now) {
  bool rojoEncendido = !todoOk;
  if (!todoOk && !enlaceActivo) {
    if ((uint32_t)(now - lastRedLedToggleAt) >= 500) {
      lastRedLedToggleAt = now;
      redLedBlinkOn = !redLedBlinkOn;
    }
    rojoEncendido = redLedBlinkOn;
  } else {
    redLedBlinkOn = true;
    lastRedLedToggleAt = now;
  }
  digitalWrite(LED_RED_PIN, rojoEncendido ? HIGH : LOW);

  bool verdeEncendido = todoOk;
  if (greenLapTransitionsLeft) {
    if ((int32_t)(now - nextGreenLapToggleAt) >= 100) {
      nextGreenLapToggleAt = now;
      greenLapLedOn = !greenLapLedOn;
      --greenLapTransitionsLeft;
    }
    if (greenLapTransitionsLeft) verdeEncendido = greenLapLedOn;
  }
  digitalWrite(LED_GREEN_PIN, verdeEncendido ? HIGH : LOW);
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
      iniciarParpadeoMeta();
      blackboxPendingEvents |= BLACKBOX_EVENT_META;
      blackboxEventLatitude = latMeta;
      blackboxEventLongitude = lonMeta;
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
        bool personalBest = sessionBestLapMs && activeLap.lapMs < sessionBestLapMs;
        if (!sessionBestLapMs || activeLap.lapMs < sessionBestLapMs)
          sessionBestLapMs = activeLap.lapMs;
        guardarEvento(activeLap);
        beepLap(personalBest);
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
static bool wasSubscribed = false, needLive = false, livePending = false;
static uint32_t lastFragmentAt = 0, lastSampleAt = 0;

void beginSending(const Sample &sample) {
  sendingBlackboxChunk = false;
  blackboxBleFrameKind = 0;
  sending = sample;
  char hwStatus[80];
  String blackboxPendingPath;
  bool blackboxPending = blackboxBuscarPendiente(blackboxPendingPath);
  formatoEstadoHardware(sample, hwStatus, sizeof(hwStatus));
  int n = snprintf(jsonLine, sizeof(jsonLine),
    "{\"boot\":%lu,\"wifi\":%s,\"firebase\":%s,\"firebaseHttpStatus\":%d,\"wifiFirebase\":%s,\"ble\":%s,"
    "\"linkActive\":%s,\"hasTrack\":%s,\"hwOk\":%s,\"hwStatus\":\"%s\","
    "\"blackboxStatus\":{\"recording\":%s,\"pending\":%s,\"fsReady\":%s},"
    "\"buf\":%d,\"ts\":%llu,\"gpsTs\":%llu,\"gpsTimeValid\":%s,\"hdop\":%.2f,"
    "\"t1\":-999,\"t2\":-999,\"t3\":-999,\"v\":-999,"
    "\"s\":%d,\"g\":%d,\"fb\":%d,\"roll\":%.2f,\"pitch\":%.2f,\"yaw\":%.2f,"
    "\"gx\":%.3f,\"gy\":%.3f,\"gz\":%.2f,\"rx\":%.1f,\"ry\":%.1f,\"sats\":%d,\"spd\":%.2f,\"lat\":%.7f,\"lon\":%.7f,\"hdg\":%.2f}\n",
    (unsigned long)bootId, WiFi.status() == WL_CONNECTED ? "true" : "false",
    WiFi.status() == WL_CONNECTED && firebaseServerReady ? "true" : "false",
    firebaseLiveHttpStatus,
    sample.wifiFirebase ? "true" : "false", sample.bleConnected ? "true" : "false",
    sample.linkActive ? "true" : "false", sample.hasTrack ? "true" : "false",
    sample.hwOk ? "true" : "false", hwStatus, blackboxRecording ? "true" : "false",
    blackboxPending ? "true" : "false", blackboxFsReady ? "true" : "false",
    sample.buffered ? 1 : 0, (unsigned long long)sample.ts,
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
      if (!sendingBlackboxChunk) restoreFront(sending);
      sendingActive = false;
    }
    if (!ready) {
      blackboxCerrarTransferencia(blackboxBleTransfer);
      sendingBlackboxChunk = false;
      blackboxBleFrameKind = 0;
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
  if (!sendingActive && (bleVinculacionAckPending || bleWifiConfigAckPending)) {
    static const char vinculado[] = "VINCULACION_OK\n";
    static const char wifiGuardado[] = "WIFI_CONFIG_OK\n";
    const char *ack = bleVinculacionAckPending ? vinculado : wifiGuardado;
    size_t ackLength = bleVinculacionAckPending ?
      sizeof(vinculado) - 1 : sizeof(wifiGuardado) - 1;
    if (txCharacteristic->notify((const uint8_t *)ack, ackLength)) {
      if (bleVinculacionAckPending) bleVinculacionAckPending = false;
      else bleWifiConfigAckPending = false;
      lastFragmentAt = now;
    }
    return;
  }
  if (!sendingActive && needLive) {
    beginSending(captureSample(now, false));
    needLive = false;
  } else if (!sendingActive && blackboxBleTurn && blackboxPrepararFrameBle(now)) {
  } else if (!sendingActive && livePending) {
    beginSending(pendingLive);
    livePending = false;
  } else if (!sendingActive && queueCount) {
    Sample sample = queueSamples[queueHead];
    queueHead = (queueHead + 1) % 80;
    --queueCount;
    beginSending(sample);
  } else if (!sendingActive) {
    blackboxPrepararFrameBle(now);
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
    if (jsonOffset == jsonLength) {
      if (sendingBlackboxChunk) {
        BlackboxTransfer &transfer = blackboxBleTransfer;
        if (blackboxBleFrameKind == 1) transfer.metaSent = true;
        else if (blackboxBleFrameKind == 2) ++transfer.nextChunk;
        else if (blackboxBleFrameKind == 3) {
          transfer.waitingAck = true;
          transfer.lastActivityAt = now;
        }
        sendingBlackboxChunk = false;
        blackboxBleFrameKind = 0;
        blackboxBleTurn = false;
      } else blackboxBleTurn = true;
      sendingActive = false;
    }
  } else {
    lastFragmentAt = now;
  }
}

void setup() {
  Monitor.begin(115200);
  cargarPreferenciasTelemetria();
  iniciarPortalWifi();
  iniciarWiFi();
  bootId = esp_random();
  rxBuffer.reserve(sizeof(rxCommand) - 1);
  loadRecorderStorage();
  blackboxIniciarFS();
  pinMode(LED_RED_PIN, OUTPUT);
  pinMode(LED_GREEN_PIN, OUTPUT);
  digitalWrite(LED_RED_PIN, HIGH);
  digitalWrite(LED_GREEN_PIN, LOW);
  pinMode(BUZZER_PIN, OUTPUT);
  buzzerReady = ledcAttach(BUZZER_PIN, 2800, 8);
  if (buzzerReady) {
    ledcWriteTone(BUZZER_PIN, 2800);
    ledcWrite(BUZZER_PIN, 128);
    delay(60);
    ledcWriteTone(BUZZER_PIN, 0);
    ledcWrite(BUZZER_PIN, 0);
    digitalWrite(BUZZER_PIN, LOW);
    buzzerActive = false;
    beepHead = 0;
    beepCount = 0;
    beepNextAt = 0;
    Monitor.println("Buzzer GPIO10: pulso de arranque de 60 ms; salida silenciada.");
  } else {
    Monitor.println("Buzzer GPIO10: no se pudo inicializar LEDC.");
  }
  escanearBusI2c();
  mpuReady = iniciarMpu();
  NimBLEDevice::init("METROPOLITANO-BLE");
  NimBLEDevice::setMTU(256);
  if (!NimBLEDevice::setPower(ESP_PWR_LVL_P9)) Monitor.println("BLE: no se pudo fijar potencia +9 dBm.");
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
  advertising->setMinInterval(0xA0);
  advertising->setMaxInterval(0x140);
  advertising->enableScanResponse(true);
  if (!advertising->addServiceUUID(SERVICE_UUID)) Monitor.println("BLE: service advertising failed");
  if (!advertising->setName("METROPOLITANO-BLE")) Monitor.println("BLE: advertising name failed");
  if (!advertising->start()) Monitor.println("BLE: advertising failed");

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
  lastSampleAt = millis();
  Monitor.println("METROPOLITANO-BLE ready");
  Monitor.println("SRXL2 RX GPIO3 115200 baud CH2; direccion PWM GPIO2; freno delantero PWM GPIO4.");
  Monitor.println("MPU: tara exclusivamente manual desde la app; GPS: UART en GPIO6/7.");
  Monitor.println("Diagnostico cada 5 segundos; Monitor USB 115200 baud.");
}

void loop() {
  uint32_t now = millis();
  if (wifiSetupPortalReady) {
    wifiSetupDns.processNextRequest();
    wifiSetupServer.handleClient();
  }
  serviceSrxl2(now);
  serviceGps();
  serviceMpu(now);
  procesarComandoRx();
  if ((uint32_t)(now - lastSampleAt) >= SAMPLE_MS) {
    lastSampleAt = now;
    Sample sample = captureSample(now, !subscribed);
    firebaseLatestSample = sample;
    procesarCrucesGps(sample);
    uint8_t blackboxEvents = blackboxPendingEvents;
    blackboxPendingEvents = 0;
    blackboxGrabarMuestra(sample, now, blackboxEvents);
    if (!firebaseGpsReadyBeeped && sample.sats >= 6 && lineaValida(trackConfig.meta)) {
      queueBeep(2700, 150, 70);
      queueBeep(3300, 150, 60);
      firebaseGpsReadyBeeped = true;
      Monitor.println("GPS listo con meta configurada; avisos acusticos confirmados.");
    }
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
  }
  actualizarLedsSemaforo(firebaseLatestSample.hwOk, firebaseLatestSample.linkActive, now);
  serviceFirebase(now, firebaseLatestSample);
  serviceBuzzer(now);
  serviceBle(now);
  printDiagnostics(now);
  if ((uint32_t)(now - lastHeapDiagnosticAt) >= 1000) {
    lastHeapDiagnosticAt = now;
    Monitor.printf("Heap libre: %u bytes\n", (unsigned)ESP.getFreeHeap());
  }
  delay(1);
}
