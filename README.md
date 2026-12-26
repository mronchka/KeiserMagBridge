# Keiser M3 Bridge

DIY Bluetooth power bridge for a Keiser M3 bike, built on an Adafruit CLUE (nRF52840). A magnetometer reads the resistance magnet position to infer gear, and the bridge reports power and cadence over Bluetooth.

- `KeiserMagBridge_v3_7/` – newest firmware, not on the bike yet (v3.6 plus a warning when the board has moved); `KeiserMagBridge_v3_6/` is the step before, never flashed; `KeiserMagBridge_v3_5/` is on the bike (earlier versions in `KeiserMagBridge_v2/`, `KeiserMagBridge_v3/` and the root `.ino`)
- `HANDOFF.md` – where things stand; start here
- `webapp/` – phone page for riding, calibrating and diagnostics. Live at https://mronchka.github.io/KeiserMagBridge/ (deployed from `main` by `.github/workflows/pages.yml` whenever `webapp/` changes)
- `product/` – product page source (template, field data, `build.py`). Built into `webapp/product/` and live at https://mronchka.github.io/KeiserMagBridge/product/
- `bench/` – USB loggers, analysis scripts, test protocol, notes and raw logs
- `dashboard/` – findings dashboard and its data
