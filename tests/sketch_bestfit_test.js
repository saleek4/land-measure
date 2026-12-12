// v56 sketch best fit: the owner's 10-corner building (sides + 6 crosses). Square corners fill in what crosses miss;
// extra crosses (even ones that cut through others) and small tape errors give a best fit instead of an error.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(TH.root + '/index.html')); }).listen(8856);
const tile = fs.readFileSync(TH.fixture('tile.png'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
// the owner's screenshot (corner 1..10, screen pixels) and lengths in metres
const D = [[497, 948], [497, 724], [768, 712], [803, 1352], [492, 1362], [493, 1158], [296, 1147], [285, 1394], [77, 1389], [90, 964]];
const SIDES = [3.4, 5.3, 12.2, 5.5, 5.6, 2.85, 5.4, 3.4, 8.1, 6.3];
const CRS = [[0, 2, 6.6], [0, 3, 9.9], [0, 5, 2.55], [0, 6, 3.9], [6, 9, 4.2], [6, 8, 6.5]];
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('**/server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: tile }));
  await ctx.addInitScript(() => { try { localStorage.setItem('lm.backupask.v1', String(Date.now())); if (!localStorage.getItem('lm.settings.v1')) localStorage.setItem('lm.settings.v1', JSON.stringify({ dur: 2, maxAcc: 20, unit: 'sqm' })); } catch (e) {} });
  const page = await ctx.newPage(); page.setDefaultTimeout(5000); const errs = []; page.on('pageerror', e => errs.push(String(e.stack)));
  await page.goto('http://localhost:8856/'); await page.waitForTimeout(400);
  const scr = async (x, y) => { const r = await page.$eval('#skSvg', e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top }; }); return { x: r.l + x, y: r.t + y }; };
  const tap = async (x, y) => { const p = await scr(x, y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(40); };
  const tapC = async (i) => { const p = await page.$eval('#skSvg circle[data-c="' + i + '"]', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(60); };
  const mode = async (m) => { await page.click('#skModes [data-sm="' + m + '"]'); await page.waitForTimeout(100); };
  const sqm = async () => { const t = await page.innerText('#skPanel'); const m = t.match(/([\d.,]+) sq m ·/); return m ? parseFloat(m[1].replace(/,/g, '')) : NaN; };
  const draw = async (pts, sides) => {
    await TH.startWay(page, 'sk'); await page.waitForSelector('#skSvg');
    for (const p of pts) await tap(p[0], p[1]);
    await page.click('#skCl'); await page.waitForTimeout(150);
    await mode('len'); if (await page.$('#skStart')) await page.click('#skStart');
    for (const v of sides) { await page.fill('#skIn', String(v)); await page.click('#skNext'); await page.waitForTimeout(40); }
  };
  const cross = async (a, c, v) => { await tapC(a); await tapC(c); await page.waitForTimeout(60); await page.fill('#skIn', String(v)); await page.waitForTimeout(60); };

  // ---- the owner's building
  await draw(D.map(p => [25 + (p[0] - 77) * 0.4, 30 + (p[1] - 712) * 0.4]), SIDES);
  await mode('cross'); for (const c of CRS) await cross(c[0], c[1], c[2]);
  await mode('res');
  let t = await page.innerText('#skPanel');
  ok(/Choose 1 more cross/.test(t) && /Square corners/.test(t) && await page.$('#skSq'), 'six crosses: asks for one more, and offers Square corners');
  await page.click('#skSq'); await page.waitForTimeout(200);
  t = await page.innerText('#skPanel'); const a1 = await sqm();
  ok(a1 > 97 && a1 < 101, 'Square corners on: the building is ' + a1 + ' sq m (about 1065 sq ft)');
  ok(/Best fit of 16 lengths and 10 square corners/.test(t), 'it says what the fit used: ' + (t.match(/Best fit[^.]*/) || [''])[0]);
  ok(await page.$eval('#skPlace', e => !e.disabled), 'Put on the map is on');
  ok(/Square corners \(building\): 10 of 10/.test(await page.innerText('#skSq')), 'the button shows 10 of 10 corners square');
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).sk.sq);
  ok(st === true, 'Square corners is saved with the sketch');
  await page.screenshot({ path: TH.shot('sk_bestfit_building.png') });
  // a wrong number is named
  await mode('cross'); await tapC(0); await tapC(2); await page.waitForTimeout(80); // tap the existing cross 1-3 = select it? (tapping again removes) -> re-add
  let cr = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).sk.cr.length);
  if (cr === 5) await cross(0, 2, 7.6); else { await page.fill('#skIn', '7.6'); await page.waitForTimeout(60); }
  await mode('res'); t = await page.innerText('#skPanel');
  ok(/Cross 1 → 3: you typed 7\.6, the rest say 6\.\d+/.test(t), 'cross 1-3 typed 1 m too long is named with what the rest say: ' + ((t.match(/Cross 1 → 3[^\n]*/) || [''])[0]));

  // ---- a 10 m square with both diagonals, one 30 cm off: no error, best fit
  await page.click('#skX').catch(() => {}); await page.waitForTimeout(200);
  await page.evaluate(() => { localStorage.removeItem('lm.draft.v1'); }); await page.reload(); await page.waitForTimeout(800);
  await draw([[100, 80], [260, 80], [260, 240], [100, 240]], [10, 10, 10, 10]);
  await mode('cross'); await cross(0, 2, 14.14); await cross(1, 3, 14.45);
  cr = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).sk.cr.length);
  ok(cr === 2, 'a second cross that cuts the first can be added (extra check)');
  await mode('res'); const a2 = await sqm(); t = await page.innerText('#skPanel');
  ok(a2 > 99 && a2 < 103, 'two diagonals, one 30 cm off: best fit ' + a2 + ' sq m');
  ok(/Best fit of 6 lengths/.test(t), 'it says Best fit of 6 lengths');
  // a triangle that misses a little = best fit; a big miss is still named
  await mode('cross'); await tapC(1); await tapC(3); await page.waitForTimeout(80); // tapping an existing cross removes it
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).sk.cr.length) === 1, 'second cross removed');
  await tapC(0); await tapC(2); await page.waitForTimeout(80); await tapC(0); await tapC(2); await page.waitForTimeout(80); // remove and add again to select it
  await page.fill('#skIn', '20.1'); await page.waitForTimeout(80);
  await mode('res'); t = await page.innerText('#skPanel');
  ok(/cannot make a triangle/.test(t) && /Square corners below/.test(t) && await page.$('#skSq'), 'a flat triangle (cross 20.1 m over two 10 m sides): names the three lengths and offers Square corners');
  await page.click('#skSq'); await page.waitForTimeout(150); t = await page.innerText('#skPanel'); const a3 = await sqm();
  ok(a3 > 99 && a3 < 101.5, 'same lengths with Square corners on: best fit ' + a3 + ' sq m, the wrong cross named: ' + /Cross 1 → 3: you typed 20\.1/.test(t));
  await page.click('#skSq'); await page.waitForTimeout(150);
  await mode('cross'); await tapC(0); await tapC(2); await page.waitForTimeout(80); await tapC(0); await tapC(2); await page.waitForTimeout(80);
  await page.fill('#skIn', '25'); await page.waitForTimeout(80);
  await mode('res'); t = await page.innerText('#skPanel');
  ok(/cannot make a triangle/.test(t), 'cross 25 m over two 10 m sides: still named as a wrong number');
  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; srv.close(); process.exit(1); });
