# Handoff: Keiser M3 Bridge (2026-12-26)

For the next chat. Read this first, then `bench/PROTOCOL.md` ("v3.6 additions" and "v3.7 additions") and the v3.6 and v3.7 parts of `bench/NOTES.md`.

**Work on branch `claude/project-thread-jywxjf`.** It holds everything below: firmware v3.7, the page with its new look (build v3.7-2026-12-26.2, with the average power tracker and power zones) and this file. It contains `fix/review-2026-12-26` and `claude/project-thread-b4kguk` (the new look). `main` had the same on 2026-12-27.

## In short
- A CLUE board (nRF52840) reads the bike's magnets, works out gear and cadence, and sends power to Zwift on an iPad. A phone page (Web Bluetooth, used in Bluefy on the iPhone) does setup, calibration and diagnostics.
- **On the board since 2026-12-27:** firmware v3.7, flashed over USB from Mike's laptop at his request. It starts, `#V` answers v3.7, all 49 stored calibration lines are the same as before, `p` says 0 lines dropped, also after a Bluetooth connection from the laptop.
- **Live page since 2026-12-27:** build v3.7-2026-12-26.2, from `main`. Mike asked for it to go live if the flash worked. The page before it is `main` at `b7af749`.
- **Not tested yet:** the page in Bluefy with v3.7, Zwift, both connected at once, calibrating or riding on v3.7, the wireless update. The "board moved" check says `wait` until there is one new calibration.
- **Next step:** Mike does one full calibration, up and down, then a ride of 10 minutes or more.

- **Newest page work, not on `main` (2026-12-27):** branch `claude/project-thread-94kkty`, build v3.7-2026-12-27.1. It records every ride by itself (More › Rides) and has "This phone stays on the bike" for an old Android phone. On the preview site only; going live needs Mike's OK. Details in `webapp/README.md`. Tested in node and desktop Chromium, not on a phone or the bike.

- **On top of that (2026-12-28):** branch `claude/project-thread-wvubyx`, build v3.7-2026-12-28.2. The ring on Ride shows the resistance as a Peloton percent, for Peloton classes; gear and Keiser percent are under it, and More › Show Peloton % switches it back to the gear (`js/peloton.js`, `webapp/README.md`). Preview site only. The match rests on the bridge's watts: if the power table changes, `PELOTON_AT` has to be worked out again (the test `peloton.js` fails until it is).

## Where things are
You don't need the claude.ai Project or the older chats; what matters from them is in this repo.

| | |
|---|---|
| `docs/2026-12-26/review.md` | The review: every bug found, Mike's 18 issues checked, ideas for later |
| `docs/2026-12-26/merge-proposal.md` | Why the middle gears stayed red, and the evidence for the merge |
| `docs/2026-12-26/pictures/` | The page before and after. `A`–`D`: Setup, Improve, v3.6. `round1_*`: the earlier pass (sounds, bigger text, Ride) |
| `bench/PROTOCOL.md` | Every command and line between board and page |
| `bench/NOTES.md` | History by version, mounting tips, tools |
| `bench/logs/` | Real logs from the bike |

**The set-up:** Adafruit CLUE nRF52840 (its own LIS3MDL magnetometer), fixed near the resistance magnets of a plain Keiser M3 (no Bluetooth). Zwift runs on an iPad, the page in Bluefy on an iPhone. The board shows up as COM3 on Mike's Windows PC.

**Access:** reading this repo needs nothing, it is public. To push, the chat needs the GitHub repo connected. Because it is public, keep personal details out of it.

## Mike's rules
- He does the flashing.
- Before changing the sketch: explain the change, keep a backup of the original, get his OK. (He gave it for v3.6 and for the "board moved" warning. Warning only: no self-correction.)
- The live page must not change without his OK. **Any push to `main` that touches `webapp/` publishes it.**
- No cutting, splicing or tapping of Keiser's cables; the console must keep working. No soldering. No steel near the board.
- He expects to keep tinkering with the page.

## Bluetooth jam: read before touching anything that sends to the phone
Issues #91 and #92; also #13. This took three rounds to fix.

**What happened (2026-10-25 bike calibration, v3.4).** After a save, the phone got lines run together, such as `K,1,172.4,1.60,24,saF,u,3,offpath,25.9,-F,d,3,...`. Only 22 of 25 up points and 17 of 22 down points arrived, so gears 3 and 4 were never shown red. The bridge had every point; they were lost on the way.

**Why.**
- Each line went out in 20-byte pieces with `bleuart.write()`, and the result was ignored.
- The Adafruit library waits at most 100 ms for a free slot, and the queue held one piece. When the link was slower than that, the piece was dropped without a word.
- A save sends many lines at once (`K`, the `F` list, the `k` readback, status 4 times a second), while a flash write stops the board for 1.7–2.6 s.
- On a Windows PC, one piece went out every ~180 ms, and 1 of 49 readback lines arrived whole.

**The fixes.**
1. **v3.4.1:** retry each piece. 49 of 49 lines arrived, but the main loop had to wait on Bluetooth.
2. **v3.5, the mailbox (`DualLog`, `bleSendTask`):** the main loop never waits. Status keeps only the newest line; every other line is queued whole (8 KB) and sent by its own task, each piece retried until the link takes it. `k`, `p`, `F` and recordings wait for room (`Log.bleRoom()`). Bench: 49 of 49 whole, 0 glued, 0 dropped.
3. **The page:** cuts glued lines apart, and quietly reads the calibration again when lines are missing. It sends `#H,0` to turn off text it doesn't use.
4. **v3.6:** pieces of up to 125 bytes where the phone accepts them, and a queue of two (`configPrphConn(128, …, 2, …)`). Down points are saved every 5 points instead of each one, so there are fewer silent gaps.
5. **The page, #13 ("Waiting for the bridge"):** it knows when a save is due and waits longer. In a replay of the 10-17 ride the note shows 2 times, down from 9.

**Keep it that way.**
- Never ignore the result of `bleuart.write()`, and never send from the main loop.
- Never send long output without `Log.bleRoom()`.
- A piece must not be longer than the phone's MTU minus 3. The page must go on joining pieces and splitting on `\n`.

**Not proven yet.** v3.6 changes this very code. The PC build shows whole lines at 20 and 125 bytes, but its Bluetooth is a stand-in. After flashing:
- run `py -3 bench/ble_burst_test.py` from a PC with Bluetooth: expect every `Q` line whole and none glued. On 2026-12-27 it said "pieces were lost", but the script was wrong: it took the flags in whole status lines (`VA,0`) for glued lines, and stopped waiting after 8 s when a readback took about 11 s. Both are fixed; the fixed script hasn't run against the board. One full 49-line readback did arrive whole;
- send `p`: it gives the packet size and `<n> lines dropped`, which should be 0;
- if the bigger packets need more radio memory than there is, `Bluefruit.begin()` fails and the sketch starts it again with the old size. That second start has never run on a board;
- no phone calibration export since v3.5 has confirmed #91/#92 on the iPhone. The next one should show 25 of 25 up points and 22 of 22 down.

## Decisions, and why
| Decision | Why |
|---|---|
| Merge the up and down passes using the console's own gap | The console switches lower coming down, by more than a gear's width in the middle, so the old check kept those gears red |
| Red only when the passes disagree by more than 0.85 of the gap | 1.0 missed the known bad reading (point 15, 10-16); 0.7 flagged more for no gain |
| Weights: up 0.3, down 0.7 | Down readings repeat better from day to day (1.5 against 2.4 µT) |
| Average redos (at most 4 readings) instead of replacing | Replacing one gear turned others red. A flagged or far-off reading is still replaced |
| Counts in their own file; calibration file still format 6 | v3.5 can still read it, so going back is safe |
| Gear is not frozen when off the path; the page warns instead | Simulated bump: about 5 gears off frozen, 1–3 off live |
| Wireless update needs `#U` and then button A | Nobody nearby can restart the board over Bluetooth |
| On v3.6 the page colours gears only from the bridge's `F` list | Raw gear widths don't repeat between runs, so "very narrow" was noise |
| Improve is one pass up the lever, each gear once | Neighbours used to be added on the way |
| The "board moved" check only warns, after two bad blocks and a lever-down check | Mike chose the warning alone. It must never change a gear or a watt |
| The way the board faces doesn't matter | It must be firm, and must not move after calibrating |

## What v3.6 does in simulation
200 calibrations with the real day-to-day errors:

| | v3.5 | v3.6 |
|---|---|---|
| Gears shown red | 3.8 | 0.4 |
| Gears really off by over half a gear | 6.6 | 2.4 |
| Bridge shows the console's gear | 83 % | 87 % |
| Watts error, 9 out of 10 within | 5.2 % | 3.5 % |
| Other gears turned red, per 100 redos (`test_v36.py` A3) | 54 | 6 |

About 2 gears can still be off without being red. The errors come from only three real calibrations.
To rerun, from the repo root: `python3 bench/study_v36/sim5.py` (about 90 s; the other files there are earlier steps).

## What's left
**On the bike, in this order**
1. Done 2026-12-27: flash v3.7. To flash again without the button: open the board's port (COM3) at 1200 baud, which starts the bootloader (it came up as COM4), then `adafruit-nrfutil dfu serial` with the `_wireless.zip` and `--singlebank`. Or double-tap reset and drag the `.uf2` onto CLUEBOOT (only this way can the firmware on the board be copied off first). To go back: `KeiserMagBridge_v3_6.uf2` or `KeiserMagBridge_v3_5.uf2` in `KeiserMagBridge_v3_6/release/`.
2. `#V` answers `E,ok,v3.7`. `p` says "passes merged" if there is a down pass.
3. Zwift and the phone connect together; then the Bluetooth checks above.
4. A full up and down calibration, then redo one red gear. Do others change? This calibration also saves the crank's pulses for the moved-board check ("Crank pulses saved…": each number should be 12 or more).
5. Ride normally for 10 minutes or more. `#C` should say `B,good,1,...`. If it asks for a check with the board untouched, send the Console's "Moved-board check" lines; `#C,lim` widens the limits without flashing. Then, just before a planned recalibration, turn the board about 5° and see whether it notices.
6. Try the new page. Are the small hint lines readable while pedalling?
7. The wireless update once: `#U`, button A within 20 s, then Nordic's DFU app with `KeiserMagBridge_v3_7_wireless.zip`.

**Then:** close the issues that are fixed by the published page (#93–#120, #3, #42), with Mike's OK.

**Not done**
- Review bug 7 (`docs/2026-12-26/review.md`): one line buffer shared between tasks in the firmware (it could mix lines, never seen). Needs Mike's OK, and best after v3.7 has been on the bike.
- Done in page build v3.6-2026-12-26.4: bug 3 (reworded: "Leave it for now"; the bridge still uses its best guess for a flagged gear), bug 6, bug 8 (the Turns button is gone), the #3 mounting line, and plainer words when the pedalling can't be read (#42, part of #29).
- #4: the sweep now has taps at both ends; the live travel ring needs firmware. #7 and #8: partly done.
- A button on the page for the wireless update.
- Ideas, not agreed: redo a stretch of gears in one go; merge the spot check and the sweep; save up points as they are taken, so a lost run can be resumed; a watts trim.

**Issues on GitHub are not a to-do list as they stand.** Many are fixed but still open. The 18 Mike reported himself were checked on 2026-12-26 (#2–#13, #87–#92; results in `docs/2026-12-26/review.md`). #93–#120 came from an earlier review of the Setup redesign and were not rechecked against the new page.

## Testing
From the repo root (`py -3` on Windows):

| Command | What it does |
|---|---|
| `python3 bench/tests/run_all.py` | All PC tests, 12 files, 2–3 min. All pass |
| `python3 bench/tests/host_board.py` | The sketch's own C++ on the PC against the model, 8 scenarios, ~9 s. Needs g++ |
| `node bench/tests/app_harness/<name>.js` | The page. 11 scripts pass; `replay_board_log.js` needs a log |
| `py -3 bench/tests/hil_board_all.py COM3 --quick` | On the real board, ~4.5 min. **Erases the calibration**, but backs it up first and puts it back. New, not run yet |

- A firmware change goes into both the sketch and `bench/tests/fw_model.py`; `host_board.py` shows if they differ.
- For a page change, raise `APP_BUILD` and the `?v=` in `webapp/index.html` together.

## Compiling in a cloud session
Arduino's download servers were blocked; GitHub and the package registries worked. Not needed on Mike's PC, which has arduino-cli. Put these in one tools folder `T`:
- `arduino-cli` 1.1.1, from its GitHub release.
- `xpack-arm-none-eabi-gcc-9.3.1-1.4`, from its GitHub release.
- `core`: `Adafruit_nRF52_Arduino` 1.7.0 with submodules, linked as `user/hardware/adafruit/nrf52`.
- `Adafruit_LIS3MDL` 1.2.5, `Adafruit_BusIO` 1.17.4, `Adafruit_Sensor` 1.2.0, linked in `user/libraries`.
- `CMSIS_5` 5.7.0. Its math library is a Git LFS placeholder: replace `CMSIS/DSP/Lib/GCC/libarm_cortexM4lf_math.a` with an empty archive (`arm-none-eabi-ar rcs`). The sketch doesn't use it.
- `ctags` 5.8-arduino11 from source: rename `__unused__` in its files, build with `-std=gnu89 -fcommon`, put it in `data/packages/builtin/tools/ctags/5.8-arduino11/`.
- `cli.yaml` with `directories: {data: T/data, user: T/user, downloads: T/data/staging}` (full paths), and `pip install adafruit-nrfutil` (if its build fails, in a venv with `setuptools<70` and `--no-build-isolation`).

Then `T=<folder> bench/build_linux.sh KeiserMagBridge_v3_7 <output folder>`. It prints errors about missing indexes; "Sketch uses 240772 bytes" means it worked.

## Not in GitHub
- **Mike's own calibration:** on the board, and in the phone's saved runs. Ask him to export it before anything that erases it.
- **The tools folder** used for compiling: gone with that chat's workspace. The recipe is above.

## Branches
| Branch | What it is |
|---|---|
| `claude/project-thread-jywxjf` | Newest. Continue here |
| `fix/review-2026-12-26` | The handoff as first written; already contained in the branch above |
| `fw/v3.6` | Firmware only; already contained in the branch above |
| `main` | The live page and firmware v3.7, same as the branch above on 2026-12-27 |
| `app-refactor` | The page before this work; already contained |
| `calibration-redesign-v3-1`, `product-page` | Older; not touched |

The preview site is a separate repo, `mronchka/keisermagbridge-preview`. Since 2026-12-26 it shows the new page (build v3.7-2026-12-26.2, "board moved" screens included).
