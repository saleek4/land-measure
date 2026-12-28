// v55: free = one land measurement, Pro = unlimited + no ads; ads only in the Android app; a tool opens only when the phone can do it.
// Fakes the Android app (Capacitor) with AdMob, NativePurchases (Google Play) and Sensors plugins. Test mode = lm.montest.v1.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const tile = fs.readFileSync(TH.fixture('tile.png'));
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(8851);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const mk = async (native) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await ctx.route('**/server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: tile }));
    await ctx.addInitScript((native) => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('lm.map.v1', JSON.stringify({ lat: 11.05, lon: 76.07, zoom: 18 }));
        localStorage.setItem('lm.backupask.v1', String(Date.now()));
        localStorage.setItem('lm.montest.v1', '1');
      }
      if (!native) return;
      const L = window.__ad = { calls: [], on: {} }, owned = window.__owned = [];
      const ev = (n) => { (L.on[n] || []).forEach(f => f({})); };
      window.Capacitor = { isNativePlatform: () => true, Plugins: {
        App: { addListener: () => Promise.resolve({ remove() {} }) },
        Sensors: { has: (o) => Promise.resolve({ ok: o.name === 'light' }), addListener: () => Promise.resolve({ remove() {} }), start: () => Promise.resolve(), stop: () => Promise.resolve() },
        AdMob: {
          addListener: (n, f) => { (L.on[n] = L.on[n] || []).push(f); return Promise.resolve({ remove() {} }); },
          initialize: (o) => { L.calls.push('init'); return Promise.resolve(); },
          requestConsentInfo: () => Promise.resolve({ status: 'NOT_REQUIRED', isConsentFormAvailable: false }),
          prepareInterstitial: (o) => { L.calls.push('prep'); setTimeout(() => ev('interstitialAdLoaded'), 10); return Promise.resolve(); },
          showInterstitial: () => { L.calls.push('show'); setTimeout(() => ev('interstitialAdShowed'), 20); setTimeout(() => ev('interstitialAdDismissed'), 300); return Promise.resolve(); },
          showBanner: (o) => { L.calls.push('banner'); return Promise.resolve(); },
          removeBanner: () => { L.calls.push('unbanner'); return Promise.resolve(); }
        },
        NativePurchases: {
          getProducts: (o) => Promise.resolve({ products: o.productType === 'subs' ? [{ identifier: 'day', priceString: '₹19.00' }, { identifier: 'month', priceString: '₹79.00' }, { identifier: 'year', priceString: '₹499.00' }] : [] }),
          getPurchases: (o) => Promise.resolve({ purchases: owned.filter(p => p.t === o.productType) }),
          purchaseProduct: (o) => { window.__bought = o; owned.push({ t: o.productType, productIdentifier: o.productIdentifier, purchaseState: '1', expirationDate: new Date(Date.now() + 30 * 864e5).toISOString() }); return Promise.resolve({}); },
          restorePurchases: () => Promise.resolve()
        }
      } };
    }, native);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://localhost:8851/'); await page.waitForTimeout(1800); await TH.moreTools(page);
    return { ctx, page, errs };
  };
  const A = await mk(true), page = A.page;
  const calls = () => page.evaluate(() => window.__ad.calls.slice());
  const n = async (k) => (await calls()).filter(x => x === k).length;
  ok((await calls()).indexOf('init') >= 0 && (await calls()).indexOf('prep') >= 0, 'free user in the app: ads start and the first full-screen ad is loaded');
  // phone check
  await page.click('button[data-mt=baro]'); await page.waitForTimeout(400);
  ok(/Air pressure is not available/.test(await page.innerText('#sheet')) && /no air pressure sensor/.test(await page.innerText('#sheet')), 'no pressure sensor: the tool does not open, it says not available');
  ok(await n('show') === 0, 'no ad for a tool the phone cannot do');
  await page.click('#tnOk'); await page.waitForTimeout(150);
  await page.click('button[data-mt=compass]'); await page.waitForTimeout(400);
  ok(/Checking this phone/.test(await page.innerText('#sheet')), 'compass: "Checking this phone" while it waits for the sensor');
  await page.waitForTimeout(2600);
  ok(/Compass is not available/.test(await page.innerText('#sheet')) && !(await page.$('#cpN')), 'no compass data: the compass never opens, the message says why');
  await page.click('#tnOk'); await page.waitForTimeout(150);
  await page.click('button[data-mt=light]'); await page.waitForTimeout(400);
  ok(await page.isVisible('#ltN') && await n('banner') === 1, 'light sensor present: the light meter opens with a small banner ad');
  ok(await page.evaluate(() => document.body.classList.contains('adb')), 'the sheet keeps room for the banner');
  await page.click('#sheet .shx'); await page.waitForTimeout(150); ok(await n('unbanner') === 1, 'closing the tool removes the banner');
  // Land: full-screen ad, then the Land screen
  await page.click('#bNewPlot'); await page.waitForTimeout(100);
  ok(await n('show') === 1, 'Measure land shows a full-screen ad first');
  await page.waitForSelector('#lmode', { timeout: 3000 }); ok(true, 'after the ad closes the Land screen opens');
  await page.click('nav button[data-tab=measure]'); await page.waitForTimeout(200); await page.click('#bNewPlot'); await page.waitForSelector('#lmode');
  ok(await n('show') === 1, 'no second ad within 2 minutes');
  // one free measurement
  const bb = await page.locator('#mapc').boundingBox(), at = (x, y) => page.mouse.click(bb.x + x, bb.y + y);
  const four = async () => { for (const [x, y] of [[110, 200], [260, 190], [270, 330], [120, 340]]) { await at(x, y); await page.waitForTimeout(120); } };
  await four(); await page.click('#mSave'); await page.waitForSelector('#sOk'); await page.click('#sOk'); await page.waitForTimeout(300);
  const plots = () => page.evaluate(() => JSON.parse(localStorage.getItem('lm.plots.v1') || '[]').length);
  ok(await plots() === 1 && await page.evaluate(() => localStorage.getItem('lm.freeuse.v1')) === '1', 'the free measurement is saved and counted');
  await page.click('nav button[data-tab=measure]'); await page.waitForTimeout(200); await page.click('#bNewPlot'); await page.waitForSelector('#pwB button');
  const btns = await page.$$eval('#pwB button', a => a.map(e => e.textContent));
  ok(btns.length === 3 && /₹79/.test(btns.join()) && /₹499/.test(btns.join()), 'second measurement: Pro offer with Google Play prices: ' + btns.join(' | '));
  ok(await page.isVisible('#pwE'), 'the offer also lets you just look at the map');
  await page.click('#pwE'); await page.waitForSelector('#lmode'); await four();
  await page.click('#mSave'); await page.waitForTimeout(300);
  ok(await page.isVisible('#pwB') && !(await page.$('#sOk')) && await plots() === 1, 'Save of a second plot shows the Pro offer, the points stay');
  await page.waitForSelector('#pwB button');
  ok(await page.$('#pwB button:has-text("1 year")') && !/life/i.test(await page.innerText('#pwB')), 'plans: 1 year is offered, no lifetime');
  await page.click('#pwB button:has-text("1 month")'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => window.__bought && window.__bought.planIdentifier === 'month' && window.__bought.productIdentifier === 'pro'), 'Buy month: Google Play is asked for subscription pro, plan month');
  ok(await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('lm.pro.v1')); return p.until > Date.now(); }), 'Pro is on after the purchase');
  await page.click('#mSave'); await page.waitForSelector('#sOk'); await page.click('#sOk'); await page.waitForTimeout(300);
  ok(await plots() === 2, 'Pro: the second plot saves');
  await page.evaluate(() => { localStorage.setItem('lm.x', '1'); }); const before = await n('show');
  await page.click('nav button[data-tab=measure]'); await page.waitForTimeout(200);
  await page.click('button[data-mt=clock]'); await page.waitForTimeout(200);
  ok(await n('banner') === 1 && before === await n('show'), 'Pro: no ads');
  await page.click('#sheet .shx'); await page.click('nav button[data-tab=more]'); await page.waitForTimeout(200);
  ok(/Pro is on/.test(await page.innerText('#proCard')), 'Settings shows Pro is on');
  ok(!A.errs.length, 'no page errors: ' + A.errs.join(' | '));
  // web app: no limit, no ads; test mode off by 7 taps
  const W = await mk(false), wp = W.page;
  await wp.click('nav button[data-tab=more]'); await wp.waitForTimeout(200);
  for (let i = 0; i < 7; i++) await wp.click('#abV');
  await wp.waitForTimeout(200);
  ok(await wp.evaluate(() => localStorage.getItem('lm.montest.v1')) === null && !(await wp.$('#proCard')), '7 taps on the version line switch test mode off; the web app then has no Pro card');
  await wp.click('nav button[data-tab=measure]'); await wp.waitForTimeout(200); await wp.click('#bNewPlot'); await wp.waitForSelector('#lmode');
  ok(true, 'web app: Measure land opens straight away');
  ok(!W.errs.length, 'no page errors (web): ' + W.errs.join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; srv.close(); process.exit(1); });
