// v3.7 with the simulator: "Has the bridge moved?" (B lines). The card on Ride, the quick check (lever down,
// 10 turns) with each way it can end, Setup's row, a moved bridge's way into a new calibration, damaged
// lines, a dropped link, and that a v3.6 bridge shows none of it.
// Usage: node bench/tests/app_harness/demo_v37_moved.js   (exit 1 on failure)
'use strict';
const { loadApp } = require('./harness');

let fail = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  (' + detail + ')' : ''));
  if (!ok) fail++;
}
async function start(q) {
  const app = loadApp({ search: '?demo=1&fast=1&' + q });
  const st = app.M3.state, $ = app.$;
  const until = async (cond, maxSec) => { for (let t = 0; t < maxSec; t += 0.25) { if (cond()) return true; await app.advance(0.25); } return cond(); };
  const sent = () => [...$('log').childNodes].map((n) => n.textContent).filter((t) => /> /.test(t)).map((t) => t.replace(/^.*?> /, ''));
  const hub = () => $('glMore').innerHTML;
  app.M3.demoConnect();
  await until(() => st.s && st.v35 && st.captureMode, 6);
  return { app, st, $, until, sent, hub, line: (l) => { app.win.handleLine(l); app.M3.render(); } };
}

(async function main() {
  {
    const { app, st, $, until, sent, hub } = await start('v37=1&moved=1');
    check('connecting asks where the check stands (#C)', await until(() => st.drift && st.drift.state === 'wait', 3) && sent().includes('#C'));
    check('nothing on Ride while all is well', $('driftCard').hidden && $('driftSheet').hidden);
    app.win.showView('cal');
    await until(() => !$('gearList').hidden && /data-su="drift"/.test(hub()), 10);
    check('Setup has the check in its list', /Check the bridge hasn’t moved/.test(hub()) && /also checks by itself/.test(hub()));
    app.win.showView('ride');
    check('the bridge asks: a card on Ride', await until(() => !$('driftCard').hidden, 60) && $('driftGo').textContent === 'Check now', $('driftCardT').textContent);
    $('driftNo').click();
    check('Later puts it away', $('driftCard').hidden);
    app.win.showView('cal'); app.M3.render();
    check('... and Setup puts it first', /btn primary big" type="button" data-su="drift"/.test(hub()));
    app.win.setupHubAct('drift');
    check('Check: the sheet, lever down, 0 of 10', !$('driftSheet').hidden && /all the way down/.test($('dsT').textContent) && $('dsN').textContent === '0' && sent().includes('#C,down'));
    check('the turns count up', await until(() => +$('dsN').textContent >= 4, 20), $('dsN').textContent);
    check('it ends: the bridge has moved', await until(() => st.driftRun && st.driftRun.phase === 'moved', 30) && $('dsMain').textContent === 'Calibrate again' && $('dsCount').hidden, $('dsT').textContent);
    $('dsClose').click();
    app.win.showView('ride'); app.M3.render();
    check('Not now: Ride says so', $('driftSheet').hidden && !$('driftCard').hidden && /has moved/.test($('driftCardT').textContent) && $('driftGo').textContent === 'Go to Setup');
    app.win.showView('cal'); app.M3.render();
    check('... and Setup leads with a new calibration, once', /btn primary big" type="button" data-su="moved"/.test(hub()) && hub().split('data-su="moved"').length === 2 && !/data-su="drift"/.test(hub()));
    app.win.showView('ride');
    $('driftGo').click();
    check('Go to Setup: "Start over in the new spot"', st.view === 'cal' && st.movedStart && !$('setupIntro').hidden && /new spot/.test($('suPlanT').textContent), $('suPlanT').textContent);
    check('no page errors (moved)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
  }
  {
    const { app, st, $, until, sent, line } = await start('v37=1&moved=0');
    await until(() => !$('driftCard').hidden, 60);
    $('driftGo').click();
    check('not moved: it says so, one button', await until(() => st.driftRun && st.driftRun.phase === 'ok', 30) && $('dsMain').hidden && $('dsClose').textContent === 'Done', $('dsT').textContent);
    $('dsClose').click();
    check('Done: nothing left on Ride', $('driftSheet').hidden && $('driftCard').hidden && st.drift.state === 'passed');
    app.win.startDriftCheck();
    await until(() => st.driftRun.n >= 2, 10);
    $('dsClose').click();
    await app.advance(1);
    check('Stop tells the bridge', sent().includes('#C,x') && !st.driftRun && $('driftSheet').hidden);
    line('B,down,go,3,0'); line('B,down,ok,10,0.3');
    check('late lines of a stopped check open nothing', !st.driftRun);
    const before = JSON.stringify(st.drift);
    ['B,good,1,2', 'B,nope,1,1,0,0,0,0,0,-', 'B,check,1,2,3.8,x,0.5,0.2,5.0,to', 'B,down,go,x,0', 'B,down,go', 'B,', 'B,lim,1,2'].forEach(line);
    check('damaged lines change nothing', JSON.stringify(st.drift) === before && !st.driftRun);
    line('B,lim,2.0,4.0,3.0,3.5,5.0');
    check('the limits are readable in the Console', [...$('log').childNodes].some((n) => /Moved-board limits: turn 2/.test(n.textContent)));
    app.win.startDriftCheck();
    await until(() => st.driftRun.n >= 1, 10);
    app.win.setConn('disconnected', 'gone');
    app.M3.render();
    check('a dropped link ends the check and says so', st.driftRun.phase === 'lost' && !st.v37 && /disconnected/.test($('dsT').textContent));
    $('dsClose').click();
    check('no page errors (not moved)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
  }
  {
    const { app, st, $, until } = await start('v37=1&moved=up');
    await until(() => !$('driftCard').hidden, 60);
    $('driftGo').click();
    check('lever not down: it asks for that', await until(() => st.driftRun && st.driftRun.phase === 'notdown', 30) && $('dsMain').textContent === 'Try again', $('dsT').textContent);
    $('dsMain').click();
    check('Try again starts from 0', $('dsN').textContent === '0' && !$('dsCount').hidden);
    check('... and passes', await until(() => st.driftRun && st.driftRun.phase === 'ok', 30));
    $('dsClose').click();
    app.win.startDriftCheck();
    app.win.handleLine('E,fail,busy calibrating');
    check('a refusal says why', st.driftRun.phase === 'refused' && /calibrating/.test($('dsS').textContent), $('dsS').textContent);
    check('no page errors (lever up)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
  }
  {
    const { app, st, $, sent, until, hub } = await start('v36=1');
    await app.advance(30);
    app.win.showView('cal');
    await until(() => !$('gearList').hidden, 10);
    check('a v3.6 bridge: never asked, nothing shown', !sent().some((t) => /^#C/.test(t)) && $('driftCard').hidden && !/data-su="drift"/.test(hub()) && /data-su="moved"/.test(hub()));
    check('no page errors (v3.6)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
  }
  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
