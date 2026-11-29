// New tools: KML / GeoJSON import, "Edit this plot" (saved plot edited in place), the point "2 lengths" tab, "Measure again and average"
const TH = require('./helpers'); const chromium = TH.chromium;
const http = require('http'), fs = require('fs');
const srv = http.createServer((q, r) => { if (q.url.indexOf('sw.js') >= 0) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(TH.root + '/index.html')); }).listen(8816);
const tile = fs.readFileSync(TH.fixture('tile.png'));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const LAT = 11.05, LON = 76.07, H = 0.0001, mLat = 110574, mLon = 111320 * Math.cos(LAT * Math.PI / 180);
const dm = (a, b) => Math.hypot((a.lat - b.lat) * mLat, (a.lon - b.lon) * mLon);
(async () => {
  const b = await chromium.launch(TH.launchOpts());
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, permissions: ['geolocation'], geolocation: { latitude: LAT, longitude: LON, accuracy: 5 } });
  await ctx.route('**/server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: tile, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.addInitScript(({ LAT, LON, H }) => {
    try { localStorage.setItem('lm.backupask.v1', String(Date.now())); } catch (e) {}
    try { if (!localStorage.getItem('lm.settings.v1')) localStorage.setItem('lm.settings.v1', JSON.stringify({ dur: 2, maxAcc: 20, unit: 'cent' })); } catch (e) {}
    try { if (!localStorage.getItem('lm.map.v1')) localStorage.setItem('lm.map.v1', JSON.stringify({ lat: LAT, lon: LON, zoom: 19, fill: 0.12, labels: true, sides: true, saved: true, add: 'tap', loupe: true })); } catch (e) {}
    try { if (!localStorage.getItem('lm.plots.v1')) localStorage.setItem('lm.plots.v1', JSON.stringify([{ id: 'seed1', name: 'Seed plot', place: 'Test', notes: '', ts: 1000, upd: 1000, mode: 'corners',
      corners: [[LAT + H, LON - H], [LAT + H, LON + H], [LAT - H, LON + H], [LAT - H, LON - H]].map(p => ({ lat: p[0], lon: p[1], acc: 3, n: 1, total: 1, alt: null, altAcc: null, src: 'map' })), holes: [], area: 480, per: 88, sig: 5, src: 'map' }])); } catch (e) {}
  }, { LAT, LON, H });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8816/'); await page.waitForTimeout(500);
  const tab = async (t) => { await page.click('nav button[data-tab=' + t + ']'); await page.waitForTimeout(300); };
  const plots = () => page.evaluate(() => JSON.parse(localStorage.getItem('lm.plots.v1') || '[]'));
  const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem('lm.draft.v1') || '{"corners":[]}'));
  const toastT = () => page.evaluate(() => { const t = document.querySelector('#toast'); return t ? t.textContent : ''; });
  const names = () => page.$$eval('.plotitem b', e => e.map(x => x.textContent));
  const discard = async () => { await tab('measure'); await page.click('#bNewPlot'); await page.waitForSelector('#sheet button[data-m=map]'); await page.click('#sheet button[data-m=map]'); await page.waitForSelector('#sheet button.danger'); await page.click('#sheet button.danger'); await page.waitForTimeout(500); };
  const doImport = async (txt) => { if (await page.isVisible('#iNo')) await page.click('#iNo'); await tab('more'); await page.click('#bImp'); await page.waitForSelector('#iTxt'); await page.fill('#iTxt', txt); await page.click('#iOk'); await page.waitForTimeout(500); };

  // ===== 1. KML / GeoJSON import
  const sq = (lon, lat, s) => [[lon, lat], [lon + s, lat], [lon + s, lat + s], [lon, lat + s], [lon, lat]].map(p => p.join(',') + ',0').join(' ');
  const kml = '<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>'
    + '<Placemark><name>KML One</name><Polygon><outerBoundaryIs><LinearRing><coordinates>' + sq(76.0, 11.0, 0.001) + '</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>'
    + '<Placemark><name>KML Two</name><Polygon><outerBoundaryIs><LinearRing><coordinates>' + sq(76.01, 11.0, 0.0005) + '</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>'
    + '<Placemark><name>Open</name><LineString><coordinates>76.02,11.0 76.021,11.0 76.021,11.001</coordinates></LineString></Placemark>'
    + '<Placemark><name>Pin</name><Point><coordinates>76.03,11.0</coordinates></Point></Placemark></Document></kml>';
  await doImport(kml);
  ok(/Imported 2 plots/.test(await toastT()) && /1 skipped/.test(await toastT()), 'KML import says 2 plots, 1 skipped: ' + await toastT());
  ok(JSON.stringify((await names()).slice(0, 3)) === JSON.stringify(['KML One', 'KML Two', 'Seed plot']), 'the plots are listed in file order, above the old one: ' + JSON.stringify(await names()));
  let pl = await plots(), k1 = pl.find(p => p.name === 'KML One');
  const expA = 0.001 * 110574 * 0.001 * 111320 * Math.cos(11.0005 * Math.PI / 180);
  ok(k1 && Math.abs(k1.area - expA) / expA < 0.01 && k1.corners.length === 4 && k1.src === 'map', 'KML One has about the right area (' + (k1 && Math.round(k1.area)) + ' m2, expected ' + Math.round(expA) + ')');
  ok(k1 && /Imported from a pasted file/.test(k1.notes) && /3 m/.test(k1.notes), 'the note says where it came from and that accuracy is assumed');
  await page.click('.plotitem'); await page.waitForTimeout(300);
  ok(/Imported from a pasted file/.test(await page.innerText('#app')), 'the plot page shows the note');
  const gj = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Geo plot' }, geometry: { type: 'Polygon', coordinates: [[[76.1, 11], [76.1005, 11], [76.1005, 11.0005], [76.1, 11.0005], [76.1, 11]]] } }] });
  await tab('more'); await page.click('#bImp'); await page.waitForSelector('#iFile');
  await page.setInputFiles('#iFile', { name: 'garden.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(gj) }); await page.waitForTimeout(400);
  ok((await page.inputValue('#iTxt')).indexOf('Geo plot') > 0, 'picking a file fills the text box');
  await page.click('#iOk'); await page.waitForTimeout(500);
  ok(/Geo plot/.test(await page.innerText('#app')) && await page.isVisible('#bBack') && /garden\.geojson/.test(await page.innerText('#app')), 'one imported plot opens straight away and names the file');
  const n0 = (await plots()).length;
  await doImport('hello world'); ok(/not a valid backup, KML or GeoJSON/.test(await toastT()) && (await plots()).length === n0, 'junk text is refused and nothing is added');
  await doImport('<kml><Placemark><LineString><coordinates>1,1 2,2 3,1</coordinates></LineString></Placemark></kml>'); ok(/No closed outlines/.test(await toastT()), 'a file with only open lines says so: ' + await toastT());

  // ===== 2. Edit this plot (in place)
  if (await page.isVisible('#iNo')) await page.click('#iNo');
  await tab('plots'); await page.click('.plotitem:has-text("Seed plot")'); await page.waitForSelector('#bEditPlot');
  const before = (await plots()).find(p => p.id === 'seed1'), nBefore = (await plots()).length;
  await page.click('#bEditPlot'); await page.waitForSelector('#mapc'); await page.waitForTimeout(600);
  let d = await draft();
  ok(d.editId === 'seed1' && d.corners.length === 4 && d.name === 'Seed plot', 'Edit opens the saved plot as the plot in progress (editId kept)');
  ok(/Editing Seed plot/.test(await toastT()), 'toast says what is being edited');
  await page.click('#mFit'); await page.waitForTimeout(900);
  const Rc = await page.evaluate(() => { const r = document.querySelector('#mapc').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const mX = (lon, z) => (lon + 180) / 360 * 256 * 2 ** z, mY = (lat, z) => { const q = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + q) / (1 - q)) / (4 * Math.PI)) * 256 * 2 ** z; };
  const scr = async (c) => { const v = await page.evaluate(() => JSON.parse(localStorage.getItem('lm.map.v1'))); return { x: Rc.x + Rc.w / 2 + mX(c.lon, v.zoom) - mX(v.lon, v.zoom), y: Rc.y + Rc.h / 2 + mY(c.lat, v.zoom) - mY(v.lat, v.zoom) }; };
  const P0 = await scr(d.corners[0]); await page.mouse.click(P0.x, P0.y); await page.waitForSelector('#eTab', { timeout: 4000 });
  ok(/Point 1/.test(await page.innerText('.edh')), 'tapping a point opens its edit card');

  // ===== 3. the "2 lengths" tab
  ok((await page.$$eval('#eTab button', e => e.map(x => x.textContent))).some(t => /2 lengths/.test(t)), 'the point card has a "2 lengths" tab');
  await page.click('#eTab button:has-text("2 lengths")'); await page.waitForSelector('#e2la');
  ok(await page.$eval('#e2Ok', e => e.disabled) && /Type both lengths/.test(await page.innerText('#e2r')), 'with no lengths typed the button is off and says so');
  const c0 = d.corners[0], c1 = d.corners[1], c3 = d.corners[3];
  ok(/now 2[12]\./.test(await page.getAttribute('#e2la', 'placeholder')), 'the box shows the present length as a hint: ' + await page.getAttribute('#e2la', 'placeholder'));
  await page.fill('#e2la', '10'); await page.fill('#e2lb', '10'); await page.waitForTimeout(150);
  ok(/do not meet/.test(await page.innerText('#e2r')) && await page.$eval('#e2Ok', e => e.disabled), 'lengths that cannot meet are explained: ' + (await page.innerText('#e2r')).slice(0, 80));
  await page.fill('#e2la', '24'); await page.fill('#e2lb', '20'); await page.waitForTimeout(150);
  ok(/moves/.test(await page.innerText('#e2r')) && !(await page.$eval('#e2Ok', e => e.disabled)), 'good lengths say how far the point moves: ' + (await page.innerText('#e2r')).slice(0, 60));
  await page.click('#e2Flip'); await page.waitForTimeout(150); const flipTxt = await page.innerText('#e2r'); await page.click('#e2Flip'); await page.waitForTimeout(100);
  ok(/moves/.test(flipTxt) && flipTxt !== await page.innerText('#e2r'), 'Other side gives a different move: ' + flipTxt.slice(0, 50));
  await page.click('#e2Ok'); await page.waitForTimeout(400);
  d = await draft();
  ok(Math.abs(dm(d.corners[0], c3) - 24) < 0.03 && Math.abs(dm(d.corners[0], c1) - 20) < 0.03, 'the point now is 24 m from point 4 and 20 m from point 2 (' + dm(d.corners[0], c3).toFixed(2) + ', ' + dm(d.corners[0], c1).toFixed(2) + ')');
  ok(d.corners[0].lat > LAT - H * 0.5, 'it stayed on the same side of the line (the near one was chosen)');
  ok(d.corners[1].lat === c1.lat && d.corners[3].lon === c3.lon, 'the other points did not move');
  await page.waitForSelector('#eUn'); await page.click('#eUn'); await page.waitForTimeout(300);
  d = await draft(); ok(dm(d.corners[0], c0) < 0.001, 'Undo edit puts the point back exactly');
  // redo and keep the change
  if (await page.isVisible('#eRe')) { await page.click('#eRe'); await page.waitForTimeout(300); }
  d = await draft(); const moved = d.corners[0];
  ok(Math.abs(dm(moved, c3) - 24) < 0.03, 'Redo applies it again');

  // ===== 4. save changes replaces the saved plot
  if (await page.isVisible('#eDone')) await page.click('#eDone'); await page.waitForTimeout(200);
  await tab('measure'); await page.waitForSelector('#bSave');
  ok(/Save changes/.test(await page.innerText('#bSave')) && /editing a saved plot/i.test(await page.innerText('#app')), 'Home says Save changes and explains it');
  await tab('map'); await page.waitForSelector('#mSave'); await page.click('#mSave'); await page.waitForSelector('#sOk'); ok(/Save changes/.test(await page.innerText('#sheet h3')), 'the Map save sheet is titled Save changes');
  await page.click('#sCan'); await tab('measure'); await page.waitForSelector('#bSave');
  await page.click('#bSave'); await page.waitForTimeout(700);
  pl = await plots(); const after = pl.find(p => p.id === 'seed1');
  ok(pl.length === nBefore && after && after.ts === before.ts && dm(after.corners[0], moved) < 0.001, 'the same plot (id, place in list) now has the new point; no duplicate (' + pl.length + ' plots)');
  ok(/Changes saved/.test(await toastT()) && /Seed plot/.test(await page.innerText('#app')), 'toast: Changes saved, and the plot page is shown');
  ok(after.area !== before.area, 'the area was recalculated (' + Math.round(before.area) + ' to ' + Math.round(after.area) + ' m2)');
  d = await draft(); ok(!d.editId && d.corners.length === 0, 'the draft is empty again afterwards');

  // ===== 5. Edit a copy still works, and New plot throws an edit away without touching the saved plot
  await page.click('#bMap'); await page.waitForSelector('#mCopy'); await page.click('#mCopy'); await page.waitForSelector('#sheet button.pri');
  ok(/Edit this plot/.test(await page.innerText('#sheet')) && /Edit a copy/.test(await page.innerText('#sheet')), 'Edit offers: this plot or a copy');
  await page.click('#sheet button:has-text("Edit a copy")'); await page.waitForTimeout(600);
  d = await draft(); ok(!d.editId && d.name === 'Seed plot (copy)' && d.corners.length === 4, 'a copy has no editId and its own name');
  await discard();
  ok((await plots()).length === nBefore, 'throwing the copy away added nothing');
  await tab('plots'); await page.click('.plotitem:has-text("Seed plot")'); await page.click('#bEditPlot'); await page.waitForSelector('#mapc'); await page.waitForTimeout(400);
  await discard();
  pl = await plots(); ok(pl.length === nBefore && pl.find(p => p.id === 'seed1').corners[0].lat === after.corners[0].lat, 'an edit that is thrown away leaves the saved plot as it was');

  // ===== 6. measure a GPS corner again and average
  await page.evaluate(() => { localStorage.removeItem('lm.draft.v1'); }); await page.reload(); await page.waitForTimeout(500); await tab('measure');
  await TH.startWay(page, 'gps'); await page.waitForTimeout(300);
  const fix = async (dx, dy, acc) => { for (let k = 0; k < 3; k++) { await ctx.setGeolocation({ latitude: LAT + dy / mLat + (k - 1) * 1e-7, longitude: LON + dx / mLon, accuracy: acc }); await page.waitForTimeout(300); } };
  for (const [x, y] of [[0, 0], [40, 0], [40, 30]]) {
    await ctx.setGeolocation({ latitude: LAT + y / mLat, longitude: LON + x / mLon, accuracy: 4 }); await page.waitForTimeout(300);
    await page.click('#bCap'); await page.waitForTimeout(400); await fix(x, y, 4); await page.waitForSelector('#bCap', { timeout: 8000 });
  }
  d = await draft(); ok(d.corners.length === 3 && !d.corners[2].runs, 'three corners captured by GPS');
  const g2 = d.corners[2];
  await page.click('.corners button[data-c="2"]'); await page.waitForSelector('#sheet button');
  ok(/Measure again and average/.test(await page.innerText('#sheet')), 'a GPS corner offers Measure again and average');
  await page.click('#sheet button:has-text("Measure again and average")'); await page.waitForTimeout(500); await fix(40.5, 30.5, 4); await page.waitForSelector('#bCap', { timeout: 8000 });
  d = await draft(); const a2 = d.corners[2];
  ok(a2.runs === 2 && dm(a2, g2) < 1.2 && dm(a2, g2) > 0.1 && a2.acc < g2.acc && a2.acc >= 0.7 * g2.acc - 0.01, 'two close runs are averaged: runs ' + a2.runs + ', moved ' + dm(a2, g2).toFixed(2) + ' m, accuracy ' + g2.acc.toFixed(2) + ' to ' + a2.acc.toFixed(2));
  ok(/×2/.test(await page.innerText('.corners')), 'the corner chip shows ×2');
  ok(/2 runs averaged/.test(await toastT()), 'toast: ' + await toastT());
  // runs that disagree
  await page.click('.corners button[data-c="2"]'); await page.click('#sheet button:has-text("Measure again and average")'); await page.waitForTimeout(500); await fix(70, 60, 4); await page.waitForSelector('#sheet button:has-text("Use the new run")', { timeout: 8000 });
  ok(/The two runs differ/.test(await page.innerText('#sheet')), 'runs far apart ask what to do: ' + (await page.innerText('#sheet')).replace(/\n/g, ' ').slice(0, 110));
  await page.click('#sheet button:has-text("Keep the old run")'); await page.waitForTimeout(300);
  d = await draft(); ok(dm(d.corners[2], a2) < 0.001 && d.corners[2].runs === 2, 'Keep the old run changes nothing');
  await page.click('.corners button[data-c="2"]'); await page.click('#sheet button:has-text("Measure again and average")'); await page.waitForTimeout(500); await fix(70, 60, 4); await page.waitForSelector('#sheet button:has-text("Use the new run")', { timeout: 8000 });
  await page.click('#sheet button:has-text("Use the new run")'); await page.waitForTimeout(300);
  d = await draft(); const nx = { lat: LAT + 60 / mLat, lon: LON + 70 / mLon };
  ok(dm(d.corners[2], nx) < 1 && !d.corners[2].runs, 'Use the new run replaces the corner (' + dm(d.corners[2], nx).toFixed(2) + ' m from the new fix)');
  ok(errs.length === 0, 'no JS errors ' + errs.join('|'));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1); });
