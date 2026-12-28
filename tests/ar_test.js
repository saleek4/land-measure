// Fake Android app with an ArMeasure plugin: the AR button must show only there and fill the length box.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(TH.root + '/index.html')); }).listen(8818);
const tile = fs.readFileSync(TH.fixture('tile.png'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const mk = async (native) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
    await ctx.route('**/server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: tile }));
    await ctx.addInitScript((native) => {
      try { localStorage.setItem('lm.map.v1', JSON.stringify({ lat: 11.05, lon: 76.07, zoom: 18, fill: 0.12, labels: true, sides: true, saved: true, add: 'tap', loupe: true })); } catch (e) {}
      if (!native) return;
      window.__ar = 0;
      window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener: () => Promise.resolve({ remove() {} }) },
        ArMeasure: { measure: () => { window.__ar++; return window.__arFail ? Promise.reject(new Error('cancelled')) : Promise.resolve({ meters: 12.3456 }); } } } };
    }, native);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://localhost:8818/'); await page.waitForTimeout(500);
    return { ctx, page, errs };
  };
  const draw = async (page) => {
    await TH.startWay(page, 'sk'); await page.waitForSelector('#skSvg');
    const r = await page.$eval('#skSvg', e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top }; });
    for (const [x, y] of [[60, 60], [300, 60], [300, 400], [60, 400]]) { await page.mouse.click(r.l + x, r.t + y); await page.waitForTimeout(60); }
    const c = await page.$eval('#skSvg circle[data-c="0"]', e => { const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
    await page.mouse.click(c[0], c[1]); await page.waitForTimeout(200);
    await page.click('#skModes [data-sm="len"]'); await page.waitForTimeout(200);
    if (await page.$('#skStart')) { await page.click('#skStart'); await page.waitForTimeout(200); }
  };
  const N = await mk(true), page = N.page;
  ok(await page.isVisible('#bArHome'), 'Home shows the AR camera measure button (Android app)');
  await page.click('#bArHome'); await page.waitForTimeout(300);
  ok(/12\.35 m/.test(await page.innerText('#sheet')) && /40\.5/.test(await page.innerText('#sheet')), 'Home AR shows 12.35 m and 40.5 ft');
  await page.click('#arConv'); await page.waitForTimeout(200);
  ok(await page.inputValue('#cvV') === '12.35', 'Converter opens with the AR length'); await page.click('#cvOk');
  await draw(page);
  ok(await page.isVisible('#skAr'), 'AR button shows in the Android app');
  await page.click('#skAr'); await page.waitForTimeout(300);
  ok(await page.inputValue('#skIn') === '12.35', 'AR length 12.3456 m fills the box as 12.35');
  ok(await page.evaluate(() => window.__ar) === 2, 'plugin called twice (Home + sketch)');
  await page.selectOption('#skU', { value: 'ft' }); await page.waitForTimeout(200);
  await page.click('#skAr'); await page.waitForTimeout(300);
  ok(await page.inputValue('#skIn') === '40.5', 'in feet it fills 40.5 ft');
  await page.evaluate(() => { window.__arFail = true; });
  await page.fill('#skIn', '7'); await page.click('#skAr'); await page.waitForTimeout(300);
  ok(await page.inputValue('#skIn') === '7', 'cancelled AR keeps the typed value');
  ok(N.errs.length === 0, 'no page errors (native)');
  const W = await mk(false); await TH.moreTools(W.page); await W.page.click('#bArHome'); await W.page.waitForTimeout(200); ok(/not available/.test(await W.page.innerText('#sheet')) && /Camera distance/.test(await W.page.innerText('#sheet')), 'browser: AR tile says this phone cannot do it'); await W.page.click('#tnOk'); await draw(W.page);
  ok(!(await W.page.isVisible('#skAr')), 'no AR button in the browser / iPhone app');
  ok(W.errs.length === 0, 'no page errors (web)');
  await b.close(); srv.close();
})();
