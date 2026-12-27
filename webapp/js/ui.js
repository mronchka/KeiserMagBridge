// M3 Bridge phone page, shared UI: render() for every screen, chips, the reload bar and page-version check, two-tap confirm,
// beeps, toast, tabs.
// Classic script sharing the page's global scope; index.html loads the files in order (see its loader).
'use strict';

// While calibrating: has the bridge been quiet long enough to say so? Right after a capture or a save
// it writes its flash (1.7-2.6 s, up to about 5 s seen) and sends no status lines, so that wait is longer.
function bridgeQuiet() {
  // (state.saveAt: Undo or a go-back coming down also rewrites the saved points)
  var saving = Math.max(state.capturedAt || 0, state.lastKAt || 0, state.saveAt || 0) >= state.sAt - 1500;
  // #13: the C line often arrives only after the silence, so a point about to be saved counts too:
  // the last status had 2 agreeing turns (the check turn is next)
  var s = state.s;
  if (s && s.cal !== 0 && !s.paused && s.stab >= 67) saving = true;
  return Date.now() - state.sAt > (saving ? SAVE_WAIT_MS : WAIT_NOTE_MS);
}

// Status lines pause while a recording is being sent, so that is not "stale".
function isStale() {
  if (!state.s) return true;
  if (transferActive()) return false;
  return (Date.now() - state.sAt) > STALE_MS;
}

function setChip(id, on, cls) {
  var el = $(id);
  el.classList.remove('on', 'warn', 'bad');
  if (on) el.classList.add(cls || 'on');
}

// The ring of 24 segments, one per gear: the first n carry the class on, the rest stay dark.
var SEG_N = 24, segCache = {};
function segPath(k) {
  var w = 360 / SEG_N, r = 147, gap = 4.1, p = function (deg) {
    var a = (deg - 90) * Math.PI / 180;
    return (160 + r * Math.cos(a)).toFixed(2) + ' ' + (160 + r * Math.sin(a)).toFixed(2);
  };
  return 'M' + p(k * w + gap) + ' A' + r + ' ' + r + ' 0 0 1 ' + p((k + 1) * w - gap);
}
function drawSegs(id, n, on) {
  var key = n + (on || 'on');
  if (segCache[id] === key) return;
  var box = $(id);
  if (!segCache[id]) {
    var html = '';
    for (var i = 0; i < SEG_N; i++) html += '<path d="' + segPath(i) + '" style="--i:' + i + '"></path>';
    box.innerHTML = html;
  }
  segCache[id] = key;
  for (var k = 0; k < box.children.length; k++) box.children[k].setAttribute('class', k < n ? on || 'on' : '');
}

function render() {
  renderRide();
  renderCal();
  renderReview();
  renderRideCheck();
  renderGearList();
  renderGearSheet();
  renderDrift();
  renderPower();
  renderRideChip();
  renderBadge();
}

function showStale(text) {
  $('staleText').textContent = text;
  setHidden('staleBar', false);
}
// Is the published page newer than this one? (GitHub Pages lets phones cache it for 10 minutes,
// and a tab left open keeps old code for good: that's how the v3.2b run ended up on the v3.1 page.)
function checkPageVersion() {
  if (DEMO || !window.fetch || location.protocol === 'file:') return;
  try {
    fetch(location.pathname + '?build=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      return r.ok ? r.text() : '';
    }).then(function (html) {
      var m = /var APP_BUILD = '([^']+)'/.exec(html || '');
      if (m && m[1] !== APP_BUILD) showStale('A newer version of this page is available.');
    }).catch(function () {});
  } catch (e) {}
}

// Generic "tap twice within 3 s" confirmation.
function twoTap(btn, armedText, fn) {
  var until = +(btn.getAttribute('data-armed') || 0);
  if (Date.now() < until && Date.now() > until - 2600) { disarm(btn); fn(); return; }   // (#61: a double-tap doesn't confirm)
  if (Date.now() < until) return;
  btn.setAttribute('data-armed', String(Date.now() + 3000));
  if (btn.getAttribute('data-label') === null) btn.setAttribute('data-label', btn.textContent);
  btn.textContent = armedText;
  btn.classList.add('armed');
  clearTimeout(btn._disarmT);
  btn._disarmT = setTimeout(function () { disarm(btn); }, 3000);
}
function disarm(btn) {
  clearTimeout(btn._disarmT);
  var l = btn.getAttribute('data-label');
  if (l !== null) { btn.textContent = l; btn.removeAttribute('data-label'); }
  btn.removeAttribute('data-armed');
  btn.classList.remove('armed');
}

// ---- beeps and vibration at step changes ----
var audioCtx = null;
function unlockAudio() {
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx && AC) audioCtx = new AC();
    if (audioCtx && audioCtx.state !== 'running') audioCtx.resume();   // (iOS also has 'interrupted')
  } catch (e) {}
}
function beep(freq, ms, count) {
  try { if (navigator.vibrate) navigator.vibrate(count > 1 ? [ms, 80, ms] : ms); } catch (e) {}
  if (!audioCtx) return;
  try {
    var t0 = audioCtx.currentTime;
    for (var i = 0; i < (count || 1); i++) {
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      var st = t0 + i * (ms + 80) / 1000;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.25, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + ms / 1000);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(st); o.stop(st + ms / 1000 + 0.02);
    }
  } catch (e) {}
}

// ---- sound cues for setup: the rider's eyes are on the Keiser console, not on the phone ----
// The board beeps for a saved gear and most trouble, but says nothing when it refuses a tap; iPhone
// browsers don't vibrate. On unless switched off on this phone.
var SOUND_KEY = 'm3bridge.sound';
var CUES = {   // [Hz, ms] notes; the shapes differ, not just the pitch
  saved: [[784, 80], [1175, 150]],                                  // rising: saved
  refused: [[880, 130], [587, 240]],                                // falling: not saved, tap again
  look: [[988, 90], [0, 60], [988, 90], [0, 60], [988, 90]],        // three the same: look at the phone
  done: [[784, 110], [988, 110], [1175, 110], [1568, 280]],         // a whole pass saved
  lost: [[880, 180], [0, 60], [659, 180], [0, 60], [523, 320]]      // the link dropped
};
var cueEnds = 0;
function soundOn() { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) { return true; } }
function cue(name) {
  if (!soundOn() || !audioCtx || audioCtx.state !== 'running') return;
  try {
    var t = Math.max(audioCtx.currentTime + 0.02, cueEnds);   // (after the one still playing)
    if (t - audioCtx.currentTime > 1.5) return;
    CUES[name].forEach(function (n) {
      var d = n[1] / 1000;
      if (n[0]) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'triangle';   // (carries better than a sine on a phone speaker)
        o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
        g.gain.setValueAtTime(0.6, t + d * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t); o.stop(t + d + 0.02);
      }
      t += d;
    });
    cueEnds = t + 0.08;
  } catch (e) {}
}
function renderSoundToggles() {
  var on = soundOn() ? 'true' : 'false';
  ['soundToggle', 'soundToggle2'].forEach(function (id) { if ($(id).getAttribute('aria-checked') !== on) $(id).setAttribute('aria-checked', on); });
}
function toggleSound() {
  try { localStorage.setItem(SOUND_KEY, soundOn() ? 'off' : 'on'); } catch (e) {}
  renderSoundToggles();
  unlockAudio();
  if (soundOn()) setTimeout(function () { cue('saved'); }, 150);   // hear it (once the audio is running)
}

// ===================================================================
// Toast
// ===================================================================
var toastTimer = 0;
function toast(msg) {
  var t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove('show'); }, Math.max(1800, 1000 + String(msg).length * 55));   // (long ones stay long enough to read)
}

// ===================================================================
// Tabs
// ===================================================================
function showView(v) {
  if (['ride', 'cal', 'more', 'rides', 'saved', 'diag', 'console'].indexOf(v) < 0) v = 'ride';
  var was = state.view;
  state.view = v;
  // [v3.5] the bridge's own text (prompts, help) only while the Console is open
  if (state.v35 && state.conn === 'connected' && (was === 'console') !== (v === 'console')) sendCmd('#H,' + (v === 'console' ? 1 : 0));
  var views = { ride: 'view-ride', cal: 'view-cal', more: 'view-more', rides: 'view-rides', saved: 'view-saved', diag: 'view-diag', console: 'view-console' };
  Object.keys(views).forEach(function (k) { $(views[k]).classList.toggle('active', k === v); });
  document.body.setAttribute('data-view', v);
  if (was !== v) $('main').scrollTop = 0;
  var tab = v === 'rides' || v === 'saved' || v === 'diag' || v === 'console' ? 'more' : v;   // (these four open from More)
  Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) {
    b.setAttribute('aria-selected', b.getAttribute('data-view') === tab ? 'true' : 'false');
  });
  if (v === 'console') { var log = $('log'); logStick = true; log.scrollTop = log.scrollHeight; }
  try { localStorage.setItem('m3bridge.view', v); } catch (e) {}
  if (v === 'rides') renderRides();
  applyCalFocus();
  renderBadge();
}
