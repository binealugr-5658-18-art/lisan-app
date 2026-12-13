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

const iosAppDir = path.resolve('ios/App/App');
if (!fs.existsSync(iosAppDir)) {
  console.log('iOS folder not created yet. Run "npx cap add ios" first.');
  process.exit(0);
}

// 3. Patch Info.plist with Microphone, Camera & Photo Library usage strings
const plistPath = path.join(iosAppDir, 'Info.plist');
let plist = fs.readFileSync(plistPath, 'utf8');

const plistEntries = [
  [
    'NSMicrophoneUsageDescription',
    'Lisan uses the microphone so family members can record custom voice audio for communication cards.',
  ],
  [
    'NSCameraUsageDescription',
    'Lisan uses the camera so you can take custom photos for communication cards.',
  ],
  [
    'NSPhotoLibraryUsageDescription',
    'Lisan uses your photo library so you can choose personal pictures for communication cards.',
  ],
];

for (const [key, desc] of plistEntries) {
  if (!plist.includes(`<key>${key}</key>`)) {
    plist = plist.replace(
      /<\/dict>\s*<\/plist>\s*$/,
      `\t<key>${key}</key>\n\t<string>${desc}</string>\n</dict>\n</plist>\n`
    );
  }
}
fs.writeFileSync(plistPath, plist, 'utf8');
console.log('Patched iOS Info.plist with Microphone, Camera & Photo Library usage strings.');

// 4. Add LisanViewController for calm sage teal backdrop and keep-screen-awake
const appDelegatePath = path.join(iosAppDir, 'AppDelegate.swift');
let appDelegate = fs.readFileSync(appDelegatePath, 'utf8');

const swiftAddon = `
// MARK: - Lisan Calm View Controller

@objc(LisanViewController)
public class LisanViewController: CAPBridgeViewController {
    public override func viewDidLoad() {
        super.viewDidLoad()
        UIApplication.shared.isIdleTimerDisabled = true
        let bg = UIColor(red: 59.0 / 255.0, green: 122.0 / 255.0, blue: 117.0 / 255.0, alpha: 1.0)
        view.backgroundColor = bg
        webView?.backgroundColor = bg
        webView?.isOpaque = false
    }
}
`;

if (!appDelegate.includes('class LisanViewController')) {
  appDelegate = appDelegate.trimEnd() + '\n' + swiftAddon;
  fs.writeFileSync(appDelegatePath, appDelegate, 'utf8');
  console.log('Injected LisanViewController into AppDelegate.swift');
}

// 5. Wire LisanViewController for both Capacitor 8.5+ and Capacitor 8.0-8.4 templates
for (const fileName of ['SceneDelegate.swift', 'CapacitorView.swift']) {
  const filePath = path.join(iosAppDir, fileName);
  if (fs.existsSync(filePath)) {
    let content = fs.readFileSync(filePath, 'utf8');
    if (content.includes('CAPBridgeViewController()')) {
      content = content.replaceAll('CAPBridgeViewController()', 'LisanViewController()');
      fs.writeFileSync(filePath, content, 'utf8');
      console.log(`Wired LisanViewController in ${fileName}`);
    }
  }
}

const storyboardPath = path.join(iosAppDir, 'Base.lproj/Main.storyboard');
if (fs.existsSync(storyboardPath)) {
  let storyboard = fs.readFileSync(storyboardPath, 'utf8');
  if (storyboard.includes('customClass="CAPBridgeViewController"')) {
    storyboard = storyboard.replace(
      /customClass="CAPBridgeViewController"(\s+customModule="Capacitor")?/g,
      'customClass="LisanViewController" customModule="App" customModuleProvider="target"'
    );
    fs.writeFileSync(storyboardPath, storyboard, 'utf8');
    console.log('Wired LisanViewController in Main.storyboard');
  }
}
