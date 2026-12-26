> Copied from the claude.ai Project on 2026-12-26. **Newer than the text below:** bugs 1, 2, 4 and 5 are done (4 in firmware v3.6), and so are larger Bluetooth packets, sounds from the phone and a lasting warning for a weak sweep. Bugs 3, 6, 7 and 8 are still open. The work is on GitHub, branch `fix/review-2026-12-26`. `HANDOFF.md` has the current state.

# Keiser M3 Bridge: review of calibration, debugging and interface (2026-12-26)

Reviewed: firmware v3.5 (main, b7af749) and the then newest page, preview build v3.5-2026-10-27.3. No real board or iPhone was used.

**Correction to bug 1:** the first write-up overstated it. In that test the lever really had moved, to gear 19, so reading 23 was about 4 gears off, not 12. Freezing the gear would be worse (simulated bump: about 5 gears off frozen, 1-3 with the live reading). So the firmware stays as it is, and the app now says "Gear and watts may be off. Has the bridge moved?" after 2.5 s.

## The rider's own 18 issues, checked against app-refactor c003624 and firmware v3.5

| Issue | Result |
|---|---|
| #2 bottom saved, #5 tap to capture, #6 start of up pass and Undo, #9 finish screen, #10 redo in gear check, #11 gear list and improve, #12 Calibrate opens on the gears, #87 redo by taps, #88 circle size, #89 walkthrough, #90 tap a gear | Fixed (simulator, model or bike log replay) |
| #91, #92 lost Bluetooth lines | Fixed on the PC bench. No phone calibration export since v3.5 to confirm it |
| #13 "Waiting for the bridge" | Was only partly fixed: 9 times in a replay of the 2026-10-17 ride. Now 2 |
| #7 down pass from the top of 24 | Partly: taps work, but the first prompt is still gear 22, and "Paused" can still show as the pass starts |
| #8 guided go-back | Partly: the circle shows the gear to go to, but there is no tap there |
| #4 guided sweep with taps and a travel ring | Taps at both ends added later the same day; the live travel ring needs firmware |
| #3 which way the board faces | Answered: any way is fine, if it is firm and doesn't move. The line for the screen is not added yet |

## Bugs

| # | Severity | Where | What happens | Evidence | Fix |
|---|---|---|---|---|---|
| 1 | High | `updateGear()` (firmware), `ride.js` | Off-path reading is held for 2 s, then accepted, but flag H stays on and the page still says "Holding last good gear" | Model (see the correction above) | **Done** in the app: the note changes once the hold is over |
| 2 | High | `setup.js` "Moved the bridge? Start over" | Never sends `#M`, the command that says the board moved. The board relies on the sweep, which NOTES.md says can't see a slip along the path; old positions then steer the new captures and the prior check | Only mention of `#M` in the app was the simulator help text | **Done:** `#M` before `c`; "Calibrate again" (same spot) is a separate row |
| 3 | Medium | `upForPath()` / `usableDown()` vs `keepAsIs()` | "Keep it as it is" only changes the phone. The bridge goes on using its best guess for a flagged point | Model: flagged gears 10, 16, 18, 19 all rode on a path point other than the stored one (v3.5) | Open. Add a keep command (stored accept mask), or reword the button |
| 4 | Medium | `selfCadence()` | Full watts and cadence continue for about 3 s after pedalling stops, then drop to 0 | Model: last watts held until 3.5 s | **Done** in firmware v3.6 |
| 5 | Medium | `diag.js` `onD()` / `armDumpWatch()` | `lastAt` updates every 64 samples but the stall limit is 8 s. Links slower than about 62 ms per 20-byte piece always fail "Transfer stalled" | Harness: 30 and 60 ms pass, 70 and 180 ms fail | **Done:** `lastAt` on every D line |
| 6 | Low | `protocol.js` `onA()` | Cancelling before any point says "The points so far are under Saved runs"; nothing was saved | Harness | Open. Show only if `savePartialCal` returned an id |
| 7 | Low | `DualLog::write()` | Lock is per character and the line buffer is shared, so a Bluetooth callback's text can land inside a line from the main loop | Code reading only, not reproduced | Open. One line buffer per task, or lock per line |
| 8 | Low | Console "Turns" | Does nothing over Bluetooth (T lines are USB only since v3.1), but the simulator shows it working | Code and README | Open. Remove the button, or send T while Console is open |

## Calibration accuracy (from the real logs)
Three up passes at the same spot (2026-10-16 morning, 2026-10-16 v3.2b, 2026-10-17), shift between them under 3 uT. Watts at 90 rpm for the same lever position, one calibration against another, gears 4-23, with v3.5's handling:

| Path used | Median | 90th percentile | Worst |
|---|---|---|---|
| Up pass only (the two runs that have a down pass) | 4.2 % | 14.7 % | 20 % |
| Middle of up and down (same two runs) | 2.5 % | 7.5 % | 9 % |

- Small sample, raw points, and both 2026-10-16 runs contain known bad points.
- The gear check on 2026-10-17 was 3 of 4 (bridge 20, console 19).

## Improvements, in the order first suggested
1. Sell the down pass harder at "Ready to ride": it roughly halves the run-to-run error.
2. Never lose a run: save each up point to flash and offer Resume. Today a cancel, power loss, or 5 min phone drop in the up pass loses it all on the bridge.
3. On a fold or "same point" rejection, go back to that point instead of rejecting all 24.
4. Stop at a weak, saturated or folded sweep. (Since then: a warning that stays, but it does not stop.)
5. Diagnose: give answers. Compute lever swing, crank dip, noise, missed turns, stop drift and lean effect on the phone, with a verdict. The text still says "tell Claude the number" and "needs firmware v2".
6. Console: add Share log (firmware, page build, tolerances, calibration, last events). It holds 600 lines, has no export, and is lost on reload.
7. Always-on event log on the phone: off-path, saturation, drops, reconnects, gear check misses.
8. Faster recording download: larger Bluetooth packets. (**In v3.6**, not tried on the board.)
9. Reconnect by itself during calibration; today it needs a tap.
10. Sounds from the phone. (**Done.**)
11. Learning crank: start the 15 s when pedalling starts. In the model, starting 12 s late failed and dropped to the hold-still method.
12. A watts trim (%) for matching power pedals later.
