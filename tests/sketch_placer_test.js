// Sketch: point placer. Crosshair shows above the finger; Add point puts the corner under the crosshair, not under the finger.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(TH.root + '/index.html')); }).listen(8822);
const tile = fs.readFileSync(TH.fixture('tile.png'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  await ctx.route('**/server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: tile }));
  await ctx.addInitScript(() => { try { localStorage.setItem('lm.backupask.v1', String(Date.now())); if (!localStorage.getItem('lm.settings.v1')) localStorage.setItem('lm.settings.v1', JSON.stringify({ dur: 2, maxAcc: 20, unit: 'cent' })); } catch (e) {} });
  const page = await ctx.newPage(); page.setDefaultTimeout(4000); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8822/'); await page.waitForTimeout(400);
  const scr = async (x, y) => { const r = await page.$eval('#skSvg', e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top }; }); return { x: r.l + x, y: r.t + y }; };
  const pts = async () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('lm.draft.v1') || 'null'); return d && d.sk ? d.sk.pts : []; });
  const cross = async () => page.$$eval('#skSvg g[pointer-events="none"] circle', cs => cs.length ? (r => [r.x + r.width / 2, r.y + r.height / 2])(cs[0].getBoundingClientRect()) : null);
  await TH.startWay(page, 'sk'); await page.waitForSelector('#skSvg');
  ok(/Placer Off/.test(await page.textContent('#skPanel')), 'placer starts Off');
  await page.click('#skPl'); await page.waitForTimeout(80);
  ok(/Placer On/.test(await page.textContent('#skPanel')), 'placer On');
  // finger down at (200,300), drag to (220,320): crosshair is 70 px above the finger
  const f0 = await scr(200, 300), f1 = await scr(220, 320);
  await page.mouse.move(f0.x, f0.y); await page.mouse.down(); await page.mouse.move(f1.x, f1.y, { steps: 4 }); await page.waitForTimeout(40);
  let c = await cross();
  ok(c && Math.abs(c[0] - f1.x) < 3 && Math.abs((f1.y - c[1]) - 70) < 4, 'crosshair is about 70 px above the finger while it moves ' + JSON.stringify(c));
  await page.mouse.up(); await page.waitForTimeout(80);
  ok((await pts()).length === 0, 'lifting the finger does not add a point');
  ok(await page.$('#skPlAdd') !== null, 'Add point here button shows');
  const rel = async (xy) => page.$eval('#skSvg', (e, a) => { const q = e.getBoundingClientRect(); return [a[0] - q.left, a[1] - q.top]; }, xy);
  const chRel = await rel(await cross());
  await page.click('#skPlAdd'); await page.waitForTimeout(80);
  let P = await pts();
  ok(P.length === 1, 'one corner added');
  const dot = await page.$eval('#skSvg circle[data-c="0"]', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const dotRel = await rel(dot);
  ok(Math.abs(dotRel[0] - chRel[0]) < 4 && Math.abs(dotRel[1] - chRel[1]) < 4, 'the corner sits where the crosshair was, 70 px above the finger ' + JSON.stringify([dotRel, chRel]));
  // cancel
  const g = await scr(100, 150); await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(60);
  await page.click('#skPlX'); await page.waitForTimeout(60);
  ok((await pts()).length === 1 && (await cross()) === null, 'Cancel removes the crosshair and adds nothing');
  // more corners, close, then Move with the placer
  for (const p of [[300, 320], [300, 420], [120, 420]]) { const s = await scr(p[0], p[1]); await page.mouse.move(s.x, s.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(40); await page.click('#skPlAdd'); await page.waitForTimeout(60); }
  ok((await pts()).length === 4, 'four corners with the placer');
  await page.click('#skCl'); await page.waitForTimeout(120);
  await page.click('#skModes [data-sm="move"]'); await page.waitForTimeout(80);
  const c0 = await page.$eval('#skSvg circle[data-c="0"]', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.click(c0[0], c0[1]); await page.waitForTimeout(80);
  ok(await page.$('#skPl') !== null, 'placer toggle in Move mode');
  const m = await scr(150, 250); await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(60);
  const crRel = await rel(await cross());
  await page.click('#skPlMv'); await page.waitForTimeout(80);
  const c0b = await page.$eval('#skSvg circle[data-c="0"]', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const c0bRel = await rel(c0b);
  ok(Math.abs(c0bRel[0] - crRel[0]) < 4 && Math.abs(c0bRel[1] - crRel[1]) < 4, 'corner 1 moved to where the crosshair was ' + JSON.stringify([c0bRel, crRel]));
  // undo puts it back
  await page.click('#skUn'); await page.waitForTimeout(80);
  const c0c = await page.$eval('#skSvg circle[data-c="0"]', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  ok(Math.hypot(c0c[0] - c0b[0], c0c[1] - c0b[1]) > 20, 'undo moves corner 1 back from the new spot');
  // the choice is remembered
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.tools.v1') || '{}').skpl);
  ok(kept === true, 'placer choice is remembered');
  // a finger tap (touch) on Add point here adds exactly one point, the first time
  await page.evaluate(() => localStorage.removeItem('lm.draft.v1')); await page.reload(); await page.waitForTimeout(400);
  await TH.startWay(page, 'sk'); await page.waitForSelector('#skSvg'); await page.waitForTimeout(200);
  const bx = await page.locator('#skSvg').boundingBox();
  await page.touchscreen.tap(bx.x + 180, bx.y + 260); await page.waitForTimeout(200);
  await page.tap('#skPlAdd'); await page.waitForTimeout(250);
  const n1 = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).sk.pts.length);
  ok(n1 === 1, 'one finger tap on Add point here adds one point, got ' + n1);
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await page.screenshot({ path: TH.shot('sk_placer.png') });
  await b.close(); srv.close();
})();
