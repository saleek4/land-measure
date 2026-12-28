const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs'), { execFileSync } = require('child_process');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(TH.root + '/index.html')); }).listen(8817);
const tile = fs.readFileSync(TH.fixture('tile.png'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const LAT0 = 11.05, LON0 = 76.07, mLat = 110574, mLon = 111320 * Math.cos(LAT0 * Math.PI / 180);
const toLL = ([x, y]) => ({ lat: LAT0 + y / mLat, lon: LON0 + x / mLon });
const toXY = c => [(c.lon - LON0) * mLon, (c.lat - LAT0) * mLat];
const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const area = P => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2);
const sgn = P => Math.sign(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0));
const truth = [[0, 0], [60, -5], [75, 40], [30, 62], [-8, 35]]; // 3885 sq m = 96.0 cent
const th = 37 * Math.PI / 180, jit = [[2, -3], [-3, 2], [1, 4], [-2, -2], [3, 1]];
const draftXY = truth.map((p, i) => [p[0] * Math.cos(th) - p[1] * Math.sin(th) + jit[i][0], p[0] * Math.sin(th) + p[1] * Math.cos(th) + jit[i][1]]);
const mkDraft = xy => ({ name: 'Field test', place: '', notes: '', mode: 'corners', holes: [], rec: null, tape: null,
  corners: xy.map(p => Object.assign(toLL(p), { acc: 3, n: 8, total: 8, alt: null, altAcc: null })) });
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  await ctx.route('**/server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: tile }));
  await ctx.addInitScript(d => { try { localStorage.setItem('lm.backupask.v1', String(Date.now())); if (!localStorage.getItem('lm.draft.v1')) localStorage.setItem('lm.draft.v1', JSON.stringify(d)); if (!localStorage.getItem('lm.map.v1')) localStorage.setItem('lm.map.v1', JSON.stringify({ lat: 11.05, lon: 76.07, zoom: 18, fill: 0.12, labels: false, sides: true, saved: true, add: 'tap' })); } catch (e) {} }, mkDraft(draftXY));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/fetching the script/.test(m.text())) errs.push('console: ' + m.text()); });
  await page.goto('http://localhost:8817/'); await page.waitForTimeout(500);
  const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1') || '{"corners":[]}'));
  const D5 = (a, c) => D(truth[a], truth[c]);
  await page.click('#aTools'); await page.click('#tField'); await page.waitForSelector('#fRes');
  ok((await page.innerText('#fFit')).trim() === '', 'no best-fit block before any length is typed');
  // only two sides typed: best fit already appears and says how many lengths it uses
  await page.fill('input[data-fs="0"]', D5(0, 1).toFixed(3)); await page.fill('input[data-fs="1"]', D5(1, 2).toFixed(3)); await page.waitForTimeout(300);
  let t = await page.innerText('#fFit');
  ok(/Best fit: GPS and tape together/.test(t) && /Using 2 of 7 lengths/.test(t), 'two sides typed: best fit uses 2 of 7 lengths: ' + t.replace(/\n/g, ' ').slice(0, 120));
  ok(await page.isEnabled('#fFitPut'), 'the Put best fit button is enabled');
  // all lengths typed (true ones)
  for (let i = 0; i < 5; i++) await page.fill('input[data-fs="' + i + '"]', D5(i, (i + 1) % 5).toFixed(3));
  for (const k of await page.$$eval('input[data-fd]', e => e.map(x => x.dataset.fd))) { const [a, c] = k.split('-').map(Number); await page.fill('input[data-fd="' + k + '"]', D5(a, c).toFixed(3)); }
  await page.waitForTimeout(300);
  t = await page.innerText('#fFit');
  const cent = +t.match(/([\d.,]+)\s*cent\s*\n?/)[1].replace(',', '');
  ok(/All the lengths are used/.test(t) && Math.abs(cent - 96.0) < 1.0, 'all true lengths: best fit area ' + cent + ' cent (true 96.0)');
  await page.screenshot({ path: TH.shot('fit1.png') });
  // a wrong check cross is flagged and blocks the button
  const ck = await page.$eval('#fChk', e => e.previousElementSibling.textContent.match(/(\d) → (\d)/).slice(1).map(n => +n - 1));
  await page.fill('#fChk', (D5(ck[0], ck[1]) + 8).toFixed(3)); await page.waitForTimeout(300);
  t = await page.innerText('#fFit');
  ok(/do not agree with the others/.test(t) && !(await page.isEnabled('#fFitPut')), 'a check cross 8 m wrong is flagged and the button is off');
  await page.fill('#fChk', D5(ck[0], ck[1]).toFixed(3)); await page.waitForTimeout(300);
  ok(!/do not agree/.test(await page.innerText('#fFit')) && await page.isEnabled('#fFitPut'), 'the right check cross clears the warning');
  // put it on the map
  const before = await draft(); const gpsArea = area(before.corners.map(toXY));
  await page.click('#fFitPut'); await page.waitForSelector('#sheet button:has-text("Replace")'); await page.click('#sheet button:has-text("Replace")'); await page.waitForTimeout(700);
  const d1 = await draft(); const fitArea = area(d1.corners.map(toXY));
  ok(d1.corners.every(c => c.bf && c.src === 'tape') && !d1.tape, 'corners are marked as best fit (src tape, bf) and the old tape record is gone');
  ok(Math.abs(fitArea - 3885) < 40 && Math.abs(fitArea - 3885) < Math.abs(gpsArea - 3885), 'best fit area ' + fitArea.toFixed(0) + ' is closer to 3885 than the GPS draft ' + gpsArea.toFixed(0));
  ok(d1.corners.every((c, i) => Math.abs(D(toXY(c), toXY(before.corners[i]))) < 12), 'corners stay on the same spot (within 12 m of the GPS points)');
  // reopen: the draft area shown is the GPS one, and Back to the GPS points restores them
  await page.click('nav button[data-tab=measure]'); await page.waitForSelector('#aTools'); await page.click('#aTools'); await page.click('#tField'); await page.waitForSelector('#fRes');
  ok(!/already drawn from tape/.test(await page.innerText('#sheet')), 'reopened plan is not treated as a pure tape plot');
  ok(await page.isVisible('#fUndo'), 'Back to the GPS points is offered');
  await page.click('#fUndo'); await page.waitForSelector('#sheet button:has-text("Go back")'); await page.click('#sheet button:has-text("Go back")'); await page.waitForTimeout(600);
  const d2 = await draft();
  ok(d2.corners.every((c, i) => !c.bf && Math.abs(c.lat - before.corners[i].lat) < 1e-9), 'Back restores the GPS points exactly');
  ok(errs.length === 0, 'no JS errors' + (errs.length ? ': ' + errs.join(' | ').slice(0, 300) : ''));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL exception: ' + e.message.split('\n').slice(0, 4).join(' | ')); process.exitCode = 1; srv.close(); });
