# Keiser M3 Bridge web app

A phone page (`index.html`, plus its `css/` and `js/` files) for the Keiser M3 Bridge (Adafruit CLUE nRF52840). It connects over Web Bluetooth (Nordic UART Service) and lets you:

- **Ride**: see the resistance as a Peloton percent in the ring, with watts, cadence, gear and Keiser percent under it, plus status chips (pod, Zwift, calibrated) and warnings (saturated, off-path hold).
- **Calibrate**: run the 25-point gear calibration from the handlebars.
- **More**: disconnect, dark or light, sounds, saved runs, the diagnostic recording and the text console. Under it, **Diagnostic recording**: run a guided diagnostic recording, and find every saved calibration and recording (with Share, Download and Copy).
- **Console**: read the bridge's text output and send single-character commands.

The page is dark by default, whatever the phone is set to; the **Dark mode** switch under More changes it, and the phone remembers the choice.

The files are served as they are: there is no build step (see **Files** below), and the only network access besides Bluetooth is a check for a newer published copy of the page. It needs the bridge running the v2 firmware, which sends the status lines this page reads; with older firmware only the Console tab works.

## Which browser

| Device | Browser |
|---|---|
| iPhone / iPad | **Bluefy** (free in the App Store). Safari and Chrome on iOS do not support Web Bluetooth. |
| Android | Chrome or Edge |
| Windows / macOS / Linux | Chrome or Edge |

Web Bluetooth only works on secure pages: `https://`, or `http://localhost` on a desktop. Host `index.html` on any static https host (for example GitHub Pages), then type or bookmark that URL in Bluefy.

## How to use

1. Power the bridge. Open the page and tap **Connect**. Pick "Keiser M3 Bridge" in the list.
   The page turns on the status stream automatically and keeps the screen awake where the browser allows it.
2. **Ride** tab: mount the phone and ride. If it says "Not calibrated", go to Calibrate first.
   An amber gear means the reading is off the calibrated path. The bridge holds the last good gear for about 2 seconds, then uses the live reading, and the note changes to "Gear and watts may be off. Has the bridge moved?"
3. **Calibrate** tab: a short walkthrough explains the steps one page at a time (tap **Continue** or swipe). On the last page tap **Start calibration** and follow the prompt for each of the 25 points:
   - Point 1: push the gear lever all the way down.
   - Points 2 to 24: move the lever up until the console first shows the next gear, then stop pedalling.
   - Point 25: push the gear lever all the way up.

   With **Auto-capture** on, each point is taken once the ring fills (about 2 seconds held steady). Turn it off (on the Calibrate tab, before you start) to use **CAPTURE** yourself.

   While a calibration step is on, the screen is focused: the tab bar and the connection controls step aside and the top bar reads **✕ Calibrate Undo**. **Undo** goes back one point. **✕** cancels (a second tap confirms); on step 1, the Saved checkpoint and the gear check it goes back, does "Later" or skips the rest. Everything for the current step fits on an iPhone 16 screen without scrolling: the circle gives up room when a notice, the hold-still banner is showing.
   At the end you get a result card with the path span and the smallest step between gears. A smallest step under 1.5 µT is flagged as marginal.
   **Firmware v3: calibrate while pedalling.** v3 works out the gear from each full pedal turn (it sees the crank magnet), so calibration is done while you pedal and the Calibrate tab changes to match (the page detects v3 by itself):
   - The screen shows one big circle for the current position, with the 25 positions as dots around it. Grey means move the lever; blue means hold it there (the three segments around the circle fill one per matching pedal turn); green with a tick means saved. A dot at the top shows your cadence. Any steady pace works; it turns red only below 30 rpm or above 120 rpm, where pedal turns can be missed or counted twice. (With v3.3 a green window also shows the comfortable pace for the gear you're in; outside it the dot goes grey and says "Comfortable here: …". It is a suggestion, not a requirement: see **Cadence guide** below.)
   - First the bridge learns your crank: pedal steadily at any comfortable pace with the lever still. With firmware v3.1 this ends as soon as 6 regular pedal turns are seen (about 5 s at 80 rpm, up to 15 s), and the circle counts the turns. The board gives **two quick high beeps**.
   - [v3.1] Then check the rpm in the circle against the Keiser console and tap **Yes, it matches**, or **Learn again**. If the crank was not found, the page says why and offers to try again; otherwise calibration carries on with the hold-still method.
   - Then the 25 points, **keep pedalling throughout**: move the lever until the console first shows the next gear, then hold it there. With auto-capture on, the point is taken at 3 of 3; **Capture now** (small) saves early once 2 of 3 agree. With auto-capture off, tap the big **CAPTURE**. [v3.1] A manual capture is refused if the lever hasn't moved from the previous point.
   - [v3.1] **Hold the lever still.** After 3 matching turns the circle says "Checking the lever has stopped…" for one more turn. If that turn shows the lever was still moving, the bridge throws the reading away and keeps waiting. A bright amber strip at the top says "Hold the lever still — the reading is still changing", and the phone vibrates once. The turn counter starts again underneath. You don't need to tap anything: once the lever stops, the point is saved by itself and the strip goes away. If the reading still hasn't settled after 15 seconds, a large amber card replaces the circle ("Point N: the reading keeps changing"). It has two big buttons. **Redo point N**: move the lever DOWN below gear N, then up to where the console first shows gear N, and hold. For point 25: push the lever down a little, then all the way up again. An amber reminder stays above the circle until that point is saved. **Capture anyway** saves the point as it is.
   - **[v3.2] Firmware v3.2** (the page detects it by itself from the 14th status field):
     - **Faster capture:** 2 matching pedal turns, then one check turn. The circle says "Turn 1 of 3", then "Turn 3 of 3 · checking the lever has stopped…". Prompts never require a particular rpm (v3.3's cadence guide only suggests a comfortable window).
     - **No top point to pedal:** after gear 24 the bridge works out the top point from gears 23 and 24 by itself, a little beyond gear 24 ("Top worked out from gears 23 and 24").
     - **Down pass:** straight after the top, come back down: "Shift down to 22 … where the Keiser console FIRST shows 22, then hold it there", down to gear 1. There are 22 down points (gear 24 has none: you start right on it). All dots are green from the way up; each gear saved on the way down turns blue, and the one being measured has a ring. The count reads "Down pass: N of 22". **UNDO** works on the way down too. **Finish** in the top bar (tap twice) saves what has been measured so far.
     - **Went too far:** if the last gear was saved a little past its edge, the bridge goes back to it by itself; nothing to tap. An amber note by the circle says e.g. "Gear 22 was saved a little too far up. Shift DOWN into gear 21, then back up to where the console first shows gear 22" (coming down: "…too far down. Shift UP into gear N+1…"). While the bridge waits for the lever to go back, the prompt says "Keep going: down into gear 21", then "Now up to where gear 22 first shows". At gear 2 and the first gear coming down there is nothing to go back to, so the note just says to keep moving the lever until the console first shows the gear.
     - **Still on the same gear?** If you're pedalling but no turn has counted at a gear for over 10 s, the note says "Still on gear 10? Move up until the console first shows gear 11. If it already shows 11, ease back down into gear 10." (mirrored coming down). Easing back lets the bridge redo it as above.
     - **Gears that need another look:** after saving, the bridge checks the calibration. If it flags a gear, the page starts a redo of it straight away ("Gear 20 needs another look: lever DOWN below gear 20 first, then up to where the console FIRST shows gear 20, then hold"), then the next one. Under the circle, small links offer **Use best guess instead** (the bridge's estimate) and **Skip this gear**. If a gear is still flagged after 2 redos, a card offers **Use best guess** or **Leave it for now** instead of a third. If you cancel a redo, or the bridge refuses, the same card waits for you, with the reason. **Save stored calibration** shows flagged gears on the card but doesn't start a redo by itself.
     - **Undo** at the first gear coming down goes back to gear 24 going up.
     - **Redo one gear:** the circle comes back for just that gear: "Redo gear 20: lever DOWN below gear 20 first, then up to where the console FIRST shows gear 20, then hold" (coming down: from above, down to where the console first shows the gear). Until the reading has been past the gear, the line under the circle says to go past it first. **CANCEL** stops the redo; the saved calibration is unchanged.
     - **Gear check:** once no gear needs another look (or you close that card), the page offers a short ride (app only, nothing changes on the bridge): a low gear (about 5), a middle gear (about 12) at an easy pace, the same gear faster, and a high gear (about 19). Each shows the bridge's gear big and asks "Does the Keiser console show gear N?". **No** opens a − / + picker for the console's gear. The summary offers **Redo gear G** for each mismatch (the higher of the two gears: that's the gear edge between them). Watts read a little below the console on purpose, because the bridge uses Keiser's measured power scale, so only the gear is checked. **Skip** is always there. The answers are added to the saved calibration file as `# gear_check` lines.
   - **[v3.3] Firmware v3.3: one flow of six numbered steps.** A breadcrumb at the top shows "STEP 3 OF 6 · Sweep the lever" and six small segments (done = green, current = blue). The step titles are plain instructions:
     1. **Find a good spot.** Pedal and move the lever from the bottom to the top and back. Three live meters show how well the bridge sees the magnets: **Lever swing** (a big arc gauge, µT covered by the lever), **Crank dip** (how clearly each pedal turn shows) and **Headroom** (room before the sensor saturates), each with weak / good / great zones. A verdict card says "Good spot" or "Great spot", or what to change ("Move closer to the magnets", "Too close to the magnets", "Move closer to the crank"). On iPhone a tip explains how to stop the screen locking (Settings → Display & Brightness → Auto-Lock → Never). **Next** starts the calibration.
     2. **Learn your pedalling.** As before: pedal steadily, then check the rpm against the console, then a few more turns with the lever still.
     3. **Sweep the lever.** Pedal and slowly push the lever up as far as you can still pedal, tap **Next**, then slowly back down to the bottom and tap **Next**. No stops at each gear. (The board says which half it is in, `su` / `sd`; the page also counts its Next taps as a fallback.)
     4. **Up through the gears.** As before. When the gears going up are done they are **saved and ready to ride**, and a **Saved** card offers **Continue down** (`n`; the board waits at this checkpoint) or **Later** (`x`, which keeps everything saved).
     5. **Back down through the gears.** As before. Gears saved coming down turn blue; each is saved as soon as it is measured, so stopping (**Finish** in the top bar) keeps them.
     6. **Your gears, then Check a few gears.** When the down pass is saved, a **Calibration done** card shows all 24 gears as chips, each coloured by how well its edges were captured (its bottom edge is where the console first shows it going up, its top edge where it first shows it coming down): **green** good; **yellow** unsure (a gear much narrower than most, an edge whose up and down readings are far apart, or a point that needed two or more hold-still tries or was gone back to); **red** needs another look (flagged by the bridge's check after saving). Tap a gear to see why. **Improve N gears** redoes the red ones, then the yellow ones, by pedalling (the same guided redo as before, with **Use best guess instead** and **Skip**); then the list comes back with how many improved. **Check a few gears** and **Finish and ride** (to the Ride tab) are always there.
     - **The Calibrate tab opens on your calibration (#12).** With a calibrated v3.3 bridge, the Calibrate tab shows **Your calibration**: the same gear list for the calibration stored on the bridge, with **Improve calibration**, **Check a few gears** and **Calibrate again** (which shows the walkthrough to start a new one). After a reload the page reads the calibration back quietly (`k`, nothing saved) for it. Each saved calibration file has a `# point_stats:` line (hold-still tries `w=` and go-backs `back=` per point, e.g. `u5 w=3; d12 back=1`); when the readback matches a saved file on this phone, those yellow reasons come back too. On another phone, only the bridge's flags and what the points themselves show (very narrow gears, up/down gaps) can be rebuilt. The check asks about three gears, the middle one twice (easy, then faster), starting with the ones this calibration is least sure of: gears the bridge's check flagged, gears just redone, and gears with a step clearly smaller than most; the rest come from about 5, 12 and 19. Each answer is also sent to the bridge (`#J,check,<bridge gear>,<console gear>,<rpm>`) so it lands in the USB log. **Skip this step** is always there. The summary marks a gear **Redone ✓** after its Redo, and offers **Check a few more gears** (gears that matched aren't asked again; all the answers go into the saved file).
     - **The bottom** (point 1) is usually taken moments after the sweep, with the lever already down: the circle shows **Got it · Bottom saved** for about 2.5 s so it isn't missed.
     - **Saving.** Right after a capture or a save the bridge writes its flash (2–5 s) and sends nothing; the page waits 6 s then, instead of 2.5 s, before saying **Waiting for the bridge…**.
     - If the crank wasn't found, the line under the circle says why (e.g. "Couldn’t read your pedalling: the pedal signal was too weak") while the hold-still method runs.
     - **Stop any time.** On the gear steps the page says so: stop pedalling, shift, then pedal again. When the bridge pauses (no pedal turn for a few seconds, flag `O`) the circle goes quiet and says "Paused — pedal to continue". Nothing is lost.
     - **Pick up later.** If you chose **Ride now, finish later**, or finished coming down early, Setup's hub offers the rest as its first row (`#D`).
     - **The circle shows the gear to be in now.** When the bridge goes back to a gear (a redo, or a gear saved too far), the circle first shows the gear to go back into ("GO TO 16", "Shift down into gear 16"), turns green when you're there, then shows the gear to aim for ("Now up to gear 17").
     - **Cadence guide.** Under the rpm dot a small bar shows a green window for the gear you're in: 60–90 rpm for gears 1–10, sliding to 30–55 rpm at gear 24 (the same for every rider). Outside the window the dot goes grey with "Comfortable here: …"; it turns red only below 30 or above 120 rpm.
     - **Gears that need another look** wait until the down pass is done (or you tap **Later**), then the guided redos run as with v3.2. If the end of the check list (`F,end`) never arrives, the page uses the flags it received after 3 s.
     - **Turns agree but the reading stays put** (`N,stuck`): a gentle note says "If the console already shows gear N, ease back into gear N−1 and come up to it again" (coming down: into gear N+1, then down).
     - The breadcrumb always follows the board while it is calibrating (e.g. a `#D` started during the gear check shows step 5).
     - **Stuck hint** at the first gear coming down now says "Still on gear 24 or 23?", because you start that pass in gear 24.
   - **Reload bar.** A tab left open keeps old code, and GitHub Pages lets phones cache the page for 10 minutes. The page compares its build with the published copy when it opens and when you come back to it, and shows **Reload** if they differ. It also shows **Reload** if the bridge sends status lines with more fields than this page knows. (This is why the v3.2 bike run showed no guided redo and green down-pass dots: the phone was still on the v3.1 page.)
   - On the Ride tab the cadence shows where it comes from (crank magnet or Wahoo pod). When you stop pedalling it says "Not pedalling" and dims the gear, because the gear only updates on whole turns. Watts at 0 is normal then.

   Every finished calibration (saved or rejected) is saved on the phone automatically. A calibration that ends early (cancelled, aborted, or the connection drops) is also saved, with the points captured so far, as "Calibration incomplete (N of 25 points)". If the connection drops and you reconnect while the bridge is still calibrating, the page carries on with the same run. **Save stored calibration** reads the calibration currently stored on the bridge and saves it the same way; if the bridge has no complete calibration yet, the page says so.

   Bluetooth text from the bridge can arrive in bursts. The page keeps showing the last values when status lines are late; during calibration a small "Waiting for the bridge..." note appears after about 2.5 s of silence, and on the Ride tab after 5 s.
   If a piece of a line is lost, two status lines can arrive glued together. With firmware v3 and later the page only accepts status lines of the right length (13 fields for v3.1, 14 for v3.2) with letter-only flags and a valid cadence source, and drops the rest. Once the bridge has been calibrated on this connection, the Ride tab only says "Not calibrated" (and shows **Go to Calibrate**) after 2 seconds of uncalibrated status lines in a row; until then it keeps showing the last good gear.
4. **More › Diagnostic recording**: a guided recording of the raw magnetometer field, for troubleshooting. Tap **Start diagnostic run** and follow the cards. Each step has a countdown and moves on by itself; **NEXT** skips ahead and **BACK** repeats the previous step. The 11 steps cover the lever held down, a slow sweep up, a hold at the top, a sweep down, a hold at the bottom, one slow crank revolution by hand, setting a middle gear, easy and fast pedalling, stopping, and an optional lean step (switch it off before starting). The whole run is about 2.5 minutes; the bridge can hold 8 minutes.
   When the run ends, the page downloads the recording, checks the sample count and checksum, and saves it. If anything was lost on the way, it says "Transfer incomplete"; tap **Retry**, because the bridge still has the recording. **CANCEL** needs a second tap and discards the run.
   Diagnostics need the bridge running **firmware v2 with recording** (`g`/`m`/`e`/`y`). With older firmware the page says so and does nothing else.
5. **More › Console**: shows the bridge's text lines. Quick buttons send `h` (help), `p` (print calibration) and `d` (debug stream, chatty). There is no button for `t` (one line per pedal turn): v3 firmware sends those lines over USB only. When turn lines do arrive (older firmware), the time of the last turn and its rpm appear above the log. The text box sends any single character, or a whole v3.2 edit command starting with `#` (for example `#G,u,20`); the page adds the newline and sends it in 20-byte pieces. "Show machine lines" also shows the raw machine lines (only the first 10 `D` lines of each recording transfer).

If the connection drops, tap **Reconnect**. If it drops during a diagnostic run, reconnect and tap **Download recording**.

### Press to capture (firmware v3.4)

On each connection the page asks the bridge's firmware version (`#V`). A v3.4 bridge (`E,ok,v3.4`) is then set to the rider's choice of capture mode (`#A,press` or `#A,auto`). The default is press; older bridges answer `E,fail` and carry on saving each gear by itself.

In press mode (flag `T`), the circle is the button on the up pass, the down pass and redos:

- **Waiting:** the circle has a blue edge and "Tap to save". The line under it says "When the console shows N, tap the circle". Nothing saves by itself, and after 10 s without a tap the note says "Waiting for your tap".
- **A tap** sends `n`. The circle shows "Measuring…" at once, and the board's `I` flag keeps it there for the 2–3 pedal turns it measures. Then "Got it", as before. A tap during "Got it" counts for the next gear.
- **Too early** (`N,notmoved`, the turns sat where the gear before was saved): the note says so. A second tap saves it anyway, for gears that sit close together.
- **Undo tap** (`u` while measuring) cancels the measurement. The saved points stay.
- **Not tappable:** during a go-back (flag `B`, "GO TO") or a pause, and when the top is worked out by itself.

"More options" has the switch "Save each gear by itself (no tap)". It is kept on this phone (`m3bridge.capture`) and sent on every connection. The simulator is a v3.4 bridge by default (`&v33=1` for v3.3); a tap before the simulated rider has reached the gear is refused once.

### Setup (2026-10-27 design: A · Guided)

The Calibrate tab is now **Setup** (the tab bar has icons).

**The look since build v3.6-2026-12-26.5** (texts above that name the Calibrate, Diagnose or Console tab, the header or the gear chips' colours are older):

- Three tabs: **Ride**, **Setup**, **More**. More holds Disconnect, Dark mode, Sounds, "Save each gear by itself", and pages for Saved runs, Diagnostic recording and Console.
- The same ring of 24 segments, one per gear, is on Connect, Ride, saving a gear, "Ready to ride" and the gear check (`drawSegs()` in `js/ui.js`; while saving, `#calDots`). Coming down, a segment is dim green until that gear is measured both ways.
- With no link, Ride is a Connect page of its own; the other tabs show a small card at the top.
- Blue means "where you are" or "tap here", green means saved or good, amber and red need something. A good gear on the Setup page is plain: only gears that need another look are outlined, with a ? or !. Status is never colour alone.
- Movement is short fades and slides (opacity and transform only), and none with the phone's Reduce Motion on. Live numbers never animate.

- **First run:** one start page ("Let’s teach the bridge your bike", Start part 1 / Not now) with the three parts:
  1. Get ready, 2 min: the spot, your pedalling, the sweep.
  2. Up through the gears, 6–8 min. Then you're ready to ride.
  3. Back down, 5 min, recommended: stop any time.
- **Calibrate again** (the bridge is where it was) uses the same page and skips the spot check; the sweep still warns about a weak signal. **Moved the bridge? Start over** checks the spot first.
- **The sweep:** the rider leaves the lever at the bottom while the bridge learns the pedalling. Then the circle is the button: up, tap at the top; back down, tap at the bottom. A second tap is ignored until the bridge changes direction.
- **During the run:** "PART n OF 3" with three bars across the top. In press mode a card explains the taps before gear 1, until this phone has done a whole up pass (`m3bridge.taps`), or when the sweep went badly (it carries the warning). The line under the circle counts "Gear 7 of 24", then "13 gears to go". Taps while the bridge measures are ignored; **Undo tap** cancels.
- **The console's lag:** the Keiser console changes gear at different lever positions going up and coming down. One small line says so when it matters: at the first gears coming down and on the way back in a redo ("It changes later"), and at gears 8–17 how to undo going past one ("Went past 12? Back down to 11, then slowly up.").
- **Finish:** coming down, the top bar says Finish in place of the x (two taps). It sends `s`, and what is measured is kept.
- **The checkpoint** is "Ready to ride", with "Make it better: Back down through the gears" and Continue down / Ride now, finish later (which goes to the Ride tab).
- **A returning rider's hub** ("Setup"):
  - a status: Ready to ride (going up only), Tuned (up and down), or Dialled in (no gear flagged and a gear check done);
  - "Set up <date> on this phone";
  - the 24 gears as full-size buttons;
  - "Make it better": Back down through the gears, or Carry on down from gear N, when that is left (there is no separate "Pick up where you stopped" card any more) / Improve gears N and M / Check a few gears as you ride / Calibrate again / Moved the bridge? Start over.
- **Tapping any gear** opens its sheet:
  - a one-line verdict;
  - the ruler: the gear along the lever among its neighbours (positions are distances along the path through the up points), its coming-down copy dashed underneath, a "usual size" bracket when it's narrow, "off the line", the bridge's best guess, and "starts in here" when its start didn't reach the phone;
  - Redo gear N (the main button when it's flagged), Use best guess (when the bridge sent one), and Check on a ride (a gear check of just that gear).

None of this needs firmware: everything is drawn from the points and flags the board already sends.

### Redo a gear by taps (firmware v3.5)

With a v3.5 bridge (`E,ok,v3.5`), every redo is a whole gear (`#R,g,<gear>`), done by taps in any capture mode. That covers Improve, "Redo gear N" after tapping a gear on the list, and the gear check's Redo. To redo gear 10, the circle asks, one stage at a time:

1. DOWN TO 9, tap;
2. UP TO 10, tap (where gear 10 starts going up);
3. UP TO 11, tap;
4. BACK TO 10, tap (where it starts coming down).

The line under the circle says "Redo gear 10 · step k of 4". Gear 1 has only the last two stages, and gears 23 and 24 only the first two.

- **Improve** redoes the flagged gears once each, from the lowest up. Between gears the circle stays ("Gear 10 saved, Next: gear 11"). A gear that looks good by the time its turn comes is left out, and a neighbour the check flags on the way is not added; the hub shows it at the end.
- **The gear above the last one:** the lever is already in its first spot, so the page sends that tap itself. If the bridge refuses it, the circle asks as usual.
- **Undo** goes back one step. **x** (twice) leaves the whole pass; what was saved stays. **Skip this gear** shows only when more gears follow.
- **Still flagged after two redos:** the gear's sheet puts Use best guess, or Leave it for now, first. Leaving it only stops the page offering a redo: for a gear the bridge flagged, the bridge uses its own best guess either way.
- **Tap in the wrong gear:** the bridge answers `N,notmoved` and the note says "Not in gear 9 yet", and the rider taps again once there.
- **Saving:** the measured points (`C,10`, `C,down,11`) go into the phone's copy only when the bridge saves (`E,ok,saved`). A cancel (`x`) leaves both as they were.
- **`u`:** goes back one stage (`U` lines here are a stage, not an undo of points).

With v3.5 the page also turns the bridge's human-readable text off (`#H,0`), except while the Console tab is open (`#H,1`). The simulator is a v3.5 bridge by default (`&v34=1` for v3.4, `&v33=1` for v3.3).

### With firmware v3.6

A v3.6 bridge (`E,ok,v3.6`) merges the two passes and averages repeated readings. With it the page:

- colours gears from the `F` list alone once there is a down pass (5 points or more). Its raw points can look very narrow or out of order while it is happy with them. Lost lines, a best guess in use and a gear check that differed still show;
- reads the calibration back (`k`) after the down pass, and after "Ride now, finish later", because the stored points are averages and not the `C` lines. The saved file has the points read back;
- offers **Refine the middle gears** when nothing is flagged: one more reading of four gears from 8 to 17, those read least often first. It sends the same `#R,g` redos.

`&v36=1` tries the page's side of this in the simulator; it does not simulate the merging itself.

### Peloton resistance in the ring

In `js/peloton.js`, from the resistance in the status lines, so any firmware will do. For riding Peloton classes: the bridge's own percent is Keiser's scale, which reads 3 to 7 points lower than a Peloton at the same watts in gears 8 to 22.

- **The match is on watts at 80 rpm**, whatever the cadence, so the number moves only with the lever. The table's source and formula are at the top of the file.
- **Sure between about 30 and 50%**, where Peloton's published points are; an estimate elsewhere. Lever fully down is about 17%: a Keiser goes no lower.
- **It rests on the bridge's watts**, which are lower than this bike's console. If the power table changes, work `PELOTON_AT` out again.
- **More › Show Peloton %** switches it off (`m3bridge.peloton`): the ring then shows the gear, with the resistance on Keiser's scale under it.
- The number keeps still until the reading has moved more than 0.75 of a point from it. The ring fills with the percent; everywhere else it still shows gears.
- Setup, the gear check and the ride files use gears and Keiser resistance as before.

- `node bench/tests/app_harness/peloton.js`: the table against the sketch's, the published points, and what Ride shows.

### Average power, FTP and power zones

In `js/power.js`, from the watts in the status lines, so any firmware will do. Nothing is sent to the bridge.

- **Track average** on Ride starts it, **Stop** ends it. The strip shows the average so far (coasting counts as 0 W), the time and how far to 20 minutes, with a sound at 20:00. **Carry on riding** undoes a Stop.
- After 20 minutes the result gives the **FTP**: 95% of the best 20 minutes in a row. Nothing changes until **Use … W for my zones**. Seconds without a reading are left out and said; with more than 5% of the 20 minutes missing there is no FTP.
- **Zones**: with an FTP, Ride shows the zone you're in, its watts and a bar of seven. The seven are Peloton's: up to 55, 75, 90, 105, 120 and 150% of FTP, and above. Tap the zone, or More › Power zones, to see them all, type an FTP or turn them off.
- The FTP is in the bridge's watts, which are lower than this bike's console (see `bench/NOTES.md`): don't mix it with an FTP from the console.
- Kept on the phone (`m3bridge.power` while tracking, every 10 s; `m3bridge.ftp`). A reload carries on; after more than 30 minutes away it ends where the readings did.

`?demo=1&avg=1` starts the tracker at 19:45.

- `node bench/tests/app_harness/demo_power.js`: the averages, the best 20 minutes, zone edges, holes, reloads and an FTP typed by hand.

### With firmware v3.7: has the bridge moved?

A v3.7 bridge (`E,ok,v3.7`) compares the crank magnet's signal with the calibration's while you ride and sends `B` lines (`js/drift.js`). The page only shows them; no gear or watt changes.

- **Ride** shows a card when the bridge asks for a check ("Has the bridge moved?", Check now / Later) and after a failed one ("The bridge has moved", Go to Setup / Later).
- **The quick check** is a sheet: lever all the way down, 10 pedal turns, then the answer. It says so when the lever wasn't down, when there weren't enough steady turns, and when the link dropped.
- **Setup** has a row for it at any time. It moves to the top when the bridge asks; after "moved" the main button there is a new calibration in the new spot.
- **Console** logs each comparison's numbers. `#C,lim` shows the limits.

`&v37=1` tries it in the simulator: `&moved=1` the bridge has moved, `&moved=0` it asks but hasn't, `&moved=up` the lever isn't down the first time.

### Rides, recorded by themselves

In `js/rides.js`, on every phone unless switched off under **More › Rides**. Nothing is sent to the bridge except the quiet calibration read Setup also does, once per connection.

- **A ride** starts with the first pedal turn, once there are 20 seconds of pedalling. After 2 minutes without pedalling nothing more is written; after 15 minutes (or as long without a link, or with the page closed) the next pedalling is a new ride. Calibrating is not a ride.
- **Written every 10 seconds** to IndexedDB (`m3bridge-rides`), so closing the browser loses at most that. An hour is about 0.2 MB. Nothing is ever removed to make room: if the phone is full, Ride says "Ride not saved", the page keeps the lines and tries again. Clearing the browser's site data deletes the rides.
- **Only while the page is on screen.** A locked phone, or another app in front, stops it.
- **Share / Download** puts the rides not exported yet in one file, `keiser-rides-YYYY-MM-DD-HHMM.csv`; **Download all rides again** has everything. Exporting removes nothing.
- **This phone stays on the bike** (`m3bridge.stay`, off by default): reconnects by itself after a drop, keeps the screen on, and goes dark after 3 minutes without pedalling or a touch. Off elsewhere, because the bridge has room for two connections and a second phone that keeps reconnecting could take Zwift's. After a reload or a restart of the phone the bridge has to be picked once more: a page may not do that by itself.

The file has a header per ride (`# ride: <start, UTC>`), then a line for every change, at most 4 a second: `t_s,gear,resistance,watts,cadence,off_path_uT,flags,source`. Lines starting with `#<seconds>,` are events: `B,...` (each moved-board comparison's numbers, firmware v3.7), `calibration,...` (the points in use), `K,...`, `gear check,...`, `connection lost`, `connected`, `reopened`, `firmware,...`. The raw magnet readings are not in it: from v3.1 the bridge sends those per turn over USB only.

With `?demo=1` rides go to a database of their own.

- `node bench/tests/app_harness/demo_rides.js`: when a ride starts, pauses, ends and carries on, storage that refuses, the export, and a phone that stays on the bike.

## Saved runs and export

Calibrations and diagnostic recordings are kept in this browser's storage on the phone (up to about 4 MB; when it is full the oldest are removed and the page says so). They are listed under **More › Saved runs**. Each one has:

- **Share**: opens the phone's share sheet with the CSV file (on iPhone: Save to Files, AirDrop, Mail and so on). Shown only when the browser supports sharing.
- **Download**: saves the CSV file (desktop and Android).
- **Copy**: copies the CSV text. If the browser blocks that, the text appears selected in a box so you can copy it yourself.
- **Delete**: tap twice.

Files are CSV with a few `#` comment lines at the top (record type, time, summary, and for recordings the table of step markers), then a header row:

Every file saved by this version of the page has a `# page_build: <APP_BUILD>` line (the page's build, e.g. `v3.3-2026-10-17`), so runs saved by the new split-file page can be told apart from older ones, which have no such line. The page also sends `#J,page,<APP_BUILD>` once per connection to a v3.3 bridge, so the bridge's USB log shows which page was connected (`J,page,...`).

- `keiser-cal-YYYY-MM-DD-HHMM.csv`: `point,label,x_uT,y_uT,z_uT,dist_prev_uT` (25 rows, Bottom, Gear 2 to Gear 24, Top). A stored calibration read from v3 firmware also has a `# crank:` comment line (crank direction, dip depth and polarity). With v3.2 there are three more columns, `down_x_uT,down_y_uT,down_z_uT`: the reading for that gear edge coming down (point N = where the console first shows gear N−1 coming down; empty when not measured, always empty for points 1, 24 and 25), and a `# down_points:` line. A calibration changed with Redo or Use best guess is saved again with an `# edit:` line, and the gear check adds `# gear_check` lines.
- `keiser-diag-YYYY-MM-DD-HHMM.csv`: `i,t_ms,step,x_uT,y_uT,z_uT,revs`, one row per 40 ms sample. `step` is the step that was running; `revs` is the cadence pod's crank count, empty when no pod was connected.

Saved data stays on that phone and in that browser only. Export anything you want to keep.

## Files

| File | What it holds |
|---|---|
| `index.html` | The markup; `APP_BUILD` and the dark/light bootstrap in `<head>` (runs before first paint); a small loader at the end of `<body>` |
| `css/app.css` | All styles |
| `js/state.js` | Constants, URL flags, the shared `state` / `diag` objects, small helpers (`$`, `num`, `fmt`, `esc`) |
| `js/ui.js` | `render()` for every screen, chips, the reload bar and page-version check, two-tap confirm, beeps, toast, tabs |
| `js/protocol.js` | Bytes to lines, `handleLine()` and the handler for each machine line (`bench/PROTOCOL.md`) |
| `js/ble.js` | Web Bluetooth: command writes (`#` commands in 20-byte pieces), connect and reconnect, the connection UI, wake lock |
| `js/flow.js` | v3.3 flow: steps and breadcrumb, cadence window, step 1 placement (`X` / `Z`), the review card and guided fixes |
| `js/gearcheck.js` | Gear check (step 6) |
| `js/quality.js` | The gear list at the end of a calibration: per-gear quality (green / yellow / red) and the guided Improve pass |
| `js/storage.js` | Saved runs (localStorage), CSV, Share / Download / Copy, the flow record behind the resume offers |
| `js/rides.js` | Rides recorded by themselves (IndexedDB), the Rides page and its export, "This phone stays on the bike" |
| `js/diag.js` | Diagnostic recording (`G` / `M` / `Y` / `D`) and the guided run |
| `js/render/ride.js`, `calibrate.js`, `diagnose.js`, `console.js` | One file per screen |
| `js/main.js` | Button wiring and boot; `window.M3Bridge` (test hooks). Loaded last |
| `js/demo-sim.js` | The demo simulator, downloaded only with `?demo=1` |

The JS files are classic scripts that share the page's global scope, in the order the loader in `index.html` lists them (`APP_FILES`). Every URL carries `?v=<APP_BUILD>`, so after a deploy a phone fetches the new files rather than mixing cached old ones with new. **When you change any file, bump `APP_BUILD` in `index.html` and the `?v=` on the stylesheet link** (`test_v33_app.py` E0 checks they match and that the loader lists every `js/` file). The reload bar (below) compares `APP_BUILD` with the published copy.

## Demo mode (no hardware)

Add `?demo=1` to the URL, for example `index.html?demo=1`. A built-in simulator stands in for the bridge, feeding protocol lines through the same parser as Bluetooth. It acts like firmware v3.3: it cycles gear, watts and cadence, and runs the six-step calibration.

The simulator also answers the stored-calibration request and runs diagnostic recordings with synthetic 25 Hz data.

Extra options, added after `?demo=1`:

- v3.3 is the default (`&v3=1` still works): the six-step flow (placement `X` stream on `v`, the sweep and its `Z` result, steps in the status line, the Saved checkpoint, `#D`, `#J` echoes, pause with flag `O`) on top of everything v3.2 does. `&v32=1` simulates v3.2 instead (cadence from the crank magnet, short pedalling stops, turn-based crank learning and the cadence check, calibration while pedalling with 2 turns plus a check turn, the automatic top point, the down pass with **Finish** and undo, the check after saving, `#R` redo and `#G` best guess, the Turns stream, and crank data and down points in the stored calibration).
- `&v2=1`: the old v2 simulator (its calibration ends with span 146.0 µT, smallest step 3.8 µT at gear 6).
- `&nstuck=1` (v3.3): an `N,stuck` at point 5, to see its hint.
- `&rest=1` (v3.3): short pedalling breaks while calibrating, to see "Paused — pedal to continue".
- `&v31=1`: simulate firmware v3.1 instead (3 turns, top point pedalled, no down pass, no `pass` field).
- `&review=1` (v3.2): after saving, the check flags gear 20 going up (`behind`) and gear 22 coming down (`updown`, if it was measured), to see the guided redos, **Use best guess instead** and **Skip**. A redo shows the "go past it first" line for a few seconds. Also flags them on **Save stored calibration**.
- `&flags=u9,u10,d14`: the check flags these points until they are redone (`u9` = where gear 9 starts going up, `d14` = where gear 13 starts coming down).
- `&stubborn=1` (with `&review=1`): gear 20 stays flagged after every redo, to see the card that appears after 2 tries.
- `&behind=1` (v3.2): point 7 was saved too far up. At point 8 the simulator sends `N,behind`, goes back to point 7 (`U,6`) and holds flag `B` for a few seconds, to see "Gear 7 was saved a little too far up", "Shift down into gear 6" and then "Now up to gear 7".
- `&cad=NN` (v3.3): the cadence while calibrating, default 72 rpm. Try `&cad=25` or `&cad=130` to see the cadence dot turn red.
- `&suspect=1` (v3.3): every 4th point gets one or two "hold the lever still" notices, then saves by itself.
- `&stuck=1` (v3.3): point 6 never settles. After 15 s (3 s with `&fast=1`) the "reading keeps changing" card appears, to try **Redo point 6** and **Capture anyway**.
- `&learnfail=1` (v3.3): the first crank learning fails, to see the message and **Learn my pedalling again**.
- `&uncal=1`: start uncalibrated.
- `&fast=1`: divide the diagnostic step times by 5 (the whole run takes about 35 s).
- `&drop=1`: lose one line in the first recording transfer, to see "Transfer incomplete" and Retry.
- `&stall=1`: hold back status lines for 3 s every 12 s, like a stalling Bluetooth link.
- `&oldfw=1`: behave like firmware without recording, to see the "update to v2" message.

## Tests in node

`bench/tests/app_harness/harness.js` runs this page's scripts in node (the `<head>` script, then the files the loader lists) (a small DOM stub, a virtual clock, writes captured), so board lines go through the same parser as on the phone.

- `node bench/tests/app_harness/replay_v32b.js [log] [--page file]`: replays a real board log (default `bench/logs/2026-10-16_v3_2b.log`) and checks that the guided redo starts after `F,end` and that the down-pass dots turn blue. `--page` runs an older copy of the page (e.g. from `git show`).
- `node bench/tests/app_harness/demo_v33_flow.js`: drives the v3.3 simulator (`&v33=1`) through all six steps and checks the breadcrumb, meters, sweep, pause, checkpoint, dots, guided redo and gear check.
- `node bench/tests/app_harness/demo_v34_press.js`: a v3.4 bridge in press mode. It checks `#V` / `#A,press`, the tappable circle, Measuring…, a tap too early and the second tap, Undo tap, nothing saving by itself, the switch back to auto, and a v3.3 bridge refusing `#V` quietly.
- `node bench/tests/app_harness/demo_v35_gear.js`: a v3.5 bridge redoing gear 10 by four taps. It checks the circle at each stage, a tap too early, the points kept until the bridge saves, a stage back, a cancel, gear 1, Improve with `#R,g`, and `#H` following the Console tab.
- `node bench/tests/app_harness/demo_journeys.js`: setup and Improve as whole journeys, then `&v36=1`.
- `node bench/tests/app_harness/demo_v37_moved.js`: the moved-board card, the quick check and each way it can end, Setup's row, damaged lines, a dropped link, and a v3.6 bridge that shows none of it.
- `node bench/tests/app_harness/demo_setup.js`: Setup's start page and part 2 card with the simulator; the hub's status and rows; a gear's sheet (verdict, ruler, best guess) and its Redo / best guess / check buttons.
