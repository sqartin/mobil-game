// Signing keys for the Android build. Nothing secret ever lives in the repository.
//
//   debugKey(androidDir)  → { file, pass, alias }   android/signing/lodos-debug.p12 (gitignored, created on demand) —
//                           local sideload builds only; Play rejects nothing signed with it only because it is never uploaded.
//   uploadKey()           → { file, pass, alias, created }   the Play *upload* key (release APK / AAB):
//       keystore  $LODOS_UPLOAD_KEYSTORE  or  ~/.lodos-keys/lodos-upload.p12
//       password  $LODOS_UPLOAD_KEYSTORE_PASS  or the first line of  <keystore>.pass  (chmod 600)
//       alias     $LODOS_UPLOAD_KEY_ALIAS  or  'upload'
//     When neither keystore nor password exist, a new RSA-4096 key (valid 30 years) is generated with a random password
//     written next to it. BACK BOTH FILES UP (see store/PLAY_STORE.md): with Play App Signing a lost upload key can be
//     reset through Play support, but it costs days.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

// the password reaches keytool through the environment (-storepass:env), never on the command line
const keytool = (args, pass) => execFileSync('keytool', args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', env: { ...process.env, LODOS_KS_PASS: pass } });

export function debugKey(androidDir) {
  const dir = path.join(androidDir, 'signing');
  const file = path.join(dir, 'lodos-debug.p12');
  const pass = 'lodosdebug';
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true });
    keytool(['-genkeypair', '-keystore', file, '-storetype', 'PKCS12', '-storepass:env', 'LODOS_KS_PASS', '-keypass:env', 'LODOS_KS_PASS', '-alias', 'lodos',
      '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10950', '-dname', 'CN=Lodos Korfezi Debug, O=Lodos, C=TR'], pass);
    console.log('[sign] created debug key ' + file);
  }
  return { file, pass, alias: 'lodos', kind: 'debug' };
}

export function uploadKey() {
  const file = process.env.LODOS_UPLOAD_KEYSTORE || path.join(os.homedir(), '.lodos-keys', 'lodos-upload.p12');
  const passFile = file + '.pass';
  const alias = process.env.LODOS_UPLOAD_KEY_ALIAS || 'upload';
  let pass = process.env.LODOS_UPLOAD_KEYSTORE_PASS || (existsSync(passFile) ? readFileSync(passFile, 'utf8').split(/\r?\n/)[0].trim() : '');
  let created = false;
  if (!existsSync(file)) {
    if (process.env.LODOS_UPLOAD_KEYSTORE) throw new Error(`[sign] LODOS_UPLOAD_KEYSTORE points to a missing file: ${file}`);
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    if (!pass) { pass = randomBytes(18).toString('base64url'); writeFileSync(passFile, pass + '\n', { mode: 0o600 }); chmodSync(passFile, 0o600); }
    keytool(['-genkeypair', '-keystore', file, '-storetype', 'PKCS12', '-storepass:env', 'LODOS_KS_PASS', '-keypass:env', 'LODOS_KS_PASS', '-alias', alias,
      '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10950', '-dname', 'CN=LODOS Upload, O=Poyraz Oyun Studyosu, C=TR'], pass);
    chmodSync(file, 0o600);
    created = true;
    console.log(`\n[sign] *** NEW UPLOAD KEY: ${file} (password in ${passFile}) — back both up somewhere safe, outside the repo. ***\n`);
  }
  if (!pass) throw new Error(`[sign] no password for ${file}: set LODOS_UPLOAD_KEYSTORE_PASS or create ${passFile}`);
  return { file, pass, alias, kind: 'upload', created };
}

/** SHA-256 fingerprint of the key's certificate (what Play Console shows for the upload key). */
export function fingerprint(key) {
  const out = keytool(['-list', '-v', '-keystore', key.file, '-storetype', 'PKCS12', '-storepass:env', 'LODOS_KS_PASS', '-alias', key.alias], key.pass);
  return (out.match(/SHA256:\s*([0-9A-F:]+)/) || [])[1] || '?';
}
