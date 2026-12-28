"""v3.6: the up and down passes merged, readings averaged; the sketch itself on the PC (host_board.py).

Usage: python bench/tests/test_v36.py [--quick]

  M   the merge (model): clean calibrations -> nothing flagged and the switch points stay put; one bad up or down
      reading is found and put right; ordinary misreads (1.7 up, 1.0 down uT rms, as on the bike) land closer than v3.5 used them
  A   averaging: a redo of a good point is averaged, of a flagged or far-off one replaces it; redoing one gear
      doesn't flag others; a new calibration at the same spot averages up and down points; undo into the up pass
      doesn't count the same readings twice
  W   cadence and watts fall as soon as a turn is overdue
  H   the sketch (C++) gives the same answers as the model: noisy calibrations loaded from flash, every
      scenario, and two calibrations in a row with an undo in between; down points are written every 5; the
      flash files; v3.5 still reads the calibration; '#B'; '#U' needs button A; packet sizes
H is skipped without g++.  Exit code 1 if a check fails.
"""
import copy
import glob
import importlib.util
import math
import os
import random
import re
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fw_model as fw  # noqa: E402
import hil_replay as H  # noqa: E402
import host_board as B  # noqa: E402
import riders as R  # noqa: E402
from riders import API  # noqa: E402

QUICK = "--quick" in sys.argv
ck = R.Checker("test_v36")
IDX = range(1, fw.DOWN_FIRST + 1)


def noisy(seed, up_sd=1.7, down_sd=1.0):
    """A calibration of the simulated bike with misread switch points (uT along the lever)."""
    rnd = random.Random(seed)
    c = R.scaled_cal_at()
    c["noiseUT"] = 0.55
    for i in IDX:
        c["pts"][i] = list(R.field_at(R.UP_EDGE[i] + rnd.gauss(0, up_sd)))
        c["down"][i] = list(R.field_at(R.UP_EDGE[i] - R.BIKE_GAP[i] + rnd.gauss(0, down_sd)))
    return c


def loaded(c):
    f = fw.Firmware(cal=copy.deepcopy(c))
    f.cal_check(False)
    f.build_path()
    return f


def flags(f):
    return [(p, n) for p, n, _, _ in f.suspects]


print("M. The merge")
clean = R.scaled_cal_at()
f0 = loaded(clean)
ck.check(f0.mrgOk and not f0.suspects, "M1 a clean calibration: merged, nothing flagged")
move = max(max(fw.dist3(f0.mrgUp[i], clean["pts"][i]), fw.dist3(f0.mrgDown[i], clean["down"][i])) for i in IDX)
ck.check(move < 1.5, f"M1 the clean switch points stay put (moved up to {move:.2f} uT)")
for ps, i, du in (("u", 11, 7.0), ("d", 13, -7.0), ("u", 7, -7.0)):
    c = copy.deepcopy(clean)
    L = R.UP_EDGE[i] - (R.BIKE_GAP[i] if ps == "d" else 0) + du
    c["pts" if ps == "u" else "down"][i] = list(R.field_at(L))
    f = loaded(c)
    e = fw.dist3((f.mrgUp if ps == "u" else f.mrgDown)[i], clean["pts" if ps == "u" else "down"][i])
    ck.check(flags(f) == [(ps, i + 1)] and e < 2.0,
             f"M2 {ps}{i + 1} read {du:+.0f} uT off: only it is flagged {flags(f)}, and used {e:.1f} uT off")
N = 60 if QUICK else 200
raw = mer = nf = 0
for s in range(N):
    c = noisy(s)
    f = loaded(c)
    nf += len(f.suspects)
    for i in IDX:
        raw += fw.dist3(c["pts"][i], clean["pts"][i]) ** 2 + fw.dist3(c["down"][i], clean["down"][i]) ** 2
        mer += fw.dist3(f.mrgUp[i], clean["pts"][i]) ** 2 + fw.dist3(f.mrgDown[i], clean["down"][i]) ** 2
r1, r2 = math.sqrt(raw / N / 44), math.sqrt(mer / N / 44)
ck.check(r2 < 0.75 * r1, f"M3 ordinary misreads: switch points {r1:.2f} -> {r2:.2f} uT off (rms, {N} calibrations)")
ck.check(nf / N < 2.0, f"M3 {nf / N:.2f} points flagged per calibration")
c = copy.deepcopy(clean)
c["downMask"] = 0b11110
ck.check(not loaded(c).mrgOk, "M4 fewer than 5 pairs: the v3.5 path and check are used")

print("A. Averaging")
b, n = fw.Firmware.blend_point(False, 6.0, [0.0, 0.0, 0.0], 1, [2.0, 0.0, 0.0])
ck.check(b[0] == 1.0 and n == 2, "A1 a second reading: the mean of the two")
b, n = fw.Firmware.blend_point(False, 6.0, [0.0, 0.0, 0.0], 9, [1.0, 0.0, 0.0])
ck.check(n == fw.AVG_MAX, f"A1 at most {fw.AVG_MAX} readings' weight")
ck.check(fw.Firmware.blend_point(True, 6.0, [0.0] * 3, 2, [1.0, 0.0, 0.0]) == ([1.0, 0.0, 0.0], 1), "A2 a flagged point is replaced")
ck.check(fw.Firmware.blend_point(False, 6.0, [0.0] * 3, 2, [5.0, 0.0, 0.0]) == ([5.0, 0.0, 0.0], 1), "A2 so is one 5 uT away")
sp = importlib.util.spec_from_file_location("fw_v35", os.path.join(HERE, "..", "backups", "fw_model.v3_5.py"))
old = importlib.util.module_from_spec(sp)
sp.loader.exec_module(old)


def redos(mod):
    """Redo each middle gear of misread calibrations once: how often does another gear turn red?"""
    knock, rnd = 0, random.Random(5)
    for s in range(N // 2):
        c = noisy(s)
        for g in range(6, 20):
            f = mod.Firmware(cal=copy.deepcopy(c))
            f.cal_check(False)
            before = set(flags(f))
            f.build_path()
            c2 = copy.deepcopy(f.cal)
            for key, cnt, i, L, sd, down in (("pts", "nUp", g - 1, R.UP_EDGE[g - 1], 1.7, False),
                                             ("down", "nDown", g, R.UP_EDGE[g] - R.BIKE_GAP[g], 1.0, True)):
                b = list(R.field_at(L + rnd.gauss(0, sd)))
                if mod is old:
                    c2[key][i] = b
                else:
                    c2[key][i], c2[cnt][i] = f.blend_point(f.blend_bad(down, i), f.blend_gap(i), c2[key][i],
                                                           c2[cnt][i], b)
            f = mod.Firmware(cal=c2)
            f.cal_check(False)
            knock += len([x for x in set(flags(f)) - before if x not in (("u", g), ("d", g + 1))])
    return knock


k5, k6 = redos(old), redos(fw)
ck.check(k6 < 0.25 * k5, f"A3 {N // 2 * 14} gear redos turned another gear red {k6} times (v3.5: {k5})")

one = R.run_cal(seed=11, seconds=1500, sim_kw=dict(record=True))
f = one.f
first = copy.deepcopy(f.cal)


def again(f, sim, seed, undo=False):
    """Another whole calibration with the same board and bike; undo: from the down pass back to up point 24."""
    rider = R.Rider(sim)
    sim.cmd("c")
    if not undo:
        sim.run(1500, rider)
        return
    done = [False]

    def pol(s):
        if not done[0] and s.f.calState == fw.CAL_DOWN_READY:
            done[0] = True
            s.cmd("u")
            s.move_to(s.edges[23] + 0.3)
        return rider(s)
    sim.run(1500, pol)


sim = one.sim
k = len(f.out)
again(f, sim, 12)
two = f.cal
ck.check(f.spotKind == fw.SPOT_SAME and sum(x == 2 for x in two["nUp"][1:24]) >= 18,
         f"A4 a second calibration at the same spot: up counts {two['nUp'][1:24]}")
ck.check(sum(x == 2 for x in two["nDown"][1:23]) >= 18, f"A4 down counts {two['nDown'][1:23]}")
one_u = R.run_cal(seed=11, seconds=1500, sim_kw=dict(record=True))
again(one_u.f, one_u.sim, 12, undo=True)
ck.check(max(one_u.f.cal["nUp"]) == 2, f"A5 undo from the down pass into point 24 and on: counts {one_u.f.cal['nUp'][1:24]}")

print("W. Stopping")
f, sm = one.f, one.sim
sm.run(4)
c0 = f.self_cadence()
sm.pedal = False
sm.rpm_now = 0
seen = []
for _ in range(12):
    sm.run(0.2)
    seen.append(f.self_cadence())
ck.check(c0 > 55 and seen[4] < 0.7 * c0 and max(seen[5:]) < 0.75 * c0,
         f"W1 pedals stopped: {c0:.0f} -> {seen[4]:.0f} rpm after 1 s, then {[round(x) for x in seen[5:]]}")

print("H. The sketch itself")
if not shutil.which("g++"):
    ck.skip("H: no g++")
    ck.finish()
exe = B.build()


def flash_with(c):
    d = tempfile.mkdtemp(prefix="kmb_flash_")
    open(os.path.join(d, "keiser_cal.bin"), "wb").write(fw.pack_cal(c))
    return d


bad = []
for s in range(10 if QUICK else 40):
    c = noisy(s, 3.0, 2.0)
    usb, _ = B.run(exe, "0\nk\n", flash_with(c))
    f = fw.Firmware(cal=fw.unpack_cal(fw.pack_cal(c)))
    f.cal_check(False)
    f.build_path()
    k = len(f.out)
    f.dump_calibration()
    ok, rep = H.diff_lines([l for _, l in f.out[k:]], usb)
    if not ok:
        bad.append((s, rep[:3]))
ck.check(not bad, f"H1 noisy calibrations from flash: the same flags and merged points as the model {bad[:2]}")
for p in sorted(glob.glob(os.path.join(HERE, "scenarios", "*.json*"))):
    ok, rep = B.compare(exe, H.load_scenario(p))
    ck.check(ok, f"H2 {os.path.basename(p)}: {rep[0]}")
for name, r in (("two calibrations at one spot", one), ("the same with an undo from the down pass", one_u)):
    sc = r.sim.scenario(name)
    ok, rep = B.compare(exe, sc)
    ck.check(ok, f"H3 {name}: {rep[0]} {'' if ok else rep[1:4]}")

d = tempfile.mkdtemp(prefix="kmb_flash_")
usb, _ = B.run(exe, B.scenario_text(one.sim.scenario("two")), d)
w = int(re.search(r"writes=(\d+)", usb[-2] if "HOST" in usb[-2] else " ".join(usb[-3:]))[1])
ck.check(w <= 24, f"H4 two whole calibrations with both passes: {w} flash writes (v3.5: about 50)")
ck.check(os.path.exists(os.path.join(d, "keiser_cnt.bin")), "H4 the counts are in their own file")
usb1, _ = B.run(exe, "0\np\nk\n", d)
ck.check(any(re.search(r"passes merged.* [1-9]\d* points averaged", l) for l in usb1), "H4 the counts survive a restart")
exe35 = B.build(os.path.join(B.ROOT, "KeiserMagBridge_v3_5", "KeiserMagBridge_v3_5.ino"))
usb2, _ = B.run(exe35, "0\nk\n", d)
q = lambda ls: [l for l in ls if l.startswith("Q,")]  # noqa: E731
ck.check(len(q(usb1)) > 45 and q(usb1) == q(usb2), "H5 v3.5 reads the calibration v3.6 saved: going back is safe")
usb3, _ = B.run(exe, "0\n#B,save\n#E\nk\n#B,load\nk\n", d)
ck.check("E,ok,backup saved" in usb3 and "Q,none" in usb3 and "E,ok,backup restored" in usb3 and q(usb3)[1:] == q(usb1),
         "H6 '#B,save', erase, '#B,load': the calibration is back")
usb4, _ = B.run(exe, "0\n#U\n\x01W500\n#V\n", d)
ck.check("E,ok,update" in usb4 and "HOST,ota" not in usb4 and "E,ok,v3.8" in usb4, "H7 '#U' alone changes nothing")
usb4, _ = B.run(exe, "0\n#U\n\x01W500\n\x01A\n", d)
ck.check("HOST,ota" in usb4, "H7 '#U' then button A restarts for the update")
usb4, _ = B.run(exe, "0\n#U\n\x01W21000\n\x01A\n", d)
ck.check("E,ok,update" in usb4 and "HOST,ota" not in usb4, "H7 ...but not after 20 s")
usb4, _ = B.run(exe, "0\n\x01W500\n\x01A\n", d)
ck.check("HOST,ota" not in usb4, "H7 ...nor without '#U'")
sizes = {}
for mtu in (23, 128, -1):
    usb5, ph = B.run(exe, "0\n\x01P1\n\x01Bk\n\x01W3000\n", d, mtu)
    sizes[mtu] = (int(re.search(r"maxpiece=(\d+)", " ".join(usb5[-3:]))[1]), q(ph) == q(usb1))
ck.check(sizes[23] == (20, True) and sizes[-1] == (20, True) and 20 < sizes[128][0] <= 125 and sizes[128][1],
         f"H8 packet size follows the phone, the lines arrive whole {sizes}")
ck.finish()
