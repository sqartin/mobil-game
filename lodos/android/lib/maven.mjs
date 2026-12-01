// Minimal Maven resolver for the Gradle-free Android build: resolves the transitive compile/runtime closure of a few
// root coordinates from Google Maven (dl.google.com) with Maven Central's Google-hosted mirror as fallback, downloads
// POMs / AARs / JARs into the tool cache, and unpacks AARs. Conflicts: highest version wins (like Gradle without
// constraints). Everything is cached, so a second build works offline.
//
//   resolve(roots: string[] 'g:a:v', cacheDir) → [{ g, a, v, type:'aar'|'jar', file, coord }]
//   unpackAar(dep, cacheDir) → { dir, pkg, classes: string[] jars, res: dir|null, manifest: path, hasJni }
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';

const REPOS = [
  'https://dl.google.com/dl/android/maven2',
  'https://maven-central.storage-download.googleapis.com/maven2',   // Maven Central mirror on Google Cloud Storage
  'https://repo1.maven.org/maven2',
];

function download(rel, out) {
  if (existsSync(out) && statSync(out).size > 0) return true;
  mkdirSync(path.dirname(out), { recursive: true });
  for (const base of REPOS) {
    try { execFileSync('curl', ['-sS', '-fL', '--retry', '3', '-m', '600', '-o', out, `${base}/${rel}`], { stdio: ['ignore', 'pipe', 'pipe'] }); return true; } catch (e) { /* next repo */ }
  }
  return false;
}

const relOf = (g, a, v, ext) => `${g.replace(/\./g, '/')}/${a}/${v}/${a}-${v}.${ext}`;

function readPom(g, a, v, cache) {
  const rel = relOf(g, a, v, 'pom');
  const file = path.join(cache, 'm2', rel);
  if (!download(rel, file)) throw new Error(`[maven] POM not found: ${g}:${a}:${v}`);
  const text = readFileSync(file, 'utf8');
  if (/<parent>/.test(text)) console.warn(`[maven] note: ${g}:${a}:${v} has a parent POM (versions from it are not inherited)`);
  const body = text.replace(/<dependencyManagement>[\s\S]*?<\/dependencyManagement>/, '').replace(/<!--[\s\S]*?-->/g, '');
  const deps = [];
  for (const m of body.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
    const f = (n) => (m[1].match(new RegExp(`<${n}>\\s*([^<]*?)\\s*</${n}>`)) || [])[1];
    const scope = f('scope') || 'compile';
    if ((scope !== 'compile' && scope !== 'runtime') || f('optional') === 'true') continue;
    const dv = (f('version') || '').replace(/[[\]()]/g, '').split(',')[0];
    if (!dv || dv.includes('$')) { console.warn(`[maven] skipping ${f('groupId')}:${f('artifactId')} (unresolvable version '${f('version')}')`); continue; }
    deps.push({ g: f('groupId'), a: f('artifactId'), v: dv });
  }
  const packaging = (text.match(/<packaging>\s*([^<]*?)\s*<\/packaging>/) || [])[1] || 'jar';
  return { deps, packaging };
}

function cmpVersion(a, b) {
  const x = a.split(/[.-]/), y = b.split(/[.-]/);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = parseInt(x[i], 10) || 0, q = parseInt(y[i], 10) || 0;
    if (p !== q) return p - q;
  }
  return 0;
}

export function resolve(roots, cache) {
  const poms = new Map();
  const pom = (g, a, v) => { const k = `${g}:${a}:${v}`; if (!poms.has(k)) poms.set(k, readPom(g, a, v, cache)); return poms.get(k); };
  // 1. highest version per group:artifact over everything reachable
  const best = new Map();
  const queue = roots.map((c) => c.split(':'));
  while (queue.length) {
    const [g, a, v] = queue.shift();
    const ga = `${g}:${a}`;
    if (best.has(ga) && cmpVersion(best.get(ga), v) >= 0) continue;
    best.set(ga, v);
    for (const d of pom(g, a, v).deps) queue.push([d.g, d.a, d.v]);
  }
  // 2. the closure reachable through the selected versions only
  const out = [], seen = new Set();
  const walk = (g, a) => {
    const ga = `${g}:${a}`;
    if (seen.has(ga)) return;
    seen.add(ga);
    const v = best.get(ga);
    const p = pom(g, a, v);
    const type = p.packaging === 'aar' ? 'aar' : 'jar';
    const rel = relOf(g, a, v, type);
    const file = path.join(cache, 'm2', rel);
    if (!download(rel, file)) throw new Error(`[maven] artifact not found: ${ga}:${v} (${type})`);
    out.push({ g, a, v, type, file, coord: `${ga}:${v}` });
    for (const d of p.deps) walk(d.g, d.a);
  };
  for (const r of roots) { const [g, a] = r.split(':'); walk(g, a); }
  return out.sort((p, q) => p.coord.localeCompare(q.coord));
}

export function unpackAar(dep, cache) {
  const dir = path.join(cache, 'aar', `${dep.g}-${dep.a}-${dep.v}`);
  if (!existsSync(path.join(dir, 'AndroidManifest.xml'))) {
    mkdirSync(dir, { recursive: true });
    execFileSync('unzip', ['-o', '-q', dep.file, '-d', dir]);
  }
  const manifest = path.join(dir, 'AndroidManifest.xml');
  const pkg = (readFileSync(manifest, 'utf8').match(/package\s*=\s*"([^"]+)"/) || [])[1] || null;
  const classes = [];
  if (existsSync(path.join(dir, 'classes.jar'))) classes.push(path.join(dir, 'classes.jar'));
  const libs = path.join(dir, 'libs');
  if (existsSync(libs)) for (const f of readdirSync(libs)) if (f.endsWith('.jar')) classes.push(path.join(libs, f));
  const resDir = path.join(dir, 'res');
  const res = existsSync(resDir) && readdirSync(resDir).length ? resDir : null;
  return { dir, pkg, classes, res, manifest, hasJni: existsSync(path.join(dir, 'jni')) };
}
