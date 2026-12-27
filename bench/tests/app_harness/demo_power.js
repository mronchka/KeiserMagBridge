// Average power (Track average / Stop), the FTP from the best 20 minutes and the zones on Ride: the maths against
// known watts, holes in the readings, a reload in the middle, carrying on after Stop, and an FTP typed by hand.
// Usage: node bench/tests/app_harness/demo_power.js   (exit 1 on failure)
'use strict';
const { loadApp } = require('./harness');

let fail = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  (' + detail + ')' : ''));
  if (!ok) fail++;
}
const S = (w, cal) => 'S,8,32.0,' + w + ',80.0,' + (cal || 0) + ',0,0,0.0,VB,0,B,0,-,0,6';
async function start(store) {
  const app = loadApp({ search: '', store });
  app.M3.setConn('connected');
  const ride = async (w, sec) => { for (let i = 0; i < sec; i++) { await app.advance(1); if (w !== null) app.win.handleLine(S(typeof w === 'function' ? w(i) : w)); } app.M3.render(); };
  await ride(100, 2);
  return { app, $: app.$, pw: app.win.pw, ride };
}

(async function main() {
  {
    const { app, $, pw, ride } = await start();
    check('no FTP yet: no zone on Ride, and Track average is offered', $('zoneTile').hidden && $('zoneLine').hidden && !$('pwStart').hidden && $('pwRun').hidden, app.M3.state.s && app.M3.state.s.flagStr);
    $('pwStart').click();
    await ride(200, 60);
    check('a minute at 200 W', !$('pwRun').hidden && $('pwStart').hidden && $('pwAvg').textContent === '200' && /^1:00 · 19:00 to go$/.test($('pwTime').textContent), $('pwAvg').textContent + ' ' + $('pwTime').textContent);
    await ride(0, 20);
    check('coasting counts', $('pwAvg').textContent === '150', $('pwAvg').textContent);
    $('pwStop').click();
    check('Stop: the average, and too short for an FTP', !$('pwSheet').hidden && $('pwT').textContent === 'Average 150 W' && /1:20/.test($('pwS').textContent) && /Ride 20 minutes/.test($('pwS').textContent) && $('pwUse').hidden, $('pwT').textContent + ' ' + $('pwS').textContent);
    await ride(200, 20);
    check('the sheet stays as it was at Stop', $('pwT').textContent === 'Average 150 W');
    $('pwCarry').click();
    check('Carry on: nothing was lost', $('pwSheet').hidden && pw.run.w.length === 100 && $('pwAvg').textContent === '160', pw.run.w.length + ' ' + $('pwAvg').textContent);
    $('pwStop').click(); $('pwClose').click();
    check('Done: back to the start', $('pwSheet').hidden && $('pwRun').hidden && !$('pwStart').hidden && !app.store['m3bridge.power'] && !pw.ftp);
    check('no page errors (short ride)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
  }
  let kept;
  {
    const { app, $, pw, ride } = await start();
    $('pwStart').click();
    await ride(100, 300); await ride(200, 600);
    app.win.pwSave();
    kept = Object.assign({}, app.store);
    await ride(200, 600); await ride(100, 100);
    $('pwStop').click();
    check('a longer ride: its average, the best 20 minutes, and 95% of that', $('pwT').textContent === 'Average 175 W' && /best 20 minutes were 200 W/.test($('pwS').textContent) && /FTP 190 W/.test($('pwS').textContent), $('pwT').textContent + ' ' + $('pwS').textContent);
    $('pwUse').click();
    await ride(150, 1);
    check('the FTP is kept and the zone shows', pw.ftp === 190 && JSON.parse(app.store['m3bridge.ftp']).w === 190 && !$('zoneTile').hidden && $('zone').textContent === '3' && $('zoneW').textContent === '144–171 W', $('zone').textContent + ' ' + $('zoneW').textContent);
    const z = [[104, 1], [105, 1], [106, 2], [142, 2], [143, 2], [144, 3], [171, 3], [172, 4], [200, 4], [201, 5], [228, 5], [229, 6], [285, 6], [286, 7]];
    check('zone edges at FTP 190', z.every(([w, k]) => app.win.powerZoneOf(w, 190) === k), z.map(([w]) => app.win.powerZoneOf(w, 190)).join());
    await ride(0, 1);
    check('not pedalling: no zone', $('zone').textContent === '--');
    check('no page errors (test)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
  }
  {
    const { $, pw, ride } = await start();
    $('pwStart').click();
    await ride(200, 600); await ride(null, 30); await ride(200, 580);
    $('pwStop').click();
    check('30 s without readings: left out, said, and still an FTP', $('pwT').textContent === 'Average 200 W' && /0:(29|30) had no reading/.test($('pwS').textContent) && !$('pwUse').hidden, $('pwS').textContent);
    $('pwClose').click();
    $('pwStart').click();
    await ride(200, 600); await ride(null, 200); await ride(200, 400);
    $('pwStop').click();
    check('minutes missing: an average, no FTP', $('pwT').textContent === 'Average 200 W' && $('pwUse').hidden && /Too many/.test($('pwS').textContent), $('pwS').textContent);
    $('pwClose').click();
    $('pwStart').click();
    await ride(200, 1193);
    $('pwStop').click();
    check('stopped a few seconds early: still the test', !$('pwUse').hidden && /FTP 190/.test($('pwS').textContent));
    $('pwClose').click();
    check('Done without using it leaves the zones off', !pw.ftp && $('zoneTile').hidden);
    $('zonesRow').click();
    $('pwFtp').value = '9'; $('pwFtpForm')._l.submit.forEach((f) => f({ preventDefault() {} }));
    check('a nonsense FTP is refused', !pw.ftp);
    $('pwFtp').value = '210'; $('pwFtpForm')._l.submit.forEach((f) => f({ preventDefault() {} }));
    check('an FTP typed by hand', pw.ftp === 210 && /up to 116 W/.test($('pwZones').innerHTML) && $('zonesRowS').textContent === 'FTP 210 W', $('zonesRowS').textContent);
    $('pwOff').click();
    check('zones off again', !pw.ftp && $('zoneTile').hidden);
  }
  {
    const r = JSON.parse(kept['m3bridge.power']);
    check('the ride is kept on the phone as it goes', r.w.length === 900 && !r.stop, r.w.length);
    const reload = async (gap) => {        // the page opens again, gap seconds after the last reading
      const now = (await start()).app.win.Date.now();
      return start({ 'm3bridge.power': JSON.stringify(Object.assign({}, r, { t0: now - (r.w.length - 1 + gap) * 1000 })) });
    };
    let a = await reload(30);
    await a.ride(200, 270);
    check('reloaded after 30 s: it carries on, with a hole', !a.$('pwRun').hidden && a.$('pwSheet').hidden && a.pw.run.w.length > 1195 && a.pw.run.w.filter((x) => x === null).length >= 26, a.pw.run.w.length + ' ' + a.pw.run.w.filter((x) => x === null).length);
    a.$('pwStop').click();
    check('... and the average is still right', a.$('pwT').textContent === 'Average 174 W' || a.$('pwT').textContent === 'Average 175 W', a.$('pwT').textContent);
    a = await reload(3600);
    check('opened an hour later: it ended where the readings did', !a.$('pwSheet').hidden && a.$('pwT').textContent === 'Average 167 W' && a.$('pwCarry').hidden, a.$('pwT').textContent + ' ' + a.$('pwS').textContent);
    a = await start({ 'm3bridge.power': '{"t0":1', 'm3bridge.ftp': '{"w":"x"}' });
    check('damaged notes are ignored', a.app.errors.length === 0 && !a.pw.run && !a.pw.ftp);
  }
  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
