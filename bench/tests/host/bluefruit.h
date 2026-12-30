// PC stand-ins for the board's libraries, just enough to run the sketch's own code (host_board.py).
// Time is virtual (delay() moves it), flash is a folder, Bluetooth is a fake phone.
#pragma once
#include <stdint.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
#include <math.h>
#include <string>
#include <algorithm>
typedef uint8_t byte;
template <class A, class B> static inline auto min(A a, B b) -> decltype(a + b) { return a < b ? a : b; }
template <class A, class B> static inline auto max(A a, B b) -> decltype(a + b) { return a > b ? a : b; }
#define constrain(x, lo, hi) ((x) < (lo) ? (lo) : ((x) > (hi) ? (hi) : (x)))
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define LED_RED 13
#define PIN_BUTTON1 5
#define PIN_BUZZER 46
#define F(s) (s)
typedef char __FlashStringHelper;
extern uint32_t hostMs;
extern bool hostButton;
static inline uint32_t millis() { return hostMs; }
static inline uint32_t micros() { return hostMs * 1000; }
static inline void delay(uint32_t ms) { hostMs += ms; }
static inline void pinMode(int, int) {}
static inline void digitalWrite(int, int) {}
static inline int  digitalRead(int p) { return p == PIN_BUTTON1 && hostButton ? LOW : HIGH; }
static inline void tone(int, unsigned) {}
static inline void noTone(int) {}
void enterOTADfu();

struct Print {
  virtual size_t write(uint8_t c) = 0;
  virtual size_t write(const uint8_t* b, size_t n) { for (size_t i = 0; i < n; i++) write(b[i]); return n; }
  virtual ~Print() {}
  size_t print(const char* s) { return write((const uint8_t*)s, strlen(s)); }
  size_t print(char c) { return write((uint8_t)c); }
  size_t print(int v) { return printf("%d", v); }
  size_t print(unsigned v) { return printf("%u", v); }
  size_t print(long v) { return printf("%ld", v); }
  size_t print(unsigned long v) { return printf("%lu", v); }
  size_t print(double v, int d = 2) { return printf("%.*f", d, v); }
  size_t println() { return print("\r\n"); }
  template <class T> size_t println(T v) { return print(v) + println(); }
  size_t println(double v, int d) { return print(v, d) + println(); }
  size_t printf(const char* f, ...) __attribute__((format(printf, 2, 3))) {
    char b[1024]; va_list a; va_start(a, f); vsnprintf(b, sizeof b, f, a); va_end(a); return print(b);
  }
};
struct HostSerial : Print {
  void begin(long) {}
  operator bool() { return true; }
  size_t write(uint8_t c) override { fputc(c, stdout); return 1; }
  using Print::write;
  int available();
  int read();
};
extern HostSerial Serial;

// FreeRTOS: one thread, the tasks never run (the send task is driven by the host, see host_main.cpp)
typedef void* TaskHandle_t; typedef void* SemaphoreHandle_t; typedef void* QueueHandle_t; typedef uint32_t TickType_t;
#define portMAX_DELAY 0xFFFFFFFFu
#define configTICK_RATE_HZ 1024
#define pdTRUE 1
#define pdPASS 1
#define pdMS_TO_TICKS(x) ((TickType_t)((uint64_t)(x) * configTICK_RATE_HZ / 1000))
#define TASK_PRIO_LOW 1
#define TASK_PRIO_NORMAL 2
#define taskENTER_CRITICAL()
#define taskEXIT_CRITICAL()
static inline SemaphoreHandle_t xSemaphoreCreateMutex() { return (void*)1; }
static inline int xSemaphoreTake(SemaphoreHandle_t, uint32_t) { return 1; }
static inline int xSemaphoreGive(SemaphoreHandle_t) { return 1; }
static inline TaskHandle_t xTaskGetCurrentTaskHandle() { return nullptr; }
static inline void xTaskNotifyGive(TaskHandle_t) {}
struct HostTaskEnd {};
static inline uint32_t ulTaskNotifyTake(int, uint32_t) { static int n = 0; if (n++ & 1) throw HostTaskEnd(); return 1; }
static inline int xTaskCreate(void (*)(void*), const char*, int, void*, int, TaskHandle_t*) { return pdPASS; }
static inline TickType_t xTaskGetTickCount() { return hostMs; }
static inline void vTaskDelayUntil(TickType_t*, TickType_t) {}
static inline QueueHandle_t xQueueCreate(int, int) { return (void*)1; }
static inline int xQueueSend(QueueHandle_t, const void*, int) { return 1; }
static inline int xQueueReceive(QueueHandle_t, void*, int) { return 0; }

// Watchdog registers
struct HostWdt { uint32_t CONFIG, CRV, RREN, TASKS_START, RUNSTATUS, RR[8]; };
extern HostWdt hostWdt;
#define NRF_WDT (&hostWdt)
#define WDT_CONFIG_SLEEP_Run 1
#define WDT_CONFIG_SLEEP_Pos 0
#define WDT_CONFIG_HALT_Pause 0
#define WDT_CONFIG_HALT_Pos 3
#define WDT_RREN_RR0_Enabled 1
#define WDT_RREN_RR0_Pos 0
#define WDT_RR_RR_Reload 0x6E524635

// Bluetooth
#define BLE_CONN_HANDLE_INVALID 0xFFFF
#define BLE_MAX_CONNECTION 20
#define BLE_GAP_EVENT_LENGTH_DEFAULT 3
#define BLE_GATT_ATT_MTU_DEFAULT 23
#define BLE_GATTS_HVN_TX_QUEUE_SIZE_DEFAULT 1
#define BLE_GATTC_WRITE_CMD_TX_QUEUE_SIZE_DEFAULT 1
#define BLE_GAP_ADV_FLAGS_LE_ONLY_GENERAL_DISC_MODE 6
#define BLE_GAP_AD_TYPE_COMPLETE_LOCAL_NAME 9
#define BLE_GAP_AD_TYPE_SHORT_LOCAL_NAME 8
#define CHR_PROPS_NOTIFY 1
#define CHR_PROPS_READ 2
#define SECMODE_OPEN 1
#define SECMODE_NO_ACCESS 0
enum { UUID16_SVC_CYCLING_POWER = 1, UUID16_CHR_CYCLING_POWER_MEASUREMENT, UUID16_CHR_CYCLING_POWER_FEATURE,
       UUID16_CHR_SENSOR_LOCATION, UUID16_SVC_CYCLING_SPEED_AND_CADENCE, UUID16_CHR_CSC_MEASUREMENT, UUID16_CHR_CSC_FEATURE };
struct ble_gap_evt_adv_report_t { struct { uint8_t addr[6]; } peer_addr; int8_t rssi; struct { uint8_t* p_data; uint16_t len; } data; };
struct BLEUuid { int u; BLEUuid(int x = 0) : u(x) {} };
struct Any { template <class... A> Any(A...) {} };
struct BLEService { BLEUuid uuid; BLEService(int u) : uuid(u) {} void begin() {} };
// what the v3.8 sketch hands straight to the radio (sd_ble_gatts_hvx) and the events it listens to
struct ble_gatts_char_handles_t { uint16_t value_handle; };
struct ble_gatts_hvx_params_t { uint16_t handle; uint8_t type; uint16_t offset; uint16_t* p_len; uint8_t const* p_data; };
struct ble_evt_t {
  struct { uint16_t evt_id; } header;
  struct { struct { uint16_t conn_handle; struct { struct { uint8_t role; } connected; } params; } gap_evt; } evt;
};
enum { BLE_GAP_EVT_CONNECTED = 16, BLE_GAP_EVT_DISCONNECTED = 17, BLE_GAP_ROLE_PERIPH = 1, BLE_GAP_ROLE_CENTRAL = 2,
       BLE_GATT_HVX_NOTIFICATION = 1, NRF_SUCCESS = 0, NRF_ERROR_INVALID_STATE = 8, NRF_ERROR_RESOURCES = 19,
       BLE_ERROR_INVALID_CONN_HANDLE = 0x3002, BLE_ERROR_GATTS_SYS_ATTR_MISSING = 0x3401 };
enum { HOST_UART = 100 };
uint32_t sd_ble_gatts_hvx(uint16_t conn, ble_gatts_hvx_params_t const* p);
struct BLECharacteristic {
  int u = 0;
  BLECharacteristic(int x) : u(x) {}
  ble_gatts_char_handles_t handles() { return { (uint16_t)u }; }
  void setProperties(int) {} void setPermission(int, int) {} void setMaxLen(int) {} void setFixedLen(int) {} void begin() {}
  void write32(uint32_t) {} void write8(uint8_t) {} void write16(uint16_t) {}
  bool notifyEnabled(uint16_t) { return false; }
  bool notify(uint16_t, const void*, uint16_t) { return true; }
};
struct BLEDis { void setManufacturer(const char*) {} void setModel(const char*) {} void begin() {} };
struct BLEClientCharacteristic;
struct BLEClientService { BLEUuid uuid; BLEClientService(int u) : uuid(u) {} void begin() {} bool discover(uint16_t) { return false; } };
struct BLEClientCharacteristic {
  BLEClientCharacteristic(int) {}
  void begin() {} bool discover() { return false; } bool enableNotify() { return false; }
  template <class T> void setNotifyCallback(T) {}
};
extern int hostMtu;
struct BLEConnection { uint16_t getMtu() { return hostMtu; } };
struct BLEUart {
  BLECharacteristic _txd = BLECharacteristic(HOST_UART);
  void (*cb)(uint16_t, bool) = nullptr;
  void (*rx)(uint16_t) = nullptr;
  void setRxCallback(void (*f)(uint16_t), bool) { rx = f; }
  void begin() {}
  void setNotifyCallback(void (*f)(uint16_t, bool)) { cb = f; }
  bool notifyEnabled(uint16_t) { return true; }
  size_t write(uint16_t, const uint8_t* b, size_t n);
  int available();
  int read();
};
struct HostBluefruit {
  void (*evt)(ble_evt_t*) = nullptr;
  void setEventCallback(void (*f)(ble_evt_t*)) { evt = f; }
  int tries = 0; bool begin(int, int) { return tries++ >= -hostMtu; }
  void configPrphConn(uint16_t, uint16_t, uint8_t, uint8_t) {}
  void setTxPower(int) {} void setName(const char*) {} bool disconnect(uint16_t) { return true; }
  BLEConnection* Connection(uint16_t) { static BLEConnection c; return &c; }
  struct { template <class T> void setConnectCallback(T) {} template <class T> void setDisconnectCallback(T) {}
           int connected(); bool connected(uint16_t) { return false; } } Periph;
  struct { template <class T> void setConnectCallback(T) {} template <class T> void setDisconnectCallback(T) {}
           template <class T> bool connect(T) { return false; } } Central;
  struct { void addFlags(int) {} void addTxPower() {} template <class T> void addService(T&) {} template <class T> void addService(T&, T&) {} void restartOnDisconnect(bool) {}
           void setInterval(int, int) {} void setFastTimeout(int) {} bool on = false; void start(int) { on = true; } bool isRunning() { return on; } } Advertising;
  struct { void addName() {} } ScanResponse;
  struct { template <class T> void setRxCallback(T) {} void restartOnDisconnect(bool) {} void setInterval(int, int) {}
           void filterUuid(BLEUuid) {} void useActiveScan(bool) {} void start(int) {} void resume() {}
           template <class... A> uint8_t parseReportByType(A...) { return 0; } } Scanner;
};
extern HostBluefruit Bluefruit;
static inline uint32_t sd_softdevice_disable() { return 0; }
