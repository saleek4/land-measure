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

// ---------- AR measure (ARCore): copy plugin sources, register them, add permission / activity / dependency ----------
const ARV = process.env.ARCORE_VERSION || '1.50.0';
const pkgDir = path.join(root, 'src', 'main', 'java', 'com', 'simplesolve', 'measureall');
if (!fs.existsSync(pkgDir)) fail('java package folder not found: ' + pkgDir);
['ArMeasureActivity.java', 'ArMeasurePlugin.java', 'SensorsPlugin.java', 'GnssPlugin.java', 'StepsPlugin.java', 'StepsWorker.java'].forEach((f) => {
  const s = path.join(__dirname, '..', 'android-src', f);
  if (!fs.existsSync(s)) fail('missing ' + s);
  fs.copyFileSync(s, path.join(pkgDir, f));
});
const ma = path.join(pkgDir, 'MainActivity.java');
fs.writeFileSync(ma, [
  'package com.simplesolve.measureall;',
  '',
  'import android.os.Bundle;',
  'import com.getcapacitor.BridgeActivity;',
  '',
  'public class MainActivity extends BridgeActivity {',
  '    @Override',
  '    public void onCreate(Bundle savedInstanceState) {',
  '        registerPlugin(ArMeasurePlugin.class);',
  '        registerPlugin(SensorsPlugin.class);',
  '        registerPlugin(GnssPlugin.class);',
  '        registerPlugin(StepsPlugin.class);',
  '        super.onCreate(savedInstanceState);',
  '    }',
  '}',
  ''
].join('\n'));

let m2 = fs.readFileSync(mf, 'utf8');
const arAdd = [];
if (m2.indexOf('android.permission.CAMERA') < 0) arAdd.push('<uses-permission android:name="android.permission.CAMERA" />');
if (m2.indexOf('android.hardware.camera.ar') < 0) arAdd.push('<uses-feature android:name="android.hardware.camera.ar" android:required="false" />');
if (arAdd.length) m2 = m2.replace('</manifest>', '    ' + arAdd.join('\n    ') + '\n</manifest>');
if (m2.indexOf('ArMeasureActivity') < 0) {
  if (m2.indexOf('</application>') < 0) fail('</application> not found');
  m2 = m2.replace('</application>',
    '        <meta-data android:name="com.google.ar.core" android:value="optional" />\n' +
    '        <activity android:name=".ArMeasureActivity" android:exported="false" android:screenOrientation="portrait" android:configChanges="orientation|screenSize|keyboardHidden" android:theme="@android:style/Theme.NoTitleBar.Fullscreen" />\n' +
    '    </application>');
}
fs.writeFileSync(mf, m2);

let g2 = fs.readFileSync(bg, 'utf8');
if (g2.indexOf('com.google.ar:core') < 0) {
  if (!/dependencies\s*\{/.test(g2)) fail('dependencies block not found in app/build.gradle');
  g2 = g2.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'com.google.ar:core:" + ARV + "'");
  fs.writeFileSync(bg, g2);
}
console.log('android-patch: AR measure added (ARCore ' + ARV + ')');

// Android Auto Backup: lets Google back up the app data (saved plots) to the user's own Google account, if the user has phone backup on.
let m3 = fs.readFileSync(mf, 'utf8');
if (/<application[^>]*android:allowBackup="false"/.test(m3)) m3 = m3.replace(/(<application[^>]*)android:allowBackup="false"/, '$1android:allowBackup="true"');
else if (!/<application[^>]*android:allowBackup=/.test(m3)) m3 = m3.replace('<application', '<application android:allowBackup="true"');
fs.writeFileSync(mf, m3);
console.log('android-patch: allowBackup on');

// Google Play Billing: Play Console lets you create subscriptions / in-app products only after a build with the
// BILLING permission is uploaded. The library adds that permission; the explicit line keeps it even if the library is removed.
const BILLV = process.env.BILLING_VERSION || '8.0.0';
let m4 = fs.readFileSync(mf, 'utf8');
if (m4.indexOf('com.android.vending.BILLING') < 0) {
  m4 = m4.replace('</manifest>', '    <uses-permission android:name="com.android.vending.BILLING" />\n</manifest>');
  fs.writeFileSync(mf, m4);
}
let g3 = fs.readFileSync(bg, 'utf8');
if (g3.indexOf('com.android.billingclient:billing') < 0) {
  g3 = g3.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'com.android.billingclient:billing:" + BILLV + "'");
  fs.writeFileSync(bg, g3);
}
console.log('android-patch: Play Billing ' + BILLV + ' + BILLING permission added');

// Daily steps: hardware step counter read by a WorkManager job about every 15 minutes (StepsWorker).
// ACTIVITY_RECOGNITION is the "Physical activity" runtime permission (Android 10+); the step sensor is optional.
const WORKV = process.env.WORK_VERSION || '2.9.1';
let m5 = fs.readFileSync(mf, 'utf8');
const stAdd = [];
if (m5.indexOf('android.permission.ACTIVITY_RECOGNITION') < 0) stAdd.push('<uses-permission android:name="android.permission.ACTIVITY_RECOGNITION" />');
if (m5.indexOf('android.hardware.sensor.stepcounter') < 0) stAdd.push('<uses-feature android:name="android.hardware.sensor.stepcounter" android:required="false" />');
if (stAdd.length) { m5 = m5.replace('</manifest>', '    ' + stAdd.join('\n    ') + '\n</manifest>'); fs.writeFileSync(mf, m5); }
let g4 = fs.readFileSync(bg, 'utf8');
if (g4.indexOf('androidx.work:work-runtime') < 0) {
  g4 = g4.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'androidx.work:work-runtime:" + WORKV + "'\n    implementation 'com.google.guava:guava:33.8.0-android'   // the ad SDK drops ListenableFuture, which WorkManager needs");
  fs.writeFileSync(bg, g4);
}
console.log('android-patch: daily steps added (WorkManager ' + WORKV + ')');

// v55 ads (AdMob, @capacitor-community/admob): the SDK needs the AdMob app id in the manifest, or the app stops at start.
// ADMOB_APP_ID (GitHub variable) = the owner's real id; until then Google's public TEST app id (shows only test ads).
const ADMOB = process.env.ADMOB_APP_ID || 'ca-app-pub-3940256099942544~3347511713';
let m6 = fs.readFileSync(mf, 'utf8');
if (m6.indexOf('com.google.android.gms.ads.APPLICATION_ID') < 0) {
  if (m6.indexOf('</application>') < 0) fail('</application> not found');
  m6 = m6.replace('</application>', '    <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="' + ADMOB + '" />\n    </application>');
  fs.writeFileSync(mf, m6);
}
console.log('android-patch: AdMob app id ' + (process.env.ADMOB_APP_ID ? 'set' : 'TEST'));
