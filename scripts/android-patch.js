// Runs in the build (GitHub Actions) right after "npx cap add android".
// 1) adds the location permissions the app needs, 2) sets versionCode / versionName from the environment.
// It stops with an error when a pattern is not found, so a changed Capacitor template is noticed and not ignored.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'android', 'app');
const fail = (m) => { console.error('android-patch: ' + m); process.exit(1); };

const mf = path.join(root, 'src', 'main', 'AndroidManifest.xml');
if (!fs.existsSync(mf)) fail('AndroidManifest.xml not found. Did "npx cap add android" run?');
let x = fs.readFileSync(mf, 'utf8');
const need = [
  '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  '<uses-feature android:name="android.hardware.location.gps" android:required="false" />'
];
const add = need.filter((l) => x.indexOf(l.match(/android:name="([^"]+)"/)[1]) < 0);
if (add.length) {
  if (x.indexOf('</manifest>') < 0) fail('</manifest> not found');
  x = x.replace('</manifest>', '    ' + add.join('\n    ') + '\n</manifest>');
  fs.writeFileSync(mf, x);
}
if (x.indexOf('android.permission.INTERNET') < 0) fail('INTERNET permission missing in the template');

const bg = path.join(root, 'build.gradle');
let g = fs.readFileSync(bg, 'utf8');
const code = process.env.VERSION_CODE || '1', name = process.env.VERSION_NAME || '0.1.0';
if (!/versionCode\s*=?\s*\d+/.test(g) || !/versionName\s*=?\s*"[^"]*"/.test(g)) fail('versionCode / versionName not found in app/build.gradle');
g = g.replace(/(versionCode\s*=?\s*)\d+/, '$1' + code).replace(/(versionName\s*=?\s*)"[^"]*"/, '$1"' + name + '"');
fs.writeFileSync(bg, g);
console.log('android-patch: permissions ok, versionCode ' + code + ', versionName ' + name);
