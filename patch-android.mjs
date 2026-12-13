import fs from 'node:fs';
import path from 'node:path';

// 1. Ensure www/index.html exists
const wwwDir = path.resolve('www');
const wwwIndex = path.join(wwwDir, 'index.html');
fs.mkdirSync(wwwDir, { recursive: true });

for (const candidate of [
  path.join(wwwDir, 'lisan.html'),
  path.resolve('lisan.html'),
  path.resolve('index.html'),
]) {
  if (!fs.existsSync(wwwIndex) && fs.existsSync(candidate)) {
    fs.copyFileSync(candidate, wwwIndex);
    console.log(`Copied ${candidate} -> www/index.html`);
    break;
  }
}

// 2. Normalize any uploaded icon inside assets/ -> assets/logo.(png|jpg)
const assetsDir = path.resolve('assets');
if (fs.existsSync(assetsDir)) {
  const files = fs.readdirSync(assetsDir).filter((f) => /\.(png|jpe?g)$/i.test(f));
  const hasLogo = files.some((f) => /^logo\.(png|jpe?g)$/i.test(f));
  if (!hasLogo && files.length > 0) {
    const ext = path.extname(files[0]).toLowerCase() === '.png' ? '.png' : '.jpg';
    fs.copyFileSync(path.join(assetsDir, files[0]), path.join(assetsDir, `logo${ext}`));
    console.log(`Normalized app icon: assets/${files[0]} -> assets/logo${ext}`);
  }
}

const androidRoot = path.resolve('android');
if (!fs.existsSync(androidRoot)) {
  console.log('Android folder not created yet. Run "npx cap add android" first.');
  process.exit(0);
}

// 3. Patch AndroidManifest.xml with Mic (family voice), Camera (card photos), Vibration & WakeLock
const manifestPath = path.join(androidRoot, 'app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const manifestAdditions = [];

if (!manifest.includes('android.permission.RECORD_AUDIO')) {
  manifestAdditions.push(
    '    <uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '    <uses-feature android:name="android.hardware.microphone" android:required="false" />'
  );
}

if (!manifest.includes('android.permission.CAMERA')) {
  manifestAdditions.push(
    '    <uses-permission android:name="android.permission.CAMERA" />',
    '    <uses-feature android:name="android.hardware.camera" android:required="false" />'
  );
}

if (!manifest.includes('android.permission.VIBRATE')) {
  manifestAdditions.push('    <uses-permission android:name="android.permission.VIBRATE" />');
}

if (!manifest.includes('android.permission.WAKE_LOCK')) {
  manifestAdditions.push('    <uses-permission android:name="android.permission.WAKE_LOCK" />');
}

if (manifestAdditions.length > 0) {
  manifest = manifest.replace(
    '</manifest>',
    `\n    <!-- Lisan Voice Recording, Card Photos & Sensory Support Permissions -->\n${manifestAdditions.join('\n')}\n</manifest>`
  );
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Patched AndroidManifest.xml with Lisan permissions.');
}

// 4. Patch MainActivity.java using the exact appId from capacitor.config.json (Safe-Area Insets Fix)
let appId = 'et.lisan.autismapp';
const capConfigPath = path.resolve('capacitor.config.json');
if (fs.existsSync(capConfigPath)) {
  try {
    const capConfig = JSON.parse(fs.readFileSync(capConfigPath, 'utf8'));
    if (capConfig.appId) appId = capConfig.appId;
  } catch (_) {}
}

const javaPkgDir = path.join(androidRoot, 'app/src/main/java', ...appId.split('.'));
fs.mkdirSync(javaPkgDir, { recursive: true });

const mainActivityJava = `package ${appId};

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep screen awake during AAC communication or calming exercises
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        // Native Safe-Area Fix: Prevents status bar, notch & navigation bar overlap
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.parseColor("#3B7A75"));
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }
    }
}
`;

fs.writeFileSync(path.join(javaPkgDir, 'MainActivity.java'), mainActivityJava, 'utf8');
console.log(`Updated MainActivity.java for package ${appId} with Safe-Area Insets Fix.`);
