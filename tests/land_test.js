// v54 Land screen: one map for Area, Distance (A to B by tap or typed lat/long) and Point (coordinates under the crosshair).
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const m = html.match(/\/\/ <MATH>([\s\S]*?)\/\/ <\/MATH>/)[1];
const f = new Function(m + ';return{geoDist,geoBear,dmsStr,parseLatLon}')();
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const near = (a, b, t) => Math.abs(a - b) <= t;
// maths
ok(near(f.geoDist({ lat: 11.05, lon: 76.07 }, { lat: 11.051, lon: 76.07 }), 110.6, 0.3), '0.001 deg of latitude at 11 N is about 110.6 m');
ok(near(f.geoDist({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }), 111195, 400), '1 deg of longitude on the equator is about 111 km');
ok(near(f.geoDist({ lat: 11, lon: 76 }, { lat: 12, lon: 77 }), 155300, 600), 'long distance (over 50 km) uses the great circle');
ok(near(f.geoBear({ lat: 11, lon: 76 }, { lat: 11.01, lon: 76 }), 0, 0.01) && near(f.geoBear({ lat: 11, lon: 76 }, { lat: 11, lon: 76.01 }), 90, 0.01), 'bearing north 0, east 90');
ok(f.dmsStr(11.051055, 'N', 'S') === '11°03′03.8″ N' && f.dmsStr(-0.5, 'N', 'S') === '0°30′00.0″ S', 'degrees, minutes, seconds');
const p1 = f.parseLatLon('11.0510, 76.0712'), p2 = f.parseLatLon('11°03\'03.8"N 76°04\'16.4"E'), p3 = f.parseLatLon('91, 76');
ok(p1 && p1.lat === 11.051 && p1.lon === 76.0712 && p2 && near(p2.lat, 11.051056, 1e-5) && near(p2.lon, 76.071222, 1e-5) && p3 === null, 'reads decimal and degree-minute-second coordinates');
// browser
const tile = fs.readFileSync(TH.fixture('tile.png'));
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(8849);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route('**/server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: tile }));
  await ctx.addInitScript(() => { localStorage.setItem('lm.map.v1', JSON.stringify({ lat: 11.05, lon: 76.07, zoom: 18 })); localStorage.setItem('lm.backupask.v1', String(Date.now())); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8849/'); await page.waitForTimeout(400);
  ok(/Land/.test(await page.innerText('nav button[data-tab=map]')), 'bottom bar says Land');
  await page.click('#bNewPlot'); await page.waitForSelector('#lmode');
  ok(await page.$eval('nav button.on', e => e.dataset.tab) === 'map' && await page.isVisible('#mGps') && await page.isVisible('#lWalk') && await page.isVisible('#lPlan'), 'Measure land opens the Land screen with GPS corner, Walk and Sketch / tape');
  const bb = await page.locator('#mapc').boundingBox(), at = (x, y) => page.mouse.click(bb.x + x, bb.y + y);
  for (const [x, y] of [[110, 200], [260, 190], [270, 330], [120, 340]]) { await at(x, y); await page.waitForTimeout(120); }
  ok(/cent/.test(await page.innerText('#mpanel')) && /GPS corner 5/.test(await page.innerText('#mGps')), 'Area: 4 taps give an area');
  await page.click('#lPlan'); await page.waitForSelector('#sheet button[data-m=sk]'); ok(true, 'Sketch / tape opens the plan ways'); await page.click('#npX');
  // Distance
  await page.click('#lmode [data-lm=dist]'); await page.waitForSelector('#ldAa');
  await at(110, 200); await page.waitForTimeout(150);
  ok(await page.inputValue('#ldAa') !== '' && await page.inputValue('#ldBa') === '', 'Distance: a tap on a plot corner sets point A (corners are not grabbed)');
  await page.fill('#ldAa', '11.05'); await page.fill('#ldAo', '76.07'); await page.dispatchEvent('#ldAo', 'change');
  await page.fill('#ldBa', '11.051'); await page.fill('#ldBo', '76.07'); await page.dispatchEvent('#ldBo', 'change'); await page.waitForTimeout(200);
  ok(/^110\.6 m$/.test(await page.innerText('#ldV')) && /bearing 0° N/.test(await page.innerText('#ldS')) && /363 ft/.test(await page.innerText('#ldS')), 'typed A and B: ' + await page.innerText('#ldV') + ' ' + await page.innerText('#ldS'));
  await page.click('#ldSw'); await page.waitForTimeout(100); ok(/bearing 180° S/.test(await page.innerText('#ldS')), 'swap turns the bearing round');
  await page.waitForTimeout(900); const keep = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.map.v1')).dist); ok(keep && keep.a && keep.b, 'A and B are remembered');
  await page.click('#ldClr'); await page.waitForTimeout(100); ok(/--/.test(await page.innerText('#ldV')), 'Clear empties them');
  // Point
  await page.click('#lmode [data-lm=point]'); await page.waitForSelector('#lpC');
  const c0 = await page.innerText('#lpC'); ok(/^\d+\.\d{6}, \d+\.\d{6}$/.test(c0) && /N/.test(await page.innerText('#lpD')), 'Point shows decimal and degree coordinates: ' + c0);
  await at(80, 120); await page.waitForTimeout(250); ok(await page.innerText('#lpC') !== c0, 'tap the map: the crosshair point moves there');
  await page.click('#lpCopy'); await page.waitForTimeout(200);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => '')); ok(clip === await page.innerText('#lpC'), 'Copy puts the coordinates on the clipboard');
  const n0 = (await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).corners.length));
  await page.click('#lpUse'); await page.waitForTimeout(250);
  ok((await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).corners.length)) === n0 + 1 && await page.$eval('#lmode .on', e => e.dataset.lm) === 'area', 'Use as corner adds it to the plot and goes back to Area');
  await page.screenshot({ path: TH.shot('land.png') });
  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; srv.close(); process.exit(1); });
