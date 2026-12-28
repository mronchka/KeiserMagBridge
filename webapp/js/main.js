// M3 Bridge phone page: Event wiring and boot. Loaded last (after js/demo-sim.js with ?demo=1). Exposes window.M3Bridge
// for bench/tests/app_harness and a desktop console.
// Classic script sharing the page's global scope; index.html loads the files in order (see its loader).
'use strict';

// ===================================================================
// Event wiring
// ===================================================================
$('connectBtn').addEventListener('click', function () {
  if (state.conn === 'disconnected') reconnect(); else connectClick();
});
$('hdrBtn').addEventListener('click', disconnect);
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  $('metaScheme').content = t;
  $('metaTheme').content = t === 'light' ? '#f2f2f7' : '#000000';
  $('themeBtn').setAttribute('aria-checked', t === 'light' ? 'false' : 'true');
}
applyTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
setPeloton(pelotonOn);
$('pelotonToggle').addEventListener('click', function () { setPeloton(!pelotonOn); render(); });
$('themeBtn').addEventListener('click', function () {
  var t = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  applyTheme(t);
  try { localStorage.setItem('m3theme', t); } catch (e) {}
});
Array.prototype.forEach.call(document.querySelectorAll('nav button, .row[data-view], .back'), function (b) {
  b.addEventListener('click', function () { showView(b.getAttribute('data-view')); });
});
$('goCal').addEventListener('click', function () { showView('cal'); });

$('calStart').addEventListener('click', function () {
  state.chapterUpSeen = false;   // (#107: a new calibration from this page: the part 2 card again)
  if (state.v33 && !sameSpot()) { openPlace(); return; }   // [v3.3] step 1 first: find a good spot (Next starts the run)
  onCalStarted();
  send('c');
  render();
});
// [v3.3] step 1 -> step 2: placement stream off, start the calibration
$('placeNext').addEventListener('click', function () {
  state.chapterUpSeen = false;
  closePlace(true);
  // the bridge was moved: say so before 'c', so nothing from the old spot steers the new points
  // (homeWalk: not if the rider backed out of that start over)
  if (state.movedStart && state.homeWalk) sendCmd('#M');
  state.movedStart = false;
  onCalStarted();
  send('c');
  render();
});
$('placeBack').addEventListener('click', function () { closePlace(true); render(); });
// [v3.3] checkpoint after the up pass
// One answer per checkpoint: a second tap (or a status line still saying cal 7) doesn't send again.
// (An answer counts for 3 s, or until the link drops: then the board, still at cal 7, is asked again.)
// #D likewise goes out once until the bridge answers it.
function sendDownCmd() {
  if (state.dPending && Date.now() - state.dPending < 5000) return;
  state.dPending = Date.now();
  sendCmd('#D');
}
$('upContinue').addEventListener('click', function () {
  if (state.checkpointAnswered) return;
  if (state.s && state.s.cal === 7) { state.checkpointAnswered = Date.now(); send('n'); }   // cal 7: the board waits at the checkpoint
  else sendDownCmd();
});
$('upLater').addEventListener('click', function () {
  if (state.s && state.s.cal === 7 && !state.checkpointAnswered) { state.checkpointAnswered = Date.now(); send('x'); }   // keeps the up pass saved
  state.upSaved = false;
  state.fixHold = false;
  if (reviewItems().length) state.fixPaused = true;   // flagged gears wait on their card
  if (state.v36) { state.homeRead = false; state.homeAsked = false; state.homeTries = 0; state.ownRead = true; }   // [v3.6] the stored points are averages: the hub reads them
  state.review = null;   // (the hub shows them, with the way down as its first row)
  if (state.view === 'cal') showView('ride');   // "Ride now"
  render();
});
$('suCarryOn').addEventListener('click', sendDownCmd);   // (only while the hub can't show: its row does this)
$('staleReload').addEventListener('click', function () { location.reload(); });
$('btnCapture').addEventListener('click', function () { send('n'); });
function undoTap() { state.saveAt = Date.now(); send('u'); }   // (#13: coming down, the bridge saves on an undo)
$('btnUndo').addEventListener('click', undoTap);
$('btnRedo').addEventListener('click', function () { send('u'); });   // [v3.1] cal=5: redo the questioned point
$('btnKeep').addEventListener('click', function () { send('n'); });   // [v3.1] cal=5: capture anyway
$('btnConfirm').addEventListener('click', function () {
  send('n');
});
$('btnRelearn').addEventListener('click', function () { send('l'); });
$('autoToggle').addEventListener('click', function () {
  // [v3.4] the rider's choice is kept on this phone and sent on every connection (#A)
  if (state.v34) { var m = state.s && state.s.flags.A ? 'press' : 'auto'; setCapturePref(m); sendCmd('#A,' + m); return; }
  send('a');
});
// sound cues: iOS only lets a page make sound from a tap, and stops it when the screen locks, so any tap wakes it
document.addEventListener('click', function () { if (soundOn()) unlockAudio(); }, true);
$('soundToggle').addEventListener('click', toggleSound);
$('soundToggle2').addEventListener('click', toggleSound);
renderSoundToggles();
// [v3.4] press to capture: a tap on the circle (or Enter / Space on it) is the press
function pressDisc() {
  if (!state.discTap || !state.s) return;
  if (state.sweepTap) {   // [v3.3] the sweep: at the top, then at the bottom. One tap each: the next one waits for the bridge to change direction
    if (state.sweepSent && Date.now() - state.sweepSent.at < 1500) return;
    state.sweepSent = { pass: state.s.pass, at: Date.now() };
    state.sweepNexts++;
    send('n');
    render();
    return;
  }
  if (state.s.flags.I) return;   // (measuring already)
  if (state.pressSentAt && state.pressKey === state.s.pass + state.s.step && Date.now() - state.pressSentAt < PRESS_WAIT_MS) return;   // (the same press, tapped again)
  if (Date.now() - (state.pressSentAt || 0) < 600) return;
  state.pressSentAt = Date.now(); state.pressKey = state.s.pass + state.s.step;
  send('n');
  render();
}
$('disc').addEventListener('click', pressDisc);
$('disc').addEventListener('keydown', function (ev) {
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pressDisc(); }
});

var cancelArmedUntil = 0, cancelTimer = 0;
function disarmCancel() {
  cancelArmedUntil = 0;
  var b = $('btnCancel');
  b.classList.remove('armed');
  b.textContent = 'CANCEL';
  $('topX').classList.remove('armed');
  if (state.s) setTimeout(render, 0);
}
function cancelTap() {
  var b = $('btnCancel');
  if (Date.now() < cancelArmedUntil && Date.now() > cancelArmedUntil - 2600) {   // (#61: not within 0.4 s: a double-tap)
    clearTimeout(cancelTimer);
    disarmCancel();
    if (canFinishDown(state.s)) { state.stopSent = true; send('s'); }   // ends the down pass and saves it (K): no auto step 6
    else send('x');
  } else {
    cancelArmedUntil = Date.now() + 3000;
    b.classList.add('armed');
    b.textContent = 'TAP AGAIN TO STOP';
    $('topX').classList.add('armed');
    render();
    clearTimeout(cancelTimer);
    cancelTimer = setTimeout(disarmCancel, 3000);
  }
}
$('btnCancel').addEventListener('click', cancelTap);
// the top bar's (x): cancel while calibrating (tap twice), else leave the step it is on
$('topX').addEventListener('click', function () {
  if (calRunning(state.s)) cancelTap();
  else if (state.place) { closePlace(true); state.homeWalk = false; onbIdx = 0; render(); }   // (#80)
  else if (state.upSaved) $('upLater').click();
  else if (state.check && state.check.phase === 'run') $('rckQuit').click();
  else if (state.check && state.check.phase === 'done') $('rckClose').click();
  else if (state.check && state.check.phase === 'offer') $('rckSkip').click();
  else if (state.gearList) finishGearList();
});
$('topUndo').addEventListener('click', function () { if (!$('btnUndo').disabled) undoTap(); });

$('resultCard').addEventListener('click', function (ev) {
  var t = ev.target;
  // hide it only: the gear check still needs to know the calibration was saved
  if (t && t.closest && t.closest('[data-dismiss]')) { state.resultHidden = true; renderResult(); renderBadge(); }
});


// [v3.2] review card
$('reviewCard').addEventListener('click', function (ev) {
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-review]') : null;
  if (!b || b.disabled) return;
  var act = b.getAttribute('data-review');
  var rr = state.redoResult;
  if (rr && /^(next|again|keep|guess)$/.test(act)) {
    redoResultAct(act);   // the result card after a redo
  } else if (act === 'dismiss') {
    state.review = null; state.redoResult = null;
    state.fixPaused = false;
  } else if (act === 'redo') {
    state.editErr = '';
    state.fixPaused = false;
    fixNext();
  } else if (act === 'guess' || act === 'skip') {
    state.fixPaused = false;
    fixAction(act);
  }
  if (!state.review) { state.editErr = ''; if (state.improving) openGearList(); else maybeOfferCheck(); }
  renderReview();
  renderRideCheck();
  renderBadge();
});

// [v3.2] guided fixes: links on the redo screen
$('fixGuess').addEventListener('click', function () { fixAction('guess'); render(); });
$('fixSkip').addEventListener('click', function () { fixAction('skip'); render(); });

// [v3.2] gear check
$('rckStart').addEventListener('click', function () {
  var c = state.check;
  if (!c) return;
  c.phase = 'run'; c.idx = 0; c.results = []; c.picking = false; c.v32 = c.v32 || !!state.v32;
  if (!c.list) c.list = pickChecks();
  render();
  try { $('rideCheck').scrollIntoView({ block: 'start' }); } catch (e) {}
});
// [v3.3] "Finish and ride" on the finish card: done, off to the Ride tab
$('rckSkip').addEventListener('click', function () {
  var c = state.check;
  state.check = null; state.checkDone = true;
  if (c && c.flow) { setFlowRecord({ checkDone: true }); showView('ride'); }
  render();
});
$('rckMore').addEventListener('click', function () { if (state.check) startGearCheck(state.check); });
$('rckYes').addEventListener('click', function () { var c = state.check; if (c && c.askGear) checkAnswer(c.askGear); });
$('rckNo').addEventListener('click', function () {
  var c = state.check;
  if (!c || !c.askGear) return;
  c.app = c.askGear;
  c.val = c.app > 0 ? c.app : 12;
  c.picking = true;
  renderRideCheck();
});
$('rckMinus').addEventListener('click', function () { var c = state.check; if (c && c.val > 1) { c.val--; renderRideCheck(); } });
$('rckPlus').addEventListener('click', function () { var c = state.check; if (c && c.val < 24) { c.val++; renderRideCheck(); } });
$('rckSave').addEventListener('click', function () { var c = state.check; if (c) checkAnswer(c.val); });
$('rckQuit').addEventListener('click', function () { finishCheck(); render(); });
$('rckClose').addEventListener('click', function () {
  var flow = state.check && state.check.flow, c0 = state.check;
  if (c0 && c0.results) c0.results.forEach(function (r) { if (r.app === r.console && state.guessed) delete state.guessed[r.app]; });   // (#111: checked on a ride)
  if (c0 && c0.fromHub) {
    var miss = c0.results.filter(function (r) { return r.app !== r.console; }).length;
    state.check = null;
    backToHub(!c0.results.length ? '' : c0.single ? 'Gear ' + c0.single + (miss ? ' differs from the console.' : ' matches the console.')
      : miss ? miss + ' of ' + c0.results.length + ' checks differed.' : 'Every gear checked matches the console.');
    return;
  }
  state.check = null;
  if (flow && state.result && state.result.type === 'K' && state.result.ok) { openGearList(); state.gearList.checked = true; render(); }   // [v3.3] back to the gear list
  else render();
});
// [v3.3] the gear list (#11)
$('glGrid').addEventListener('click', function (ev) {
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-gear]') : null;
  if (!b) return;
  openGearSheet(+b.getAttribute('data-gear'));   // the gear, explained (with Redo / best guess / check)
  renderGearList();
});
// Setup: the welcome and the plan, the intro card, the hub, the gear sheet
function suFocus(id) { var el = $(id); if (el && el.focus) el.focus(); }
$('suNotNow').addEventListener('click', function () { showView('ride'); render(); });
$('suStart').addEventListener('click', function () { $('calStart').click(); });
$('suBackHome').addEventListener('click', function () { state.homeWalk = false; render(); });
$('chapterGo').addEventListener('click', function () { state.chapterUpSeen = true; render(); suFocus('calHead'); });
$('glMore').addEventListener('click', function (ev) {
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-su]') : null;
  if (b && !b.disabled) setupHubAct(b.getAttribute('data-su'));
});
$('gsClose').addEventListener('click', closeGearSheet);
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && state.sheetGear) closeGearSheet(); });
$('gearSheet').addEventListener('click', function (ev) { if (ev.target === $('gearSheet')) closeGearSheet(); });
$('gsRedo').addEventListener('click', sheetRedo);
$('gsGuess').addEventListener('click', sheetGuess);
$('gsKeep').addEventListener('click', sheetKeep);
$('gsCheck').addEventListener('click', sheetCheck);
$('glImprove').addEventListener('click', function () {
  var gl = state.gearList || (homeListShown() ? { sel: state.homeSel || 0 } : null);
  if (gl && gl.sel && gearRedoEdges(gl.sel).length) startGearRedo(gl.sel);   // #90: the gear the rider tapped
  else startImprove();
});
$('glCheck').addEventListener('click', function () { state.gearList = null; startGearCheck(); });
$('glFinish').addEventListener('click', finishGearList);
$('glAgain').addEventListener('click', calibrateAgain);
// #26: from the walkthrough back to the stored calibration's list
$('onbHome').addEventListener('click', function () { state.homeWalk = false; render(); });
$('rckSum').addEventListener('click', function (ev) {
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-rck-redo]') : null;
  if (b && !b.disabled) startEdit('R', state.v35 ? 'g' : 'u', +b.getAttribute('data-rck-redo'));   // ([v3.5] the whole gear)
});

// Saved-record actions anywhere on the page (saved list, result cards).
document.addEventListener('click', function (ev) {
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-rec-act]') : null;
  if (b) doRecAction(b.getAttribute('data-rec-act'), b.getAttribute('data-id'), b);
});

$('onbNext').addEventListener('click', function () { onbGo(1); });
$('onbBack').addEventListener('click', function () { onbGo(-1); });
(function () {   // swipe between walkthrough pages
  var x0 = null;
  $('onb').addEventListener('pointerdown', function (e) { x0 = e.clientX; });
  $('onb').addEventListener('pointerup', function (e) {
    if (x0 === null) return;
    var dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 50) onbGo(dx < 0 ? 1 : -1);
  });
  $('onb').addEventListener('pointercancel', function () { x0 = null; });
})();
$('saveStored').addEventListener('click', requestStoredCal);
$('copyLink').addEventListener('click', function () {
  var url = location.href.split('?')[0];
  try { navigator.clipboard.writeText(url).then(function () { toast('Copied. Paste it in Bluefy.'); }, function () { toast(url); }); } catch (e) { toast(url); }
});

// Diagnose
$('leanToggle').addEventListener('click', function () { diag.lean = !diag.lean; renderDiagIdleList(); });
$('diagStart').addEventListener('click', diagStart);
$('dNext').addEventListener('click', function () { if (diag.phase === 'running') nextStep(); });
$('dBack').addEventListener('click', function () { if (diag.phase === 'running') goStep(Math.max(0, diag.idx - 1)); });
$('dCancel').addEventListener('click', function () { twoTap($('dCancel'), 'TAP AGAIN TO CANCEL', diagCancel); });
$('diagResult').addEventListener('click', function (ev) {
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-diag]') : null;
  if (!b) return;
  var a = b.getAttribute('data-diag');
  if (a === 'retry') requestDump();
  else if (a === 'discard') twoTap(b, 'Tap again', function () { diag.dump = null; setDiagPhase('idle'); });
  else if (a === 'dismiss') setDiagPhase('idle');
});
$('copyClose').addEventListener('click', function () { setHidden('copySheet', true); $('copyText').value = ''; });

$('rawToggle').addEventListener('click', function () {
  state.showRaw = !state.showRaw;
  $('rawToggle').setAttribute('aria-checked', state.showRaw ? 'true' : 'false');
});
Array.prototype.forEach.call(document.querySelectorAll('[data-cmd]'), function (b) {
  b.addEventListener('click', function () { send(b.getAttribute('data-cmd')); });
});
$('clearLog').addEventListener('click', function () { $('log').innerHTML = ''; });
$('sendForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var inp = $('sendInput');
  var v = inp.value;
  if (!v) { toast('Type one character'); return; }
  if (v.charAt(0) === '#') sendCmd(v);   // [v3.2] edit commands, e.g. #G,u,20
  else send(v.charAt(0));
  inp.value = '';
});

// Re-render periodically so stale data is shown as stale.
setInterval(function () { if (state.s) render(); }, 500);

// ===================================================================
// Boot
// ===================================================================
var startView = 'ride';
try { startView = localStorage.getItem('m3bridge.view') || 'ride'; } catch (e) {}
loadRecords();
showView(startView);
$('pageVer').textContent = 'Page ' + APP_BUILD;
drawSegs('upSegs', SEG_N, 'ok');
renderPoints();
renderResult();
renderSaved();
renderDiag();
ridesOpen();
if (DEMO) {
  setConn('idle');
  logLine('Demo mode: no Bluetooth. URL options: &v3=1 firmware v3.3 (&v32=1 for v3.2, &v31=1 for v3.1), &review=1 flag two points after saving, &behind=1 an overshoot at point 8, &rest=1 short pedalling breaks, &uncal=1 start uncalibrated, &fast=1 short steps. See README.', 'sys');
} else if (!navigator.bluetooth) {
  setConn('unsupported');
} else {
  setConn('idle');
}
checkPageVersion();

// Expose a tiny hook for debugging in a desktop console.
// (bench/tests/app_harness drives the parser with real board lines through it: setConn + window.__m3Write)
window.M3Bridge = { state: state, diag: diag, handleLine: handleLine, send: send, sendCmd: sendCmd, renderSaved: renderSaved, addRecord: addRecord, onBytes: onBytes, setConn: setConn, render: render, demoConnect: typeof demoConnect === 'function' ? demoConnect : null, openPlace: openPlace, startGearCheck: startGearCheck, checkAnswer: checkAnswer, sim: function () { return typeof sim === 'undefined' ? null : sim; } };
