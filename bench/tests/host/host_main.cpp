// Runs the sketch on the PC: host_board.py builds this with the sketch's own code included.
//   host_board FLASH_FOLDER [mtu]   (mtu -1: Bluefruit.begin() fails with the bigger packets)
// stdin is what USB would send. Lines starting with \x01 are for this program:
//   \x01P1 / \x01P0  phone connected / gone     \x01B<text>  text from the phone
//   \x01A            press button A             \x01W<ms>    let time pass
// What the phone gets is printed as "\x02<line>", one per notification: "\x03<bytes>".
#include "bluefruit.h"
#include "Adafruit_LIS3MDL.h"
#include "InternalFileSystem.h"
uint32_t hostMs = 1000; bool hostButton = false; int hostMtu = 23; int hostWrites = 0;
std::string hostFlash; HostSerial Serial; HostWdt hostWdt; HostBluefruit Bluefruit; HostFS InternalFS;
static std::string usbQ, bleQ, phoneLine; static size_t usbAt = 0, bleAt = 0, maxPiece = 0;
int HostSerial::available() { return usbAt < usbQ.size(); }
int HostSerial::read() { return usbAt < usbQ.size() ? (uint8_t)usbQ[usbAt++] : -1; }
int BLEUart::available() { return bleAt < bleQ.size(); }
int BLEUart::read() { return bleAt < bleQ.size() ? (uint8_t)bleQ[bleAt++] : -1; }
size_t BLEUart::write(uint16_t, const uint8_t* b, size_t n) {
  maxPiece = std::max(maxPiece, n);
  for (size_t i = 0; i < n; i++) {
    phoneLine += (char)b[i];
    if (b[i] == '\n') { printf("\x02%s", phoneLine.c_str()); phoneLine.clear(); }
  }
  return n;
}
void enterOTADfu() { printf("HOST,ota\n"); fflush(stdout); exit(0); }
#include "sketch_gen.h"
static void turn(int n) {
  while (n--) { loop(); if (phoneConn != BLE_CONN_HANDLE_INVALID) try { bleSendTask(nullptr); } catch (HostTaskEnd&) {} }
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
      if (line[1] == 'P') { bool on = line[2] == '1'; if (on) prphConnectCb(0); if (on) uartNotifyCb(0, true); else prphDisconnectCb(0, 0x13); }
      if (line[1] == 'B') { bleQ.assign(line + 2, n - 2); bleAt = 0; }
      if (line[1] == 'A') { hostButton = true; pass(120); hostButton = false; pass(120); }
      if (line[1] == 'W') pass(atoi(line + 2));
    } else { usbQ.assign(line, n); usbAt = 0; }
    turn(line[0] == '#' && line[1] == 'S' ? 3 : 12);
  }
  pass(4000);
  printf("HOST,end,writes=%d,maxpiece=%zu\n", hostWrites, maxPiece);
  return 0;
}
