// M3 Bridge phone page: Ride screen.
// Classic script sharing the page's global scope; index.html loads the files in order (see its loader).
'use strict';

// Calibrated for display. Once a calibrated line has been seen on this connection, a run of
// uncalibrated S lines must last UNCAL_HOLD_MS before the page says "Not calibrated"; until
// then the last good gear stays. One odd line can't flash the warning.
function rideCalibrated() {
  var s = state.s;
  if (!s) return false;
  if (s.gear > 0 && s.flags.V) return true;
  return state.calSeen && state.lastGear > 0 && !!state.uncalSince && Date.now() - state.uncalSince < UNCAL_HOLD_MS;
}
function rideGear() {
  var s = state.s;
  if (!s) return 0;
  if (s.gear > 0 && s.flags.V) return s.gear;
  return rideCalibrated() ? state.lastGear : 0;
}

// The ring's number: the Peloton percent for where the lever is (js/peloton.js). It stays put until the
// reading has clearly moved on, so a lever between two numbers doesn't make it flicker.
var ridePct = NaN;
function ridePeloton() {
  var p = pelotonPercent(rideCalibrated() ? state.lastRes : NaN);
  if (!fin(p)) ridePct = NaN;
  else if (!fin(ridePct) || Math.abs(p - ridePct) > 0.75) ridePct = Math.round(p);
  return ridePct;
}

function rideChip(id, on, yes, no) {
  setChip(id, on);
  var t = on ? yes : no;
  if ($(id + 'Text').textContent !== t) $(id + 'Text').textContent = t;
}

function renderRide() {
  var s = state.s, stale = isStale(), connected = state.conn === 'connected';
  var gearEl = $('gear'), note = $('gearNote'), goCal = $('goCal');
  // Late S lines never change what is shown: the last values stay, with a small note.
  var f = s ? s.flags : {};
  var calibrated = rideCalibrated();
  $('view-ride').classList.toggle('nolink', !connected);
  // each says its state in words, not only by its colour
  setHidden('chipP', !f.P && !!s && s.src === 'B');   // (cadence comes from the crank magnet: no pod needed)
  rideChip('chipP', !!f.P, 'Pod', 'No pod');
  rideChip('chipZ', !!f.Z, 'Zwift', 'Zwift not connected');
  rideChip('chipV', calibrated, 'Calibrated', 'Not calibrated');
  setHidden('chipV', calibrated || !s);   // (only when something is missing)
  setHidden('chipS', !f.S);
  setHidden('chipH', !f.H);
  setHidden('chipG', !f.G);
  setHidden('chipY', !(f.Y || diag.phase === 'dumping'));
  // H stays on while the reading is off the path, but the bridge holds the gear only at first
  var offLong = !!f.H && !!state.offSince && Date.now() - state.offSince >= OFFPATH_HOLD_MS;
  $('chipHText').textContent = (offLong ? 'Off path, ' : 'Hold, off ') + fmt(s ? s.off : NaN, 1) + ' µT';

  // no link: the Connect screen has the rest (the board has its own link to Zwift: losing the phone doesn't stop the ride)
  var zwiftOn = !connected && !!state.dropS && !!state.dropS.flags.Z;
  setHidden('connNote', !zwiftOn);
  if (zwiftOn) $('connNote').textContent = 'Zwift has its own link to the bridge, so your ride may still be going. Check the iPad.';
  drawSegs('connSegs', 0);

  gearEl.className = 'gear';
  note.className = 'gear-note';
  setHidden('goCal', !(s && !calibrated && !transferActive()));

  // the ring: the Peloton percent, or the gear when More › Show Peloton % is off
  var pct = ridePeloton(), ringText = !calibrated ? '--' : !pelotonOn ? String(rideGear()) : fin(pct) ? String(pct) : '--';
  drawSegs('rideSegs', !calibrated ? 0 : !pelotonOn ? rideGear() : fin(pct) ? Math.round(pct / 100 * SEG_N) : 0);
  $('ringLabel').textContent = pelotonOn ? 'Peloton %' : 'Gear';
  setHidden('gearNowU', !pelotonOn);
  setHidden('gearNow', !pelotonOn);
  $('resU').textContent = pelotonOn ? 'Keiser' : 'Resistance';
  $('gearNow').textContent = calibrated ? String(rideGear()) : '--';
  if (!s) {
    gearEl.textContent = '--';
    gearEl.classList.add('dim');
    // (the board has its own link to Zwift: losing the phone doesn't stop the ride)
    note.textContent = connected ? 'Waiting for data'
      : state.dropS && state.dropS.flags.Z ? 'Zwift has its own link to the bridge, so your ride may still be going. Check the iPad.' : 'Not connected';
    $('watts').textContent = '--'; $('cad').textContent = '--'; $('res').textContent = '--';
    return;
  }
  $('watts').textContent = fin(s.watts) ? String(s.watts) : '--';
  $('cad').textContent = fmt(s.cad, 0);
  $('res').textContent = fmt(s.res, 0);
  // [v3] cadence source under the cadence
  var cs = $('cadSrc');
  setHidden('cadSrc', !s.src);
  cs.className = 'src' + (s.src && !s.pedalling ? ' off' : '');
  cs.textContent = !s.src ? '' : !s.pedalling ? 'not pedalling' : s.src === 'B' ? 'crank magnet' : 'Wahoo pod';

  if (transferActive()) {
    gearEl.textContent = ringText;
    gearEl.classList.add('dim');
    note.textContent = 'Sending diagnostics recording...';
    return;
  }
  if (!calibrated) {
    gearEl.textContent = '--';
    gearEl.classList.add('dim');
    note.textContent = s.cal !== 0 ? 'Calibration in progress' : 'Gears not set up yet';
    note.classList.add('warn');
    if (stale) note.textContent = 'Waiting for the bridge…';
    return;
  }
  gearEl.textContent = ringText;
  if (s.flags.S) {
    note.textContent = 'Magnetometer saturated';
    note.classList.add('bad');
  } else if (s.src && !s.pedalling && s.cal === 0) {
    // [v3] gear comes from whole pedal turns, so it only updates while pedalling
    gearEl.classList.add('dim');
    note.textContent = 'Not pedalling — showing the last ' + (pelotonOn ? 'resistance' : 'gear');
  } else if (s.flags.H) {
    gearEl.classList.add('hold');
    note.textContent = offLong ? 'Gear and watts may be off. Has the bridge moved?'
      : 'Holding last good reading (off ' + fmt(s.off, 1) + ' µT)';
    note.classList.add('warn');
  } else if (s.cal !== 0) {
    note.textContent = 'Calibration in progress';
  } else {
    note.textContent = '';
  }
  if (stale) { note.className = 'gear-note warn'; note.textContent = 'Waiting for the bridge…'; }
}
