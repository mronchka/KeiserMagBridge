// M3 Bridge phone page: every ride recorded by itself while the bridge is connected, the Rides page with its export,
// and "This phone stays on the bike" (reconnects by itself, keeps the screen on, goes dark between rides).
// Rides are kept in IndexedDB, not with the saved runs in localStorage: there is far more room, and nothing is ever
// removed to make some. Only reads what the bridge already sends, so any firmware will do (the moved-board numbers need v3.7).
// Classic script sharing the page's global scope; index.html loads the files in order (see its loader).
'use strict';

var RIDE_MIN_S = 20;                 // this much pedalling makes it a ride
var RIDE_IDLE_MS = 120000;           // stopped this long: nothing more is written until the pedals turn again
var RIDE_END_MS = 15 * 60000;        // stopped (or no link) this long: the next pedalling is a new ride
var RIDE_NOW_MS = 20000;             // pedalled this lately: "Recording now", not yet for export
var RIDE_FLUSH_MS = 10000;           // at most this much is lost if the browser is closed
var RIDE_SAME_MS = 5000;             // an unchanged reading is written again only this often
var RIDE_REC_KEY = 'm3bridge.rides'; // 'off' = don't record
var RIDE_STAY_KEY = 'm3bridge.stay'; // 'on' = this phone stays on the bike
var RIDE_DARK_MS = 180000;           // staying on the bike: dark after this long without pedalling or a touch
var RETRY_MS = [5000, 10000, 20000, 30000];

// ---- storage: one entry per ride (meta), and its lines in pieces, added as it goes ----
var rideDb = {
  db: null,
  open: function () {
    return new Promise(function (resolve, reject) {
      var q = window.indexedDB.open(DEMO ? 'm3bridge-rides-demo' : 'm3bridge-rides', 1);
      q.onupgradeneeded = function () {
        q.result.createObjectStore('rides', { keyPath: 'id' });
        q.result.createObjectStore('parts', { autoIncrement: true }).createIndex('ride', 'ride');
      };
      q.onerror = function () { reject(q.error); };
      q.onsuccess = function () {
        rideDb.db = q.result;
        rideDb.db.onversionchange = function () { rideDb.db.close(); };
        resolve();
      };
    });
  },
  // run work(rides, parts) in one transaction; resolves with what it left in out.value once it is all written
  tx: function (mode, work) {
    return new Promise(function (resolve, reject) {
      var t = rideDb.db.transaction(['rides', 'parts'], mode), out = {};
      t.oncomplete = function () { resolve(out.value); };
      t.onabort = t.onerror = function () { reject(t.error || new Error('not written')); };
      work(t.objectStore('rides'), t.objectStore('parts'), out);
    });
  },
  list: function () {
    return rideDb.tx('readonly', function (rides, parts, out) { rides.getAll().onsuccess = function (e) { out.value = e.target.result; }; });
  },
  add: function (meta, text) {
    return rideDb.tx('readwrite', function (rides, parts) { rides.put(meta); if (text) parts.add({ ride: meta.id, text: text }); });
  },
  text: function (id) {
    return rideDb.tx('readonly', function (rides, parts, out) {
      parts.index('ride').getAll(id).onsuccess = function (e) { out.value = e.target.result.map(function (p) { return p.text; }).join(''); };
    });
  },
  remove: function (id) {
    return rideDb.tx('readwrite', function (rides, parts) {
      rides.delete(id);
      parts.index('ride').openKeyCursor(IDBKeyRange.only(id)).onsuccess = function (e) {
        var c = e.target.result;
        if (c) { parts.delete(c.primaryKey); c.continue(); }
      };
    });
  }
};

// rr.ride: the ride going on, { meta, lines (not written yet), kept (is a ride: written to storage) }
var rr = { left: [], ready: false, why: '', list: [], ride: null, writing: false, err: '', on: true, stay: false,
  pedalAt: 0, sampleAt: 0, lastBody: '', lastRowAt: 0, flushAt: 0, calKey: '', lastB: '', touchAt: Date.now(), file: null };
try { rr.on = localStorage.getItem(RIDE_REC_KEY) !== 'off'; rr.stay = localStorage.getItem(RIDE_STAY_KEY) === 'on'; } catch (e) {}

function ridesOpen() {
  if (!window.indexedDB) { rr.why = 'This browser can’t keep rides.'; renderRides(); return Promise.resolve(); }
  return rideDb.open().then(rideDb.list).then(function (list) {
    rr.list = list.sort(function (a, b) { return b.t0 - a.t0; });
    rr.ready = true; rr.why = '';
    // the page was closed or reloaded in the middle of a ride: it carries on
    var last = rr.list[0];
    if (last && Date.now() - last.end < RIDE_END_MS) { rr.ride = { meta: last, lines: [], kept: true }; rr.pedalAt = last.end; rideNote('reopened'); }
    renderRides();
  }).catch(function (e) {
    rr.why = 'This browser didn’t let the page keep rides (' + (e && e.message || e) + ').';
    renderRides();
  });
}

// ---- recording ----
function rideSec(now) { return ((now - rr.ride.meta.t0) / 1000).toFixed(1); }
function rideLine(now, text) { rr.ride.lines.push(rideSec(now) + ',' + text); }
// Something that happened, in the ride's own file: "#<seconds>,<what>"
function rideNote(text) { if (rr.ride) rr.ride.lines.push('#' + rideSec(Date.now()) + ',' + ascii(text)); }
function rideMovedLine(line) { rr.lastB = line; rideNote(line); }   // B: the moved-board check's numbers
// The calibration the gears came from, once the page has read it: first thing, and again whenever it changes
function rideCalNote() {
  if (!state.homeRead || state.points.length !== TOTAL_POINTS || calRunning(state.s)) return;
  var pts = function (a, k) { return a.map(function (p) { return k + p.point + '=' + fmt(p.x, 1) + '/' + fmt(p.y, 1) + '/' + fmt(p.z, 1); }); };
  var key = pts(state.points, 'u').concat(pts(state.downPoints, 'd')).join(' ');
  if (key === rr.calKey) return;
  rr.calKey = key;
  rideNote('calibration,' + key);
}
function rideFirmware() { return state.v37 ? 'v3.7+' : state.v36 ? 'v3.6' : state.v35 ? 'v3.5' : state.v34 ? 'v3.4' : 'before v3.4'; }

function rideSample(s) {             // every good status line
  var now = Date.now(), dt = Math.max(0, Math.min(2000, now - rr.sampleAt)), pedal = s.cad > 0 && s.src !== '-';
  if (pedal) { rr.touchAt = now; if (!$('darkScreen').hidden) renderDark(); }
  if (!rr.ready || !rr.on || s.cal !== 0) return;
  rr.sampleAt = now;
  if (rr.ride && now - rr.pedalAt > (rr.ride.kept ? RIDE_END_MS : 10000)) rideEnd();
  if (!rr.ride) {
    if (!pedal) return;
    rr.ride = { kept: false, lines: [], meta: { id: newId(new Date(now)), t0: now, end: now, tz: -new Date(now).getTimezoneOffset(),
      pedal: 0, joule: 0, size: 0, moved: '', build: APP_BUILD, sent: 0 } };
    rr.lastBody = ''; rr.calKey = '';
    if (rr.lastB) rideNote(rr.lastB);
  }
  var m = rr.ride.meta;
  if (pedal) {
    rr.pedalAt = m.end = now;
    m.sent = 0;                      // (exported, then ridden on)
    m.pedal += dt / 1000;
    if (fin(s.watts)) m.joule += s.watts * dt / 1000;
    if (state.drift) m.moved = state.drift.state;
  } else if (now - rr.pedalAt > RIDE_IDLE_MS) return;
  var body = [s.gear, fmt(s.res, 1), fin(s.watts) ? s.watts : '', fmt(s.cad, 1), fmt(s.off, 1), s.flagStr, s.src].join(',');
  if (body !== rr.lastBody || now - rr.lastRowAt >= RIDE_SAME_MS) { rideLine(now, body); rr.lastBody = body; rr.lastRowAt = now; }
  if (!rr.ride.kept && m.pedal >= RIDE_MIN_S) {
    rr.ride.kept = true;
    rideNote('firmware,' + rideFirmware());   // (by now the bridge has said which)
    rr.list.unshift(m);
    ridesKeepStorage();
    rideFlush();
  }
  if (rr.ride.kept) {
    // read the bridge's calibration once per connection, the quiet way Setup does it
    if (homeListDue() && !state.homeRead && !state.homeAsked && !state.q) { state.homeAsked = true; requestStoredCal(true); }
    rideCalNote();
    if (now - rr.flushAt >= RIDE_FLUSH_MS) rideFlush();
  }
}
function rideEnd() {
  var r = rr.ride;
  if (!r) return;
  // lines that couldn't be written yet stay with the page, and are tried again
  if (r.kept && r.lines.length) rr.left.push(r);
  rr.ride = null;
  rideFlush();
}
// Write what is new. Lines leave the page's memory only once storage has them.
function rideFlush() {
  if (rr.writing || !rr.ready) return;
  var r = rr.left[0] || (rr.ride && rr.ride.kept ? rr.ride : null);
  rr.flushAt = Date.now();
  if (!r || !r.lines.length) return;
  var n = r.lines.length, text = r.lines.join('\n') + '\n';
  var meta = Object.assign({}, r.meta, { size: r.meta.size + text.length });
  rr.writing = true;
  return rideDb.add(meta, text).then(function () {
    r.lines.splice(0, n);
    r.meta.size = meta.size;
    if (r.gone) rideDb.remove(meta.id).catch(function () {});   // (deleted while this was being written)
    rr.err = '';
    if (!r.lines.length) rr.left = rr.left.filter(function (x) { return x !== r; });
    rr.writing = false;
    if (rr.left.length) return rideFlush();
  }).catch(function (e) {
    rr.writing = false;
    if (!rr.err) logLine('This ride could not be saved: ' + (e && (e.name + ' ' + e.message)), 'bad');
    rr.err = e && e.name === 'QuotaExceededError' ? 'This phone is full. Export your rides, then delete some.' : 'The last part isn’t saved yet. The page keeps trying: leave it open.';
  }).then(renderRides);
}
// Ask the browser not to clear the rides when the phone runs low on room
function ridesKeepStorage() {
  try { if (!DEMO && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
}

// ---- export: one text file, a header per ride ----
function rideHeader(m) {
  return ['# ride: ' + new Date(m.t0).toISOString() + ' utc_offset_min=' + m.tz, '# page_build: ' + m.build,
    '# pedalling_s: ' + Math.round(m.pedal) + ', average_W: ' + rideWatts(m) + ', moved_check: ' + (m.moved || '-'),
    't_s,gear,resistance,watts,cadence,off_path_uT,flags,source'].join('\n') + '\n';
}
function ridesFile(list) {
  rideFlush();
  var out = ['# Keiser M3 Bridge rides: ' + list.length + '. Lines starting with #<seconds> are events (B: moved-board check, calibration: the points in use).\n'];
  // oldest first, one after the other: an old phone needn't hold them all twice
  return list.slice().reverse().reduce(function (p, m) {
    return p.then(function () { return rideDb.text(m.id); }).then(function (t) {
      var wait = rr.left.concat(rr.ride || []).filter(function (r) { return r.meta === m; });   // (lines not written yet)
      out.push(rideHeader(m) + t + wait.map(function (r) { return r.lines.length ? r.lines.join('\n') + '\n' : ''; }).join(''));
    });
  }, Promise.resolve()).then(function () {
    var name = 'keiser-rides-' + fileStamp(new Date()) + '.csv';
    return { name: name, blob: new Blob(out, { type: 'text/csv' }), rides: list };
  });
}
function rideDownload(f) {
  var url = URL.createObjectURL(f.blob), a = document.createElement('a');
  a.href = url; a.download = f.name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
}
function ridesSent(list) {
  var now = Date.now();
  list.forEach(function (m) { m.sent = now; rideDb.add(m, '').catch(function () {}); });
  rr.file = null;
  renderRides();
}
function rideFinished(m) { return !(rr.ride && rr.ride.meta === m && Date.now() - rr.pedalAt < RIDE_NOW_MS); }
function ridesNew() { return rr.list.filter(function (m) { return rideFinished(m) && !m.sent; }); }
function canShareFile() {
  try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File(['a'], 'a.csv', { type: 'text/csv' })] })); } catch (e) { return false; }
}
function shareRides() {
  var made = rr.file ? Promise.resolve(rr.file) : ridesFile(ridesNew());
  made.then(function (f) {
    return navigator.share({ files: [new File([f.blob], f.name, { type: 'text/csv' })], title: f.name }).then(function () { ridesSent(f.rides); }, function (e) {
      if (e && e.name === 'AbortError') { rr.file = null; return; }
      // a slow phone took so long to put the file together that the tap no longer counts: ask for another
      if (e && e.name === 'NotAllowedError' && !rr.file) { rr.file = f; return; }
      rr.file = null;
      toast('Sharing failed. Use Download.');
    });
  }).catch(function () { rr.file = null; toast('Could not read the rides'); }).then(renderRides);
}
function downloadRides(all) {
  ridesFile(all ? rr.list : ridesNew()).then(function (f) {
    rideDownload(f);
    ridesSent(f.rides.filter(rideFinished));
  }).catch(function () { toast('Could not read the rides'); });
}

// ---- the Rides page ----
function rideWatts(m) { return m.pedal > 0 ? Math.round(m.joule / m.pedal) : 0; }
function rideMB(n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
function rideMin(sec) { return sec < 60 ? Math.round(sec) + ' s' : sec < 5940 ? Math.round(sec / 60) + ' min' : (sec / 3600).toFixed(1) + ' h'; }
function renderRides() {
  var n = rr.list.length, fresh = ridesNew().length, size = 0;
  rr.list.forEach(function (m) { size += m.size; });
  var bad = rr.why || rr.err;
  setText('ridesRowS', bad ? bad : !rr.on ? 'Recording is off' : n ? n + (n === 1 ? ' ride' : ' rides') + ' on this phone' + (fresh ? ' · ' + fresh + ' not exported' : '') : 'Recorded by themselves while you pedal');
  setHidden('ridesErr', !bad);
  setText('ridesErr', bad);
  setText('ridesInfo', n ? n + (n === 1 ? ' ride' : ' rides') + ' · ' + rideMB(size) + '. They stay until you delete them.'
    : 'Rides record by themselves while this page is open and connected. They appear here after ' + RIDE_MIN_S + ' seconds of pedalling.');
  $('ridesRec').setAttribute('aria-checked', rr.on ? 'true' : 'false');
  $('ridesStay').setAttribute('aria-checked', rr.stay ? 'true' : 'false');
  var share = canShareFile(), what = fresh + ' new ' + (fresh === 1 ? 'ride' : 'rides');
  setHidden('ridesShare', !share || !fresh);
  setText('ridesShare', rr.file ? 'Ready. Tap to share' : 'Share ' + what);
  setHidden('ridesDown', !fresh);
  setText('ridesDown', 'Download ' + what);
  $('ridesDown').className = 'btn wide ' + (share ? 'secondary' : 'primary');
  setHidden('ridesAll', !n || fresh === n);
  setHidden('ridesList', !n);
  $('ridesList').innerHTML = rr.list.map(function (m) {
    var live = !rideFinished(m);
    return '<div class="rec-item ride-item"><div><div class="rec-title">' + esc(fmtDate(new Date(m.t0).toISOString())) + '</div>' +
      '<div class="rec-sum">' + (live ? 'Recording now · ' : '') + rideMin(m.pedal) + ' pedalling · ' + rideWatts(m) + ' W average' +
      (m.moved === 'moved' ? ' · the bridge had moved' : m.moved === 'check' ? ' · asked for a moved check' : '') + (m.sent ? ' · exported' : '') + '</div></div>' +
      (live ? '' : '<button class="btn danger" type="button" data-ride-del="' + esc(m.id) + '">Delete</button>') + '</div>';
  }).join('');
}
function renderRideChip() {          // on Ride: is this one being kept?
  var bad = !!(rr.err || rr.why), show = state.conn === 'connected' && rr.on && (bad || !!(rr.ride && rr.ride.kept && Date.now() - rr.pedalAt < RIDE_IDLE_MS));
  setHidden('chipR', !show);
  if (!show) return;
  setChip('chipR', true, bad ? 'bad' : 'on');
  setText('chipRText', bad ? 'Ride not saved' : 'Saving ride');
}
$('ridesList').addEventListener('click', function (ev) {
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-ride-del]') : null;
  if (!b) return;
  twoTap(b, 'Tap again', function () {
    var id = b.getAttribute('data-ride-del');
    rr.left.forEach(function (r) { if (r.meta.id === id) r.gone = true; });
    rr.left = rr.left.filter(function (r) { return !r.gone; });
    if (rr.ride && rr.ride.meta.id === id) { rr.ride.gone = true; rr.ride = null; }
    rideDb.remove(id).then(function () {
      rr.list = rr.list.filter(function (m) { return m.id !== id; });
      rr.file = null;
      renderRides();
      toast('Deleted');
    }, function () { toast('Could not delete it'); });
  });
});
$('ridesShare').addEventListener('click', shareRides);
$('ridesDown').addEventListener('click', function () { downloadRides(false); });
$('ridesAll').addEventListener('click', function () { downloadRides(true); });
$('ridesRec').addEventListener('click', function () {
  rr.on = !rr.on;
  try { localStorage.setItem(RIDE_REC_KEY, rr.on ? 'on' : 'off'); } catch (e) {}
  if (!rr.on) rideEnd();
  renderRides();
});

// ---- this phone stays on the bike ----
var retryTimer = 0, retryN = 0;
function retryStop() { clearTimeout(retryTimer); retryTimer = 0; retryN = 0; }
// The link dropped, or a try failed: again in a while. (Only with a bridge already picked: a page can't pick one by itself.)
function retrySoon() {
  if (!rr.stay || DEMO || !device) return false;
  clearTimeout(retryTimer);
  retryTimer = setTimeout(function () { retryTimer = 0; if (rr.stay && device && state.conn === 'disconnected') reconnect(); }, RETRY_MS[Math.min(retryN++, RETRY_MS.length - 1)]);
  return true;
}
function awakeWanted() { return state.conn === 'connected' || rr.stay && !!retryTimer || rr.stay && !!device && state.conn === 'connecting'; }
$('ridesStay').addEventListener('click', function () {
  rr.stay = !rr.stay;
  try { localStorage.setItem(RIDE_STAY_KEY, rr.stay ? 'on' : 'off'); } catch (e) {}
  if (!rr.stay) retryStop(); else if (state.conn === 'disconnected') retrySoon();
  keepAwake(awakeWanted());
  renderRides();
});
// Dark between rides, so one picture doesn't stay on the screen for weeks: a few words that move around
function renderDark() {
  var now = Date.now(), dark = rr.stay && (state.conn === 'connected' || !!retryTimer || state.conn === 'connecting' && retryN > 0) && !calRunning(state.s) && !transferActive() &&
    now - rr.touchAt > RIDE_DARK_MS;
  setHidden('darkScreen', !dark);
  if (!dark) return;
  setText('darkText', state.conn !== 'connected' ? 'Looking for the bridge' : rr.why || rr.err ? 'Rides are not being saved' : rr.on ? 'Ready. Pedal to record' : 'Connected. Recording is off');
  var k = Math.floor(now / 60000);
  $('darkText').style.top = 8 + k * 37 % 80 + '%';
  $('darkText').style.left = 4 + k * 23 % 40 + '%';
}
['pointerdown', 'keydown'].forEach(function (ev) {
  document.addEventListener(ev, function () { rr.touchAt = Date.now(); if (!$('darkScreen').hidden) setTimeout(renderDark, 350); }, true);   // (after the tap: it mustn't land on what is underneath)
});

function rideTick() {
  if (rr.ride && Date.now() - rr.pedalAt > RIDE_END_MS) rideEnd();
  else if (Date.now() - rr.flushAt >= RIDE_FLUSH_MS) rideFlush();
  if (rr.stay) keepAwake(awakeWanted());   // (the phone may have dropped it)
  if (state.view === 'rides' && !document.querySelector('#ridesList .armed')) renderRides();
  renderRideChip();
  renderDark();
}
setInterval(rideTick, 5000);
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') rideFlush(); });
