import fs from 'node:fs';
import path from 'node:path';

// 1. Safety check: if index.html is in root instead of www/, copy it into www/
const wwwDir = path.resolve('www');
const wwwIndex = path.join(wwwDir, 'index.html');
const rootIndex = path.resolve('index.html');

if (!fs.existsSync(wwwDir)) {
  fs.mkdirSync(wwwDir, { recursive: true });
}
if (!fs.existsSync(wwwIndex) && fs.existsSync(rootIndex)) {
  fs.copyFileSync(rootIndex, wwwIndex);
  console.log('Copied root index.html into www/index.html');
}

// 2. Patch AndroidManifest.xml with Microphone, Camera, and Phone Dialer permissions
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
if (!fs.existsSync(manifestPath)) {
  console.log('Android folder not created yet. Run "npx cap add android" first.');
  process.exit(0);
}

let manifest = fs.readFileSync(manifestPath, 'utf8');

const additions = [];

if (!manifest.includes('android.permission.RECORD_AUDIO')) {
  additions.push(
    '    <uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '    <uses-feature android:name="android.hardware.microphone" android:required="false" />'
  );
}

if (!manifest.includes('android.permission.CAMERA')) {
  additions.push(
    '    <uses-permission android:name="android.permission.CAMERA" />',
    '    <uses-feature android:name="android.hardware.camera" android:required="false" />'
  );
}

if (!manifest.includes('android:scheme="tel"')) {
  additions.push(
    '    <queries>',
    '        <intent>',
    '            <action android:name="android.intent.action.DIAL" />',
    '            <data android:scheme="tel" />',
    '        </intent>',
    '    </queries>'
  );
}

if (additions.length > 0) {
  manifest = manifest.replace(
    '</manifest>',
    `\n    <!-- Lisan App Permissions -->\n${additions.join('\n')}\n</manifest>`
  );
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Patched AndroidManifest.xml with audio, camera, and dialer permissions.');
} else {
  console.log('AndroidManifest.xml already patched.');
}
