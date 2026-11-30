// Measure tools: maths, and the "this phone cannot do it" messages.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const m = html.match(/\/\/ <MATH>([\s\S]*?)\/\/ <\/MATH>/)[1];
const f = new Function(m + ';return{compassHeading,compassName,tiltFlat,slopeInfo,heightFromTilts,soundDb,lightLabel}')();
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const n = (a, b, t) => Math.abs(a - b) <= (t || 1e-6);
ok(n(f.compassHeading(0, 0, 0), 0), 'flat, alpha 0 = North');
ok(n(f.compassHeading(90, 0, 0), 270), 'flat, alpha 90 = West');
ok(n(f.compassHeading(180, 0, 0), 180), 'flat, alpha 180 = South');
ok(n(f.compassHeading(0, 90, 0), 0), 'upright, camera to North');
ok(n(f.compassHeading(270, 90, 0), 90, 1e-6), 'upright, alpha 270 = camera to East');
ok(f.compassName(0) === 'N' && f.compassName(90) === 'E' && f.compassName(225) === 'SW' && f.compassName(359) === 'N', 'compass names');
ok(n(f.tiltFlat(0, 0).total, 0) && n(f.tiltFlat(30, 0).total, 30, 1e-6), 'flat tilt total');
ok(n(f.slopeInfo(45).pct, 100, 1e-6) && n(f.slopeInfo(0).pct, 0), 'slope % from degrees');
const h = f.heightFromTilts(20, 30, -5); ok(n(h.h, 20 * (Math.tan(Math.PI / 6) + Math.tan(5 * Math.PI / 180)), 1e-9) && h.err > 0, 'height from two tilts');
ok(n(f.heightFromTilts(10, 45, 0).h, 10, 1e-9), 'tree: 45 deg at 10 m = 10 m');
ok(n(f.soundDb(1), 0) && n(f.soundDb(0.1), -20), 'dB from rms');
ok(f.lightLabel(0) === 'Dark' && f.lightLabel(20000) === 'Daylight / sun', 'light labels');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(8820);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8820/'); await page.waitForTimeout(500);
  const tiles = await page.$$eval('button[data-mt]', a => a.map(x => x.dataset.mt));
  ok(['land', 'ar', 'compass', 'level', 'slope', 'height', 'gps', 'sound', 'light', 'baro'].every(t => tiles.includes(t)), 'Home has all measure tiles: ' + tiles.join(','));
  await page.click('button[data-mt=baro]'); await page.waitForTimeout(200);
  let t = await page.innerText('#sheet');
  ok(/not available/.test(t) && /SM-S911B/.test(t), 'barometer: says not available and shows the phone model');
  await page.click('#tnOk');
  await page.click('button[data-mt=light]'); await page.waitForTimeout(300);
  t = await page.innerText('#sheet'); ok(/Light meter is not available/.test(t), 'light meter: not available message'); await page.click('#tnOk');
  // compass with a fake sensor event
  await page.click('button[data-mt=compass]'); await page.waitForTimeout(300);
  await page.evaluate(() => { const e = new Event('deviceorientationabsolute'); e.alpha = 90; e.beta = 0; e.gamma = 0; e.absolute = true; window.dispatchEvent(e); const e2 = new Event('deviceorientation'); e2.alpha = 90; e2.beta = 0; e2.gamma = 0; e2.absolute = true; window.dispatchEvent(e2); });
  await page.waitForTimeout(200);
  ok(/270/.test(await page.innerText('#cpN')) && /W/.test(await page.innerText('#cpN')), 'compass shows 270 W');
  await page.click('#tlX');
  // level: flat, tilt 3 deg
  await page.click('button[data-mt=level]'); await page.waitForTimeout(300);
  await page.evaluate(() => { for (const ty of ['deviceorientationabsolute', 'deviceorientation']) { const e = new Event(ty); e.alpha = 0; e.beta = 3; e.gamma = 0; window.dispatchEvent(e); } });
  await page.waitForTimeout(200);
  ok(/3\.0/.test(await page.innerText('#lvN')) && /5\.2 %/.test(await page.innerText('#lvS')), 'level: 3 deg = 5.2 % slope');
  await page.click('#lvZ'); await page.evaluate(() => { for (const ty of ['deviceorientationabsolute', 'deviceorientation']) { const e = new Event(ty); e.alpha = 0; e.beta = 3; e.gamma = 0; window.dispatchEvent(e); } }); await page.waitForTimeout(200);
  ok(/0\.0/.test(await page.innerText('#lvN')), 'zero set makes it 0');
  await page.click('#lvX').catch(() => {}); await page.click('#tlX');
  // no motion sensor at all: message after timeout
  await page.click('button[data-mt=compass]'); await page.waitForTimeout(3000);
  ok(/not available/.test(await page.innerText('#sheet')), 'no sensor data: compass says not available');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); srv.close();
})();
