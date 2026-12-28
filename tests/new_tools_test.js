// More Measure tools: prayer times, angle, count, stopwatch/tally, metal, steps, ruler, clear height steps.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const m = html.match(/\/\/ <MATH>([\s\S]*?)\/\/ <\/MATH>/)[1];
const f = new Function(m + ';return{prayerTimes,angle3,stepFeed,stepNew,otsu,blobCount,metalLevel}')();
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const hm = (h) => { const x = Math.round(h * 60); return Math.floor(x / 60) + ':' + ('0' + (x % 60)).slice(-2); };
// prayer times, Malappuram 30 Nov 2026
const r = f.prayerTimes(2026, 11, 30, 11.05, 76.07, 5.5);
console.log('INFO prayer', Object.keys(r).map(k => k + ' ' + hm(r[k])).join(', '));
ok(r.fajr > 5.0 && r.fajr < 5.5 && r.sunrise > 6.2 && r.sunrise < 6.7 && r.dhuhr > 12.1 && r.dhuhr < 12.35 && r.asr > 15.2 && r.asr < 15.8 && r.maghrib > 17.7 && r.maghrib < 18.2 && r.isha > 18.8 && r.isha < 19.4, 'prayer times for Malappuram are in the right range');
ok(r.fajr < r.sunrise && r.sunrise < r.dhuhr && r.dhuhr < r.asr && r.asr < r.maghrib && r.maghrib < r.isha, 'prayer times are in order');
const r2 = f.prayerTimes(2026, 11, 30, 11.05, 76.07, 5.5, { asr: 2 }); ok(r2.asr > r.asr, 'Hanafi Asr is later');
const rl = f.prayerTimes(2026, 6, 21, 51.5, -0.13, 1); console.log('INFO london june', Object.keys(rl).map(k => k + ' ' + hm(rl[k])).join(', '));
ok(Math.abs(rl.dhuhr - 13.0) < 0.1 && rl.sunrise > 4.5 && rl.sunrise < 5.2, 'London midsummer: noon about 13:00, sunrise about 4:45');
// angle
ok(Math.abs(f.angle3({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }) - 90) < 1e-9 && Math.abs(f.angle3({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 }) - 45) < 1e-9, 'angle3 90 and 45');
// steps: 2 Hz walking, 10 s at 50 Hz
const S = f.stepNew(); for (let i = 0; i < 500; i++) { const t = i * 20; f.stepFeed(S, 0, 0, 9.81 + 3 * Math.sin(2 * Math.PI * 2 * t / 1000), t); }
ok(S.n >= 18 && S.n <= 22, 'step counter: 20 steps in 10 s, got ' + S.n);
const S2 = f.stepNew(); for (let i = 0; i < 500; i++) { const t = i * 20; f.stepFeed(S2, 0.05 * Math.sin(i), 0, 9.81, t); }
ok(S2.n === 0, 'step counter: no steps when still');
// blob count
const W = 200, H = 150, g = new Uint8Array(W * H).fill(230);
const dot = (cx, cy, rad) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) g[y * W + x] = 30; };
[[30, 30], [90, 35], [150, 30], [40, 100], [110, 105], [165, 100]].forEach(p => dot(p[0], p[1], 12));
ok(f.blobCount(g, W, H).count === 6, 'blob count: 6 separate dots');
dot(60, 70, 12); dot(76, 70, 12);
ok(f.blobCount(g, W, H).count === 8, 'blob count: two touching dots count as 2, total 8, got ' + f.blobCount(g, W, H).count);
ok(/Strong/.test(f.metalLevel(60)) && /Nothing/.test(f.metalLevel(1)), 'metal levels');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(8821);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: false, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8821/'); await page.waitForTimeout(500); await TH.moreTools(page);
  const tiles = await page.$$eval('button[data-mt]', a => a.map(x => x.dataset.mt));
  ok(['prayer', 'angle', 'clock', 'count', 'metal', 'steps', 'ruler'].every(t => tiles.includes(t)), 'Home has the new tiles'); ok(!tiles.includes('plumb'), 'no separate Plumb tile (Level has Phone upright)');
  const close = async () => { await page.evaluate(() => { const x = document.querySelector('#tlX,#tnOk'); if (x) x.click(); }); await page.waitForTimeout(300); };
  // prayer
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 11.05, longitude: 76.07 } }); });
  await page.click('button[data-mt=prayer]'); await page.waitForTimeout(400);
  let t = await page.innerText('#sheet'); ok(/Fajr/.test(t) && /Maghrib/.test(t) && /(AM|PM)/.test(t) && /\(next\)/.test(t) || /Isha/.test(t), 'prayer sheet lists times: ' + t.replace(/\s+/g, ' ').slice(0, 120));
  await page.click('#prA'); await page.waitForTimeout(100); ok(/Hanafi/.test(await page.innerText('#prA')), 'Asr toggle works');
  await close();
  // plumb
  await TH.sensorTap(page, 'button[data-mt=level]'); await page.waitForTimeout(200); await page.click('#lvU'); await page.waitForTimeout(300); ok(/Plumb/.test(await page.innerText('#sheet')), 'plumb tile opens the upright level'); await close();
  // angle with a photo
  await page.click('button[data-mt=angle]'); await page.waitForTimeout(200);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#anP')]); await fc.setFiles(TH.root + '/tests/fixtures/angle.png'); await page.waitForTimeout(500);
  ok(/90\.0/.test(await page.innerText('#anN')), 'angle starts at 90: ' + await page.innerText('#anN'));
  const bb = await page.locator('#anC').boundingBox();
  await page.mouse.move(bb.x + bb.width * .75, bb.y + bb.height * .5); await page.mouse.down(); await page.mouse.move(bb.x + bb.width * .5 + (bb.height * .3), bb.y + bb.height * .5 - bb.height * .3 * 1); await page.mouse.up(); await page.waitForTimeout(200);
  const av = parseFloat(await page.innerText('#anN')); ok(av > 40 && av < 80, 'dragging a dot changes the angle: ' + av); await close();
  // count
  await page.click('button[data-mt=count]'); await page.waitForTimeout(200);
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ctP')]); await fc2.setFiles(TH.root + '/tests/fixtures/count7.png'); await page.waitForTimeout(700);
  ok(/^7 objects/.test(await page.innerText('#ctN')), 'photo has 7 dots: ' + await page.innerText('#ctN'));
  const cb = await page.locator('#ctC').boundingBox(); await page.mouse.click(cb.x + cb.width * 0.95, cb.y + cb.height * 0.95); await page.waitForTimeout(100);
  ok(/^8 objects/.test(await page.innerText('#ctN')), 'tap adds one by hand'); await close();
  // stopwatch + timer + tally
  await page.click('button[data-mt=clock]'); await page.waitForTimeout(200);
  await page.click('#ckGo'); await page.waitForTimeout(700); await page.click('#ckGo');
  const sw = await page.innerText('#ckN'); ok(/^00:00\.[5-9]\d$/.test(sw) || /^00:01\.0\d$/.test(sw), 'stopwatch about 0.7 s: ' + sw);
  await page.click('#ckLap'); ok(/Lap 1/.test(await page.innerText('#ckL')), 'lap listed');
  await page.click('#ckT'); await page.waitForTimeout(150); await page.fill('#ckM', '0.05'); await page.click('#ckGo'); await page.waitForTimeout(3600);
  ok(/Time is up/.test(await page.innerText('#ckL')), 'timer finishes');
  await page.click('#ckC'); await page.waitForTimeout(150); await page.click('#ckRs'); for (let i = 0; i < 3; i++) await page.click('#ckP');
  ok((await page.innerText('#ckN')).trim() === '3', 'tally 3'); await page.click('#ckMn'); ok((await page.innerText('#ckN')).trim() === '2', 'tally minus'); await close();
  // metal: no sensor in this browser -> says so
  await page.click('button[data-mt=metal]'); await page.waitForTimeout(300);
  t = await page.innerText('#sheet'); ok(/not available/.test(t) && /SM-S911B/.test(t), 'metal: says not available with phone model'); await close();
  // steps: fake motion at 2 Hz
  await page.click('button[data-mt=steps]'); await page.waitForTimeout(200);
  await page.evaluate(() => new Promise(res => { const t0 = performance.now(), iv = setInterval(() => { const t = performance.now() - t0; const e = new Event('devicemotion'); e.accelerationIncludingGravity = { x: 0, y: 0, z: 9.81 + 3 * Math.sin(2 * Math.PI * 2 * t / 1000) }; window.dispatchEvent(e); if (t > 5000) { clearInterval(iv); res(); } }, 10); }));
  const sn = parseInt(await page.innerText('#stN')); ok(sn >= 8 && sn <= 12, 'steps in 5 s at 2 Hz: ' + sn);
  await page.fill('#stW', '7'); await page.click('#stK'); await page.waitForTimeout(100);
  const sl = parseFloat(await page.inputValue('#stL')); ok(Math.abs(sl - 7 / sn) < 0.02, 'calibration sets step length: ' + sl); await close();
  // ruler
  await page.click('button[data-mt=ruler]'); await page.waitForTimeout(300);
  ok(await page.locator('#rl line').count() > 100 && /cm/.test(await page.innerText('#rl')), 'ruler draws ticks');
  await page.click('#rlC'); await page.fill('#rlS', '8'); await page.click('#rlO'); await page.waitForTimeout(200);
  const lines = await page.$$eval('#rl line', a => a.slice(0, 12).map(l => +l.getAttribute('y1')));
  ok(Math.abs(lines[10] - 80) < 1, 'ruler tick 10 mm is 80 px after calibration to 8 px/mm: ' + lines[10]); await page.click('#rlX');
  // height tool steps
  await TH.sensorTap(page, 'button[data-mt=height]'); await page.waitForTimeout(400);
  t = await page.innerText('#sheet'); ok(/Step 1/.test(t) && /Step 2/.test(t) && /Step 3/.test(t) && /bottom/i.test(t), 'height tool shows clear steps');
  await page.fill('#htD', '20'); await page.waitForTimeout(100); ok(/distance 20 m/.test(await page.innerText('#htR')), 'height: distance step ticks');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); srv.close();
})();
