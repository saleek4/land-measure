// Count tool "Show one object": golden, textured, touching objects on a shiny grey tray (like snacks on a steel tray).
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(TH.root + '/index.html', 'utf8');
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1; };
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(8846);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8846/'); await page.waitForTimeout(400); await TH.moreTools(page);
  // make the test photo: 4 x 3 golden squares (12), touching with thin dark gaps, on a noisy grey tray with bright streaks, a dark border outside
  const png = await page.evaluate(() => {
    const W = 600, H = 800, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    x.fillStyle = '#222'; x.fillRect(0, 0, W, H); x.fillStyle = '#b8bcc0'; x.fillRect(40, 60, 520, 680);
    for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.2 + rnd() * 0.3) + ')'; x.fillRect(40 + rnd() * 500, 60, 6, 680); }
    for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) {
      const sz = 120 + r * 12, gx = 70 + k * (sz + 6) + (r % 2) * 10, gy = 90 + r * 160;
      x.fillStyle = 'rgb(' + (195 + rnd() * 20) + ',' + (135 + rnd() * 20) + ',' + (60 + rnd() * 20) + ')'; x.fillRect(gx, gy, sz, sz - 8);
      x.fillStyle = 'rgba(245,225,170,.8)'; x.beginPath(); x.arc(gx + sz / 2, gy + sz / 2, sz * 0.25, 0, 7); x.fill();
      x.fillStyle = 'rgba(90,40,20,.9)'; x.beginPath(); x.arc(gx + sz * 0.3, gy + sz * 0.65, 7, 0, 7); x.fill();
      for (let d = 0; d < 120; d++) { x.fillStyle = 'rgba(255,240,200,.5)'; x.fillRect(gx + rnd() * sz, gy + rnd() * (sz - 8), 2, 2); }
    }
    return c.toDataURL('image/png').split(',')[1];
  });
  const file = TH.tmp('count_sample.png'); fs.writeFileSync(file, Buffer.from(png, 'base64'));
  await page.click('button[data-mt=count]'); await page.waitForTimeout(200);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ctP')]); await fc.setFiles(file); await page.waitForTimeout(900);
  const auto = parseInt(await page.innerText('#ctN')); console.log('INFO auto count (old way):', auto);
  ok(/Show one object/.test(await page.innerText('#ctH')), 'after the photo the hint points to Show one object');
  await page.click('#ctS'); ok(/tap the middle of ONE object/i.test(await page.innerText('#ctH')), 'Show one object asks for a tap');
  const bb = await page.locator('#ctC').boundingBox(), P = (px, py) => [bb.x + bb.width * px / 600, bb.y + bb.height * py / 800];
  // tap the golden part of the second object of row 2 (not its pale centre)
  let p = P(70 + 132 + 6 + 10 + 20, 250 + 20); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(900);
  ok(await page.isVisible('#ctR'), 'size slider shows after the sample tap');
  await page.$eval('#ctR', e => { e.value = Math.round(66 * 390 / 600 * 600 / 600 * (520 / 800) * 800 / 520); e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(1200);
  const n1 = parseInt(await page.innerText('#ctN')); ok(n1 >= 10 && n1 <= 14, 'like the sample: about 12 objects, got ' + n1);
  ok(/like the sample/.test(await page.innerText('#ctD')), 'mode button says like the sample');
  // box round the first two rows only -> about 6
  await page.click('#ctB'); const b1 = P(45, 70), b2 = P(555, 395);
  await page.mouse.move(b1[0], b1[1]); await page.mouse.down(); await page.mouse.move(b2[0], b2[1], { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(1200);
  const n2 = parseInt(await page.innerText('#ctN')); ok(n2 >= 5 && n2 <= 7, 'only in the box (2 rows): about 6, got ' + n2);
  ok(/Remove the box/.test(await page.innerText('#ctB')), 'box button now removes the box');
  // tap to add one by hand
  p = P(300, 600); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(150);
  ok(parseInt(await page.innerText('#ctN')) === n2 + 1, 'tap adds one by hand');
  await page.click('#ctO'); await page.waitForTimeout(900); ok(/auto/.test(await page.innerText('#ctD')), 'Start again goes back to auto');
  await page.screenshot({ path: TH.shot('count_sample.png') });
  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; srv.close(); process.exit(1); });
