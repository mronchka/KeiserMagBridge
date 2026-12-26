"""Has the board moved? (v3.7, bench/PROTOCOL.md "v3.7 additions")

The sketch's own code (host_board.py, needs g++ and numpy) is calibrated from the raw recording of a real
bike calibration (2026-10-16 v3_2b), then gets the raw recordings of other sessions at the same spot as
rides: as they are, and turned or changed as if the board had moved.

  D1  a calibration saves the crank's pulses for all five parts of the travel, in their own file
  D2  real rides on other days: never a request for a check
  D3  the same rides with the board turned: 1 degree is let through, 3 degrees and more are found within 3 blocks
  D4  pulses that change size (a slide): found
  D5  the quick check: passes, finds a turned board, and tells a raised lever from a moved board
  D6  the gear, the watts and every other line are exactly v3.6's
  D7  the limits can be changed and stay; restart, redo, '#M', backup
  D8  a calibration from before v3.7: only the distance from the path is checked
"""
import os
import re
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fw_model as fw  # noqa: E402
import hil_replay as H  # noqa: E402
import host_board as B  # noqa: E402
from riders import Checker  # noqa: E402

ck = Checker("test_v37_drift")
try:
    import numpy as np
except ImportError:
    np = None
if np is None or not shutil.which("g++"):
    ck.skip("needs g++ and numpy")
    ck.finish()

LOGS = os.path.join(B.ROOT, "bench", "logs")
exe = B.build()
RAW = re.compile(r"\s*([\d.]+)\s+R,(\d+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)")


def raw(name):
    rows = (RAW.match(l) for l in open(os.path.join(LOGS, name), errors="replace"))
    return np.array([[float(x) for x in m.groups()] for m in rows if m])


def rot(axis, deg):
    a = np.array(axis, float) / np.linalg.norm(axis)
    k = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    t = np.radians(deg)
    return np.eye(3) + np.sin(t) * k + (1 - np.cos(t)) * k @ k


def samples(r, m=None, f=None, t0=1000):
    x = r[:, 2:5]
    x = x if f is None else f(x)
    x = x if m is None else x @ m.T
    return "".join(H.sample_line(int(a - r[0, 1] + t0), list(v)) for a, v in zip(r[:, 1], x))


def fresh(src):
    d = tempfile.mkdtemp(prefix="kmb_flash_")
    return shutil.copytree(src, os.path.join(d, "f"))


def go(text, src=None, flash=None, sketch=None):
    return B.run(sketch or exe, "0\n" + text, flash or fresh(src or CAL))[0]


def b(lines):
    return [l.split(",") for l in lines if l.startswith("B,")]


def states(lines):
    return [x[1] for x in b(lines) if x[1] not in ("down", "lim")]


print("D1. The calibration")
CAL = tempfile.mkdtemp(prefix="kmb_flash_")
sc = H.scenario_from_log(os.path.join(LOGS, "2026-10-16_v3_2b.log"), 0, 802)
cal_text = B.scenario_text(sc)
usb = B.run(exe, cal_text, CAL)[0]
turns = [l for l in usb if l.startswith("Crank pulses saved")]
ck.check(len(turns) == 1 and min(map(int, re.findall(r"\d+", turns[0]))) >= 12, f"D1 after the up pass: {turns}")
ck.check(b(usb)[-1][1:4] == ["wait", "1", "0"], f"D1 then it waits for the first ride {b(usb)[-1]}")
ck.check(os.path.getsize(os.path.join(CAL, "keiser_cal.bin")) == 704 and os.path.exists(os.path.join(CAL, "keiser_drift.bin")),
         "D1 the calibration file is unchanged; the pulses have their own")

back = raw("2026-10-16_v3_2b.log")
back = back[(back[:, 1] - back[0, 1]) < 802000][::-1].copy()      # the same pedalling backwards in time: coming down
back[:, 1] = back[0, 1] - back[:, 1]
down = [l for l in B.run(exe, cal_text + "n\n" + samples(back, t0=900000) + "s\n", tempfile.mkdtemp())[0]
        if l.startswith(("Crank pulses saved", "Down pass"))]
n = [list(map(int, re.findall(r"\d+", l))) for l in down if l.startswith("Crank")]
ck.check(len(n) == 2 and n[1] != n[0] and min(n[1]) >= 12, f"D1 again after the down pass, thinned out when the store is full: {down}")

print("D2-D4. Rides")
rides = {"2026-10-16 morning": raw("2026-10-16_v3_2.log"), "2026-10-15": raw("2026-10-15_cadence_test.log")}
for name, r in rides.items():
    s = b(go("#I\n" + samples(r)))
    ck.check(len(s) >= 3 and all(x[1] in ("wait", "good") for x in s) and s[-1][1] == "good", f"D2 {name}: {[','.join(x[1:]) for x in s]}")
    for ax, deg, want in (((0, 0, 1), 1, "good"), ((0, 0, 1), 3, "check"), ((0, 1, 0), 3, "check"), ((1, 0, 0), 3, "check"),
                          ((0, 1, 0), -5, "check"), ((1, 1, 1), 10, "check")):
        s = b(go("#I\n" + samples(r, rot(ax, deg))))
        ck.check(s[-1][1] == want, f"D3 {name}, turned {deg} degrees about {ax}: {s[-1][1:]}")
    for k in (0.88, 1.12):                          # the crank's part of the signal scaled about a slow mean
        def scaled(x, k=k):
            n = 151
            m = np.stack([np.convolve(np.pad(x[:, i], n // 2, "edge"), np.ones(n) / n, "valid") for i in range(3)], 1)
            return m + k * (x - m)
        s = b(go("#I\n" + samples(r, f=scaled)))
        ck.check(s[-1][1] == "check" and "s" in s[-1][-1], f"D4 {name}, pulses x{k}: {s[-1][1:]}")

print("D5. The quick check")
cal = fw.unpack_cal(open(os.path.join(CAL, "keiser_cal.bin"), "rb").read())
r0 = raw("2026-10-16_v3_2b.log")


def stretch(point, secs, near):
    """A stretch of the real recording with the lever still at a stored point."""
    n = 150
    for i in range(0, len(r0) - n * 8, 25):
        seg = r0[i:i + secs * 50]
        if len(seg) == secs * 50 and seg[-1, 1] - seg[0, 1] < secs * 1100:
            w = np.array([seg[j:j + n, 2:5].mean(0) for j in range(0, len(seg) - n, n)])
            if np.linalg.norm(w - np.array(cal["pts"][point]), axis=1).max() < near:
                return seg
    return None


low = stretch(0, 18, 4.0)
ck.check(low is not None, "D5 the recording has 18 s of pedalling with the lever down")
if low is not None:
    s = b(go("#I\n#C,down\n" + samples(low)))
    ck.check(["down", "go", "9", "0"] in [x[1:] for x in s] and [x[2] for x in s if x[1] == "down"][-1] == "ok" and s[-1][1] == "passed",
             f"D5 lever down, nothing moved: {[x[1:] for x in s][-2:]}")
    for ax in ((0, 0, 1), (0, 1, 0), (1, 0, 0)):
        s = b(go("#I\n#C,down\n" + samples(low, rot(ax, 4)) + "#C,down\n" + samples(low, rot(ax, 4), t0=20000)))
        ck.check(s[-1][1] == "moved", f"D5 lever down, turned 4 degrees about {ax}: {[x[1:4] for x in s if x[1] != 'down' or x[2] != 'go']}")
    up = np.array(cal["pts"][5]) - np.array(cal["pts"][0])
    s = b(go("#I\n#C,down\n" + samples(low, f=lambda x: x + up)))
    ck.check(s[-1][1:3] == ["down", "notdown"], f"D5 lever left at gear 5: {s[-1][1:]}")
    s = b(go("#I\n#C,down\n" + samples(low, f=lambda x: x + up) + "#C,down\n" + samples(low, f=lambda x: x + up, t0=20000)))
    ck.check(s[-1][1] == "moved", "D5 ...twice in a row: the board has moved")
    s = go("#I\n#C,down\n" + samples(low[:200]) + "#C,x\n")
    ck.check("E,ok,check stopped" in s and b(s)[-1][1:3] == ["down", "stopped"], "D5 '#C,x' stops it")
ck.check("E,fail,needs a saved calibration made while pedalling" in B.run(exe, "0\n#C,down\n")[0], "D5 refused without a calibration")

print("D6. Nothing else changes")
exe36 = B.build(os.path.join(B.ROOT, "KeiserMagBridge_v3_6", "KeiserMagBridge_v3_6.ino"))
ride = "1\n#I\n" + samples(rides["2026-10-16 morning"], rot((0, 1, 0), 3))   # (a moved board: the check is busy)


def others(lines):
    return [l for l in lines if l[:2] != "B," and not re.search(r"Crank pulses|bridge v3|#C =|HOST,|^>|E,ok,check", l)]


a7, a6 = tempfile.mkdtemp(), tempfile.mkdtemp()
x7, x6 = others(B.run(exe, cal_text, a7)[0]), others(B.run(exe36, cal_text, a6)[0])
ck.check(x7 == x6 and len(x7) > 100, f"D6 the calibration: {len(x7)} lines the same as v3.6")
f7, f6 = (open(os.path.join(p, "keiser_cal.bin"), "rb").read() for p in (a7, a6))
ck.check(f7 == f6, "D6 the stored calibration is the same byte for byte")
x7, x6 = others(B.run(exe, ride, a7)[0]), others(B.run(exe36, ride, a6)[0])
n = sum(l.startswith("S,") for l in x7)
ck.check(x7 == x6 and n > 100, f"D6 a ride: {n} status lines (gear, watts, cadence) the same as v3.6")

print("D7. Limits, restarts, edits")
d = fresh(CAL)
ck.check(b(go("#C,lim\n", flash=d))[0][2:] == ["2.0", "4.0", "3.0", "3.5", "5.0"], "D7 '#C,lim' shows the limits")
ck.check("E,fail,bad number" in go("#C,lim,2,4,3,3.5,0\n", flash=d) and "E,fail,unknown command" in go("#C,lim,2\n", flash=d), "D7 bad limits are refused")
go("#C,lim,6,8,9,12,10\n", flash=d)
s = b(go("#C,lim\n#C\n#I\n" + samples(rides["2026-10-16 morning"], rot((0, 0, 1), 3)), flash=d))
ck.check(s[0][2:] == ["6.0", "8.0", "9.0", "12.0", "10.0"] and s[1][2] == "1" and s[-1][1] == "good", f"D7 wider limits stay after a restart and are used {s[-1][1:]}")
s = go("#G,u,15\n#C\n", flash=d)
ck.check(b(s)[-1][2] == "1", "D7 an edited point keeps the saved pulses")
s = go("#B,save\n#E\n#C\n#B,load\n#C\n", flash=d)
ck.check([x[2] for x in b(s)][-2:] == ["0", "1"], "D7 '#B,save', erase, '#B,load' bring them back")
s = go("#M\n#C\n#C,lim\n", flash=d)
ck.check(b(s)[-2][2] == "0" and b(s)[-1][2] == "6.0", "D7 '#M' forgets the pulses, not the limits")
usb, ph = B.run(exe, "0\n\x01P1\n\x01B#H,0\n\x01B#C\n\x01W500\n", fresh(CAL))
ck.check(any(l.startswith("B,wait,1") for l in ph), "D7 the phone gets B lines with the text off")

print("D8. A calibration from before v3.7")
d = fresh(CAL)
os.remove(os.path.join(d, "keiser_drift.bin"))
s = b(go("#I\n" + samples(rides["2026-10-16 morning"]), flash=d))
ck.check(s[-1][1:3] == ["good", "0"] and s[-1][4] == "0.0", f"D8 unmoved: {s[-1][1:]}")
s = b(go("#I\n" + samples(rides["2026-10-16 morning"], rot((0, 1, 0), 3)), flash=d))
ck.check(s[-1][1:3] == ["check", "0"] and s[-1][-1] == "o", f"D8 turned 3 degrees: {s[-1][1:]}")
ck.finish()
