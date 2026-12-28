#!/usr/bin/env node
// Fast project integrity check:
// 1. Parses every .js / .mjs file under src/, scripts/, tests/, and server.js
// 2. Ensures no ?v= query strings remain on ES module imports
// 3. Verifies every .png path referenced in assets/buildings/manifest.json & assets/world_manifest.json exists

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const errors = [];

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, exts, out);
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(full);
  }
  return out;
}

// 1. Syntax check all JS/MJS files
const jsFiles = [
  path.join(ROOT, 'server.js'),
  ...walk(path.join(ROOT, 'src'), ['.js', '.mjs']),
  ...walk(path.join(ROOT, 'scripts'), ['.js', '.mjs']),
  ...walk(path.join(ROOT, 'tests'), ['.js', '.mjs']),
].filter((f) => fs.existsSync(f));

for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    errors.push(`Syntax error in ${path.relative(ROOT, file)}:\n${err.stderr?.toString() || err.message}`);
  }
}

// 2. Ensure no stale .js?v= query strings remain in index.html or src/
const importScanFiles = [
  path.join(ROOT, 'index.html'),
  ...walk(path.join(ROOT, 'src'), ['.js', '.mjs']),
];
for (const file of importScanFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  if (/\.js\?v=\d+/.test(txt)) {
    errors.push(`Stale .js?v= query string found in ${path.relative(ROOT, file)} (use src/version.js for assets only)`);
  }
}

// 3. Validate all PNG paths inside both artwork manifests
function collectPngs(node, out) {
  if (typeof node === 'string') {
    if (node.toLowerCase().endsWith('.png')) out.add(node);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectPngs(item, out);
    return;
  }
  if (node && typeof node === 'object') {
    for (const val of Object.values(node)) collectPngs(val, out);
  }
}

const manifests = [
  'assets/buildings/manifest.json',
  'assets/world_manifest.json',
];
const pngRefs = new Set();
for (const rel of manifests) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    errors.push(`Missing manifest: ${rel}`);
    continue;
  }
  try {
    const data = JSON.parse(fs.readFileSync(full, 'utf8'));
    collectPngs(data, pngRefs);
  } catch (err) {
    errors.push(`Invalid JSON in ${rel}: ${err.message}`);
  }
}

for (const rel of [...pngRefs].sort()) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    errors.push(`Missing PNG referenced in manifest: ${rel}`);
  }
}

if (errors.length > 0) {
  console.error('Project check FAILED:\n');
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}

console.log(`Checked ${jsFiles.length} JS modules and ${pngRefs.size} manifest PNG paths — all OK.`);
