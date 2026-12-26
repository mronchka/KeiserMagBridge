#pragma once
enum { LIS3MDL_ULTRAHIGHMODE, LIS3MDL_CONTINUOUSMODE, LIS3MDL_DATARATE_155_HZ, LIS3MDL_RANGE_16_GAUSS };
struct Adafruit_LIS3MDL {
  float x_gauss = 0, y_gauss = 0, z_gauss = 0; int16_t x = 0, y = 0, z = 0;
  bool begin_I2C() { return true; }
  void setPerformanceMode(int) {} void setOperationMode(int) {} void setDataRate(int) {} void setRange(int) {} void read() {}
};
