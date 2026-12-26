> Copied from the claude.ai Project on 2026-12-26. **Since then this was built as firmware v3.6.** The final settings differ a little: weights 0.3 up / 0.7 down, and red above 0.85 of the gap. `HANDOFF.md`, `bench/PROTOCOL.md` ("v3.6 additions") and `bench/NOTES.md` have the final version and the final numbers.

# Merging the up and down passes: findings and proposal for firmware v3.6 (2026-12-26)

Status when written: proposal, nothing changed yet.

## The rider's report
- Middle gears almost always show red or yellow.
- Redoing a gear until it is green makes other gears need a redo.

## Why it happens
1. **Wide console gap.** The console switches up and down at different lever positions. Median gap against the width of the gear below: 1.1 (gears 2-7), 1.6 (gears 8-17), 1.1 (gears 18-23).
2. **Normal stopping error is as big as the limits.** Up edges differ day to day by 2.4 uT rms, down edges by 1.5 uT rms, on gears about 4 uT wide.
3. **Each point is judged on its own against its neighbours.** `pair` / `updown` (median gap of 6 neighbours), `offpath` (curve through neighbours) and the app's "very narrow" (median step) all move when one point changes. A whole-gear redo also rewrites two edges shared with the gears either side.
4. **"Very narrow" is mostly noise.** From gear 5 up, gear widths don't correlate between the three runs at this spot (-0.28 to 0.01).

## Evidence that a merge is valid
Up and down differences at the same edge are uncorrelated (-0.09), so each pass is an independent reading of the same edge.

## Proposed method
1. `gap(i)`: a smooth curve of (up - down) along the lever (Gaussian weights, about 3 gears wide, outliers clipped).
2. Merged edge: `m = 0.4 * up + 0.6 * (down + gap)`. The down pass gets more weight because it repeats better.
3. Switch points: `up = m`, `down = m - gap`. Watts path: the middle, as now.
4. Keep the raw points stored; use the merged ones for gear and watts.
5. Red only when a pass disagrees with the merge by more than the gap itself, or edges stay out of order. Drop the app's "very narrow" yellow.
6. A redo should be averaged with the earlier reading, not replace it, unless the earlier one is a clear outlier.

## Results
Real data, two days with both passes: edges predict the other day's raw edges to 1.68 uT rms, against 1.97 today. Allowing for noise in the comparison day, that is roughly a quarter to a third less error per edge.

Real runs, coloured gears (without hold-still and go-back marks):

| Run | Today (v3.5) | New |
|---|---|---|
| 2026-10-16 | 4 red, 3 yellow | 1 yellow |
| 2026-10-17 | 2 red, 2 yellow | none |

Simulation, 200 calibrations with errors drawn from the real differences:

| | Today (v3.5) | New |
|---|---|---|
| Gears coloured | 7.6 | 0.9 |
| Gears really off (a switch point over half a gear out) | 6.6 | 2.1 |
| Really off and not coloured | 2.3 | 2.0 |
| Gear matches the console | 83 % | 87 % |
| Watts error, median / 90th percentile | 1.1 % / 5.2 % | 1.0 % / 3.5 % |
| Other gears newly coloured while redoing | 2.6 | 0.1 |

With the new merge, a second down pass brings gears really off from 2.0 to 1.4; two of each, 0.7.

## Limits
- After the merge the colours say little about which gears are still off (14 % of coloured gears really were, against about 9 % by chance). Use the gear check or a second pass to find the last ones.
- The simulation assumes the true gap is smooth and takes its true edges from an evened-out average of the same runs, which favours the new method. Only two runs at one spot have both passes. Needs a bike test.
- A calibration without a down pass gains nothing.

## More tests, and other v3.6 ideas (same day)
- **Averaging redos matters most.** With the new merge, about 2.1 gears are still off. Redoing 21 gears once: replacing the old reading leaves 2.0 off; averaging leaves 0.7. So a second full pass at the same spot should be averaged in.
- **Down weight 0.7** is slightly better than 0.6 (1.9 against 2.1 gears off).
- **Uneven gears and an uneven gap (1 uT):** new 2.5 off, today 8.0. The gain holds.
- **Flash saves:** each down point is saved at once and stops the loop for 1.7-2.6 s, 22 times. Save every 5 points and on a pause, stop or disconnect.
- **Bluetooth:** ask for larger packets (default is 20 bytes of data). Needs a RAM check with two phone-side links.
- **Watts after stopping:** cap cadence by the time since the last turn (review bug 4).
- **Update over Bluetooth:** must be added in a USB flash first, and locked (e.g. button A), because anyone in range could start one.
- **Board tests:** 7 scenarios took 1,285 s (21 min); `v32b` alone was 476 s, at `--speed 3`. Quick set after each flash: P1 and G1 (264 s). They erase the calibration, so back it up and restore it.
- **Test the real C++ on the PC** instead of only the Python copy (`fw_model.py`), so most changes need no board run.

## Suggested bike test
Calibrate, then a gear check at 8, 11, 14 and 17, both going up and coming down.
