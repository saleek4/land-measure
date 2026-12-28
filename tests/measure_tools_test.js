// Measure tools: maths, and the "this phone cannot do it" messages.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const m = html.match(/\/\/ <MATH>([\s\S]*?)\/\/ <\/MATH>/)[1];
const f = new Function(m + ';return{pressDiff,compassHeading,compassName,qibla,tiltFlat,slopeInfo,heightFromTilts,soundDb,lightLabel}')();
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const n = (a, b, t) => Math.abs(a - b) <= (t || 1e-6);
ok(n(f.compassHeading(0, 0, 0), 0), 'flat, alpha 0 = North');
ok(n(f.compassHeading(90, 0, 0), 270), 'flat, alpha 90 = West');
ok(n(f.compassHeading(180, 0, 0), 180), 'flat, alpha 180 = South');
ok(n(f.compassHeading(0, 90, 0), 0), 'upright, camera to North');
ok(n(f.compassHeading(270, 90, 0), 90, 1e-6), 'upright, alpha 270 = camera to East');
const ql=f.qibla(51.5074,-0.1278);ok(n(ql.b,118.99,0.6)&&n(ql.km,4790,60),'Qibla from London about 119 deg: '+ql.b.toFixed(1)+' '+ql.km.toFixed(0));ok(n(f.qibla(40.7128,-74.006).b,58.5,0.7),'Qibla from New York about 58 deg');ok(f.qibla(11.05,76.07).b>285&&f.qibla(11.05,76.07).b<305,'Qibla from Malappuram is about 295 (north-west)');
ok(f.compassName(0) === 'N' && f.compassName(90) === 'E' && f.compassName(225) === 'SW' && f.compassName(359) === 'N', 'compass names');
ok(n(f.tiltFlat(0, 0).total, 0) && n(f.tiltFlat(30, 0).total, 30, 1e-6), 'flat tilt total');
ok(n(f.slopeInfo(45).pct, 100, 1e-6) && n(f.slopeInfo(0).pct, 0), 'slope % from degrees');
const h = f.heightFromTilts(20, 30, -5); ok(n(h.h, 20 * (Math.tan(Math.PI / 6) + Math.tan(5 * Math.PI / 180)), 1e-9) && h.err > 0, 'height from two tilts');
ok(n(f.heightFromTilts(10, 45, 0).h, 10, 1e-9), 'tree: 45 deg at 10 m = 10 m');
ok(n(f.soundDb(1), 0) && n(f.soundDb(0.1), -20), 'dB from rms');
ok(f.lightLabel(0) === 'Dark' && f.lightLabel(20000) === 'Daylight / sun', 'light labels');
ok(n(f.pressDiff(1013.25, 1013.25), 0) && Math.abs(f.pressDiff(1013.25, 1012.25) - 8.3) < 0.3, 'pressure: 1 hPa drop is about 8.3 m higher');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(8820);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8820/'); await page.waitForTimeout(500); await TH.moreTools(page);
  const tiles = await page.$$eval('button[data-mt]', a => a.map(x => x.dataset.mt));
  ok(['land', 'ar', 'compass', 'level', 'height', 'gps', 'sound', 'light', 'baro'].every(t => tiles.includes(t)), 'Home has all measure tiles: ' + tiles.join(','));
  await page.click('button[data-mt=baro]'); await page.waitForTimeout(200);
  let t = await page.innerText('#sheet');
  ok(/not available/.test(t) && /SM-S911B/.test(t), 'barometer: says not available and shows the phone model');
  await page.click('#tnOk');
  await page.click('button[data-mt=light]'); await page.waitForTimeout(300);
  t = await page.innerText('#sheet'); ok(/Light meter is not available/.test(t), 'light meter: not available message'); await page.click('#tnOk');
  // compass with a fake sensor event
  await TH.sensorTap(page, 'button[data-mt=compass]'); await page.waitForTimeout(300);
  await page.evaluate(() => { const e = new Event('deviceorientationabsolute'); e.alpha = 90; e.beta = 0; e.gamma = 0; e.absolute = true; window.dispatchEvent(e); const e2 = new Event('deviceorientation'); e2.alpha = 90; e2.beta = 0; e2.gamma = 0; e2.absolute = true; window.dispatchEvent(e2); });
  await page.waitForTimeout(200);
  ok(/270/.test(await page.innerText('#cpN')) && /W/.test(await page.innerText('#cpN')), 'compass shows 270 W');
  await page.click('#tlX');
  // level: flat, tilt 3 deg
  await TH.sensorTap(page, 'button[data-mt=level]'); await page.waitForTimeout(300);
  await page.evaluate(() => { for (const ty of ['deviceorientationabsolute', 'deviceorientation']) { const e = new Event(ty); e.alpha = 0; e.beta = 3; e.gamma = 0; window.dispatchEvent(e); } });
  await page.waitForTimeout(200);
  ok(/3\.0/.test(await page.innerText('#lvN')) && /5\.2 %/.test(await page.innerText('#lvS')), 'level: 3 deg = 5.2 % slope');
  await page.click('#lvZ'); await page.evaluate(() => { for (const ty of ['deviceorientationabsolute', 'deviceorientation']) { const e = new Event(ty); e.alpha = 0; e.beta = 3; e.gamma = 0; window.dispatchEvent(e); } }); await page.waitForTimeout(200);
  ok(/0\.0/.test(await page.innerText('#lvN')), 'zero set makes it 0');
  await page.click('#lvX').catch(() => {}); await page.click('#tlX');
  // Qibla marker on the compass (fake location)
  await page.evaluate(() => { const x = document.querySelector('#tlX'); if (x) x.click(); }); await page.waitForTimeout(500);
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 11.05, longitude: 76.07 } }); });
  await TH.sensorTap(page, 'button[data-mt=compass]'); await page.waitForTimeout(300);
  await page.click('#cpQb'); await page.waitForTimeout(200);
  ok(/Qibla \d+/.test(await page.innerText('#cpQt')) && (await page.getAttribute('#cpQ', 'transform')).startsWith('rotate('), 'compass shows the Qibla direction and green dot');
  await page.click('#tlX'); await page.waitForTimeout(300);
  // no motion sensor at all: message after timeout
  await page.click('button[data-mt=compass]'); await page.waitForTimeout(3000);
  ok(/not available/.test(await page.innerText('#sheet')), 'no sensor data: compass says not available');
  // native Android with a fake Sensors plugin
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await c2.addInitScript(() => { window.__sl = []; window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener: () => Promise.resolve({ remove() {} }) },
    Gnss: { start: () => Promise.resolve(), stop: () => Promise.resolve(), addListener: (n, f) => { window.__gl = f; return Promise.resolve({ remove() {} }); } },
    Sensors: { has: (o) => Promise.resolve({ ok: o.name !== 'light' }), start: (o) => { window.__started = (window.__started || []).concat(o.name); return Promise.resolve(); }, stop: (o) => { window.__stopped = (window.__stopped || []).concat(o.name); return Promise.resolve(); },
      addListener: (n, f) => { window.__sl.push(f); return Promise.resolve({ remove() { window.__removed = (window.__removed || 0) + 1; } }); } } } }; });
  const p2 = await c2.newPage(); const e2 = []; p2.on('pageerror', e => e2.push(String(e)));
  await p2.goto('http://localhost:8820/'); await p2.waitForTimeout(500); await TH.moreTools(p2);
  await p2.click('button[data-mt=baro]'); await p2.waitForTimeout(300);
  await p2.evaluate(() => window.__sl.forEach(f => f({ name: 'pressure', value: 1000.00 }))); await p2.waitForTimeout(100);
  await p2.click('#brZ');
  await p2.evaluate(() => { for (let i = 0; i < 40; i++) window.__sl.forEach(f => f({ name: 'pressure', value: 999.0 })); }); await p2.waitForTimeout(100);
  const bt = await p2.innerText('#brM'); const bv = parseFloat((bt.match(/(-?\d+\.\d+) m/) || [])[1]);
  ok(Math.abs(bv - 8.4) < 0.6, 'barometer shows about 8.4 m after a 1 hPa drop: ' + bt);
  // known height: type 100 m now, then pressure falls 1 hPa -> about 108 m
  await p2.evaluate(() => { for (let i = 0; i < 40; i++) window.__sl.forEach(f => f({ name: 'pressure', value: 1000.0 })); }); await p2.waitForTimeout(100);
  await p2.fill('#brK', '100'); await p2.click('#brKo');
  await p2.evaluate(() => { for (let i = 0; i < 40; i++) window.__sl.forEach(f => f({ name: 'pressure', value: 999.0 })); }); await p2.waitForTimeout(100);
  const kt = await p2.innerText('#brM'); const kv = parseFloat((kt.match(/Height now: (-?\d+\.\d+) m/) || [])[1]);
  ok(Math.abs(kv - 108.4) < 0.8, 'known height 100 m + 1 hPa drop shows about 108 m: ' + kt);
  // GPS average: fake geolocation, fast clock
  await p2.evaluate(() => { let t = Date.now(); Date.now = () => (t += 4000); let cb; navigator.geolocation.watchPosition = (f) => { cb = f; let n = 0; const iv = setInterval(() => { f({ coords: { altitude: 50 + (n % 2), altitudeAccuracy: 5, accuracy: 5 } }); n++; if (n > 12) clearInterval(iv); }, 20); return 7; }; navigator.geolocation.clearWatch = () => {}; });
  await p2.click('#brG'); await p2.waitForTimeout(800);
  const gt = await p2.innerText('#brM'); const gv = parseFloat((gt.match(/Height now: (-?\d+\.\d+) m/) || [])[1]);
  ok(Math.abs(gv - 50.5) < 1, 'GPS average gives about 50.5 m start: ' + gt);
  // GPS chip: dual-frequency detection (fake Gnss plugin)
  await p2.click('#tlX'); await p2.waitForTimeout(100);
  await p2.evaluate(() => { navigator.geolocation.watchPosition = () => 1; navigator.geolocation.clearWatch = () => {}; });
  await p2.click('button[data-mt=gps]'); await p2.waitForTimeout(300);
  await p2.evaluate(() => window.__gl({ total: 30, used: 18, l1: 25, l5: 9, l5used: 7, known: 30 })); await p2.waitForTimeout(100);
  ok(/Dual-frequency/.test(await p2.innerText('#gsG')) && /9 satellites on L5/.test(await p2.innerText('#gsG')), 'GPS chip says dual-frequency with L5 count');
  await p2.evaluate(() => window.__gl({ total: 30, used: 18, l1: 25, l5: 0, l5used: 0, known: 30 })); await p2.waitForTimeout(100);
  ok(/Single-frequency/.test(await p2.innerText('#gsG')), 'GPS chip says single-frequency when no L5');
  await p2.click('#tlX'); await p2.waitForTimeout(100);
  ok((await p2.evaluate(() => window.__stopped || [])).includes('pressure') && (await p2.evaluate(() => window.__removed || 0)) >= 1, 'closing the barometer stops the sensor');
  await p2.click('button[data-mt=light]'); await p2.waitForTimeout(300);
  ok(/no light sensor/.test(await p2.innerText('#sheet')) && /Phone:/.test(await p2.innerText('#sheet')), 'phone without a light sensor says so');
  ok(e2.length === 0, 'no page errors (native)');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); srv.close();
})();
