// M3 Bridge phone page: Setup (the Calibrate tab, renamed): the first-run welcome and plan, the intro
// card before "Up through the gears", the three-part progress, and the returning rider's hub
// ("Ready to ride" / "Tuned" / "Dialled in", the gears, Make it better).
// Classic script sharing the page's global scope; index.html loads the files in order (see its loader).
'use strict';

// The start page: what is coming, in three parts, and one button. The first time, or before a new
// calibration (from the hub). It stands where the old walkthrough did (same rules for when it shows).
function renderSetupIntro(show) {
  setHidden('setupIntro', !show);
  if (!show) return;
  var connected = state.conn === 'connected', again = !!state.homeWalk, same = sameSpot();
  function txt(id, t) { if ($(id).textContent !== t) $(id).textContent = t; }
  txt('suPlanT', !again ? 'Let’s teach the bridge your bike' : state.movedStart ? 'Start over in the new spot' : 'Calibrate again');
  txt('suPlanP', again ? 'About 15 minutes. ' + (same && state.v36 ? 'The new readings are averaged with what you have.' : 'What you have now stays until part 2 is done.') : 'About 15 minutes on the bike. After part 2 you can stop and ride.');
  txt('suReadyMin', same ? '1 min' : '2 min');
  txt('suReadyText', same ? 'Learn your pedalling, one slow sweep of the lever.' : 'Check the bridge’s spot, learn your pedalling, one slow sweep of the lever.');
  $('suStart').disabled = !connected || !state.s;
  txt('suStart', connected ? 'Start part 1' : 'Connect the bridge first');
  setHidden('suPart3', !!state.s && !state.v32);   // (a bridge without a down pass)
  txt('suUpText', pressPreferred() ? 'Gear 1 to 24. One tap at each.' : 'Gear 1 to 24. Hold each until it saves.');
  setHidden('suNotNow', again);
  var rec = flowRecord();   // (a calibrated bridge whose calibration couldn't be read: the hub has this row otherwise)
  setHidden('suCarryOn', !(connected && !again && state.v33 && state.s && state.s.flags.V && rec && rec.downDone === false));
  setHidden('suBackHome', !(again && !!(state.s && state.s.flags.V)));   // (#104: also before the hub's re-read)
}
// "Calibrate again": the bridge is where it was and has a calibration from there, so its spot needn't be
// checked first (the sweep still says so if the signal is weak)
function sameSpot() { return !!(state.homeWalk && !state.movedStart && state.v33 && state.s && state.s.flags.V); }

// Has this phone been through the taps once (a whole up pass)? Then the card that explains them stays away.
var TAPS_KEY = 'm3bridge.taps';
function tapsKnown() { try { return localStorage.getItem(TAPS_KEY) === '1'; } catch (e) { return false; } }
function setTapsKnown() { try { localStorage.setItem(TAPS_KEY, '1'); } catch (e) {} }

// The intro card before part 2 (press mode: nothing is saved until the first tap, so the board can wait)
function chapterUpDue(s) {
  return !!s && isV33() && s.cal === 1 && s.flow === 4 && s.step === 0 && s.pass === 'u' && !state.points.length &&
    !!s.flags.T && !s.flags.I && !state.learnFailed && !state.chapterUpSeen &&
    (!tapsKnown() || !!(state.survey && state.survey.verdict && state.survey.verdict !== 'ok'));   // (a rider who has done it before starts at gear 1, unless the sweep went badly)
}

// A sweep the bridge wasn't happy with (Z verdict): said here, where the rider stops to read, before
// 47 taps on a spot that may not work. Carrying on is allowed: the board does too.
function renderSweepWarn() {
  var v = state.survey && state.survey.verdict, T = {
    weak: ['Weak signal on that sweep', 'Gears may flicker. Better: tap ✕ twice, move the bridge closer to the magnets and start again.'],
    saturated: ['Too close to the magnets', 'The sensor was at its limit. Better: tap ✕ twice, move the bridge a little further away and start again.'],
    folded: ['The lever’s path doubles back', 'Two gears may look the same. Better: tap ✕ twice, move the bridge a little and start again.']
  }[v] || (v && v !== 'ok' ? ['The bridge wasn’t sure about that sweep', 'Better: tap ✕ twice and sweep again, slowly.'] : null);
  setHidden('sweepWarn', !T);
  if (!T) return;
  if ($('sweepWarnT').textContent !== T[0]) $('sweepWarnT').textContent = T[0];
  if ($('sweepWarnS').textContent !== T[1]) $('sweepWarnS').textContent = T[1];
}

// The three parts of setup, for the bar at the top: Get ready (steps 1-3), Up (4), Down (5).
function setupPart(f) { return f >= 1 && f <= 3 ? 1 : f === 4 ? 2 : f === 5 ? 3 : 0; }

// The hub's words for how far the calibration has got (C's levels)
function setupLevel(bad, unsure, noDown) {
  var rec = flowRecord() || {};
  if (noDown) return 'Ready to ride';
  if (!bad && !unsure && rec.checked) return 'Dialled in';   // (#101: a gear check done, not just skipped)
  return 'Tuned';
}
function shortDate(iso) {
  var d = new Date(iso);
  if (!isFinite(d.getTime())) return '';
  return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
}
var CHEV = '<svg class="chev" width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M2 2 L8 8 L2 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
// The hub's status line and "Make it better" rows (on the "Your calibration" list)
function renderSetupHub(q, bad, unsure, fixable, noDown, downs) {
  // coming down: not done, or stopped part of the way (the lowest gear it got to; it goes on from the next one)
  var low = downs.length ? Math.min.apply(null, downs) - 1 : 0, partDown = isV33() && !state.learnFailed && low > 1;
  var word = setupLevel(bad, unsure, noDown);
  // (#113: one stable line that says what the icon says)
  var when = bad ? bad + ' gear' + (bad === 1 ? ' needs' : 's need') + ' another look'
    : unsure ? unsure + ' gear' + (unsure === 1 ? ' is' : 's are') + ' unsure' : 'Every gear looks good';
  var html = '<span class="su-word">' + esc(word) + '.</span> <span class="su-when">' + (noDown ? 'Going up only. ' : partDown ? 'Up, and down to gear ' + low + '. ' : '') + esc(when) + '.</span>';
  if ($('glStatus').innerHTML !== html) $('glStatus').innerHTML = html;
  var redoList = [];
  for (var g = 1; g <= GEARS; g++) if (q[g].level && q[g].edges.some(function (e) { return !(state.keptEdges || {})[e.pass + e.point]; })) redoList.push(g);
  var rows = [], moved = state.v37 && !!state.drift && state.drift.state === 'moved', dr = driftRow();   // [v3.7]
  if (moved) rows.push({ act: 'moved', t: 'Calibrate in the new spot', s: 'The bridge has moved · about 15 min' });
  else if (dr && state.drift.state === 'check') { rows.push(dr); dr = null; }
  var stale = !noDown && !partDown && state.v36 && (flowRecord() || {}).downDone === false;   // [v3.6] a new up pass on the old down points
  if (stale) rows.push({ act: 'down', t: 'Back down through the gears', s: 'About 5 min · one more reading coming down' });
  else if (noDown) rows.push({ act: 'down', t: 'Back down through the gears', s: 'About 5 min · recommended' });
  else if (partDown) rows.push({ act: 'down', t: 'Carry on down from gear ' + (low - 1), s: 'About ' + Math.max(1, Math.round(low / 5)) + ' min' });
  if (fixable) {
    var names = redoList.length <= 3 ? 'gear' + (redoList.length === 1 ? ' ' : 's ') + redoList.join(', ').replace(/, (\d+)$/, ' and $1') : fixable + ' gears';
    rows.push({ act: 'improve', t: 'Improve ' + names, s: (state.v35 ? fixable * 4 + ' taps · about ' : 'About ') + Math.max(1, Math.round(fixable * .6)) + ' min' });
  }
  if (state.v36 && !noDown && !fixable) {
    var rf = refineGears();
    rows.push({ act: 'refine', t: 'Refine the middle gears', s: 'One more reading of ' + rf.slice(0, -1).join(', ') + ' and ' + rf[rf.length - 1] + ' · ' + rf.length * 4 + ' taps' });
  }
  rows.push({ act: 'check', t: 'Check a few gears as you ride', s: '3 min' + ((flowRecord() || {}).checked ? '' : ' · not done yet') });
  if (dr) rows.push(dr);
  rows.push({ act: 'again', t: 'Calibrate again', s: 'Bridge in the same spot · about 15 min' });
  if (!moved) rows.push({ act: 'moved', t: 'Moved the bridge? Start over', s: 'About 15 min' });
  var connected = state.conn === 'connected' && !!state.homeRead;
  // what helps most is the page's one main button (the way down, or the gears to fix); the rest is a plain list
  var main = rows[0].act !== 'check' && rows[0].act !== 'refine' ? rows.shift() : null, off = connected ? '' : ' disabled';
  var more = (main ? '<button class="btn primary big" type="button" data-su="' + main.act + '"' + off + '>' + esc(main.t) + '</button><p class="su-sub">' + esc(main.s) + '</p>' : '') +
    '<div class="list">' + rows.map(function (r) {
      return '<button class="row" type="button" data-su="' + r.act + '"' + off + '><span><span class="t">' + esc(r.t) + '</span><span class="s">' + esc(r.s) + '</span></span>' + CHEV + '</button>';
    }).join('') + '</div>';
  if ($('glMore').innerHTML !== more) $('glMore').innerHTML = more;
}
function setupHubAct(act) {
  state.hubNote = '';
  if (act === 'improve') startImprove();
  else if (act === 'refine') startRefine();
  else if (act === 'down') sendDownCmd();
  else if (act === 'check') { state.gearList = null; startGearCheck(); if (state.check) state.check.fromHub = true; }
  else if (act === 'drift') startDriftCheck();
  else if (act === 'again') calibrateAgain();
  else if (act === 'moved') { calibrateAgain(); state.movedStart = true; }
  render();
}
