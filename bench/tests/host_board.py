"""The real sketch (C++) running on the PC, as a stand-in for the board (v3.8).

Usage: python bench/tests/host_board.py            # every scenario: the sketch against the model
       python bench/tests/host_board.py B5.json    # one of them

The sketch's own code is compiled with g++ against small stand-ins for the Adafruit libraries
(bench/tests/host/). It gets the same '#I' / '#S' stream as a board run (hil_replay.py) and its answers
are compared with fw_model the same way, in seconds instead of 20-30 minutes. It covers everything
except the hardware: the sensor, Bluetooth itself, the real flash and the timing.
Needs g++ (Windows: MSYS2, or run it in WSL).
"""
import glob
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import hil_replay as H  # noqa: E402

ROOT = os.path.join(HERE, "..", "..")
SKETCH = os.path.join(ROOT, "KeiserMagBridge_v3_8", "KeiserMagBridge_v3_8.ino")


def sketch_with_prototypes(path):
    """What the Arduino IDE does: function prototypes go in front of the first function."""
    src = open(path, encoding="utf-8").read()
    lines = src.split("\n")
    protos, first = [], None
    i = 0
    while i < len(lines):
        ln = lines[i]
        if re.match(r"(static |void |bool |const )[^=;]*\(", ln) and not ln.startswith("static const "):
            sig, j = ln, i
            while "{" not in sig and ";" not in sig and j - i < 4:
                j += 1
                sig += " " + lines[j].strip()
            m = re.match(r"(.*?\))\s*\{", sig)
            if m and ";" not in m[1]:
                first = i if first is None else first
                if "=" not in m[1]:
                    protos.append(m[1] + ";")
        elif re.match(r"static const float\* \w+\(", ln) and "{" in ln:
            protos.append(ln.split("{")[0].strip() + ";")
        i += 1
    return "\n".join(lines[:first] + protos + [f'#line {first + 1} "{os.path.basename(path)}"'] + lines[first:])


def build(sketch=SKETCH, out=None):
    d = out or tempfile.mkdtemp(prefix="kmb_host_")
    open(os.path.join(d, "sketch_gen.h"), "w", encoding="utf-8").write(sketch_with_prototypes(sketch))
    exe = os.path.join(d, "host_board")
    v38 = ["-DHOST_V38"] if "bleSendStep" in open(sketch, encoding="utf-8").read() else []
    r = subprocess.run(["g++", *v38, "-std=gnu++17", "-O1", "-g", "-fsanitize=address,undefined", "-fno-sanitize-recover=undefined",
                        "-w", "-fpermissive", "-I", os.path.join(HERE, "host"), "-I", d,
                        os.path.join(HERE, "host", "host_main.cpp"), "-o", exe], capture_output=True, text=True)
    if r.returncode:
        raise SystemExit("the sketch doesn't compile for the PC:\n" + r.stderr[:4000])
    return exe


def run(exe, text, flash=None, mtu=23):
    """Feed text (USB input) to the sketch.  Returns (USB lines, phone lines)."""
    flash = flash or tempfile.mkdtemp(prefix="kmb_flash_")
    r = subprocess.run([exe, flash, str(mtu)], input=text, capture_output=True, text=True, errors="replace")
    if r.returncode:
        raise SystemExit("the sketch crashed on the PC:\n" + r.stderr[:3000])
    ls = r.stdout.replace("\r", "").split("\n")
    return [x for x in ls if x[:1] not in ("\x02", "\x04", "\x05")], [x[1:] for x in ls if x[:1] == "\x02"]


def run_devices(exe, text, flash=None, mtu=23):
    """As run(), with up to three devices (host_main.cpp).  Returns (USB lines, {1: lines, 2: ..., 3: ...}, {n: watts})."""
    flash = flash or tempfile.mkdtemp(prefix="kmb_flash_")
    r = subprocess.run([exe, flash, str(mtu)], input=text, capture_output=True, text=True, errors="replace")
    if r.returncode:
        raise SystemExit("the sketch crashed on the PC:\n" + r.stderr[:3000])
    usb, dev, watts = [], {1: [], 2: [], 3: []}, {1: [], 2: [], 3: []}
    for x in r.stdout.replace("\r", "").split("\n"):
        if x[:1] == "\x02":
            dev[1].append(x[1:])
        elif x[:1] == "\x04":
            dev[int(x[1])].append(x[2:])
        elif x[:1] == "\x05":
            watts[int(x[1])].append(int(x[2:]))
        else:
            usb.append(x)
    return usb, dev, watts


def scenario_text(sc):
    out = ["0\n", "#A,auto\n", "#I\n"]
    if any(len(ev) > 3 and ev[3] != "usb" for ev in sc["events"]):
        out.insert(0, "\x01P1\n")                    # commands from the phone: it is connected
    for ev in sc["events"]:
        ms, kind, x = ev[:3]
        ble = len(ev) > 3 and ev[3] != "usb"
        if kind == "S":
            out.append(H.sample_line(ms, x))
        elif kind == "C":
            out.append(("\x01B" if ble else "") + x + "\n")
        elif kind == "L":
            out.append("#" + x + "\n")
        elif kind == "P":
            out.append("\x01P%d\n" % x)
    return "".join(out) + "k\n"


def compare(exe, sc):
    if sc.get("initial_cal") is not None:
        sc = dict(sc, initial_cal=None)
    ref = [l for _, l in H.run_model(sc).out]
    usb, _ = run(exe, scenario_text(sc))
    i = next(k for k, l in enumerate(usb) if l.startswith("E,ok,inject on"))
    return H.diff_lines(ref, usb[i + 1:])


def main(argv):
    names = argv or sorted(os.path.basename(p) for p in glob.glob(os.path.join(HERE, "scenarios", "*.json*")))
    exe, bad = build(), 0
    for n in names:
        ok, rep = compare(exe, H.load_scenario(os.path.join(HERE, "scenarios", n)))
        bad += not ok
        print(("PASS" if ok else "FAIL"), n, rep[0])
        if not ok:
            print("\n".join(rep[1:25]))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
