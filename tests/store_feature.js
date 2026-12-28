// Makes store/feature-graphic-1024x500.png. Run: node tests/store_feature.js
const TH = require('./helpers'), fs = require('fs');
(async () => {
  const b = await TH.chromium.launch(TH.launchOpts()); const p = await b.newPage({ viewport: { width: 1024, height: 500 } });
  const ph = 'data:image/png;base64,' + fs.readFileSync(TH.root + '/store/phone/3_result.png').toString('base64');
  await p.setContent(`<body style="margin:0;width:1024px;height:500px;overflow:hidden;background:#3f5320;color:#fff;font-family:'Segoe UI',Arial,sans-serif;position:relative">
  <div style="position:absolute;left:64px;top:128px;width:560px"><div style="font-size:82px;font-weight:700;letter-spacing:-1px;line-height:1">Measure All</div>
  <div style="font-size:33px;margin-top:26px;line-height:1.35">Land area, compass, level and more</div><div style="font-size:26px;margin-top:22px;color:#dfe7cc">GPS corners, satellite map, tape sketch</div></div>
  <img src="${ph}" style="position:absolute;right:70px;top:46px;width:270px;border-radius:26px;border:8px solid #1d2610"></body>`);
  await p.waitForTimeout(400); await p.screenshot({ path: TH.root + '/store/feature-graphic-1024x500.png' }); await b.close();
})();
