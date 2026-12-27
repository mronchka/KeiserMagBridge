// Rides recorded by themselves: when one starts, pauses, ends and carries on after a reload; what is written and exported;
// storage that refuses; and a phone that stays on the bike (reconnecting, the dark screen).
// The storage itself (IndexedDB) is replaced by a small stand-in here.
// Usage: node bench/tests/app_harness/demo_rides.js   (exit 1 on failure)
'use strict';
const { loadApp } = require('./harness');

let fail = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  (' + detail + ')' : ''));
  if (!ok) fail++;
}
const S = (w, cad, o) => { o = o || {}; return 'S,' + (o.gear || 8) + ',32.0,' + w + ',' + cad + ',' + (o.cal || 0) + ',0,0,' + (o.off || '0.4') + ',VB,0,' + (cad > 0 ? 'B' : '-') + ',0,-,0,6'; };
const clone = (x) => JSON.parse(JSON.stringify(x));

async function start(disk, store) {
  disk = disk || { rides: {}, parts: [], full: false };
  const app = loadApp({ search: '', store }), w = app.win;
  w.indexedDB = {};
  const no = () => Promise.reject({ name: 'QuotaExceededError', message: 'full' });
  Object.assign(w.rideDb, {
    open: async () => {}, list: async () => clone(Object.values(disk.rides)),
    add: (m, text) => { if (disk.full) return no(); disk.rides[m.id] = clone(m); if (text) disk.parts.push({ ride: m.id, text }); return Promise.resolve(); },
    text: async (id) => disk.parts.filter((p) => p.ride === id).map((p) => p.text).join(''),
    remove: async (id) => { delete disk.rides[id]; disk.parts = disk.parts.filter((p) => p.ride !== id); },
  });
  w.Blob = function (a) { this.text = a.join(''); };
  await w.ridesOpen();
  app.M3.setConn('connected');
  // sec seconds of status lines, 4 a second
  const ride = async (watts, cad, sec, o) => { for (let i = 0; i < sec * 4; i++) { await app.advance(0.25); w.handleLine(S(typeof watts === 'function' ? watts(i) : watts, cad, o)); } };
  return { app, w, $: app.$, rr: w.rr, ride, disk, rides: () => Object.values(disk.rides), text: () => disk.parts.map((p) => p.text).join('') };
}

(async function main() {
  let kept;
  {
    const a = await start();
    await a.ride(0, 0, 60);
    check('standing still records nothing', a.rides().length === 0 && !a.rr.ride);
    await a.ride(100, 60, 10); await a.ride(0, 0, 30);
    check('ten seconds of pedalling is not a ride', a.rides().length === 0 && !a.rr.ride);
    await a.ride((i) => 150 + (i >> 2) % 3, 80, 300);
    check('five minutes: one ride, written as it goes', a.rides().length === 1 && a.disk.parts.length >= 28, a.disk.parts.length + ' pieces');
    a.app.M3.render();
    check('Ride says so', !a.$('chipR').hidden && a.$('chipRText').textContent === 'Saving ride');
    const rows = a.text().split('\n').filter((l) => /^\d/.test(l));
    check('a line for each change, from the first pedal turn', rows.length > 270 && rows.length < 310 && /^0\.0,8,32\.0,15\d,80\.0,0\.4,VB,B$/.test(rows[0]), rows.length + ' ' + rows[0]);
    a.w.handleLine('B,good,1,3,0.4,1.1,-0.6,0.2,0.9,-');
    await a.ride(0, 0, 600);
    const n = a.text().split('\n').length;
    await a.ride(150, 80, 60);
    check('ten minutes off the bike: the same ride, and little written meanwhile', a.rides().length === 1 && n < 400, n);
    check('the moved-board numbers are in it', /#\d+\.\d,B,good,1,3,0\.4,1\.1,-0\.6,0\.2,0\.9,-\n/.test(a.text()));
    const m = a.rides()[0];
    check('its totals', Math.abs(m.pedal - 360) < 4 && Math.abs(a.w.rideWatts(m) - 151) <= 1, m.pedal.toFixed(1) + ' s ' + a.w.rideWatts(m) + ' W');
    a.w.handleLine(S(100, 80, { cal: 1 }));
    await a.ride(100, 80, 120, { cal: 1 });
    check('calibrating is not a ride', Math.abs(a.rr.ride.meta.pedal - 360) < 4);
    kept = clone(a.disk);
    await a.ride(0, 0, 1000);
    check('a quarter of an hour: it has ended', !a.rr.ride && a.$('chipR').hidden !== false);
    await a.ride(200, 90, 60);
    check('the next pedalling is a new ride', a.rides().length === 2);
    check('no page errors', a.app.errors.length === 0, JSON.stringify(a.app.errors.map(String)).slice(0, 300));

    // export
    let file = null;
    a.w.rideDownload = (f) => { file = f; };
    await a.ride(0, 0, 30);
    a.w.showView('rides');
    check('the Rides page lists both', /2 rides/.test(a.$('ridesInfo').textContent) && a.$('ridesDown').textContent === 'Download 2 new rides' && (a.$('ridesList').innerHTML.match(/data-ride-del/g) || []).length === 2, a.$('ridesInfo').textContent);
    a.$('ridesDown').click(); await a.app.advance(1);
    const body = file && file.blob.text;
    check('one file with every line of both, oldest first', !!body && (body.match(/^# ride: /gm) || []).length === 2 && body.indexOf(',15') < body.indexOf(',200,') &&
      body.split('\n').filter((l) => /^\d/.test(l)).length === a.text().split('\n').filter((l) => /^\d/.test(l)).length + a.rr.ride.lines.filter((l) => /^\d/.test(l)).length);
    check('then nothing is new, and nothing was removed', a.$('ridesDown').hidden && !a.$('ridesAll').hidden && a.rides().length === 2 && a.rides().every((r) => r.sent > 0));
    await a.ride(200, 90, 30);
    check('ridden on after the export: new again', a.rides().filter((r) => !r.sent).length === 1);
    a.$('ridesRec').click(); await a.app.advance(1);
    const parts = a.disk.parts.length;
    await a.ride(200, 90, 60);
    check('switched off: records nothing, and stays off', a.disk.parts.length === parts && a.app.store['m3bridge.rides'] === 'off');
  }
  {
    // the page is reloaded: the harness clock starts again at 1.8e12, so shift the kept ride to end 60 s before
    const shift = (gap) => { const d = clone(kept), m = Object.values(d.rides)[0], by = 1.8e12 - gap * 1000 - m.end; m.t0 += by; m.end += by; return d; };
    let a = await start(shift(60));
    await a.ride(150, 80, 60);
    check('reloaded within a minute: the same ride carries on', a.rides().length === 1 && a.rides()[0].pedal > 405 && /,reopened\n/.test(a.text()), a.rides()[0].pedal.toFixed(0));
    a = await start(shift(3600));
    await a.ride(150, 80, 60);
    check('opened an hour later: a new one', a.rides().length === 2);
  }
  {
    const a = await start();
    await a.ride(150, 80, 60);
    a.disk.full = true;
    await a.ride(150, 80, 120);
    a.app.M3.render();
    check('storage refuses: said on Ride and on the Rides page', a.$('chipRText').textContent === 'Ride not saved' && /full/.test(a.$('ridesErr').textContent), a.$('ridesErr').textContent);
    const before = a.rides().length;
    await a.ride(0, 0, 1000);
    a.disk.full = false;
    await a.app.advance(15);
    const t = a.text().split('\n').filter((l) => /^\d/.test(l) && /,B$/.test(l)).map((l) => parseFloat(l));
    check('room again: nothing was lost, nothing twice', before === 1 && !a.rr.err && t[t.length - 1] > 174 && t.every((x, i) => !i || x > t[i - 1] && x - t[i - 1] < 5.6), t.length + ' lines to ' + t[t.length - 1]);
  }
  {
    // the calibration in use is read once, quietly, and goes into the ride
    const a = await start();
    await a.ride(150, 80, 22);
    const asked = a.app.commands().filter((c) => c.cmd === 'k').length;
    for (let i = 1; i <= 25; i++) a.w.handleLine('Q,' + i + ',' + (i * 5) + '.0,1.0,2.0');
    a.w.handleLine('Q,end');
    await a.ride(150, 80, 30);
    check('the calibration goes into the ride, once', asked === 1 && a.app.commands().filter((c) => c.cmd === 'k').length === 1 && (a.text().match(/,calibration,u1=5\.0\/1\.0\/2\.0 u2=/g) || []).length === 1, asked + ' ' + a.text().split('\n').filter((l) => /calib/.test(l)).join().slice(0, 90));
  }
  {
    // stays on the bike
    const a = await start(null, { 'm3bridge.stay': 'on' });
    let tries = 0, answer = false;
    a.w.fakeDevice = { name: 'x', removeEventListener() {}, addEventListener() {}, gatt: { disconnect() {}, connect() { tries++; return answer ? Promise.resolve({ getPrimaryService: () => Promise.resolve({ getCharacteristic: () => Promise.resolve({ properties: {}, addEventListener() {}, removeEventListener() {}, startNotifications: () => Promise.resolve() }) }) }) : Promise.reject(new Error('gone')); } } };
    require('vm').runInContext('device = fakeDevice', a.w);
    await a.ride(150, 80, 30);
    a.w.onGattDisconnected();
    check('the link drops: it says it is trying again', /by itself/.test(a.$('connMsg').textContent), a.$('connMsg').textContent);
    await a.app.advance(120);
    check('it keeps trying, further apart', tries >= 4 && tries <= 7, tries);
    await a.app.advance(120);
    check('dark meanwhile', !a.$('darkScreen').hidden && a.$('darkText').textContent === 'Looking for the bridge');
    answer = true;
    await a.app.advance(31);
    check('the bridge is back: connected without a tap', a.app.M3.state.conn === 'connected');
    await a.ride(0, 0, 200);
    check('dark between rides', !a.$('darkScreen').hidden && /Pedal to record/.test(a.$('darkText').textContent));
    await a.ride(150, 80, 1);
    check('pedalling brings the page back', a.$('darkScreen').hidden);
    check('the gap is in the ride', a.rides().length === 1 && /,connection lost\n/.test(a.text()) && /,connected\n/.test(a.text() + a.rr.ride.lines.join('\n') + '\n'));
    const was = tries;
    a.w.disconnect();
    await a.app.advance(120);
    check('Disconnect means it: no more tries', tries === was && a.app.M3.state.conn === 'disconnected', tries - was);
    check('no page errors (stay)', a.app.errors.length === 0, JSON.stringify(a.app.errors.map(String)).slice(0, 300));
  }
  {
    const a = await start();
    let tries = 0;
    a.w.fakeDevice = { removeEventListener() {}, addEventListener() {}, gatt: { disconnect() {}, connect() { tries++; return Promise.reject(new Error('gone')); } } };
    require('vm').runInContext('device = fakeDevice', a.w);
    a.w.onGattDisconnected();
    await a.app.advance(300);
    check('any other phone: Tap Reconnect, as before, and never dark', tries === 0 && /Tap Reconnect/.test(a.$('connMsg').textContent) && a.$('darkScreen').hidden);
  }
  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
