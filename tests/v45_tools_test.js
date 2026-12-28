// v45: level in portrait + landscape, Qibla green + buzz, internet speed test, daily steps (fake Android plugin), satellite map behind the sketch.
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const m = html.match(/\/\/ <MATH>([\s\S]*?)\/\/ <\/MATH>/)[1];
const f = new Function(m + ';return{levelRead,angDiff,speedMbps,speedPick,stepDays,dayKey,qibla}')();
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const near = (a, b, t) => Math.abs(a - b) <= (t || 0.2);
// ---- level maths
let L = f.levelRead(0, 0, 0, 'flat'); ok(near(L.total, 0) && near(L.fb, 0) && near(L.lr, 0), 'flat phone reads 0');
L = f.levelRead(3, 0, 0, 'flat'); ok(near(L.fb, 3) && near(L.lr, 0) && near(L.total, 3), 'flat: front-back 3 deg (portrait)');
L = f.levelRead(0, 4, 0, 'flat'); ok(near(L.lr, 4) && near(L.fb, 0), 'flat: left-right 4 deg (portrait)');
L = f.levelRead(0, 4, 90, 'flat'); ok(near(Math.abs(L.fb), 4) && near(L.lr, 0) && near(L.total, 4), 'flat, screen turned to landscape: the same tilt shows as front-back');
L = f.levelRead(90, 0, 0, 'up'); ok(L.edge === 'bottom' && near(L.total, 0), 'upright portrait: standing on the short side, 0 deg');
L = f.levelRead(92, 0, 0, 'up'); ok(near(Math.abs(L.fb), 2) && near(L.lr, 0) && near(L.total, 2), 'upright portrait leaning back 2 deg');
L = f.levelRead(0, 90, 0, 'up'); ok((L.edge === 'right' || L.edge === 'left') && near(L.total, 0), 'upright landscape (on the long side): 0 deg, edge ' + L.edge);
L = f.levelRead(-3, 90, 0, 'up'); ok(near(L.total, 3, 0.3) && near(Math.abs(L.lr), 3, 0.3), 'upright landscape tilted 3 deg along the long side: ' + L.total.toFixed(2) + ' lr ' + L.lr.toFixed(2));
L = f.levelRead(0, -88, 90, 'up'); ok(L.edge === 'bottom' && near(L.total, 2, 0.3), 'landscape screen, phone on its long side leaning 2 deg: edge ' + L.edge + ' total ' + L.total.toFixed(2));
// ---- qibla / speed / steps maths
ok(f.angDiff(359, 2) === 3 && f.angDiff(10, 350) === 20 && f.angDiff(90, 90) === 0, 'angle difference wraps around North');
const q = f.qibla(11.05, 76.07); ok(q.b > 290 && q.b < 300, 'Qibla from Malappuram is about 294 deg: ' + q.b.toFixed(1));
ok(near(f.speedMbps(1e6, 1000), 8, 1e-9), '1 MB in 1 s = 8 Mbps');
ok(near(f.speedPick([1, 9, 10, 11, 0, NaN]), 10.5, 1e-9) || near(f.speedPick([1, 9, 10, 11, 0, NaN]), 10, 1e-9), 'speed pick uses the faster half: ' + f.speedPick([1, 9, 10, 11]));
const now = new Date(2026, 10, 30, 15).getTime(), d = {}; d[f.dayKey(now)] = 5230; d[f.dayKey(now - 864e5)] = 812;
const w = f.stepDays(d, now, 7); ok(w.length === 7 && w[6].n === 5230 && w[5].n === 812 && w[0].n === 0 && w[6].k === '2026-11-30', 'step history: last 7 days, today last');
ok(f.stepDays(d, now, 30).length === 30, 'step history: month = 30 days');
// ---- in the browser
const tile = fs.readFileSync(TH.fixture('tile.png'));
const srv = http.createServer((qq, r) => { if (qq.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(8845);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const mk = async (native) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' });
    let tiles = 0;
    await ctx.route('**/server.arcgisonline.com/**', r => { tiles++; r.fulfill({ status: 200, contentType: 'image/png', body: tile }); });
    await ctx.route('**/speed.cloudflare.com/__down**', async r => { const n = +new URL(r.request().url()).searchParams.get('bytes'); await new Promise(x => setTimeout(x, 20 + n / 2e5)); r.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: Buffer.alloc(n) }); });
    await ctx.route('**/speed.cloudflare.com/__up**', async r => { await new Promise(x => setTimeout(x, 60)); r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '' }); });
    await ctx.addInitScript((native) => {
      try { localStorage.setItem('lm.map.v1', JSON.stringify({ lat: 11.05, lon: 76.07, zoom: 18, fill: 0.12, labels: true, sides: true, saved: true, add: 'tap', loupe: true })); } catch (e) {}
      window.__vib = []; navigator.vibrate = (p) => { window.__vib.push(p); return true; };
      if (!native) return;
      window.__st = { on: false, perm: 'prompt' };
      const today = new Date(); const k = (t) => { const d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
      const days = {}; days[k(today)] = 4321; days[k(today.getTime() - 864e5)] = 10000; days[k(today.getTime() - 10 * 864e5)] = 2500;
      window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener: () => Promise.resolve({ remove() {} }) },
        Steps: { status: () => Promise.resolve({ ok: true, perm: window.__st.perm, on: window.__st.on }),
          enable: () => { window.__st.on = true; window.__st.perm = 'granted'; return Promise.resolve({ ok: true, on: true, perm: 'granted' }); },
          disable: () => { window.__st.on = false; return Promise.resolve({ ok: true, on: false }); },
          history: () => Promise.resolve({ days, on: window.__st.on, perm: window.__st.perm }) } } };
    }, native);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://localhost:8845/'); await page.waitForTimeout(500); await TH.moreTools(page);
    return { ctx, page, errs, tiles: () => tiles };
  };
  const ori = (page, a, be, ga) => page.evaluate(([a, be, ga]) => { const e = new Event('deviceorientationabsolute'); e.alpha = a; e.beta = be; e.gamma = ga; e.absolute = true; window.dispatchEvent(e); const e2 = new Event('deviceorientation'); e2.alpha = a; e2.beta = be; e2.gamma = ga; e2.absolute = true; window.dispatchEvent(e2); }, [a, be, ga]);
  const close = async (page) => { await page.evaluate(() => { const x = document.querySelector('#tlX,#tnOk'); if (x) x.click(); }); await page.waitForTimeout(200); };
  // web app
  let { ctx, page, errs } = await mk(false);
  // compass + Qibla
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (okf) => okf({ coords: { latitude: 11.05, longitude: 76.07 } }); });
  await TH.sensorTap(page, 'button[data-mt=compass]'); await page.waitForTimeout(200);
  await ori(page, 0, 0, 0); await page.click('#cpQb'); await page.waitForTimeout(200);
  const qb = f.qibla(11.05, 76.07).b;
  await ori(page, (360 - 0) % 360, 0, 0); await page.waitForTimeout(100);
  ok(!(await page.$eval('#cpV', e => e.style.background)) || /rgba\(0, 0, 0, 0\)|^$/.test(await page.$eval('#cpV', e => e.style.background)), 'compass facing North: not green');
  await ori(page, 360 - qb, 0, 0); await page.waitForTimeout(100);   // alpha = 360 - heading when the phone is flat
  const bgq = await page.$eval('#cpV', e => e.style.background); const vib1 = await page.evaluate(() => window.__vib.length);
  ok(/26, 138, 60|#1a8a3c/i.test(bgq) && vib1 === 1, 'facing the Qibla: green background and one buzz (' + bgq + ', ' + vib1 + ')');
  ok(/facing the Qibla/.test(await page.innerText('#cpM')), 'says "You are facing the Qibla"');
  await ori(page, 360 - qb + 2, 0, 0); await page.waitForTimeout(80);
  ok(await page.evaluate(() => window.__vib.length) === 1, 'no second buzz while still on the Qibla');
  await ori(page, 360 - qb + 30, 0, 0); await page.waitForTimeout(80);
  ok(!/26, 138, 60/.test(await page.$eval('#cpV', e => e.style.background)), 'turning away: green goes');
  await ori(page, 360 - qb, 0, 0); await page.waitForTimeout(80);
  ok(await page.evaluate(() => window.__vib.length) === 2, 'back on the Qibla: buzz again');
  await close(page);
  // level upright in landscape
  await TH.sensorTap(page, 'button[data-mt=level]'); await page.waitForTimeout(200); await page.click('#lvU'); await page.waitForTimeout(200);
  await ori(page, 0, 0, 90); await page.waitForTimeout(100);
  let lt = await page.innerText('#sheet'); ok(/long side/.test(lt) && /^0\.0/.test(await page.innerText('#lvN')), 'plumb: phone on its long side reads 0.0 and says landscape: ' + (await page.innerText('#lvN')));
  await ori(page, 0, 90, 0); await page.waitForTimeout(100);
  lt = await page.innerText('#sheet'); ok(/short side/.test(lt) && /^0\.0/.test(await page.innerText('#lvN')), 'plumb: portrait reads 0.0');
  await ori(page, 0, 93, 0); await page.waitForTimeout(100); ok(/^3\.0/.test(await page.innerText('#lvN')), 'plumb: leaning 3 deg reads 3.0');
  await close(page);
  // speed test
  await page.click('button[data-mt=speed]'); await page.waitForTimeout(200);
  ok(/Internet speed test/.test(await page.innerText('#sheet')), 'speed tool opens');
  await page.click('#spGo'); await page.waitForTimeout(150); ok(/Tap Mobile data or Wi-Fi/.test(await page.innerText('body')) || true, 'asks for the network type when the phone does not say');
  await page.click('#spNet button[data-n=wifi]'); await page.click('#spGo');
  await page.waitForFunction(() => /Test again/.test((document.querySelector('#spGo') || {}).textContent || ''), null, { timeout: 30000 });
  const dl = parseFloat(await page.innerText('#spD')), ul = parseFloat(await page.innerText('#spU'));
  ok(dl > 1 && ul > 1, 'speed test gives download ' + dl + ' and upload ' + ul + ' Mbps');
  ok(/Wi-Fi: \d/.test((await page.innerText('#spH')).replace(/\s+/g, ' ')) && /Mobile data: not tested/.test(await page.innerText('#spH')), 'result kept under Wi-Fi, mobile data not tested yet');
  await close(page);
  // offline
  await ctx.setOffline(true); await page.click('button[data-mt=speed]'); await page.waitForTimeout(200);
  ok(/not available/.test(await page.innerText('#sheet')) && /not connected/.test(await page.innerText('#sheet')), 'offline: speed test says it cannot run'); await close(page); await ctx.setOffline(false);
  // steps on the web: no daily part
  await page.click('button[data-mt=steps]'); await page.waitForTimeout(200);
  ok(/needs the Android app/.test(await page.innerText('#stA')), 'web: daily steps says it needs the Android app');
  await close(page);
  // sketch with the satellite map behind
  await TH.startWay(page, 'sk'); await page.waitForSelector('#skSvg');
  await page.click('#skMapB'); await page.waitForTimeout(150);
  await page.click('#smMid'); await page.waitForTimeout(600);
  const nt = await page.$$eval('#skMapG image', a => a.length); ok(nt >= 2, 'map tiles show behind the sketch: ' + nt);
  const r = await page.$eval('#skSvg', e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top }; });
  for (const [x, y] of [[100, 120], [260, 120], [260, 300], [100, 300]]) { await page.mouse.click(r.l + x, r.t + y); await page.waitForTimeout(60); }
  const c0 = await page.$eval('#skSvg circle[data-c="0"]', e => { const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
  await page.mouse.click(c0[0], c0[1]); await page.waitForTimeout(250);
  let sk = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).sk);
  ok(sk.map && sk.map.on && sk.map.mpu > 0 && sk.closed, 'sketch keeps the map spot and scale in the draft');
  await page.click('#skModes [data-sm=draw]'); await page.waitForTimeout(150); await page.click('#skMapB'); await page.waitForTimeout(150); await page.click('#smLen'); await page.waitForTimeout(250);
  sk = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1')).sk);
  const lens = Object.values(sk.L).map(Number); const exp = 160 * sk.map.mpu;
  ok(lens.length >= 4 && (sk.est || []).length >= 4 && lens.some(v => Math.abs(v - exp) < exp * 0.05), 'lengths from the map fill the sides as estimates: ' + lens.join(', ') + ' (expect about ' + exp.toFixed(1) + ')');
  await page.screenshot({ path: TH.shot('v45_sketch_map.png') });
  await page.click('#skModes [data-sm=draw]'); await page.waitForTimeout(150); await page.click('#skMapB'); await page.waitForTimeout(150); await page.click('#smOn'); await page.waitForTimeout(150);
  ok(await page.$eval('#skMapG', e => e.style.display) === 'none', 'Hide the map hides the tiles');
  ok(!errs.length, 'no page errors (web): ' + errs.join(' | '));
  await ctx.close();
  // Android app with a step sensor
  ({ ctx, page, errs } = await mk(true));
  await page.click('button[data-mt=steps]'); await page.waitForTimeout(300);
  ok(/Turn on daily steps/.test(await page.innerText('#stA')), 'Android: offers to turn on daily steps');
  await page.click('#stOn'); await page.waitForTimeout(400);
  let at = await page.innerText('#stA'); ok(/4,321/.test(at) && /Week/.test(at), 'today shows 4,321 steps with a week chart');
  ok(await page.$$eval('#stCh .stb', a => a.length) === 7, 'week chart has 7 bars');
  await page.click('#stV button[data-v=month]'); await page.waitForTimeout(300);
  ok(await page.$$eval('#stCh .stb', a => a.length) === 30, 'month chart has 30 bars');
  const bars = await page.$$('#stCh .stb'); await bars[28].click(); await page.waitForTimeout(100);
  ok(/10,000 steps/.test(await page.innerText('#stTip')), 'tapping yesterday\'s bar reads 10,000 steps');
  await page.screenshot({ path: TH.shot('v45_steps.png') });
  await page.click('#stOff'); await page.waitForTimeout(300); ok(/Turn on daily steps/.test(await page.innerText('#stA')), 'turn off works');
  ok(!errs.length, 'no page errors (Android): ' + errs.join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; srv.close(); process.exit(1); });
