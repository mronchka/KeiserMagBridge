#!/bin/bash
# Compile a sketch on Linux without the Arduino download servers (only GitHub and the package registries).
#   T=<tools folder> bench/build_linux.sh KeiserMagBridge_v3_6 <output folder>
# The tools folder is described in HANDOFF.md, "Compiling in a cloud session".
set -e
: "${T:?set T to the tools folder}"
"$T/arduino-cli" --config-file "$T/cli.yaml" compile --fqbn adafruit:nrf52:cluenrf52840 --warnings default \
  --build-property "runtime.tools.arm-none-eabi-gcc.path=$T/xpack-arm-none-eabi-gcc-9.3.1-1.4" \
  --build-property "runtime.tools.CMSIS-5.7.0.path=$T/CMSIS_5" \
  --build-property "tools.nrfutil.cmd=$(command -v adafruit-nrfutil)" \
  --build-property "runtime.tools.ctags.path=$T/data/packages/builtin/tools/ctags/5.8-arduino11" \
  --build-path "$2" "$1" || true          # it also complains about missing indexes; look for "Sketch uses"
test -s "$2/$(basename "$1").ino.hex"
python3 "$T/core/tools/uf2conv/uf2conv.py" -f 0xADA52840 -c -o "$2/$(basename "$1").uf2" "$2/$(basename "$1").ino.hex"
