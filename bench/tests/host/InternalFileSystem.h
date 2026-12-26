// Flash as a folder on the PC (hostFlash).
#pragma once
#include <string>
#include <stdio.h>
extern std::string hostFlash;
extern int hostWrites;
enum { FILE_O_READ, FILE_O_WRITE };
struct HostFS {
  void begin() {}
  bool remove(const char* p) { return ::remove((hostFlash + p).c_str()) == 0; }
  bool rename(const char* a, const char* b) { hostWrites++; return ::rename((hostFlash + a).c_str(), (hostFlash + b).c_str()) == 0; }
};
extern HostFS InternalFS;
struct File {
  FILE* f = nullptr;
  File(HostFS&) {}
  bool open(const char* p, int m) { f = fopen((hostFlash + p).c_str(), m == FILE_O_READ ? "rb" : "wb"); return f; }
  uint32_t size() { long at = ftell(f); fseek(f, 0, SEEK_END); long n = ftell(f); fseek(f, at, SEEK_SET); return n; }
  int read(void* b, size_t n) { return (int)fread(b, 1, n, f); }
  size_t write(const uint8_t* b, size_t n) { return fwrite(b, 1, n, f); }
  void close() { if (f) fclose(f); f = nullptr; }
};
