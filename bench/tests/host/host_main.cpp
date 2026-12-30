// Runs the sketch on the PC: host_board.py builds this with the sketch's own code included.
//   host_board FLASH_FOLDER [mtu]   (mtu -1: Bluefruit.begin() fails with the bigger packets, -2: also with small ones for three)
// stdin is what USB would send. Lines starting with \x01 are for this program:
//   \x01P1 / \x01P0  phone connected / gone     \x01B<text>  text from the phone
//   \x01A            press button A             \x01W<ms>    let time pass
//   \x01K1 / \x01K0  the first phone's link is stuck / moves again
// What the phone gets is printed as "\x02<line>".
// v3.8, up to three devices: a digit after the letter's argument-less form picks the device:
//   \x01p<n>1 / \x01p<n>0  device n (1-3) connects and opens its page / leaves
//   \x01w<n>        device n connects and takes only the watts (a watch, Zwift)
//   \x01c<n>        device n connects and takes only the cadence (the Peloton app): "CAD,<n>,<ms>,<turns>,<time>"
//   \x01b<n><text>  text from device n          \x01k<n>1 / \x01k<n>0  its link is stuck / moves again
//   \x01m<n><a>|<b> devices n and n+1 send <a> and <b> in alternating 3-byte pieces
// Device 1 prints as "\x02<line>", 2 and 3 as "\x042<line>", "\x043<line>"; watts as "\x05<n><watts>".
#include "bluefruit.h"
#include "Adafruit_LIS3MDL.h"
#include "InternalFileSystem.h"
uint32_t hostMs = 1000; bool hostButton = false; int hostMtu = 23; int hostWrites = 0;
std::string hostFlash; HostSerial Serial; HostWdt hostWdt; HostBluefruit Bluefruit; HostFS InternalFS;
static std::string usbQ, bleQ, phoneLine[4]; static bool isOn[4], isWatch[4], isCad[4], isStuck[4]; static size_t usbAt = 0, bleAt = 0, maxPiece = 0;
int HostSerial::available() { return usbAt < usbQ.size(); }
int HostSerial::read() { return usbAt < usbQ.size() ? (uint8_t)usbQ[usbAt++] : -1; }
int decltype(HostBluefruit::Periph)::connected() { int n = 0; for (bool b : isOn) n += b; return n; }
int BLEUart::available() { return bleAt < bleQ.size(); }
int BLEUart::read() { return bleAt < bleQ.size() ? (uint8_t)bleQ[bleAt++] : -1; }
static size_t toPhone(int d, const uint8_t* b, size_t n) {
  maxPiece = std::max(maxPiece, n);
  for (size_t i = 0; i < n; i++) {
    phoneLine[d] += (char)b[i];
    if (b[i] != '\n') continue;
    if (d == 0) printf("\x02%s", phoneLine[d].c_str()); else printf("\x04%d%s", d + 1, phoneLine[d].c_str());
    phoneLine[d].clear();
  }
  return n;
}
size_t BLEUart::write(uint16_t c, const uint8_t* b, size_t n) { return toPhone(c, b, n); }
uint32_t sd_ble_gatts_hvx(uint16_t c, ble_gatts_hvx_params_t const* p) {
  if (c > 2 || !isOn[c]) return BLE_ERROR_INVALID_CONN_HANDLE;
  bool cad = p->handle == UUID16_CHR_CSC_MEASUREMENT;
  if (isCad[c] ? !cad : isWatch[c] ? p->handle != UUID16_CHR_CYCLING_POWER_MEASUREMENT : p->handle != HOST_UART) return NRF_ERROR_INVALID_STATE;
  if (isStuck[c]) return NRF_ERROR_RESOURCES;
  if (cad) {
    const uint8_t* b = p->p_data;
    if (*p->p_len != 5 || b[0] != 2) printf("HOST,bad cadence message\n");
    printf("CAD,%d,%lu,%d,%d\n", c + 1, (unsigned long)hostMs, b[1] | b[2] << 8, b[3] | b[4] << 8);
    return NRF_SUCCESS;
  }
  if (isWatch[c]) { printf("\x05%d%d\n", c + 1, p->p_data[2] | p->p_data[3] << 8); return NRF_SUCCESS; }
  if (*p->p_len > hostMtu - 3) { printf("HOST,piece too long\n"); return NRF_ERROR_RESOURCES; }
  toPhone(c, p->p_data, *p->p_len);
  return NRF_SUCCESS;
}
void enterOTADfu() { printf("HOST,ota\n"); fflush(stdout); exit(0); }
#include "sketch_gen.h"
#ifdef HOST_V38
static void sendTurn() { while (bleSendStep() == TX_SENT) {} }
static void bleFrom(int d, const std::string& t) { bleQ = t; bleAt = 0; bleuart.rx(d); }
static void bleLink(int d, bool on, bool watch) {
  ble_evt_t e; memset(&e, 0, sizeof e);
  e.header.evt_id = on ? BLE_GAP_EVT_CONNECTED : BLE_GAP_EVT_DISCONNECTED;
  e.evt.gap_evt.conn_handle = d; e.evt.gap_evt.params.connected.role = BLE_GAP_ROLE_PERIPH;
  if (on && !Bluefruit.Advertising.on) printf("HOST,not visible\n");
  isOn[d] = on; isWatch[d] = watch; isCad[d] = false; isStuck[d] = false; phoneLine[d].clear();
  if (on) Bluefruit.Advertising.on = false;            // as the library: a connection ends the advertising
  Bluefruit.evt(&e);
  if (on) { prphConnectCb(d); if (!watch) uartNotifyCb(d, true); } else prphDisconnectCb(d, 0x13);
}
#else
static void sendTurn() { if (phoneConn != BLE_CONN_HANDLE_INVALID) try { bleSendTask(nullptr); } catch (HostTaskEnd&) {} }
static void bleFrom(int, const std::string& t) { bleQ = t; bleAt = 0; }
static void bleLink(int d, bool on, bool) { isOn[d] = on; if (on) { prphConnectCb(d); uartNotifyCb(d, true); } else prphDisconnectCb(d, 0x13); }
#endif
static void turn(int n) {
  while (n--) { loop(); sendTurn(); }
}
static void pass(uint32_t ms) { uint32_t t = hostMs; while (hostMs - t < ms) turn(1); }
int main(int argc, char** argv) {
  hostFlash = argv[1];
  if (argc > 2) hostMtu = atoi(argv[2]);
  static char outBuf[1 << 16]; setvbuf(stdout, outBuf, _IOFBF, sizeof outBuf);
  setup();
  if (hostMtu < 0) hostMtu = 23;
  static char* line = nullptr; size_t cap = 0; ssize_t n;
  while ((n = getline(&line, &cap, stdin)) > 0) {
    if (line[0] == 1) {
      int d = line[2] - '1';
      if (line[1] == 'P') bleLink(0, line[2] == '1', false);
      if (line[1] == 'B') bleFrom(0, std::string(line + 2, n - 2));
      if (line[1] == 'K') isStuck[0] = line[2] == '1';
      if (line[1] == 'p') bleLink(d, line[3] == '1', false);
      if (line[1] == 'w') bleLink(d, true, true);
      if (line[1] == 'c') { bleLink(d, true, true); isCad[d] = true; }
      if (line[1] == 'b') bleFrom(d, std::string(line + 3, n - 3));
      if (line[1] == 'k') isStuck[d] = line[3] == '1';
      if (line[1] == 'm') {
        std::string t(line + 3, n - 3), a = t.substr(0, t.find('|')) + "\n", b = t.substr(t.find('|') + 1);
        for (size_t i = 0; i < std::max(a.size(), b.size()); i += 3) {
          if (i < a.size()) bleFrom(d, a.substr(i, 3));
          if (i < b.size()) bleFrom(d + 1, b.substr(i, 3));
          turn(1);
        }
      }
      if (line[1] == 'A') { hostButton = true; pass(120); hostButton = false; pass(120); }
      if (line[1] == 'W') pass(atoi(line + 2));
    } else { usbQ.assign(line, n); usbAt = 0; }
    turn(line[0] == '#' && line[1] == 'S' ? 3 : 12);
  }
  pass(4000);
  printf("HOST,end,writes=%d,maxpiece=%zu\n", hostWrites, maxPiece);
  return 0;
}
