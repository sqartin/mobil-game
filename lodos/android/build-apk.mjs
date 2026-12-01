#!/usr/bin/env node
// Android build without Gradle / Android SDK: wraps the web build (dist/) in a full-screen WebView app with Google Play
// Billing (in-app products, src/store/) and produces
//
//   node android/build-apk.mjs                 → release/LodosKorfezi-<ver>.apk          sideload APK, local debug key
//   node android/build-apk.mjs --dev           → release/LodosKorfezi-<ver>-dev.apk      internal test build: DEV menu
//                                                 unlocked without purchase, debuggable, WebView remote debugging on
//   node android/build-apk.mjs --release       → release/LodosKorfezi-<ver>-release.apk  signed with the Play upload key
//   node android/build-apk.mjs --aab           → release/LodosKorfezi-<ver>.aab          Play Store bundle (upload key)
//                                                 (+ the release APK; --aab-only skips it)
//   --skip-web    reuse dist/ as it is (otherwise `node build.mjs` runs first)
//
// Version: versionName = package.json "version"; versionCode = major·1 000 000 + minor·1 000 + patch (2.18.0 → 2018000),
// monotonic with the version and above every old time-based code (minutes since 2026-11-01) of earlier sideload builds.
// Upload key / passwords: android/lib/signing.mjs (outside the repo, ~/.lodos-keys/). Play licence key for the local
// purchase-signature check: env LODOS_PLAY_LICENSE_KEY (optional).
//
// Tool chain (cached in ~/.lodos-android-tools, or $LODOS_ANDROID_TOOLS):
//   aapt2 + framework resources  org.apktool:apktool-lib (prebuilt AOSP aapt2; binary + --proto-format links)
//   android-all (API 34)          javac / d8 library classpath (org.robolectric:android-all) — compileSdk 34, targetSdk 36
//   d8                            com.android.tools:r8 (Google Maven) — dex + Java 8 desugaring of the libraries
//   apksig                        com.android.tools.build:apksig (APK signature scheme v2 + v3)
//   bundletool                    github.com/google/bundletool release jar (build-bundle / validate)
//   libraries                     com.android.billingclient:billing + transitive AARs (android/lib/maven.mjs)
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { resolve as resolveMaven, unpackAar } from './lib/maven.mjs';
import { mergeManifests, permissionsOf } from './lib/manifest.mjs';
import { debugKey, uploadKey, fingerprint } from './lib/signing.mjs';

const WIN = process.platform === 'win32', AAPT2 = WIN ? 'aapt2_64.exe' : 'aapt2_64';      // Windows: needs a JDK (javac, keytool) on PATH
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const tools = process.env.LODOS_ANDROID_TOOLS || path.join(os.homedir(), '.lodos-android-tools');
const work = path.join(here, '.build');
const argv = process.argv.slice(2);
const flag = (k) => argv.includes('--' + k);
const DEV = flag('dev'), AAB = flag('aab') || flag('aab-only'), RELEASE = flag('release') || AAB, APK = !flag('aab-only');
if (DEV && RELEASE) { console.error('[android] --dev builds are for internal testing only; they cannot be --release / --aab'); process.exit(2); }

const APP_ID = 'com.lodos.korfezi';
const MIN_SDK = 24, TARGET_SDK = 36;   // Play: new apps / updates must target API 36 (Android 16) from 31 Aug 2026
const LIBS = ['com.android.billingclient:billing:8.3.0'];
const MAVEN = 'https://repo1.maven.org/maven2', GMAVEN = 'https://dl.google.com/dl/android/maven2';
const TOOLS = {
  apktool: [MAVEN, 'org/apktool/apktool-lib/2.12.1/apktool-lib-2.12.1.jar'],
  apksig: [MAVEN, 'com/android/tools/build/apksig/2.3.0/apksig-2.3.0.jar'],
  android: [MAVEN, 'org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar'],
  r8: [GMAVEN, 'com/android/tools/r8/8.11.18/r8-8.11.18.jar'],
  bundletool: ['https://github.com/google/bundletool/releases/download/1.18.1', 'bundletool-all-1.18.1.jar'],
};
const MIRROR = 'https://maven-central.storage-download.googleapis.com/maven2';
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opts });
const tool = (k) => path.join(tools, path.basename(TOOLS[k][1]));
const java = (args, opts) => run('java', args, opts);

function ensureTools() {
  for (const k of Object.keys(TOOLS)) {
    if (existsSync(tool(k))) continue;
    const [base, rel] = TOOLS[k];
    const urls = base === MAVEN ? [`${MAVEN}/${rel}`, `${MIRROR}/${rel}`] : [`${base}/${rel}`];
    console.log(`[android] downloading ${path.basename(rel)}`);
    let ok = false;
    for (const u of urls) { try { run('curl', ['-sS', '-fL', '--retry', '3', '-m', '900', '-o', tool(k), u]); ok = true; break; } catch (e) { /* next mirror */ } }
    if (!ok) throw new Error(`[android] cannot download ${rel}`);
  }
  if (!existsSync(path.join(tools, AAPT2)) || !existsSync(path.join(tools, 'android-framework.jar'))) {
    run('unzip', ['-o', '-q', '-j', tool('apktool'), `prebuilt/${WIN ? 'windows' : 'linux'}/${AAPT2}`, 'prebuilt/android-framework.jar', '-d', tools]);
    if (!WIN) run('chmod', ['+x', path.join(tools, AAPT2)]);
  }
}

const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const versionName = pkg.version;
const vp = versionName.split(/[.-]/).map((x) => parseInt(x, 10) || 0);
const versionCode = vp[0] * 1000000 + (vp[1] || 0) * 1000 + (vp[2] || 0);
if (!(versionCode > 0) || (vp[1] || 0) > 999 || (vp[2] || 0) > 999) throw new Error(`[android] cannot derive versionCode from ${versionName}`);

await mkdir(tools, { recursive: true });
ensureTools();
if (!flag('skip-web')) {
  console.log(`[android] building web bundle${DEV ? ' (--dev-unlock)' : ''}`);
  process.stdout.write(run('node', [path.join(root, 'build.mjs'), ...(DEV ? ['--dev-unlock'] : [])]));
}
await rm(work, { recursive: true, force: true });
const www = path.join(work, 'assets', 'www');
await mkdir(www, { recursive: true });
await cp(path.join(root, 'dist', 'index.html'), path.join(www, 'index.html'));
await cp(path.join(root, 'dist', 'game.js'), path.join(www, 'game.js'));
if (existsSync(path.join(root, 'dist', 'assets'))) await cp(path.join(root, 'dist', 'assets'), path.join(www, 'assets'), { recursive: true });

// ------------------------------------------------------------------ 1. libraries (AARs → classes, res, manifests)
const deps = resolveMaven(LIBS, tools);
const libJars = [], libRes = [], libManifests = [], libPkgs = new Set();
for (const d of deps) {
  if (d.type === 'jar') { libJars.push(d.file); continue; }
  const a = unpackAar(d, tools);
  if (a.hasJni) throw new Error(`[android] ${d.coord} ships native code (jni/): 16 KB page alignment would need checking`);
  libJars.push(...a.classes);
  if (a.res) libRes.push([d, a.res]);
  libManifests.push(readFileSync(a.manifest, 'utf8'));
  if (a.pkg && a.pkg !== APP_ID) libPkgs.add(a.pkg);
}
console.log(`[android] ${deps.length} libraries (${LIBS.join(', ')} + dependencies)`);

// ------------------------------------------------------------------ 2. manifest + resources
const manifest = mergeManifests(await readFile(path.join(here, 'AndroidManifest.xml'), 'utf8'), libManifests, { applicationId: APP_ID, debuggable: DEV });
const manifestFile = path.join(work, 'AndroidManifest.xml');
await writeFile(manifestFile, manifest);
const aapt2 = path.join(tools, AAPT2);
// framework resources: android-all (API 34) carries framework-res (resources.arsc), so manifest attributes up to API 34
// (e.g. enableOnBackInvokedCallback) get their real ids; apktool's android-framework.jar is only API 23
const framework = tool('android');
const overlays = [];
for (const [d, res] of libRes) {
  const z = path.join(work, 'libres', `${d.g}-${d.a}.zip`);
  await mkdir(path.dirname(z), { recursive: true });
  run(aapt2, ['compile', '--dir', res, '-o', z]);
  overlays.push(z);
}
run(aapt2, ['compile', '--dir', path.join(here, 'res'), '-o', path.join(work, 'res.zip')]);
overlays.push(path.join(work, 'res.zip'));
const licenseKey = (process.env.LODOS_PLAY_LICENSE_KEY || '').replace(/\s+/g, '');
if (licenseKey) {
  if (!/^[A-Za-z0-9+/=]+$/.test(licenseKey)) throw new Error('[android] LODOS_PLAY_LICENSE_KEY is not base64');
  const v = path.join(work, 'res-extra', 'values');
  await mkdir(v, { recursive: true });
  await writeFile(path.join(v, 'license.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="play_license_key" translatable="false">${licenseKey}</string></resources>\n`);
  run(aapt2, ['compile', '--dir', path.join(work, 'res-extra'), '-o', path.join(work, 'res-extra.zip')]);
  overlays.push(path.join(work, 'res-extra.zip'));
}
const linkArgs = (out, proto) => ['link', '-o', out, '-I', framework, '--manifest', manifestFile, '-A', path.join(work, 'assets'),
  '--min-sdk-version', String(MIN_SDK), '--target-sdk-version', String(TARGET_SDK),
  '--version-code', String(versionCode), '--version-name', versionName, '--auto-add-overlay', ...(proto ? ['--proto-format'] : []),
  ...overlays.flatMap((z) => ['-R', z])];
await mkdir(path.join(work, 'gen'), { recursive: true });
run(aapt2, [...linkArgs(path.join(work, 'linked.apk'), false), '--java', path.join(work, 'gen'), '--extra-packages', [...libPkgs].join(':')]);

// ------------------------------------------------------------------ 3. java → class → dex
const classes = path.join(work, 'classes');
await mkdir(classes, { recursive: true });
const listJava = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listJava(path.join(dir, e.name)) : e.name.endsWith('.java') ? [path.join(dir, e.name)] : []));
const sources = [...listJava(path.join(here, 'src')), ...listJava(path.join(work, 'gen'))];
run('javac', ['--release', '8', '-Xlint:-options', '-nowarn', '-encoding', 'UTF-8', '-cp', [tool('android'), ...libJars].join(path.delimiter), '-d', classes, ...sources]);
const dexDir = path.join(work, 'dex');
await mkdir(dexDir, { recursive: true });
const classFiles = [];
const walkClasses = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walkClasses(p); else if (e.name.endsWith('.class')) classFiles.push(p); } };
walkClasses(classes);
const d8Args = ['-cp', tool('r8'), 'com.android.tools.r8.D8', DEV ? '--debug' : '--release', '--min-api', String(MIN_SDK), '--lib', tool('android'), '--output', dexDir, ...classFiles, ...libJars];
java(d8Args);
const dexFiles = readdirSync(dexDir).filter((f) => /^classes\d*\.dex$/.test(f)).sort().map((f) => path.join(dexDir, f));
console.log(`[android] dex: ${dexFiles.map((f) => path.basename(f)).join(' ')}`);

// ------------------------------------------------------------------ 4. APK: merge + zipalign + sign
const outDir = path.join(root, 'release');
await mkdir(outDir, { recursive: true });
const key = RELEASE ? uploadKey() : debugKey(here);
const keyEnv = { ...process.env, LODOS_KS_PASS: key.pass };
const report = [];
if (APK) {
  process.stdout.write('[apk] ' + run(WIN ? 'python' : 'python3', [path.join(here, 'tools/align.py'), path.join(work, 'linked.apk'), path.join(work, 'aligned.apk'), ...dexFiles]));
  const signDir = path.join(work, 'sign');
  await mkdir(signDir, { recursive: true });
  run('javac', ['-nowarn', '-cp', tool('apksig'), '-d', signDir, path.join(here, 'tools/Sign.java')]);
  const out = path.join(outDir, `LodosKorfezi-${versionName}${DEV ? '-dev' : RELEASE ? '-release' : ''}.apk`);
  process.stdout.write('[apk] ' + java(['--add-exports', 'java.base/sun.security.x509=ALL-UNNAMED', '--add-exports', 'java.base/sun.security.pkcs=ALL-UNNAMED', '--add-exports', 'java.base/sun.security.util=ALL-UNNAMED',
    '-cp', `${tool('apksig')}${path.delimiter}${signDir}`, 'Sign', key.file, 'env:LODOS_KS_PASS', key.alias, path.join(work, 'aligned.apk'), out, String(MIN_SDK)], { env: keyEnv }));
  const badging = run(aapt2, ['dump', 'badging', out]).split('\n').filter((l) => /^(package|sdkVersion|targetSdkVersion|application-label:|launchable-activity|uses-permission|application-debuggable)/.test(l));
  console.log(badging.join('\n'));
  report.push(`${out}  ${((await stat(out)).size / 1024 / 1024).toFixed(2)} MB`);
}

// ------------------------------------------------------------------ 5. AAB: proto link → base module zip → bundletool → jarsigner
if (AAB) {
  const protoApk = path.join(work, 'proto.apk');
  run(aapt2, linkArgs(protoApk, true));
  const mod = path.join(work, 'module');
  await mkdir(mod, { recursive: true });
  run('unzip', ['-q', '-o', protoApk, '-d', mod]);
  await mkdir(path.join(mod, 'manifest'), { recursive: true });
  await cp(path.join(mod, 'AndroidManifest.xml'), path.join(mod, 'manifest', 'AndroidManifest.xml'));
  await rm(path.join(mod, 'AndroidManifest.xml'));
  await mkdir(path.join(mod, 'dex'), { recursive: true });
  for (const f of dexFiles) await cp(f, path.join(mod, 'dex', path.basename(f)));
  const baseZip = path.join(work, 'base.zip');
  run('zip', ['-q', '-r', '-X', baseZip, '.'], { cwd: mod });
  // already-compressed media stays uncompressed in the generated APKs (faster AssetManager streaming, no double work)
  const cfg = path.join(work, 'BundleConfig.json');
  await writeFile(cfg, JSON.stringify({ compression: { uncompressedGlob: ['assets/**/*.jpg', 'assets/**/*.png', 'assets/**/*.mp3', 'assets/**/*.ogg', 'assets/**/*.webp', 'assets/**/*.ktx2'] } }));
  const aab = path.join(outDir, `LodosKorfezi-${versionName}.aab`);
  await rm(aab, { force: true });
  java(['-jar', tool('bundletool'), 'build-bundle', `--modules=${baseZip}`, `--output=${aab}`, `--config=${cfg}`]);
  run('jarsigner', ['-keystore', key.file, '-storetype', 'PKCS12', '-storepass:env', 'LODOS_KS_PASS', '-sigalg', 'SHA256withRSA', '-digestalg', 'SHA-256', aab, key.alias], { env: keyEnv });
  java(['-jar', tool('bundletool'), 'validate', `--bundle=${aab}`]);
  const vr = run('jarsigner', ['-verify', aab]);
  if (!/jar verified/.test(vr)) throw new Error('[aab] jarsigner -verify failed:\n' + vr);
  const m = java(['-jar', tool('bundletool'), 'dump', 'manifest', `--bundle=${aab}`]);
  console.log(`[aab] permissions: ${permissionsOf(m).join(', ')}`);
  console.log(`[aab] ${/android:debuggable="true"/.test(m) ? 'DEBUGGABLE (!)' : 'not debuggable'}, versionCode ${(m.match(/android:versionCode="(\d+)"/) || [])[1]}, targetSdk ${(m.match(/android:targetSdkVersion="(\d+)"/) || [])[1]}`);
  report.push(`${aab}  ${((await stat(aab)).size / 1024 / 1024).toFixed(2)} MB`);
}

for (const r of report) console.log(`[android] ${r}`);
console.log(`[android] ${versionName} (versionCode ${versionCode}), targetSdk ${TARGET_SDK}, minSdk ${MIN_SDK}, ${DEV ? 'DEV (debuggable, DEV menu unlocked)' : 'release config'}; signed with the ${key.kind} key ${key.file}`);
if (RELEASE) console.log(`[android] upload certificate SHA-256 ${fingerprint(key)}`);
