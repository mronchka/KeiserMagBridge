"""Three devices at once (v3.8, bench/PROTOCOL.md "v3.8 additions").

The sketch's own code on the PC (host_board.py, needs g++) with up to three simulated devices.
  M1  three phone pages: each gets its own answers, status and readback, whole
  M2  two phones' commands arriving in turns, 3 bytes at a time: both understood
  M3  one phone's link is stuck: the others go on, nothing waits; it catches up
  M4  a watch gets watts next to two phones; a stuck watch holds nothing up
  M5  one device leaves while others stay: visible again, and it can come back
  M6  one phone calibrates: another can't disturb it, and doesn't change how it captures
  M7  the calibrating phone drops: paused although another phone is there; it carries on after reconnecting
  M8  text from a callback in the middle of a line from loop() (bug 7): two whole lines
  M9  '#H', '1' / '0' are per phone; a recording goes to the phone that asked, the other keeps its status
  M11 the Peloton app (cadence only): the turns and times of the bike, steady when the pedals stop
  M10 small packets, and the start with less radio memory
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fw_model as fw  # noqa: E402
import hil_replay as H  # noqa: E402
import host_board as B  # noqa: E402

fails = 0


def check(ok, text):
    global fails
    fails += not ok
    print("PASS" if ok else "FAIL", text)


if not shutil.which("g++"):
    print("SKIP no g++")
    print("RESULT: skipped, no g++")
    sys.exit(0)
exe = B.build()

# a stored calibration to read back: the board's own of 2026-10-25, made by the B1 scenario
sc = H.load_scenario(os.path.join(HERE, "scenarios", "B1.json"))
CAL = tempfile.mkdtemp(prefix="kmb_cal_")
usb0, _ = B.run(exe, B.scenario_text(sc), CAL)


def fresh():
    d = tempfile.mkdtemp(prefix="kmb_flash_")
    shutil.copytree(CAL, d, dirs_exist_ok=True)
    return d


def go(text, mtu=128, flash=None):
    return B.run_devices(exe, "0\n" + text, flash or fresh(), mtu)


def on(n):
    return f"\x01p{n}1\n"


def off(n):
    return f"\x01p{n}0\n"


def say(n, t):
    return f"\x01b{n}{t}\n"


def wait(ms):
    return f"\x01W{ms}\n"


def q(ls):
    return [x for x in ls if x.startswith("Q,")]


MID = re.compile(r".(?:[SCKAUQGMYDLNWPFEXZJB]),(?:\d|u,|d,|down,|crank,|end|none|ok,|fail,)")


def cut(ls):
    """Lines that lost a piece or have another one inside (status lines: 16 fields; their flags look like lines)."""
    return [x for x in ls if (x.startswith("S,") and x.count(",") != 15) or (x[:2] in ("Q,", "E,", "B,", "F,") and MID.search(x))]


ref = q(B.run(exe, "0\nk\n", fresh())[0])
check(len(ref) > 25, f"M0 a stored calibration to read back: {len(ref)} lines")

usb, dev, _ = go(on(1) + on(2) + on(3) + say(1, "#H,0") + say(1, "1") + say(2, "1") + say(1, "k") + say(3, "#V") + wait(4000)
                 + say(2, "k") + wait(4000))
check(q(dev[1]) == ref and q(dev[2]) == ref and not q(dev[3]), "M1 'k' from two phones: each gets the whole readback once, the third nothing")
check("E,ok,v3.8" in dev[3] and "E,ok,v3.8" not in dev[1] + dev[2], "M1 '#V' is answered to the phone that asked")
s = [sum(x.startswith("S,") for x in dev[n]) for n in (1, 2, 3)]
check(min(s[:2]) >= 5 and s[2] == 0, f"M1 status goes to the phones that switched it on: {s} lines")
check(not cut(dev[1] + dev[2] + dev[3]), "M1 no line has another one inside")
usb, dev, _ = go(on(1) + on(2) + say(1, "k") + say(2, "k") + wait(6000))
check(q(dev[1]) == ref and q(dev[2]) == ref, "M1 'k' from both at the same moment")

usb, dev, _ = go(on(1) + on(2) + "\x01m1#V|#C,lim\n" + "\x01m1#H,0|#H,1\n" + wait(500))
check("E,ok,v3.8" in dev[1] and any(x.startswith("B,lim,") for x in dev[2]) and "E,ok,text,off" in dev[1] and "E,ok,text,on" in dev[2]
      and not any("fail" in x for x in usb), "M2 two phones' commands interleaved: both understood, each answered")

# M3: phone 2's link is stuck while phone 1 reads the calibration ten times
t = on(1) + on(2) + say(2, "1") + say(1, "1") + wait(500) + "\x01k21\n"
usb, dev, _ = go(t + (say(1, "k") + wait(3000)) * 10 + "h\n" * 12 + "\x01k20\n" + wait(3000) + say(2, "k") + wait(4000) + say(2, "p") + wait(500))
check(q(dev[1]) == ref * 10, "M3 the other phone still gets all ten readbacks whole")
check(q(dev[2]) == ref, "M3 the stuck one gets its own whole after it moves again")
check(not cut(dev[2]), "M3 ...and no cut lines")

usb, dev, w = go(on(1) + on(2) + "\x01w3\n" + say(1, "1") + wait(5000))
check(len(w[3]) >= 9 and not w[1] and not w[2] and not dev[3], f"M4 the watch gets the watts ({len(w[3])} in 5 s) and no text, the phones no watts")
check(any(re.search(r",[A-Z]*Z[A-Z]*,\d+,", x) for x in dev[1] if x.startswith("S,")), "M4 the status says an app gets the watts (Z)")
usb, dev, w = go(on(1) + on(2) + "\x01w3\n" + say(1, "1") + "\x01k31\n" + say(1, "k") + wait(4000) + "\x01k30\n" + wait(2000))
check(q(dev[1]) == ref and len(w[3]) >= 3, "M4 a stuck watch holds nothing up and gets watts again afterwards")

for n in (1, 2, 3):
    others = [m for m in (1, 2, 3) if m != n]
    usb, dev, _ = go("".join(on(m) for m in (1, 2, 3)) + wait(300) + off(n) + wait(300) + on(n) + say(n, "#V") + wait(300)
                     + "".join(say(m, "#C,lim") for m in others) + wait(300))
    check("HOST,not visible" not in usb and "E,ok,v3.8" in dev[n] and all(any(x.startswith("B,lim") for x in dev[m]) for m in others),
          f"M5 device {n} of 3 leaves and comes back, the others stay")
exe37 = B.build(os.path.join(B.ROOT, "KeiserMagBridge_v3_7", "KeiserMagBridge_v3_7.ino"))
usb, dev, _ = B.run_devices(exe37, "0\n" + on(1) + on(2) + say(1, "1") + wait(3000), fresh(), 128)
check(not any(x.startswith("S,") for x in dev[1]), "M5 (for comparison) v3.7: the first phone gets nothing once a second one opens its page")

# M11: the whole up pass again with the Peloton app connected; its own numbers against the bridge's cadence
i0 = B.scenario_text(sc)
usb, dev, w = B.run_devices(exe, "0\n\x01c3\n" + i0 + wait(3000), tempfile.mkdtemp(), 128)
cad = [tuple(int(v) for v in x.split(",")[2:]) for x in usb if x.startswith("CAD,3,")]
rpm, last = [], None
for _, turns, t in cad:
    if last and turns != last[0]:
        rpm.append(((turns - last[0]) % 65536) * 61440 / ((t - last[1]) % 65536))
    if not last or turns != last[0]:
        last = (turns, t)
check(len(rpm) > 20 and "HOST,bad cadence message" not in usb and not w[3], f"M11 the Peloton app gets cadence and nothing else ({len(cad)} messages, {len(rpm)} new turns)")
from statistics import median  # noqa: E402
qrpm = [float(x.split(",")[4]) for x in B.run(exe, B.scenario_text(sc).replace("0\n#A,auto", "1\n#A,auto", 1), tempfile.mkdtemp())[0]
        if x.startswith("S,") and float(x.split(",")[4]) > 0]
check(qrpm and rpm and abs(median(rpm) - median(qrpm)) < 2, f"M11 ...the same cadence as the page shows: median {median(rpm):.1f} against {median(qrpm):.1f} rpm")
check(len({c[1:] for c in cad[-4:]}) == 1, "M11 pedals still: the same numbers again, which means 0 rpm")

# M6 / M7: B1 is a whole up pass; its commands come from phone 1 here
ev = sc["events"]


def replay(evs, extra=None, who=1):
    out = ["#A,auto\n", "#I\n"]
    for i, e in enumerate(evs):
        if extra and i in extra:
            out.append(extra[i])
        ms, kind, x = e[:3]
        if kind == "S":
            out.append(H.sample_line(ms, x))
        elif kind == "C":
            out.append(say(who, x))
        elif kind == "L":
            out.append(say(who, "#" + x))
    return "".join(out)


def machine(ls):
    return [x for x in ls if x[:2] in ("C,", "K,", "L,", "N,", "A,", "U,", "Z,", "F,", "W,", "P,")]


head = on(1) + on(2)
alone_usb, alone, _ = go(head + replay(ev), flash=tempfile.mkdtemp())
want = machine(alone[1])
check(any(x.startswith("K,1") for x in want), f"M6 a calibration from phone 1, start to saved: {len(want)} lines")
check(machine(alone[2]) == want, "M6 the second phone sees the same lines")
mid = len(ev) // 2
nag = "".join(say(2, c) for c in ("n", "u", "x", "l", "s", "a", "c", "#R,u,5", "#M", "#D", "#A,press"))
usb, dev, _ = go(head + replay(ev, {mid: nag, mid + 300: nag}), flash=tempfile.mkdtemp())
check(machine(dev[1]) == want, "M6 the second phone's taps in the middle change nothing")
no = sum(x == "E,fail,another phone is calibrating" for x in dev[2])
check(no == 20 and not any("another phone" in x for x in dev[1]), f"M6 it is told why ({no} answers), the calibrating phone isn't bothered")
check("E,ok,capture,auto" in dev[2] and "E,ok,capture,press" not in dev[2], "M6 a page that connects doesn't change how the points are captured")
usb, dev, _ = go(head + say(1, "#A,press") + say(2, "#A,auto") + say(1, "1") + say(1, "c") + wait(1500), flash=tempfile.mkdtemp())
check(any(re.search(r",[A-Z]*T[A-Z]*,\d+,", x) for x in dev[1] if x.startswith("S,") and x.split(",")[5] != "0"),
      "M6 a calibration uses the capture choice of the phone that starts it")

usb, dev, _ = go(head + replay(ev, {mid: off(1), mid + 200: on(1)}), flash=tempfile.mkdtemp())
i = next((k for k, x in enumerate(usb) if x.startswith("Paused: phone disconnected")), None)
check(i is not None and any(x.startswith("Resumed") for x in usb[i:]), "M7 paused while its phone is away (the other is still connected), then resumed")
usb, dev, _ = go(head + replay(ev[:mid]) + off(1) + "".join(H.sample_line(*[ev[k][0], ev[k][2]]) for k in range(mid, mid + 60) if ev[k][1] == "S")
                 + off(2) + on(2) + on(1) + say(1, "#A,press") + say(1, "x") + wait(500) + say(2, "1") + wait(500), flash=tempfile.mkdtemp())
check("A,cancelled by user" in usb and not any("another phone" in x for x in dev[1]),
      "M7 the other phone reconnecting first doesn't lock the calibrating one out")

usb, dev, _ = go(on(1) + on(2) + say(1, "#H,0") + say(2, "1") + say(1, "1") + wait(1500) + say(1, "0") + wait(200) + "\x01W1\n" + "h\n" + wait(3000))
check(sum(x.startswith("Commands:") for x in dev[1]) == 1 and sum(x.startswith("Commands:") for x in dev[2]) == 2,
      "M9 '#H,0' silences the text for one phone only")
n1, n2 = (sum(x.startswith("S,") for x in dev[n]) for n in (1, 2))
check(0 < n1 < n2, f"M9 '0' stops the status for one phone only ({n1}, {n2})")
usb, dev, _ = go(on(1) + on(2) + say(1, "1") + say(2, "1") + "#I\n" + say(1, "g") + "".join(H.sample_line(20 * k, (1, 2, 3)) for k in range(1, 1200))
                 + say(2, "e") + say(2, "g") + say(1, "e") + say(1, "y") + wait(6000))
d1, d2 = (sum(x.startswith("D,") for x in dev[n]) for n in (1, 2))
check(d1 > 500 and d2 == 0 and any(x.startswith("Y,end") for x in dev[1]), f"M9 a recording goes to the phone that asked ({d1} readings; the other {d2})")
check(sum(x == "E,fail,another phone is recording" for x in dev[2]) == 2, "M9 the other can't stop or restart it")

for mtu in (23, 128, -1):
    usb, dev, _ = go(on(1) + on(2) + on(3) + say(1, "k") + say(3, "k") + wait(6000) + say(2, "p") + wait(500), mtu)
    piece = int(re.search(r"maxpiece=(\d+)", " ".join(usb[-3:]))[1])
    check(q(dev[1]) == ref and q(dev[3]) == ref and (piece == 20 if mtu != 128 else 20 < piece <= 125),
          f"M10 {'less radio memory' if mtu < 0 else f'packet size {mtu}'}: whole lines, pieces of at most {piece} bytes")
    check(any(x.startswith("Bluetooth: 3 of 3 devices connected") for x in dev[2]), "M10 'p' says how many are connected")
    check(any("0 lines dropped" in x for x in dev[2]), "M10 no lines dropped")

usb, dev, _ = go(on(1) + on(2) + say(1, "k") + say(2, "k") + wait(6000) + say(1, "p") + wait(500), -2)
check(q(dev[1]) == ref and q(dev[2]) == ref and any(x.startswith("Bluetooth: 2 of 2 devices") for x in dev[1]),
      "M10 not even then enough memory for three: two devices, as before")

# M8: two printing tasks, in a small program of its own around the sketch
drv = tempfile.mkdtemp(prefix="kmb_m8_")
src = open(os.path.join(HERE, "host", "host_main.cpp"), encoding="utf-8").read()
src = src.replace("int main(int argc", "extern void* hostTask;\nstatic void m8() {\n  bleLink(0, true, false); bleLink(1, true, false); sendTurn();\n"
                  "  const char *a = \"Q,1,11.1,22.2,33.3\\n\", *b = \"[BLE] App connected\\n\";\n"
                  "  for (size_t k = 0; k < strlen(a); k++) { hostTask = 0; Log.write((uint8_t)a[k]);\n"
                  "    if (k < strlen(b)) { hostTask = (void*)7; Log.write((uint8_t)b[k]); } }\n"
                  "  hostTask = (void*)7; Log.print(b + strlen(a)); hostTask = 0; sendTurn(); fflush(stdout);\n}\n"
                  "int main(int argc", 1)
src = src.replace("  if (hostMtu < 0) hostMtu = 23;\n", "  if (hostMtu < 0) hostMtu = 23;\n  m8(); return 0;\n", 1)
src = "void* hostTask = 0;\n" + src
shutil.copytree(os.path.join(HERE, "host"), drv, dirs_exist_ok=True)
hdr = open(os.path.join(drv, "bluefruit.h"), encoding="utf-8").read()
hdr = hdr.replace("static inline TaskHandle_t xTaskGetCurrentTaskHandle() { return nullptr; }",
                  "extern void* hostTask; static inline TaskHandle_t xTaskGetCurrentTaskHandle() { return hostTask; }")
open(os.path.join(drv, "bluefruit.h"), "w", encoding="utf-8").write(hdr)
open(os.path.join(drv, "m8.cpp"), "w", encoding="utf-8").write(src)
for name, folder in (("v3.8", "KeiserMagBridge_v3_8"),):
    open(os.path.join(drv, "sketch_gen.h"), "w", encoding="utf-8").write(
        B.sketch_with_prototypes(os.path.join(B.ROOT, folder, folder + ".ino")))
    r = subprocess.run(["g++", "-DHOST_V38", "-std=gnu++17", "-O1", "-w", "-fpermissive", "-I", drv, os.path.join(drv, "m8.cpp"), "-o",
                        os.path.join(drv, "m8")], capture_output=True, text=True)
    out = subprocess.run([os.path.join(drv, "m8"), fresh(), "128"], capture_output=True, text=True).stdout if not r.returncode else r.stderr[:1500]
    ls = out.replace("\r", "").split("\n")
    ok = all(p + x in ls for p in ("", "\x02", "\x042") for x in ("Q,1,11.1,22.2,33.3", "[BLE] App connected"))
    check(ok, f"M8 {name}: two tasks printing at the same moment give two whole lines, on USB and on both phones" + ("" if ok else "\n" + out[-900:]))

print(f"RESULT: {'all passed' if not fails else str(fails) + ' failed'}")
sys.exit(1 if fails else 0)
