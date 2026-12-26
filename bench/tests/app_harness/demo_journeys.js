// The two journeys as a rider goes through them, with the simulator (review of 2026-12-26, second round):
// setup (one start page, the sweep by taps on the circle, 'Gear 7 of 24', taps while measuring, the lines
// about the console's lag, Finish coming down, the hub in place of the resume card) and Improve (one pass up
// the lever, no cards, the page's own tap for a neighbour, Undo, x), then Refine with a v3.6 bridge.
// Usage: node bench/tests/app_harness/demo_journeys.js   (exit 1 on failure)
'use strict';
const { loadApp } = require('./harness');

let fail = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  (' + detail + ')' : ''));
  if (!ok) fail++;
}
function open(search, store) {
  const app = loadApp({ search });
  if (store) Object.assign(app.store, store);
  const st = app.M3.state, $ = app.$;
  const until = async (cond, sec, step) => { for (let t = 0; t < sec; t += step || 0.1) { if (cond()) return true; await app.advance(step || 0.1); } return cond(); };
  const sent = () => [...$('log').childNodes].map((n) => n.textContent).filter((t) => /> /.test(t)).map((t) => t.replace(/^.*?> /, ''));
  const count = (c) => sent().filter((x) => x === c).length;
  // tap once the simulated rider is there; again if the bridge refused
  const tapTo = async (cond) => { for (let i = 0; i < 6 && !cond(); i++) { await until(() => st.discTap || cond(), 6); if (cond()) break; await app.advance(2.6); $('disc').click(); await until(() => cond() || !!st.pressRefused, 8); } return cond(); };
  return { app, st, $, until, sent, count, tapTo };
}

(async function main() {
  // ---------------------------------------------------------------- setup, first run
  let store;
  {
    const { app, st, $, until, sent, count, tapTo } = open('?demo=1&fast=1&uncal=1');
    app.M3.demoConnect(); await until(() => st.captureMode === 'press', 6);
    app.win.showView('cal'); app.M3.render();
    check('first run: one start page, then the spot check', !$('setupIntro').hidden && !$('suNotNow').hidden);
    $('suStart').click(); await app.advance(1);
    check('the spot check doesn\'t warn before the lever has moved', !!st.place && !/closer to the magnets/.test($('placeVt').textContent), $('placeVt').textContent);
    $('placeNext').click(); await until(() => st.s.cal === 3, 5); await app.advance(0.3);
    check('while it learns, the lever goes to the bottom, where the sweep starts (#4)', /all the way down/.test($('calSub').textContent), $('calSub').textContent);
    await until(() => st.s.cal === 4, 30); await app.advance(0.3);
    $('btnConfirm').click();
    await until(() => st.s.pass === 'su', 20); await app.advance(0.5);
    check('the sweep: the circle is the button, no Next', st.discTap && $('discTurns').textContent === 'Tap at top' && $('confirmBtns').hidden, $('discTurns').textContent);
    let n0 = count('n');
    $('disc').click(); $('disc').click(); $('disc').click();
    check('...three quick taps at the top are one', count('n') === n0 + 1, count('n') - n0);
    await until(() => st.s.pass === 'sd', 5); await app.advance(1.7);
    check('...then the bottom', st.discTap && $('discTurns').textContent === 'Tap at bottom', $('discTurns').textContent);
    $('disc').click();
    await until(() => st.s.flow === 4 && st.s.cal === 1, 8); await app.advance(0.5);
    check('part 2: the card that explains the taps (this phone hasn\'t done it yet)', !$('chapterCard').hidden);
    $('chapterGo').click();
    await app.advance(2); $('disc').click(); await until(() => st.s.flags.I, 5);
    n0 = count('n');
    $('disc').click(); await app.advance(0.7); $('disc').click();
    check('taps while it measures are ignored (they started the measurement again)', count('n') === n0 && !st.discTap, count('n') - n0);
    await until(() => st.points.length === 1, 10); await app.advance(3);
    check('"Gear 2 of 24"', $('calCount').textContent === 'Gear 2 of 24', $('calCount').textContent);
    check('a low gear says you may stop to shift', /Stop pedalling to shift/.test($('stopNote').textContent) && !$('stopNote').hidden);
    await tapTo(() => st.points.length === 2); await tapTo(() => st.points.length === 3); await tapTo(() => st.points.length === 4); await app.advance(1.5);
    check('...then nothing extra', $('stopNote').hidden, $('stopNote').textContent);
    for (let g = 5; g <= 11; g++) await tapTo(() => st.points.length >= g);
    await app.advance(1.5);
    check('a middle gear says how to undo going past it', !$('stopNote').hidden && $('stopNote').textContent === 'Went past 12? Back down to 11, then slowly up.', $('stopNote').textContent);
    for (let g = 12; g <= 24; g++) await tapTo(() => st.points.length >= g);
    await until(() => st.upSaved, 10); await app.advance(1);
    check('the checkpoint', !$('upSaved').hidden);
    $('upContinue').click(); await until(() => st.s.pass === 'd' && st.s.cal === 1, 5); await app.advance(0.5);
    check('coming down: "22 gears to go", and it says the console changes later', $('calCount').textContent === '22 gears to go' && /changes later/.test($('stopNote').textContent),
      $('calCount').textContent + ' / ' + $('stopNote').textContent);
    for (let k = 1; k <= 8; k++) await tapTo(() => st.downPoints.length >= k);
    await app.advance(1.5);
    check('...a middle gear, the other way round', $('stopNote').textContent === 'Went past 14? Back up to 15, then slowly down.', $('stopNote').textContent);
    check('the top bar says Finish', $('topX').classList.contains('fin') && /are kept/.test($('topX').getAttribute('aria-label')), $('topX').getAttribute('aria-label'));
    $('topX').click(); await app.advance(1);
    check('...one tap doesn\'t end it', st.s.cal === 1 && count('s') === 0);
    $('topX').click(); await until(() => st.s.cal === 0, 8); await app.advance(6);
    check('...two do, saved (s, not x): the gear list', count('s') === 1 && count('x') === 0 && st.downPoints.length === 8 && !!st.gearList, st.downPoints.length + ' down points');
    $('glFinish').click(); app.win.showView('cal'); app.M3.render(); await app.advance(1);
    check('the hub offers to carry on from the next gear', !$('gearList').hidden && /Carry on down from gear 14/.test($('glMore').textContent) && /down to gear 15/.test($('glStatus').textContent),
      $('glStatus').textContent + ' / ' + $('glMore').textContent);
    app.win.setupHubAct('down'); await until(() => st.s.pass === 'd' && st.s.cal === 1, 5);
    check('...and does (#D), at gear 14', count('#D') === 1 && st.s.step === 14, 'step ' + st.s.step);
    check('no page errors (setup)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
    store = Object.assign({}, app.store);
  }
  // ---------------------------------------------------------------- calibrate again, same phone
  {
    const { app, st, $, until, count } = open('?demo=1&fast=1', store);
    app.M3.demoConnect(); await until(() => st.captureMode === 'press', 6);
    app.win.showView('cal'); app.M3.render(); await until(() => st.homeRead && !$('gearList').hidden, 15);
    app.win.setupHubAct('again');
    check('Calibrate again: says what stays', /stays until part 2/.test($('suPlanP').textContent) && !$('suBackHome').hidden && $('suNotNow').hidden, $('suPlanP').textContent);
    $('suStart').click(); await app.advance(0.5);
    check('...no spot check', !st.place && count('v') === 0 && count('c') === 1);
    await until(() => st.s.cal === 4, 30); await app.advance(0.3); $('btnConfirm').click();
    await until(() => st.s.pass === 'su', 20); await app.advance(1.6); $('disc').click();
    await until(() => st.s.pass === 'sd', 5); await app.advance(1.6); $('disc').click();
    await until(() => st.s.flow === 4 && st.s.cal === 1, 8); await app.advance(0.5);
    check('...straight to gear 1, no card (this phone knows the taps)', $('chapterCard').hidden && st.discTap);
    st.survey = { verdict: 'weak' }; app.M3.render();
    check('...but a weak sweep still shows it, with its warning', !$('chapterCard').hidden && !$('sweepWarn').hidden);
    check('no page errors (again)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
  }
  // ---------------------------------------------------------------- Improve, v3.5
  const flag = (pass, point) => ({ pass, point, reason: 'updown', gx: NaN, gy: NaN, gz: NaN });
  const hub = async (search) => {
    const h = open(search); h.app.M3.demoConnect(); await h.until(() => h.st.v35 && h.st.captureMode, 6);
    h.app.win.showView('cal'); h.app.M3.render(); await h.until(() => h.st.homeRead && !h.$('gearList').hidden, 15); return h;
  };
  {
    const { app, st, $, until, sent, tapTo } = await hub('?demo=1&fast=1&flags=u16,d11,u9');
    const redos = () => sent().filter((c) => /^#R/.test(c));
    app.win.setupHubAct('improve');
    await until(() => st.s.pass === 'g1', 5); await app.advance(0.3);
    check('Improve: the lowest gear first', redos().join() === '#R,g,9', redos().join());
    check('...one button under the circle: Skip', !$('fixLinks').hidden && !$('fixSkip').hidden && $('fixGuess').hidden);
    check('...no Undo at the first step', $('btnUndo').disabled === true && !$('btnUndo').hidden);
    await tapTo(() => st.s.pass === 'g2'); await app.advance(1.2);
    check('step 2 of a middle gear: how to undo going past it', /Went past 9\? Back down to 8/.test($('stopNote').textContent), $('stopNote').textContent);
    $('topUndo').click(); await until(() => st.s.pass === 'g1', 5);
    check('Undo goes back one step', st.s.pass === 'g1' && !$('btnUndo').hidden);
    let cards = 0; const watch = () => { if (!$('reviewCard').hidden) cards++; return false; };
    for (const p of ['g2', 'g3', 'g4']) await tapTo(() => st.s.pass === p);
    await app.advance(1.2);
    check('step 4: the console changes later on the way back', /changes later on the way back/.test($('stopNote').textContent), $('stopNote').textContent);
    let between = '';
    await tapTo(() => st.s.cal !== 1);
    const n0 = sent().filter((c) => c === 'n').length;
    await until(() => { watch(); if (/saved$/.test($('calHead').textContent) && /^Next/.test($('calSub').textContent)) between = $('calHead').textContent + ' / ' + $('calSub').textContent; return redos().length === 2 && st.s.pass === 'g2'; }, 20, 0.05);
    check('between gears the circle says so, no card', between === 'Gear 9 saved / Next: gear 10' && cards === 0, between + ', cards ' + cards);
    check('the next gear up: the page taps its first step', redos()[1] === '#R,g,10' && st.s.pass === 'g2' && sent().filter((c) => c === 'n').length === n0 + 1, redos().join(' ') + ' ' + st.s.pass);
    for (const p of ['g3', 'g4']) await tapTo(() => st.s.pass === p);
    await tapTo(() => st.s.cal !== 1); await until(() => redos().length === 3 && st.s.pass === 'g1', 20);
    await app.advance(0.4);
    check('the last gear: nothing under the circle, and not tapped by the page', redos()[2] === '#R,g,16' && $('fixLinks').hidden && !st.s.flags.I, redos().join(' '));
    $('topX').click(); await app.advance(1); $('topX').click();
    await until(() => !st.improving, 8); await app.advance(1);
    check('x: back on the hub with what was saved', !$('gearList').hidden && $('reviewCard').hidden && /Gears 9 and 10 are good now\. Gear 16 needs another look/.test($('glLead').textContent) && /16/.test($('glMore').textContent), $('glLead').textContent);
    check('no page errors (improve)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
  }
  {
    // the page's own tap refused: the circle asks, without "not there yet"
    const { app, st, $, until, sent } = await hub('?demo=1&fast=1');
    st.lastFlags = [flag('u', 10)]; app.M3.render();
    st.redoLast = { gear: 9, at: Date.now() * 0 + app.win.Date.now() };
    app.win.setupHubAct('improve'); await until(() => st.s.pass === 'g1' && st.s.flags.I, 6); await until(() => !st.s.flags.I, 8); await app.advance(0.5);
    check('the page\'s own tap refused: the circle just asks', st.s.pass === 'g1' && !st.pressRefused && $('calHead').textContent === 'Down into gear 9' && st.discTap, $('calHead').textContent + ' / ' + sent().slice(-2).join(' '));
    // a flagged neighbour isn't pulled into the pass
    st.review.items = st.review.items.concat([{ pass: 'u', point: 12, reason: 'updown', gear: 12 }, { pass: 'u', point: 14, reason: 'updown', gear: 14 }]); st.improveLast = 'g10';
    app.M3.handleLine('F,u,5,behind,1.0,2.0,3.0'); app.M3.handleLine('F,u,12,behind,1.0,2.0,3.0'); app.M3.handleLine('F,end,2');
    check('a gear the check flags on the way isn\'t added to the pass, and one that is good by now is left out', st.review.items.map((i) => i.pass + i.point).join() === 'u12' && st.lastFlags[0].point === 5, st.review.items.map((i) => i.pass + i.point).join());
  }
  // ---------------------------------------------------------------- a stubborn gear, and v3.6
  {
    const { app, st, $ } = await hub('?demo=1&fast=1');
    st.lastFlags = [flag('u', 12)]; st.redoCount = { 12: 2 }; app.win.openGearSheet(12);
    check('redone twice, still flagged: Keep it as it is comes first on its sheet', !$('gsKeep').hidden && /primary/.test($('gsKeep').className) && /secondary/.test($('gsRedo').className) && /Redone twice/.test($('gsVerdict').textContent), $('gsVerdict').textContent);
    $('gsKeep').click(); app.M3.render();
    check('...then Improve doesn\'t offer it', !/data-su="improve"/.test($('glMore').innerHTML));
  }
  for (const v of ['', '&v36=1']) {
    const { app, st, $, until, sent, tapTo } = await hub('?demo=1&fast=1' + v);
    const six = !!v;
    // gear 9 made very narrow
    const a = st.points.find((p) => p.point === 9), b = st.points.find((p) => p.point === 10); b.x = a.x + 0.1; b.y = a.y; b.z = a.z;
    check((six ? 'v3.6' : 'v3.5') + ': a very narrow gear is ' + (six ? 'left to the bridge' : 'marked unsure'), app.win.gearQuality()[9].level === (six ? 0 : 1) && st.v36 === six, app.win.gearQuality()[9].level);
    if (!six) { check('v3.5: no Refine', !/Refine/.test($('glMore').innerHTML)); continue; }
    app.M3.render();
    check('v3.6: Refine the middle gears, on a list with nothing to fix', /data-su="refine"/.test($('glMore').innerHTML) && /8, 10, 12 and 14/.test($('glMore').textContent), $('glMore').textContent);
    app.win.setupHubAct('refine');
    for (const g of [8, 10, 12, 14]) {
      await until(() => st.s.pass === 'g1' && st.s.step === g - 1, 20);
      for (const p of ['g2', 'g3', 'g4']) await tapTo(() => st.s.pass === p);
      await tapTo(() => st.s.cal !== 1);
    }
    await until(() => !st.improving, 15); await app.advance(1);
    check('...four gears, then the hub says they were averaged in', sent().filter((c) => /^#R/.test(c)).join(' ') === '#R,g,8 #R,g,10 #R,g,12 #R,g,14' &&
      /One more reading of gears 8, 10, 12 and 14, averaged in/.test($('glLead').textContent), $('glLead').textContent);
    check('...and next time others', app.win.refineGears().join() !== '8,10,12,14', app.win.refineGears().join());
    // a new calibration with v3.6: what the bridge stored (averages) is read back, and this run's file has it
    app.win.setupHubAct('again');
    check('v3.6, Calibrate again: says the readings are averaged', /averaged with what you have/.test($('suPlanP').textContent), $('suPlanP').textContent);
    $('suStart').click(); await until(() => st.s.cal === 4, 30); await app.advance(0.3); $('btnConfirm').click();
    await until(() => st.s.pass === 'su', 20); await app.advance(1.6); $('disc').click();
    await until(() => st.s.pass === 'sd', 5); await app.advance(1.6); $('disc').click();
    await until(() => !$('chapterCard').hidden, 8); $('chapterGo').click();
    for (let g = 1; g <= 24; g++) await tapTo(() => st.points.length >= g);
    const x12 = st.points.find((x) => x.point === 12).x;
    await until(() => st.upSaved, 10); await app.advance(1);
    let reads = 0; const ask = app.win.requestStoredCal;   // (a quiet k isn't in the Console log)
    app.win.requestStoredCal = function () { reads++; return ask.apply(this, arguments); };
    $('upLater').click(); await app.advance(1); app.win.showView('cal'); app.M3.render();
    await until(() => reads > 0 && st.homeRead && !st.q, 15); await app.advance(1);
    check('Later: the hub reads the averages (k), and offers the way down', reads === 1 && !$('gearList').hidden && /data-su="down"/.test($('glMore').innerHTML) && !!st.result, $('glMore').textContent.slice(0, 80));
    app.win.setupHubAct('down'); await until(() => st.s.pass === 'd' && st.s.cal === 1, 5);
    reads = 0;
    for (let p = 23; p >= 2; p--) await tapTo(() => st.downPoints.some((x) => x.point === p) || st.s.cal === 0);
    let flash = 0;
    await until(() => { if (st.s.cal === 0 && !st.gearList && (!$('gearList').hidden || !$('setupIntro').hidden)) flash++; return !!st.gearList; }, 20, 0.05);
    const rec = app.win.getCsv(st.result.recordId) || '', q12 = st.points.find((x) => x.point === 12);
    check('after the down pass: k, then the gear list, with nothing else in between', !!st.gearList && reads === 1 && flash === 0, 'reads ' + reads + ', flashes ' + flash);
    check('...and the saved file has the points that were read back, not the C lines', q12.x - x12 > 0.3 && st.points.length === 25 && st.downPoints.length === 22 && rec.includes('12,Gear 12,' + q12.x.toFixed(1)), (rec.match(/^12,.*$/m) || [''])[0]);
    st.pointStats = { u7: { w: 3, back: 1 } };
    check('v3.6: only the bridge\'s list colours the gears', app.win.gearQuality()[7].level === 0);
    st.lastFlags = [flag('u', 7)]; check('...and it does', app.win.gearQuality()[7].level === 2);
    check('no page errors (v3.6)', app.errors.length === 0, JSON.stringify(app.errors).slice(0, 300));
  }
  console.log(fail ? fail + ' failed' : 'all passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
