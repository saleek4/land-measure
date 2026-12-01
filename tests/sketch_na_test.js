// Satellite map behind the sketch: where Esri has no photo at the sharpest level ("Map data not yet available"), use the next level down.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const tile = fs.readFileSync(TH.fixture('tile.png')), na = fs.readFileSync(TH.fixture('na_tile.png'));
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(8848);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const zs = [];
  await ctx.route('**/server.arcgisonline.com/**', r => { const m = r.request().url().match(/tile\/(\d+)\//); const z = m ? +m[1] : 0; zs.push(z); r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: z >= 19 ? na : tile }); });
  await ctx.addInitScript(() => { localStorage.setItem('lm.map.v1', JSON.stringify({ lat: 11.05, lon: 76.07, zoom: 18 })); localStorage.setItem('lm.backupask.v1', String(Date.now())); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8848/'); await page.waitForTimeout(400);
  await TH.startWay(page, 'sk'); await page.waitForSelector('#skSvg');
  await page.click('#skMapB'); await page.waitForTimeout(150); await page.click('#smMid'); await page.waitForTimeout(1500);
  const sk = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).sk);
  const hrefs = await page.$$eval('#skMapG image', a => a.map(e => e.getAttribute('href')));
  console.log('INFO zooms asked', [...new Set(zs)].join(','), 'nat', sk.map && sk.map.nat);
  ok(zs.includes(19) && sk.map && sk.map.nat === 18, 'a missing-photo tile at level 19 makes the sketch use level 18');
  ok(hrefs.length > 0 && hrefs.every(h => /tile\/18\//.test(h)), 'the tiles shown are level 18 (' + hrefs.length + ')');
  ok(/Satellite On/.test(await page.innerText('#skMapB')), 'Satellite button says On');
  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; srv.close(); process.exit(1); });
