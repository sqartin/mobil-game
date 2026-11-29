#!/usr/bin/env node
// Downloads the furniture used inside Yasin's flat from Poly Haven (all CC0) and packs each one into a small
// mobile-ready GLB next to the street props: assets/models/<id>.glb, merged into assets/models/index.json (the other
// entries are kept). Same pipeline as tools/pack-models.mjs: textures down to 512² (ffmpeg), weld → simplify to the
// target triangle count → dedup/prune, origin at the base centre, metres.
//   node tools/fetch-interior-models.mjs            (needs network + ffmpeg; downloads cached in ~/.lodos-asset-cache/interior)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup, prune, join, flatten, getBounds } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'assets', 'models');
const cache = path.join(os.homedir(), '.lodos-asset-cache', 'interior');
const API = 'https://api.polyhaven.com';
const UA = { 'User-Agent': 'lodos-asset-tool' };

/** id → target triangles */
export const INTERIOR_MODELS = {
  sofa_02: 2200, ArmChair_01: 2200, modern_coffee_table_01: 1200, throw_pillows_01: 900,
  Television_01: 1200, painted_wooden_cabinet: 1400, wooden_bookshelf_worn: 2200, potted_plant_04: 1400,
  wooden_table_02: 300, painted_wooden_chair_01: 700, tea_set_01: 2400, electric_stove: 2600, vintage_electric_kettle: 1600,
  painted_wooden_cabinet_02: 900, vintage_day_bed: 2000, painted_wooden_nightstand: 450, wall_clock: 1400,
  hanging_picture_frame_01: 600, standing_picture_frame_01: 600,
};

async function get(url, file) {
  if (existsSync(file)) return;
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
}

function triangles(doc) {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const idx = p.getIndices();
    n += idx ? idx.getCount() / 3 : p.getAttribute('POSITION').getCount() / 3;
  }
  return n;
}

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const indexFile = path.join(out, 'index.json');
const index = JSON.parse(await readFile(indexFile, 'utf8'));

for (const [id, target] of Object.entries(INTERIOR_MODELS)) {
  const dir = path.join(cache, id);
  const info = await (await fetch(`${API}/files/${id}`, { headers: UA })).json();
  const g = info.gltf && info.gltf['1k'] && info.gltf['1k'].gltf;
  if (!g) { console.warn(`${id}: no 1k glTF, skipped`); continue; }
  const gl = path.join(dir, id + '.gltf');
  await get(g.url, gl);
  for (const [rel, f] of Object.entries(g.include || {})) await get(f.url, path.join(dir, rel));
  // textures → 512² (in place, once)
  for (const rel of Object.keys(g.include || {})) {
    if (!/\.(jpg|png)$/i.test(rel)) continue;
    const f = path.join(dir, rel), mark = f + '.512';
    if (existsSync(mark)) continue;
    const tmp = f.replace(/(\.\w+)$/, '_512$1');
    const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', f, '-vf', 'scale=512:512', '-q:v', '3', tmp]);
    if (r.status === 0) { await writeFile(f, await readFile(tmp)); await writeFile(mark, ''); }
  }
  const doc = await io.read(gl);
  const before = triangles(doc);
  await doc.transform(flatten(), join(), weld({ tolerance: 0.0005 }));
  let ratio = Math.min(1, target / Math.max(1, triangles(doc)));
  for (let pass = 0; pass < 4 && triangles(doc) > target * 1.15; pass++) {
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02 + pass * 0.03, lockBorder: false }));
    ratio = Math.min(1, target / Math.max(1, triangles(doc)));
  }
  await doc.transform(dedup(), prune());
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  const b = getBounds(scene);
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2, by = b.min[1];
  for (const node of scene.listChildren()) { const t = node.getTranslation(); node.setTranslation([t[0] - cx, t[1] - by, t[2] - cz]); }
  for (const tex of doc.getRoot().listTextures()) { const uri = tex.getURI(); if (uri) tex.setURI(path.basename(uri)); }
  const file = path.join(out, `${id}.glb`);
  await writeFile(file, await io.writeBinary(doc));
  const size = (await stat(file)).size, tris = triangles(doc);
  index[id] = { file: `models/${id}.glb`, triangles: tris, size: [+(b.max[0] - b.min[0]).toFixed(3), +(b.max[1] - b.min[1]).toFixed(3), +(b.max[2] - b.min[2]).toFixed(3)], bytes: size, name: info.name || id };
  console.log(`${id.padEnd(28)} ${String(before).padStart(7)} → ${String(tris).padStart(5)} tris  ${(size / 1024).toFixed(0).padStart(5)} KB  ${index[id].size.join(' x ')} m`);
}
await writeFile(indexFile, JSON.stringify(index, null, 1));
