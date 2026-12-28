// Review of 2026-12-26: off-path note, #M on "Moved the bridge?", slow recording downloads.
//   node review_2026_12_26.js [--page <index.html>]
'use strict';
const path = require('path');
const { loadApp, readLog } = require(process.env.HARNESS || path.join(__dirname, 'harness.js'));
const pi = process.argv.indexOf('--page');
const page = pi > 0 ? path.resolve(process.argv[pi + 1]) : undefined;
let bad = 0;
const apps = [], load = (o) => { const a = loadApp(o); apps.push(a); return a; };
const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok || x === undefined ? '' : '  (' + x + ')')); if (!ok) bad++; };
const S = (cal, step, flags, pass, flow) => `S,11,34.0,100,70.0,${cal},${step},0,9.6,${flags},0,B,0,${pass},${flow},6`;
const idle = S(0, 0, 'VTR', '-', 0), off = S(0, 0, 'VTRH', '-', 0);
const ut = (i) => [(-13 + 5 * i).toFixed(1), '-50.0', '-200.0'].join(',');

async function hub(act) {   // a calibrated bridge, Setup's hub, one of its rows
  const a = load({ page }); a.connect(); await a.feed(1, idle);
  await a.feed(1.1, 'E,ok,v3.5');
  a.win.showView('cal'); a.win.render(); await a.advance(0.2);
  for (let i = 1; i <= 25; i++) a.M3.handleLine(`Q,${i},${ut(i)}`);
  for (let i = 23; i >= 2; i--) a.M3.handleLine(`Q,down,${i},${ut(i - 0.3)}`);
  await a.feed(2, 'Q,end,120.0,5.0,3'); await a.feed(2.1, 'F,end,0'); await a.feed(2.2, idle);
  a.win.setupHubAct(act); return a;
}
const tail = (a) => a.commands().map((c) => c.cmd).filter((c) => c === '#M' || c === 'c').join(' ');

(async () => {
  let a = load({ page }); a.connect(); await a.feed(1, idle); await a.feed(2, off);
  const n = () => a.$('gearNote').textContent;
  check('off path: "holding" at first', /^Holding last good reading/.test(n()), n());
  await a.feed(3, off); await a.feed(4, off); await a.feed(4.6, off);
  check('off path over 2.5 s: no longer says holding', /may be off/.test(n()) && !/^Hold/.test(a.$('chipHText').textContent), n());
  await a.feed(5, idle); check('back on the path: no note', n() === '', n());
  await a.feed(6, off); check('off again: holding first again', /^Holding/.test(n()), n());

  a = await hub('moved'); a.$('suStart').click(); await a.advance(0.3); check('moved: nothing sent before Next', tail(a) === '', tail(a));
  a.$('placeNext').click(); await a.advance(0.3); check('moved: #M then c', tail(a) === '#M c', tail(a));
  a = await hub('again'); a.$('suStart').click(); await a.advance(0.3);   // (the same spot: no spot check, straight to the pedalling)
  check('same spot: c only, without the spot check', tail(a) === 'c' && !a.M3.state.place && a.$('calPlace').hidden, tail(a));
  a = await hub('moved'); a.$('suBackHome').click(); a.win.setupHubAct('again'); a.$('suStart').click(); await a.advance(0.3);
  check('moved, backed out, then same spot: c only', tail(a) === 'c', tail(a));

  // stopped before the first point: nothing was saved, so nothing is said to be under Saved runs
  a = await hub('again'); a.$('suStart').click(); await a.advance(0.3);
  await a.feed(4, S(3, 0, 'VTR', 'u', 2)); await a.feed(5, 'A,cancelled by user'); await a.advance(0.2);
  check('stopped before the first point: "Nothing changed", no saved run', a.$('toast').textContent === 'Stopped. Nothing changed.' && !a.M3.state.result.recordId, a.$('toast').textContent);
  a = load({ page }); a.connect(); await a.feed(1, S(3, 0, 'VTR', 'u', 2)); await a.feed(2, S(1, 0, 'VTR', 'u', 4));
  await a.feed(3, `C,1,${ut(1)}`); await a.feed(3.1, S(1, 1, 'VTR', 'u', 4)); await a.feed(4, 'A,cancelled by user'); await a.advance(0.2);
  check('stopped after a point: it is under Saved runs', /under Saved runs/.test(a.$('toast').textContent) && !!a.M3.state.result.recordId, a.$('toast').textContent);

  for (const ms of [30, 180, 400]) {   // time per 20-byte piece; 180 was measured from the Windows PC
    a = load({ page }); a.connect(); let t = 1, sum = 0; const N = 600; await a.feed(t, idle);
    a.win.requestDump(); await a.feed(t += 0.1, `Y,begin,${N},40,0`);
    for (let i = 0; i < N; i++) { sum += -2728; const l = `D,-136,-503,-2089,${i % 99},40`; t += Math.ceil((l.length + 1) / 20) * ms / 1000; await a.feed(t, l); }
    await a.feed(t += 0.1, `Y,end,${N},${((sum % 65536) + 65536) % 65536}`);
    check(`recording download at ${ms} ms a piece completes`, a.M3.diag.phase === 'done', a.M3.diag.phase + ' ' + a.M3.diag.msg);
  }
  a = load({ page }); a.connect(); await a.feed(1, idle); a.win.requestDump(); await a.feed(1.1, 'Y,begin,600,40,0'); await a.feed(1.2, 'D,1,2,3,4,40');
  await a.advance(12); check('a download that really stops is still reported', a.M3.diag.phase === 'incomplete', a.M3.diag.phase);
  // #13: "Waiting for the bridge" during flash saves, in the rider's own first v3.3 calibration
  a = load({ page }); a.connect();
  const L = readLog(path.join(__dirname, '..', '..', 'logs', '2026-10-17_v3_3_cal.log'));
  let t = L[0][0], shown = 0, was = false;
  for (const [ts, l] of L) {
    while (t + 0.25 < ts) { t += 0.25; await a.advance(Math.max(0, t - a.t())); const w = !a.$('calWait').hidden; if (w && !was) shown++; was = w; }
    await a.feed(ts, l);
  }
  check('#13 replay: the waiting note shows at most twice (it was 9 times)', shown <= 2, shown);
  a = load({ page }); a.connect(); await a.feed(1, S(1, 9, 'VTR', 'u', 4)); await a.advance(3);
  check('#13 a bridge that goes quiet while waiting is still reported after 2.5 s', !a.$('calWait').hidden);
  const errs = apps.reduce((l, x) => l.concat(x.errors), []); check('no page errors', !errs.length, errs.join('; '));
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
