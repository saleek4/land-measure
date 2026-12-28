// Makes the Play Store phone pictures (1080 x 1920, Play wants 9:16) into store/phone. Run: node tests/store_shots.js
const TH = require('./helpers'), http = require('http'), fs = require('fs'), path = require('path');
const srv = http.createServer((q, r) => { if (q.url.includes('sw.js')) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(TH.root + '/index.html')); }).listen(8872);
const out = n => path.join(TH.root, 'store', 'phone', n + '.png');
(async () => {
  const b = await TH.chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 405, height: 720 }, deviceScaleFactor: 8 / 3, hasTouch: true, isMobile: true });
  await ctx.route('**/server.arcgisonline.com/**', r => r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('lm.backupask.v1', String(Date.now())); localStorage.setItem('lm.backup.v1', localStorage.getItem('lm.backup.v1') || JSON.stringify({ ts: Date.now(), n: 0 })); });
  const p = await ctx.newPage(); p.setDefaultTimeout(6000);
  await p.goto('http://localhost:8872/'); await p.waitForTimeout(600);
  await p.screenshot({ path: out('1_home') });
  await TH.startWay(p, 'sk'); await p.waitForSelector('#skSvg');
  const o = await p.$eval('#skSvg', e => { const r = e.getBoundingClientRect(); return [r.left, r.top]; });
  for (const c of [[70, 50], [270, 50], [270, 250], [70, 250]]) { await p.mouse.click(o[0] + c[0], o[1] + c[1]); await p.waitForTimeout(60); }
  await p.click('#skCl'); await p.waitForTimeout(200);
  await p.click('#skModes [data-sm="len"]'); if (await p.$('#skStart')) await p.click('#skStart');
  for (const v of ['18.2', '20.5', '18.6', '20.1']) { await p.fill('#skIn', v); await p.click('#skNext'); await p.waitForTimeout(60); }
  await p.click('#skModes [data-sm="cross"]'); await p.waitForTimeout(150);
  const tc = async i => { const q = await p.$eval('#skSvg circle[data-c="' + i + '"]', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.mouse.click(q[0], q[1]); await p.waitForTimeout(80); };
  await tc(0); await tc(2); await p.fill('#skIn', '27.3'); await p.waitForTimeout(150);
  await p.click('#skZf'); await p.waitForTimeout(200); await p.screenshot({ path: out('2_sketch') });
  await p.click('#skModes [data-sm="res"]'); await p.waitForTimeout(300);
  await p.screenshot({ path: out('3_result') });
  await p.click('#skX'); await p.waitForTimeout(300);
  await p.click('nav button[data-tab=conv]'); await p.waitForTimeout(300); await p.screenshot({ path: out('4_convert') });
  await p.click('#bConv'); await p.waitForTimeout(500); await p.screenshot({ path: out('5_area_units') });
  await b.close(); srv.close();
})().catch(e => { console.log(e); process.exit(1); });
