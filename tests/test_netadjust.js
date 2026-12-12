// netAdjust: GPS / map points + tape lengths fitted together
const TH = require('./helpers'); const fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const m = html.match(/\/\/ <MATH>([\s\S]*?)\/\/ <\/MATH>/)[1];
const f = new Function(m + ';return{netAdjust,polyArea}')();
let fail = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fail++; };
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// true plot: a 30 x 20 m rectangle with a slanted side, counter-clockwise
const T = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 32, y: 20 }, { x: 0, y: 20 }];
const trueA = Math.abs(f.polyArea(T));
const allLens = s => { const L = []; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; L.push({ a: i, b: j, d: D(T[i], T[j]), s }) } L.push({ a: 0, b: 2, d: D(T[0], T[2]), s }); return L };
// 1) exact tapes + noisy GPS (3 m): the area comes out near the true one, much better than the GPS-only area
let errG = 0, errF = 0, N = 40;
for (let t = 0; t < N; t++) {
  const g = T.map(p => ({ x: p.x + 3 * gauss(), y: p.y + 3 * gauss(), s: 3 }));
  errG += Math.abs(Math.abs(f.polyArea(g)) - trueA);
  const r = f.netAdjust(g, allLens(0.04)); errF += Math.abs(r.area - trueA);
}
ok(errF / N < 3 && errF / N < errG / N / 8, 'full tape + 3 m GPS: mean area error ' + (errF / N).toFixed(2) + ' sq m vs GPS only ' + (errG / N).toFixed(1));
// 2) the fitted shape keeps the taped lengths
let g = T.map(p => ({ x: p.x + 2.5 * gauss(), y: p.y + 2.5 * gauss(), s: 3 }));
let r = f.netAdjust(g, allLens(0.04));
ok([[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]].every(([a, b]) => Math.abs(D(r.P[a], r.P[b]) - D(T[a], T[b])) < 0.15), 'every taped length is kept within 15 cm');
ok(r.sigA < 3 && r.chi < 2, 'reported area error is small (' + r.sigA.toFixed(2) + ') and the fit is consistent (chi ' + r.chi.toFixed(2) + ')');
// 3) only some lengths: GPS fills the rest, and it still beats GPS alone
errG = 0; errF = 0;
for (let t = 0; t < N; t++) {
  const gg = T.map(p => ({ x: p.x + 3 * gauss(), y: p.y + 3 * gauss(), s: 3 }));
  const part = [{ a: 0, b: 1, d: D(T[0], T[1]), s: 0.04 }, { a: 1, b: 2, d: D(T[1], T[2]), s: 0.04 }, { a: 2, b: 3, d: D(T[2], T[3]), s: 0.04 }];
  errG += Math.abs(Math.abs(f.polyArea(gg)) - trueA); errF += Math.abs(f.netAdjust(gg, part).area - trueA);
}
ok(errF / N < errG / N, 'three of four sides taped: mean error ' + (errF / N).toFixed(1) + ' vs GPS only ' + (errG / N).toFixed(1));
// 4) a wrong tape number (30 m typed as 36 m) is flagged when there is a check length (second cross). With no spare length only the GPS can object.
const bad = allLens(0.04).concat([{ a: 1, b: 3, d: D(T[1], T[3]), s: 0.04 }]); bad[0].d = 36;
g = T.map(p => ({ x: p.x + 1 * gauss(), y: p.y + 1 * gauss(), s: 1.5 }));
r = f.netAdjust(g, bad);
const worst = r.obs.filter(o => o.kind === 'len').sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0];
ok(Math.abs(worst.z) > 3, 'with a check cross the biggest length misfit is flagged (z ' + worst.z.toFixed(1) + ', side ' + (worst.a + 1) + '-' + (worst.b + 1) + ')');
ok(r.chi > 2, 'overall misfit number is high when a length is wrong (chi ' + r.chi.toFixed(1) + ')');
const good = f.netAdjust(g, allLens(0.04).concat([{ a: 1, b: 3, d: D(T[1], T[3]), s: 0.04 }]));
ok(good.chi < 2 && Math.abs(good.area - trueA) < 3, 'the same points with right lengths and a check cross fit well (chi ' + good.chi.toFixed(2) + ')');
// 5) rotated and far from the origin gives the same area
const off = { x: 4000, y: -9000 }, c = Math.cos(1.1), s = Math.sin(1.1);
g = T.map(p => ({ x: off.x + p.x * c - p.y * s, y: off.y + p.x * s + p.y * c, s: 3 }));
r = f.netAdjust(g, allLens(0.04));
ok(Math.abs(r.area - trueA) < 0.5, 'a rotated shape far from the origin still fits (area ' + r.area.toFixed(2) + ' vs ' + trueA.toFixed(2) + ')');
// 6) clockwise corner order works too
const Tcw = T.slice().reverse(), Lcw = []; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; Lcw.push({ a: i, b: j, d: D(Tcw[i], Tcw[j]), s: 0.04 }) }
r = f.netAdjust(Tcw.map(p => ({ x: p.x + gauss(), y: p.y + gauss(), s: 3 })), Lcw.concat([{ a: 0, b: 2, d: D(Tcw[0], Tcw[2]), s: 0.04 }]));
ok(Math.abs(r.area - trueA) < 3 && r.sigA < 3, 'clockwise order: area ' + r.area.toFixed(1));
// 7) no lengths: the GPS shape comes back unchanged
g = T.map(p => ({ x: p.x + gauss(), y: p.y + gauss(), s: 2 })); r = f.netAdjust(g, []);
ok(Math.abs(r.area - Math.abs(f.polyArea(g))) < 1e-6, 'without lengths the fit is the GPS shape itself');
// 8) square corners (v56): an L-shaped room from its 6 sides only, drawn roughly, no crosses
const Lr = [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }, { x: 3, y: 5 }, { x: 3, y: 9 }, { x: 0, y: 9 }];
const LL = Lr.map((p, i) => ({ a: i, b: (i + 1) % 6, d: D(p, Lr[(i + 1) % 6]), s: 0.03 }));
const rough = Lr.map(p => ({ x: p.x * 1.1 + gauss() * 0.4, y: p.y * 0.95 + gauss() * 0.4 }));
const AA = Lr.map((p, i) => ({ v: i, p: (i + 5) % 6, q: (i + 1) % 6, s: 0.0175 }));
r = f.netAdjust(rough.map(p => ({ x: p.x, y: p.y, s: 1000 })), LL, rough, AA);
ok(Math.abs(r.area - 52) < 0.2 && r.sigA < 1, 'L-shaped room from sides + square corners: area ' + r.area.toFixed(2) + ' (true 52)');
const angs = r.obs.filter(o => o.kind === 'ang');
ok(angs.length === 6 && angs.every(o => Math.abs(o.got - 90) < 0.5), 'every corner comes out square');
console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
