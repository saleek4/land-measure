// The phone's Back (browser history in the web app) closes the top layer: converter, sheet, plot page, then goes to Home.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(8847);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript(() => {
    const c = (dx, dy) => ({ lat: 11.05 + dy / 111000, lon: 76.07 + dx / 109000, acc: 3, src: 'map' });
    if (!localStorage.getItem('lm.plots.v1')) localStorage.setItem('lm.plots.v1', JSON.stringify([{ id: 'p1', name: 'Test plot', place: 'X', ts: Date.now(), area: 1300, per: 150, corners: [c(0, 0), c(40, 0), c(45, 30), c(-3, 32)], holes: [], mode: 'corners' }]));
    localStorage.setItem('lm.backupask.v1', String(Date.now()));
  });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8847/'); await page.waitForTimeout(500); await TH.moreTools(page);
  const tab = () => page.$eval('nav button.on', e => e.dataset.tab);
  const back = async () => { await page.goBack(); await page.waitForTimeout(200); };
  // a tool sheet: the X at the top closes it, and so does Back
  await page.click('button[data-mt=clock]'); await page.waitForTimeout(150);
  ok(await page.isVisible('#sheet .shx'), 'every sheet has a close X at the top');
  await page.click('#sheet .shx'); await page.waitForTimeout(150); ok(!(await page.isVisible('#sheet .shx')), 'the X closes the sheet');
  await page.click('button[data-mt=clock]'); await page.waitForTimeout(150); await back();
  ok(!(await page.$eval('#ov', e => e.classList.contains('on'))), 'Back closes an open sheet');
  // converter screen
  await page.click('nav button[data-tab=conv]'); await page.waitForTimeout(150); await page.click('#bConv'); await page.waitForSelector('#cvx .kp');
  await back(); ok(!(await page.isVisible('#cvx')) && await tab() === 'conv', 'Back closes the converter and stays on Convert');
  await back(); ok(await tab() === 'measure', 'Back on a tab goes to Home');
  // plot page -> list -> Home
  await page.click('nav button[data-tab=plots]'); await page.waitForTimeout(150); await page.click('.plotitem'); await page.waitForTimeout(200);
  ok(/All plots/.test(await page.innerText('#app')), 'plot page open');
  await back(); ok(await tab() === 'plots' && (await page.$$('.plotitem')).length === 1, 'Back from a plot page goes to the list');
  await back(); ok(await tab() === 'measure', 'Back again goes Home');
  // a plot in progress: the back arrow and the phone Back go to Home, Continue comes back
  await TH.startWay(page, 'gps'); await page.waitForTimeout(200);
  ok(await page.isVisible('#bCap') && await page.isVisible('#bHome'), 'plot in progress has a back arrow');
  await page.click('#bHome'); await page.waitForTimeout(150);
  ok(await page.isVisible('#bCont') && await page.isVisible('button[data-mt=compass]'), 'back arrow shows Home with the tools and a Continue card');
  await page.click('#bCont'); await page.waitForTimeout(250); ok(await tab() === 'map' && await page.isVisible('#lmode'), 'Continue goes to the Land screen');
  await back(); ok(await page.isVisible('#bCont') && await tab() === 'measure', 'phone Back from the Land screen goes to Home');
  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; srv.close(); process.exit(1); });
