// The Peloton percent in the ring: its table against the sketch's power table and Peloton's published points, and what Ride shows.
// Usage: node bench/tests/app_harness/peloton.js   (exit 1 on failure)
'use strict';
const fs = require('fs'), path = require('path');
const { loadApp } = require('./harness');

let fail = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  (' + detail + ')' : ''));
  if (!ok) fail++;
}
const S = (gear, res, flags, cad) => 'S,' + gear + ',' + res + ',120,' + (cad === undefined ? 80 : cad) + ',0,0,0,0.4,' + flags + ',0,B,0,-,0,6';

(async function main() {
  const ino = fs.readFileSync(path.join(__dirname, '../../../KeiserMagBridge_v3_7/KeiserMagBridge_v3_7.ino'), 'utf8');
  const nums = (name) => new RegExp(name + '\\[[^=]*= \\{([^}]*)\\}').exec(ino)[1].split(',').map(Number);
  const edges = nums('GEAR_EDGES'), p90 = nums('POWER90'), rpm = (c) => -2.70e-3 + 6.79e-3 * c + 4.75e-5 * c * c;
  const pct = (w, c) => 145 * Math.pow(w / (11.29 * Math.pow(c - 22.5, 1.25)), 0.4651);

  const app = loadApp({ search: '' }), w = app.win, $ = app.$;
  const T = w.PELOTON_AT;
  check('the table is the sketch\'s, at 80 rpm', T.length === 25 && edges.length === 25 &&
    T.every((t, i) => t[0] === edges[i] && Math.abs(t[1] - pct(p90[i] * rpm(80), 80)) < 0.06));
  const known = [[100, 30, 90], [100, 35, 122.5], [100, 40, 162.5], [100, 45, 217.5], [100, 50, 262.5], [80, 30, 60], [80, 35, 84], [80, 40, 113], [80, 45, 144.5], [80, 50, 188]];
  check('the formula fits Peloton\'s ten points within 1', known.every((k) => Math.abs(pct(k[2], k[0]) - k[1]) < 1));
  let up = true;
  for (let r = 1; r <= 100; r++) if (w.pelotonPercent(r) <= w.pelotonPercent(r - 1)) up = false;
  check('always rises with the lever, and stops at the ends', up && w.pelotonPercent(-3) === 16.9 && w.pelotonPercent(120) === 96.3 && Number.isNaN(w.pelotonPercent(NaN)));

  app.M3.setConn('connected');
  const show = async (line) => { await app.advance(0.25); w.handleLine(line); app.M3.render(); return $('gear').textContent; };
  check('no number before the gears are set up', await show(S(0, '0.0', '-')) === '--');
  check('gear 14 reads 46', await show(S(14, '41.3', 'V')) === '46');
  check('gear and Keiser percent under it', $('gearNow').textContent === '14' && $('res').textContent === '41');
  check('a small wobble doesn\'t change it', await show(S(14, '41.7', 'V')) === '46' && await show(S(14, '41.0', 'V')) === '46');
  check('a real move does', await show(S(15, '44.4', 'V')) === '49', $('gear').textContent);
  check('one uncalibrated line doesn\'t blank it', await show(S(0, '0.0', '-')) === '49' && $('gearNow').textContent === '15');
  check('coasting keeps it, dimmed', await show(S(15, '44.4', 'V', 0)) === '49');
  check('off the path: amber, and says so', await show(S(15, '44.4', 'VH')) === '49' && /^Holding last good reading/.test($('gearNote').textContent), $('gearNote').textContent);
  check('the switch starts on', $('pelotonToggle').getAttribute('aria-checked') === 'true' && $('ringLabel').textContent === 'Peloton %');
  w.setPeloton(false);
  check('off: the ring shows the gear', await show(S(15, '44.4', 'V')) === '15' && $('ringLabel').textContent === 'Gear' && $('gearNow').hidden && $('resU').textContent === 'Resistance' && $('res').textContent === '44');
  w.setPeloton(true);
  check('and back on', await show(S(15, '44.4', 'V')) === '49' && $('ringLabel').textContent === 'Peloton %' && !$('gearNow').hidden);
  check('no errors', app.errors.length === 0, app.errors.map(String).join('; '));
  console.log(fail ? fail + ' FAILED' : 'RESULT: all passed');
  process.exit(fail ? 1 : 0);
})();
