// Shared test helpers. Tests are run from anywhere; paths are resolved from the repo root.
const path = require('path'), fs = require('fs'), os = require('os');
const root = path.resolve(__dirname, '..');
function loadPlaywright() {
  const tries = ['playwright', 'playwright-core', '/opt/npm-tools/node_modules/playwright'];
  for (const t of tries) { try { return require(t); } catch (e) { /* try next */ } }
  throw new Error('Playwright not found. Run "npm install" in the repo root (or set it up globally).');
}
function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const c = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'];
  return c.find(p => fs.existsSync(p));
}
const shots = path.join(__dirname, 'shots');
module.exports = {
  root,
  get chromium() { return loadPlaywright().chromium; },
  launchOpts() {
    const o = { args: ['--no-sandbox'] };
    const p = chromePath();
    if (p) o.executablePath = p; // otherwise Playwright's own bundled Chromium
    return o;
  },
  // Home > "Measure a new plot" > pick a way: 'gps' | 'map' | 'sk' | 'photo' | 'tape'
  // v54: everything starts on the Land screen (Map tab): GPS corner / tap the map / Sketch-tape (plan sheet)
  async startWay(page, m) {
    await page.click('nav button[data-tab=map]'); await page.waitForTimeout(250);
    if (await page.$('#lmode button[data-lm=area]:not(.on)')) { await page.click('#lmode button[data-lm=area]'); await page.waitForTimeout(100); }
    if (m === 'gps') { await page.click('#mTools'); await page.click('#lDet'); await page.waitForTimeout(150); return; }   // the plot details page with the GPS corner card
    if (m === 'sk' || m === 'photo' || m === 'tape') { await page.click('#lPlan'); await page.waitForSelector('#sheet button[data-m=' + m + ']'); await page.click('#sheet button[data-m=' + m + ']'); }
  },
  // v58: the less common tools are behind "More tools" on Home (stays open once opened)
  async moreTools(page) {
    if (await page.$('#moreT:not([open])')) { await page.click('#moreT > summary'); await page.waitForTimeout(100); }
  },
  // v55: compass / level / height open only after the phone sends motion data; this sends one reading right after the tap
  async sensorTap(page, sel) {
    await page.click(sel);
    for (let i = 0; i < 6; i++) {   // a real sensor streams readings; send a few while the check listens
      await page.evaluate(() => { for (const ty of ['deviceorientationabsolute', 'deviceorientation']) { const e = new Event(ty); e.alpha = 0; e.beta = 0; e.gamma = 0; window.dispatchEvent(e); } });
      await page.waitForTimeout(50);
    }
  },
  fixture: n => path.join(__dirname, 'fixtures', n),
  shot: n => { fs.mkdirSync(shots, { recursive: true }); return path.join(shots, n); },
  tmp: n => path.join(os.tmpdir(), n),
};
