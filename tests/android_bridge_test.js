// The Android app (Capacitor) adds window.Capacitor. This fakes it and checks: Back button, share of backup files, Android wording.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(TH.root + '/index.html')); }).listen(8815);
const tile = fs.readFileSync(TH.fixture('tile.png'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const mk = async (native, shareFails) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, acceptDownloads: true });
    await ctx.route('**/server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: tile }));
    await ctx.addInitScript(({ native, shareFails }) => {
      try { if (!localStorage.getItem('lm.map.v1')) localStorage.setItem('lm.map.v1', JSON.stringify({ lat: 11.05, lon: 76.07, zoom: 18, fill: 0.12, labels: true, sides: true, saved: true, add: 'tap', loupe: true })); } catch (e) {}
      try { if (!localStorage.getItem('lm.plots.v1')) localStorage.setItem('lm.plots.v1', JSON.stringify([{ id: 'p1', name: 'Seed plot', ts: 1000, upd: 1000, mode: 'corners', corners: [{ lat: 11, lon: 76, acc: 1 }, { lat: 11.001, lon: 76, acc: 1 }, { lat: 11, lon: 76.001, acc: 1 }], holes: [], area: 100, per: 10, sig: 1, src: 'map' }])); } catch (e) {}
      if (!native) return;
      window.__log = [];
      window.Capacitor = { isNativePlatform: () => true, Plugins: {
        App: { addListener: (n, f) => { window.__back = f; window.__log.push('listen:' + n); return Promise.resolve({ remove() {} }); }, exitApp: () => { window.__exited = (window.__exited || 0) + 1; return Promise.resolve(); } },
        Filesystem: { writeFile: (o) => { window.__wf = o; return Promise.resolve({ uri: 'file:///cache/' + o.path }); } },
        Share: { share: (o) => { window.__sh = o; return shareFails ? Promise.reject(new Error('Share canceled')) : Promise.resolve({}); } }
      } };
    }, { native, shareFails });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://localhost:8815/'); await page.waitForTimeout(500);
    return { ctx, page, errs };
  };
  const tab = async (page, t) => { await page.click('nav button[data-tab=' + t + ']'); await page.waitForTimeout(250); };
  const A = await mk(true, false), page = A.page;
  ok(await page.evaluate(() => typeof window.__back === 'function' && window.__log.indexOf('listen:backButton') >= 0), 'the app listens for the Android Back button');
  await tab(page, 'plots'); await page.evaluate(() => window.__back()); await page.waitForTimeout(250);
  ok(await page.isVisible('#bNewPlot') && !(await page.evaluate(() => window.__exited)), 'Back on another tab goes to Home and does not leave the app');
  await page.click('#bNewPlot'); await page.waitForSelector('#lmode'); await page.click('#lPlan'); await page.waitForSelector('#sheet button[data-m]');
  await page.evaluate(() => window.__back()); await page.waitForTimeout(250);
  ok(!(await page.isVisible('#sheet button[data-m]')) && !(await page.evaluate(() => window.__exited)), 'Back closes an open sheet first');
  await page.evaluate(() => window.__back()); await page.waitForTimeout(250);
  ok(await page.isVisible('#bNewPlot') && !(await page.evaluate(() => window.__exited)), 'Back on the Land screen goes to Home');
  await TH.startWay(page, 'sk'); await page.waitForSelector('#skv', { state: 'visible' });
  await page.evaluate(() => window.__back()); await page.waitForTimeout(300);
  ok(!(await page.isVisible('#skv')) && !(await page.evaluate(() => window.__exited)), 'Back closes the sketch screen');
  await page.evaluate(() => window.__back()); await page.waitForTimeout(250);
  if (!(await page.evaluate(() => window.__exited))) { ok(await page.isVisible('#bNewPlot'), 'Back from the Land screen goes to Home'); await page.evaluate(() => window.__back()); await page.waitForTimeout(250); }
  ok(await page.evaluate(() => window.__exited) === 1, 'Back on Home leaves the app');
  await tab(page, 'more');
  const t = await page.innerText('#app');
  ok(/Do not uninstall the app/.test(t) && !/Do not delete the icon/.test(t), 'Settings uses Android wording for the backup warning');
  ok(!/Install on iPhone/i.test(await page.textContent('#helpAll')), 'the "Install on iPhone" help is hidden in the Android app');
  ok(/about measure all/i.test(t) && /not a legal survey/i.test(t) && /privacy policy/i.test(t), 'Settings has the About card with the survey disclaimer and privacy link');
  ok(await page.$eval('#app a[href*="privacy.html"]', a => /^https:\/\/saleek4\.github\.io\/land-measure\/privacy\.html$/.test(a.href)), 'the privacy link is a full web address (works inside the app)');
  await page.screenshot({ path: TH.shot('and1_settings.png'), fullPage: true });
  // backup file goes through Filesystem + Share
  let dl = 0; page.on('download', () => dl++);
  await page.click('#bExp'); await page.waitForTimeout(700);
  const r = await page.evaluate(() => ({ wf: window.__wf, sh: window.__sh }));
  ok(r.wf && /^measure-all-backup-.*\.json$/.test(r.wf.path) && r.wf.directory === 'CACHE', 'backup is written to the app cache: ' + (r.wf && r.wf.path));
  const js = r.wf ? JSON.parse(Buffer.from(r.wf.data, 'base64').toString('utf8')) : {};
  ok(js.app === 'land-measure' && Array.isArray(js.plots), 'the file content is the normal backup JSON');
  ok(r.sh && /^file:\/\/\/cache\/measure-all-backup/.test(r.sh.url), 'the share sheet is opened with that file');
  ok(dl === 0, 'no browser download is started');
  ok(/Backup saved/.test(await page.innerText('#toast')), 'the app says the backup was saved after the share sheet opened');
  await page.click('#bkMore > summary'); await page.click('#bKmlAll'); await page.waitForTimeout(500);
  const k = await page.evaluate(() => ({ wf: window.__wf, sh: window.__sh }));
  ok(k.wf && k.wf.path === 'land-plots.kml' && /<kml/.test(Buffer.from(k.wf.data, 'base64').toString('utf8')) && /land-plots\.kml$/.test(k.sh.url), 'KML export also goes through the Android share sheet');
  // a cancelled share does not fall back to a download
  const B = await mk(true, true); let dl2 = 0; B.page.on('download', () => dl2++);
  await tab(B.page, 'more'); await B.page.click('#bExp'); await B.page.waitForTimeout(700);
  ok(dl2 === 0 && !!(await B.page.evaluate(() => window.__sh)), 'cancelling the share sheet does not start a download');
  // normal browser / iPhone web app: nothing changes
  const C = await mk(false, false); await tab(C.page, 'more'); const tc = await C.page.innerText('#app');
  ok(/Do not delete the icon/.test(tc) && /Install on iPhone/i.test(await C.page.textContent('#helpAll')) && /about measure all/i.test(tc), 'without the Android app the Settings tab keeps the iPhone wording');
  ok(A.errs.length + B.errs.length + C.errs.length === 0, 'no JS errors ' + A.errs.concat(B.errs, C.errs).join('|'));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1); });
