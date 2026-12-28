// M3 Bridge phone page: the Keiser's resistance as a Peloton percent, for class callouts.
// The match is made on watts: at 80 rpm, the Peloton percent that takes the watts the bridge's power table gives.
//   Peloton % = 145 * (W / (11.29 * (80 - 22.5)^1.25)) ^ 0.4651
// That formula fits Peloton's ten published points (30-50% at 80 and 100 rpm) within 1 point; outside them it is an
// estimate. It is worked out at 80 rpm whatever the cadence, so the number moves with the lever, as on a Peloton.
// bench/tests/app_harness/peloton.js works the table out again from the sketch's GEAR_EDGES and POWER90.
// Classic script sharing the page's global scope; index.html loads the files in order (see its loader).
'use strict';

// Keiser resistance at the bottom edge of each gear (and the top of 24), and the Peloton percent there
var PELOTON_AT = [[0, 16.9], [7.51, 18.2], [11.4, 19.3], [14.59, 21.1], [18.57, 23.0], [20.12, 24.2], [23.32, 26.4], [24.87, 27.9],
  [27.03, 30.0], [29.53, 32.4], [31.87, 34.8], [34.2, 37.9], [36.7, 40.5], [39.72, 44.0], [42.83, 47.6], [46.03, 51.2],
  [49.14, 54.9], [53.11, 59.2], [56.99, 63.7], [60.97, 68.0], [66.49, 73.9], [72.02, 79.2], [78.41, 85.0], [89.38, 92.0], [100, 96.3]];

// More › Show Peloton %: what the ring on Ride shows. Kept on the phone; on unless switched off.
var PELOTON_KEY = 'm3bridge.peloton';
var pelotonOn = true;
try { pelotonOn = localStorage.getItem(PELOTON_KEY) !== 'off'; } catch (e) {}
function setPeloton(on) {
  pelotonOn = on;
  $('pelotonToggle').setAttribute('aria-checked', on ? 'true' : 'false');
  try { localStorage.setItem(PELOTON_KEY, on ? 'on' : 'off'); } catch (e) {}
}

function pelotonPercent(res) {       // NaN when the resistance isn't known
  if (!fin(res)) return NaN;
  var t = PELOTON_AT, i = 1;
  while (i < t.length - 1 && res > t[i][0]) i++;
  var a = t[i - 1], b = t[i];
  return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (res - a[0]) / (b[0] - a[0])));
}
