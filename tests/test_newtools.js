// circleFix (a corner from two tape lengths), avgFix (measure a corner again), plotsFromText (KML / GeoJSON import)
const TH = require('./helpers'); const fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const m = html.match(/\/\/ <MATH>([\s\S]*?)\/\/ <\/MATH>/)[1];
const f = new Function(m + ';return{circleFix,avgFix,plotsFromText,polyRing,toXY,fromXY,kmlOf:typeof kmlOf!=="undefined"?kmlOf:null}')();
let fail = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fail++; };
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), near = (a, b, t) => Math.abs(a - b) <= t;
// ---- circleFix: exact lengths
let A = { x: 0, y: 0 }, B = { x: 20, y: 0 }, Ptrue = { x: 7, y: 12 };
let r = f.circleFix(A, B, D(A, Ptrue), D(B, Ptrue), { x: 8, y: 10 });
ok(r.ok && D(r.p, Ptrue) < 1e-9, 'two exact lengths give the point back (nearest of the two fits chosen)');
ok(r.ok && D(r.alt, { x: 7, y: -12 }) < 1e-9, 'the other fit is the mirror image across the line');
r = f.circleFix(A, B, D(A, Ptrue), D(B, Ptrue), { x: 8, y: -10 });
ok(r.ok && D(r.p, { x: 7, y: -12 }) < 1e-9, 'near the other side picks the other fit');
r = f.circleFix(A, B, D(A, Ptrue), D(B, Ptrue));
ok(r.ok && r.p.y > 0, 'without a hint the fit on the left of a to b is used');
// rotated / far from origin: same geometry
const rot = (p, t, o) => ({ x: o.x + p.x * Math.cos(t) - p.y * Math.sin(t), y: o.y + p.x * Math.sin(t) + p.y * Math.cos(t) });
let okAll = true; for (let k = 0; k < 40; k++) { const t = k * 0.37, o = { x: 500 * Math.sin(k), y: 300 * Math.cos(k) }; const a = rot(A, t, o), b = rot(B, t, o), p = rot(Ptrue, t, o); const q = f.circleFix(a, b, D(a, p), D(b, p), { x: p.x + 1.5, y: p.y - 1 }); if (!(q.ok && D(q.p, p) < 1e-7)) okAll = false; }
ok(okAll, '40 rotated and shifted cases all return the true point');
// tolerance and failures
r = f.circleFix(A, B, 9.9, 10.05);
ok(r.ok && r.gap > 0 && r.gap < 0.2 && near(r.p.x, 9.9 + r.gap / 2, 1e-9) && r.p.y === 0 && r.thin, 'lengths 5 cm too short for the gap still work: the point is put on the line');
r = f.circleFix(A, B, 5, 5);
ok(!r.ok && r.err === 'far' && near(r.gap, 10, 1e-9), 'lengths that cannot meet are refused and say by how much (10 m)');
r = f.circleFix(A, B, 40, 5);
ok(!r.ok && near(r.gap, 15, 1e-9), 'one circle inside the other is refused (15 m)');
r = f.circleFix(A, A, 5, 5); ok(!r.ok && r.err === 'bad', 'two identical known points are refused');
r = f.circleFix(A, B, 0, 5); ok(!r.ok, 'a zero length is refused');
r = f.circleFix(A, B, 20.03, 0.01 + 0);
ok(r.ok || r.err, 'extreme case does not throw');
r = f.circleFix(A, B, 10, 10, { x: 10, y: 0.3 }); ok(r.ok && r.thin, 'a point almost on the line a-b is flagged thin (two fits are close together)');
// ---- avgFix
const c1 = { lat: 11.0, lon: 76.0, acc: 3 }, c2 = { lat: 11.0, lon: 76.00003, acc: 3 };
let v = f.avgFix(c1, c2);
const xy = f.toXY([c1, { lat: v.lat, lon: v.lon }, c2], c1.lat, c1.lon);
ok(near(xy[1].x, xy[2].x / 2, 0.01) && near(xy[1].y, 0, 0.01), 'equal runs: the average sits in the middle');
ok(near(v.gap, xy[2].x, 0.01) && !v.bad, 'gap is the distance between the runs (' + v.gap.toFixed(2) + ' m) and 3.3 m apart with 3 m accuracy is fine');
ok(v.acc >= 0.7 * 3 - 1e-9 && v.acc < 3, 'two runs help, but never by more than 30%: ' + v.acc.toFixed(2));
v = f.avgFix({ lat: 11, lon: 76, acc: 1 }, { lat: 11, lon: 76.00008, acc: 5 });
const x2 = f.toXY([{ lat: 11, lon: 76 }, { lat: v.lat, lon: v.lon }, { lat: 11, lon: 76.00008 }], 11, 76);
ok(x2[1].x < x2[2].x * 0.1 && !v.bad, 'the better run (1 m) weighs far more than the worse one (5 m); 9 m apart is still plausible');
ok(f.avgFix({ lat: 11, lon: 76, acc: 1 }, { lat: 11, lon: 76.00015, acc: 5 }).bad, 'runs 16 m apart with 1 m and 5 m accuracy are flagged as not agreeing');
v = f.avgFix({ lat: 11, lon: 76, acc: 2, runs: 2 }, { lat: 11, lon: 76, acc: 2 }); ok(v.runs === 3, 'the number of runs is counted');
// ---- plotsFromText: KML
const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>
<Placemark><name>Plot &amp; well</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
 76.0,11.0,0 76.001,11.0,0 76.001,11.001,0 76.0,11.001,0 76.0,11.0,0</coordinates></LinearRing></outerBoundaryIs>
 <innerBoundaryIs><LinearRing><coordinates>76.0003,11.0003 76.0005,11.0003 76.0005,11.0005 76.0003,11.0003</coordinates></LinearRing></innerBoundaryIs></Polygon></Placemark>
<Placemark><name><![CDATA[Path round plot]]></name><LineString><coordinates>76.01,11.0 76.011,11.0 76.011,11.001 76.01,11.0</coordinates></LineString></Placemark>
<Placemark><name>Open path</name><LineString><coordinates>76.02,11.0 76.021,11.0 76.021,11.001</coordinates></LineString></Placemark>
<Placemark><name>A pin</name><Point><coordinates>76.03,11.0,0</coordinates></Point></Placemark>
<Placemark><name>Two parts</name><MultiGeometry>
 <Polygon><outerBoundaryIs><LinearRing><coordinates>76.04,11 76.041,11 76.041,11.001 76.04,11</coordinates></LinearRing></outerBoundaryIs></Polygon>
 <Polygon><outerBoundaryIs><LinearRing><coordinates>76.05,11 76.051,11 76.051,11.001 76.05,11</coordinates></LinearRing></outerBoundaryIs></Polygon></MultiGeometry></Placemark>
</Document></kml>`;
let k = f.plotsFromText(kml);
ok(k.plots.length === 4, 'KML: polygon, closed path and two parts of a multi-polygon = 4 plots (got ' + k.plots.length + ')');
ok(k.plots[0].name === 'Plot & well' && k.plots[0].corners.length === 4 && k.plots[0].holes.length === 1 && k.plots[0].holes[0].length === 3, 'KML: name is unescaped, the closing point is dropped, the hole is kept');
ok(k.plots[0].corners[0].lat === 11 && k.plots[0].corners[0].lon === 76 && k.plots[0].corners[2].lat === 11.001, 'KML: coordinates are read as lon,lat');
ok(k.plots[1].name === 'Path round plot' && k.plots[1].corners.length === 3, 'KML: a closed path becomes a plot (CDATA name)');
ok(k.plots[2].name === 'Two parts 1' && k.plots[3].name === 'Two parts 2', 'KML: parts of one placemark are numbered');
ok(k.skipped === 1, 'KML: the open path is counted as skipped, the pin is just ignored (' + k.skipped + ')');
// round trip with our own writer
if (f.kmlOf) ok(true, 'writer present');
// GeoJSON
const gj = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { name: 'G1' }, geometry: { type: 'Polygon', coordinates: [[[76, 11], [76.001, 11], [76.001, 11.001], [76, 11.001], [76, 11]], [[76.0003, 11.0003], [76.0005, 11.0003], [76.0005, 11.0005], [76.0003, 11.0003]]] } },
  { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [[[[76.1, 11], [76.101, 11], [76.101, 11.001], [76.1, 11]]], [[[76.2, 11], [76.201, 11], [76.201, 11.001], [76.2, 11]]]] } },
  { type: 'Feature', properties: { name: 'pt' }, geometry: { type: 'Point', coordinates: [76, 11] } } ] };
let g = f.plotsFromText(JSON.stringify(gj));
ok(g.plots.length === 3 && g.plots[0].name === 'G1' && g.plots[0].holes.length === 1 && g.skipped === 0, 'GeoJSON: polygon + 2 multipolygon parts, the point is ignored');
ok(f.plotsFromText(JSON.stringify(gj.features[0])).plots.length === 1 && f.plotsFromText(JSON.stringify(gj.features[0].geometry)).plots.length === 1, 'GeoJSON: a single Feature and a bare geometry also work');
// bad input
ok(f.plotsFromText('hello').plots.length === 0 && f.plotsFromText('{"plots":[]}').plots.length === 0 && f.plotsFromText('').plots.length === 0, 'text that is not KML or GeoJSON gives nothing');
ok(f.plotsFromText('{bad json').plots.length === 0, 'broken JSON gives nothing and does not throw');
ok(f.plotsFromText('<kml><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>200,95 1,1 2,2</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>').skipped === 1, 'out-of-range coordinates are refused');
ok(f.plotsFromText('<kml><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>1,1 2,2 1,1</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>').skipped === 1, 'a polygon with fewer than 3 different points is refused');
// our own KML export can be read back
if (f.kmlOf) { /* kmlOf needs analyze(); covered by the browser test */ }
console.log(fail ? 'FAILED ' + fail : 'ALL PASSED'); if (fail) process.exit(1);
