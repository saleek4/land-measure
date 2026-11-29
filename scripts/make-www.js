// Copies the built web app into www/ for Capacitor (the Android app).
// The service worker is NOT copied: the Play Store delivers updates, and the page skips registering it when sw.js is missing.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const from = path.join(root, 'index.html');
if (!fs.existsSync(from)) { console.error('make-www: run "node build.js" first'); process.exit(1); }
fs.rmSync(path.join(root, 'www'), { recursive: true, force: true });
fs.mkdirSync(path.join(root, 'www'), { recursive: true });
fs.copyFileSync(from, path.join(root, 'www', 'index.html'));
console.log('www/index.html ready (' + fs.statSync(path.join(root, 'www', 'index.html')).size + ' bytes)');
