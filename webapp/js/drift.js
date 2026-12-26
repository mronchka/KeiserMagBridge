// M3 Bridge phone page: [v3.7] Has the bridge moved? The bridge compares the crank magnet's pulses with the
// calibration's while you ride (B lines, bench/PROTOCOL.md "v3.7 additions"). Here: the card on Ride when it
// asks for a check, the row on Setup, and the quick check itself (lever down, 10 turns) in a sheet.
// Nothing here changes a gear, the watts or the calibration.
// Classic script sharing the page's global scope; index.html loads the files in order (see its loader).
'use strict';

var DRIFT_TURNS = 10;            // still turns the quick check needs
var DRIFT_ANSWER_MS = 5000;      // no answer to '#C,down' this long
var DRIFT_QUIET_MS = 70000;      // the bridge gives up after 60 s and says so: this is for a lost line
var DRIFT_STATES = ['wait', 'good', 'check', 'moved', 'passed'];

// B,<state>,<reference 0/1>,<blocks>,<turn>,<size>,<size>,<angle>,<off path>,<why>
// B,down,<go|ok|moved|notdown|timeout|stopped>,<turns>,<uT>      B,lim,<turn>,<size>,<angle>,<off>,<down>
function onB(p) {
  var kind = (p[1] || '').trim(), v;
  if (kind === 'lim') {
    v = p.slice(2).map(num);
    if (v.length !== 5 || !v.every(fin)) return false;
    logLine('Moved-board limits: turn ' + v[0] + '°, size ' + v[1] + ' µT, angle ' + v[2] + '°, off the path ' + v[3] + ' µT, lever down ' + v[4] + ' µT.', 'sys');
    return true;
  }
  if (kind === 'down') {
    var what = (p[2] || '').trim(), n = int(p[3]);
    if (p.length !== 5 || !/^(go|ok|moved|notdown|timeout|stopped)$/.test(what) || !fin(n) || !fin(num(p[4]))) return false;
    if (state.driftRun && !driftRunOver()) {
      if (what === 'go') { state.driftRun.n = Math.min(n, DRIFT_TURNS); driftPhase('go'); }
      else if (what === 'stopped') state.driftRun = null;
      else driftPhase(what);
    }
    render();
    return true;
  }
  if (DRIFT_STATES.indexOf(kind) < 0 || p.length !== 10 || !/^[01]$/.test(p[2]) || !/^(-|[tsao]{1,4})$/.test((p[9] || '').trim())) return false;
  v = p.slice(3, 9).map(num);
  if (!v.every(fin)) return false;
  state.drift = { state: kind, ref: p[2] === '1', blocks: v[0] };
  if (v[0]) logLine('Moved-board check ' + v[0] + ': ' + kind + ' (turned ' + v[1] + '°, size ' + v[2] + ' / ' + v[3] + ' µT, angle ' + v[4] + '°, off the path ' + v[5] + ' µT).', 'sys');
  if (kind !== 'check' && kind !== 'moved') state.driftLater = '';
  render();
  return true;
}
// E lines that answer our '#C' commands. True: taken
function driftOnE(ok, text) {
  if (ok && /^check( stopped)?$/.test(text)) {
    if (text === 'check' && state.driftRun && state.driftRun.phase === 'start') { driftPhase('go'); render(); }
    return true;
  }
  if (!ok && state.driftRun && state.driftRun.phase === 'start') {
    state.driftRun.why = /busy/.test(text) ? 'The bridge is calibrating. Try again after that.' : 'It needs a finished calibration first.';
    driftPhase('refused');
    render();
    return true;
  }
  return false;
}

function driftRunOver() { return !!state.driftRun && state.driftRun.phase !== 'start' && state.driftRun.phase !== 'go'; }
function driftPhase(ph) {
  var r = state.driftRun;
  if (!r) return;
  r.phase = ph;
  clearTimeout(r.timer);
  if (!driftRunOver()) r.timer = setTimeout(function () { if (state.driftRun === r && !driftRunOver()) { driftPhase('timeout'); render(); } }, ph === 'start' ? DRIFT_ANSWER_MS : DRIFT_QUIET_MS);
}
function startDriftCheck() {
  if (!state.v37 || state.conn !== 'connected' || calRunning(state.s)) return;
  if (state.driftRun) clearTimeout(state.driftRun.timer);
  state.sheetGear = 0;
  state.driftRun = { phase: 'start', n: 0, why: '', timer: 0 };
  driftPhase('start');
  sendCmd('#C,down');
  render();
}
function closeDriftCheck() {
  var r = state.driftRun;
  if (!r) return;
  clearTimeout(r.timer);
  if (!driftRunOver() && state.conn === 'connected') sendCmd('#C,x');
  state.driftRun = null;
  render();
}
function driftRecalibrate() {      // the same way in as Setup's "Moved the bridge? Start over"
  if (state.driftRun) closeDriftCheck();
  state.gearList = null; state.check = null;
  showView('cal');
  setupHubAct('moved');
}
function driftOnDisconnect() {
  state.v37 = false; state.drift = null;
  if (state.driftRun && !driftRunOver()) driftPhase('lost');
}

// Setup's row: what it does, and how the last look went
function driftRow() {
  var d = state.drift;
  if (!state.v37 || !d || d.state === 'moved') return null;
  return { act: 'drift', t: 'Check the bridge hasn’t moved', s: d.state === 'check' ? 'The signal looks different · 10 pedal turns'
    : (d.state === 'passed' ? 'Checked: it hasn’t moved' : d.state === 'good' ? (d.ref ? 'Looks in place' : 'Looks in place · your next calibration sharpens this') : 'It also checks by itself as you ride') + ' · 10 turns' };
}

var driftSheetShown = false;
function renderDrift() {
  var d = state.drift, st = d ? d.state : '', connected = state.conn === 'connected';
  // the card on Ride
  var card = connected && !calRunning(state.s) && (st === 'check' || st === 'moved') && state.driftLater !== st;
  setHidden('driftCard', !card);
  if (card) {
    setText('driftCardT', st === 'moved' ? 'The bridge has moved' : 'Has the bridge moved?');
    setText('driftCardS', st === 'moved' ? 'Gears and watts may be off until you calibrate again.' : 'Its signal looks different. A check takes 10 pedal turns.');
    setText('driftGo', st === 'moved' ? 'Go to Setup' : 'Check now');
  }
  // the quick check
  var r = state.driftRun, show = !!r;
  setHidden('driftSheet', !show);
  if (show !== driftSheetShown) {
    driftSheetShown = show;
    if (!state.sheetGear) sheetInert(show);
    if (show) setTimeout(function () { var x = document.querySelector ? document.querySelector('#driftSheet .gs') : null; if (x && x.focus) x.focus(); }, 0);
  }
  if (!show) return;
  var T = {
    start: ['Lever all the way down', 'Then pedal steadily and leave the lever alone.', '', 'Stop'],
    go: ['Lever all the way down', 'Then pedal steadily and leave the lever alone.', '', 'Stop'],
    ok: ['It hasn’t moved', 'Your calibration still fits. Carry on riding.', '', 'Done'],
    moved: ['The bridge has moved', 'Gears and watts may be off. Put it back firmly, then calibrate again. It takes about 15 minutes.', 'Calibrate again', 'Not now'],
    notdown: ['Is the lever all the way down?', 'It read as a higher gear. Push the lever down as far as it goes and try again.', 'Try again', 'Not now'],
    timeout: ['Not enough steady turns', 'It needs 10 pedal turns in a row with the lever down and still.', 'Try again', 'Not now'],
    refused: ['The check didn’t start', r.why, '', 'Close'],
    lost: ['The bridge disconnected', 'Reconnect it, then run the check again.', '', 'Close']
  }[r.phase];
  var running = !driftRunOver();
  setText('dsT', T[0]);
  setText('dsS', T[1]);
  setHidden('dsCount', !running);
  setText('dsN', String(r.n));
  var w = r.n / DRIFT_TURNS * 100 + '%';
  if ($('dsBar').style.width !== w) $('dsBar').style.width = w;
  setHidden('dsMain', !T[2]);
  setText('dsMain', T[2]);
  setText('dsClose', T[3]);
  $('dsMain').disabled = !connected;
  $('dsClose').className = 'btn ' + (T[2] ? 'text' : running ? 'secondary wide' : 'primary wide');
}
function setText(id, t) { if ($(id).textContent !== t) $(id).textContent = t; }

$('driftGo').addEventListener('click', function () { if (state.drift && state.drift.state === 'moved') driftRecalibrate(); else startDriftCheck(); });
$('driftNo').addEventListener('click', function () { state.driftLater = state.drift ? state.drift.state : ''; render(); });
$('dsMain').addEventListener('click', function () { if (state.driftRun && state.driftRun.phase === 'moved') driftRecalibrate(); else startDriftCheck(); });
$('dsClose').addEventListener('click', closeDriftCheck);
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && state.driftRun) closeDriftCheck(); });
