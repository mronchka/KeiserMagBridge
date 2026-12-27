// M3 Bridge phone page: average power over a ride you start and stop, the FTP from its best 20 minutes,
// and the seven power zones on Ride. Uses only the watts in the status lines: any firmware will do.
// Classic script sharing the page's global scope; index.html loads the files in order (see its loader).
'use strict';

var PW_RUN_KEY = 'm3bridge.power';      // the ride being tracked: a reload carries on
var PW_FTP_KEY = 'm3bridge.ftp';        // { w, at }
var PW_TEST_S = 1200;                   // the 20-minute test
var PW_SLACK_S = 10;                    // stopped a moment early: still the test
var PW_GAP_MS = 5000;                   // readings further apart than this leave a hole, not a guess
var PW_LOST_S = 1800;                   // came back later than this: it ended where the readings did
var PW_MAX_S = 6 * 3600;
var FTP_MIN = 40, FTP_MAX = 600;
// Peloton's zones: the top of each, as a share of FTP
var POWER_ZONES = [['Easy', 0.55], ['Moderate', 0.75], ['Sustainable', 0.90], ['Challenging', 1.05], ['Hard', 1.20], ['Very hard', 1.50], ['Max effort', Infinity]];

var pw = { run: null, ftp: 0, sheet: '', savedAt: 0, lastAt: 0, shown: false, key: '' };

function pwRead(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
function pwWrite(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
function pwClock(sec) {
  var h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = Math.floor(sec) % 60;
  return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

// ---- the ride being tracked: run = { t0, w: [watts each second, null = no reading], stop: 0 or seconds, rang } ----
function pwElapsed(r) { return Math.max(0, Math.min(PW_MAX_S, Math.floor((Date.now() - r.t0) / 1000))); }
function pwSave() { pwWrite(PW_RUN_KEY, pw.run); pw.savedAt = Date.now(); }
function powerSample(watts) {           // every good status line
  var r = pw.run, now = Date.now();
  var gap = now - pw.lastAt;
  pw.lastAt = now;
  if (!r || !fin(watts)) return;
  var n = pwElapsed(r);
  if (r.w.length < n) {
    var hole = gap > PW_GAP_MS && r.w.length > 0;
    while (r.w.length < n - 1) r.w.push(hole ? null : watts);
    r.w.push(watts);
  }
  if (!r.stop && !r.rang && r.w.length >= PW_TEST_S) { r.rang = true; cue('done'); pwSave(); }
  if (now - pw.savedAt >= 10000) pwSave();
}
function powerStart() {
  if (pw.run || state.conn !== 'connected') return;
  unlockAudio();
  pw.run = { t0: Date.now(), w: [], stop: 0, rang: false };
  if (DEMO && params.get('avg') === '1') {   // (demo: 19:45 already ridden)
    for (var i = 0; i < 1185; i++) pw.run.w.push(Math.round(150 + 14 * Math.sin(i / 40)));
    pw.run.t0 -= 1185000;
  }
  pw.lastAt = Date.now();
  pwSave();
  render();
}
function powerStop() {
  var r = pw.run;
  if (!r || r.stop) return;
  r.stop = Math.max(1, pwElapsed(r));
  while (r.w.length < r.stop) r.w.push(null);
  pw.sheet = 'result';
  pwSave();
  render();
}
function powerCarryOn() {               // Stop was a slip: the readings went on being kept
  if (pw.run) pw.run.stop = 0;
  pw.sheet = '';
  pwSave();
  render();
}
function powerDone() {
  if (pw.run && pw.run.stop) { pw.run = null; pwWrite(PW_RUN_KEY, null); }
  pw.sheet = '';
  render();
}
function pwMean(w) {
  var sum = 0, n = 0;
  for (var i = 0; i < w.length; i++) if (w[i] !== null) { sum += w[i]; n++; }
  return { avg: n ? sum / n : NaN, n: n, missing: w.length - n };
}
// The best 20 minutes in a row, with nearly all of its readings there. NaN: too short, or too many holes
function pwBest20(w) {
  if (w.length < PW_TEST_S - PW_SLACK_S) return NaN;
  var len = Math.min(PW_TEST_S, w.length), sum = 0, n = 0, best = NaN;
  for (var i = 0; i < w.length; i++) {
    if (w[i] !== null) { sum += w[i]; n++; }
    if (i >= len && w[i - len] !== null) { sum -= w[i - len]; n--; }
    if (i >= len - 1 && n >= len * 0.95 && !(sum / n <= best)) best = sum / n;
  }
  return best;
}
function pwResult(r) {
  var w = r.w.slice(0, r.stop), m = pwMean(w), best = pwBest20(w);
  return { sec: r.stop, avg: Math.round(m.avg), missing: m.missing, best: Math.round(best), ftp: Math.round(best * 0.95) };
}

// ---- zones ----
function zoneTop(i, ftp) { return Math.round(ftp * POWER_ZONES[i][1]); }
function powerZoneOf(watts, ftp) {
  for (var i = 0; i < POWER_ZONES.length - 1; i++) if (watts <= zoneTop(i, ftp)) return i + 1;
  return POWER_ZONES.length;
}
function zoneRange(z, ftp) {
  return z === 1 ? 'up to ' + zoneTop(0, ftp) + ' W' : z === POWER_ZONES.length ? 'over ' + zoneTop(z - 2, ftp) + ' W'
    : zoneTop(z - 2, ftp) + 1 + '–' + zoneTop(z - 1, ftp) + ' W';
}
function zoneTable(ftp) {
  return POWER_ZONES.map(function (z, i) {
    return '<div class="zn-row"><b>' + (i + 1) + '</b><span>' + z[0] + '</span><span class="zn-w">' + zoneRange(i + 1, ftp) + '</span></div>';
  }).join('');
}
function ftpOk(w) { return fin(w) && w >= FTP_MIN && w <= FTP_MAX; }
function setFtp(w) {
  pw.ftp = w;
  pwWrite(PW_FTP_KEY, w ? { w: w, at: new Date().toISOString() } : null);
}

function renderPower() {
  var s = state.s, connected = state.conn === 'connected', r = pw.run, on = !!r && !r.stop;
  var ready = connected && !!s && rideCalibrated() && !calRunning(s) && !transferActive();
  setHidden('pwStart', !!r || !ready);
  setHidden('pwRun', !r);
  if (r) {
    var sec = r.stop || pwElapsed(r), m = pwMean(r.stop ? r.w.slice(0, r.stop) : r.w);
    setText('pwAvg', fin(m.avg) ? String(Math.round(m.avg)) : '--');
    setText('pwTime', pwClock(sec) + (sec < PW_TEST_S ? ' · ' + pwClock(PW_TEST_S - sec) + ' to go' : ' · 20 min done'));
    $('pwBar').style.width = Math.min(100, sec / PW_TEST_S * 100).toFixed(1) + '%';
    $('pwStop').disabled = !on;
  }
  // the zone you're in, from the same watts as the big number
  setHidden('zoneTile', !pw.ftp);
  if (pw.ftp) {
    var z = s && fin(s.watts) && s.watts > 0 ? powerZoneOf(s.watts, pw.ftp) : 0;
    setText('zone', z ? String(z) : '--');
    setText('zoneW', z ? zoneRange(z, pw.ftp) : 'FTP ' + pw.ftp + ' W');
    for (var i = 1; i <= POWER_ZONES.length; i++) $('zb' + i).className = i === z ? 'on' : '';
  }
  setHidden('zoneLine', !pw.ftp);
  setText('zonesRowS', pw.ftp ? 'FTP ' + pw.ftp + ' W' : 'Set your FTP, or get it from a 20-minute ride');
  renderPowerSheet();
}

function renderPowerSheet() {
  if (pw.sheet === 'result' && !(pw.run && pw.run.stop)) pw.sheet = '';
  var show = !!pw.sheet;
  setHidden('pwSheet', !show);
  if (show !== pw.shown) {
    pw.shown = show; pw.key = '';
    sheetInert(show || !!state.sheetGear || !!state.driftRun);
    if (show) setTimeout(function () { var x = document.querySelector ? document.querySelector('#pwSheet .gs') : null; if (x && x.focus) x.focus(); }, 0);
  }
  if (!show) return;
  var result = pw.sheet === 'result', q = result ? pwResult(pw.run) : null, test = !!q && ftpOk(q.ftp);
  var key = [pw.sheet, pw.ftp, q && q.sec].join();
  if (key === pw.key) return;           // (don't write over a number being typed)
  pw.key = key;
  setHidden('pwFtpForm', result);
  setHidden('pwUse', !test);
  setHidden('pwCarry', !result || !!pw.run.lost);
  setHidden('pwOff', result || !pw.ftp);
  if (result) {
    setText('pwT', fin(q.avg) ? 'Average ' + q.avg + ' W' : 'No readings');
    setText('pwS', 'Over ' + pwClock(q.sec) + '.' +
      (test && q.sec > PW_TEST_S + PW_SLACK_S ? ' Your best 20 minutes were ' + q.best + ' W.' : '') +
      (q.missing > 5 ? ' ' + pwClock(q.missing) + ' had no reading and isn’t counted.' : '') +
      (test ? ' That makes your FTP ' + q.ftp + ' W (95% of the 20-minute average).'
        : q.sec < PW_TEST_S - PW_SLACK_S ? ' Ride 20 minutes to get your FTP and zones.'
        : fin(q.best) ? '' : ' Too many readings are missing to work out your FTP.'));
    setText('pwUse', 'Use ' + q.ftp + ' W for my zones');
    setText('pwClose', test ? 'Done, keep ' + (pw.ftp ? pw.ftp + ' W' : 'zones off') : 'Done');
    $('pwClose').className = 'btn wide ' + (test ? 'secondary' : 'primary');
    $('pwZones').innerHTML = test ? zoneTable(q.ftp) : '';
  } else {
    setText('pwT', 'Power zones');
    setText('pwS', pw.ftp ? 'Worked out from your FTP, in the bridge’s watts. They show on Ride.'
      : 'Type your FTP, or tap Track average on Ride and hold your best effort for 20 minutes.');
    $('pwFtp').value = pw.ftp ? String(pw.ftp) : '';
    setText('pwClose', 'Close');
    $('pwClose').className = 'btn text';
    $('pwZones').innerHTML = pw.ftp ? zoneTable(pw.ftp) : '';
  }
}
function openZones() { pw.sheet = 'zones'; render(); }

$('pwStart').addEventListener('click', powerStart);
$('pwStop').addEventListener('click', powerStop);
$('pwCarry').addEventListener('click', powerCarryOn);
$('pwClose').addEventListener('click', powerDone);
$('pwUse').addEventListener('click', function () {
  if (!pw.run || !pw.run.stop) return;
  setFtp(pwResult(pw.run).ftp);
  toast('Your zones are on the Ride screen');
  powerDone();
});
$('pwOff').addEventListener('click', function () { setFtp(0); render(); });
$('pwFtpForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var w = Math.round(num($('pwFtp').value));
  if (!ftpOk(w)) { toast('Type watts from ' + FTP_MIN + ' to ' + FTP_MAX); return; }
  setFtp(w);
  if ($('pwFtp').blur) $('pwFtp').blur();
  render();
});
$('zoneTile').addEventListener('click', openZones);
$('zonesRow').addEventListener('click', openZones);
document.addEventListener('visibilitychange', function () { if (pw.run && document.visibilityState === 'hidden') pwSave(); });

(function () {                          // what was kept on this phone
  var f = pwRead(PW_FTP_KEY), r = pwRead(PW_RUN_KEY);
  if (f && ftpOk(f.w)) pw.ftp = Math.round(f.w);
  if (!r || !fin(r.t0) || !Array.isArray(r.w) || r.t0 > Date.now()) return;
  r.stop = r.stop || 0;
  if (!r.stop && pwElapsed(r) - r.w.length > PW_LOST_S) { r.stop = r.w.length; r.lost = true; }
  if (!r.w.length) { pwWrite(PW_RUN_KEY, null); return; }
  pw.run = r;
  if (r.stop) pw.sheet = 'result';
})();
