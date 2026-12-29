#!/usr/bin/env node
// Bumps Flagstead 2D (v1) app version + asset version across package.json, src/version.js, version.json, index.html, and style.css.
// Usage: npm run bump            (increments patch: 1.1.0 -> 1.1.1, assetVersion 69 -> 70)
//        npm run bump -- 1.2.0   (sets explicit semver, increments assetVersion)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function walkJs(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    const rel = path.relative(ROOT, full).replace(/\\/g, '/');
    if (rel.startsWith('src/legacy')) continue;
    if (ent.isDirectory()) walkJs(full, out);
    else if (ent.name.endsWith('.js')) out.push('./' + rel);
  }
  return out;
}

const pkgPath = path.join(ROOT, 'package.json');
const verJsPath = path.join(ROOT, 'src/version.js');
const verJsonPath = path.join(ROOT, 'version.json');
const htmlPath = path.join(ROOT, 'index.html');
const cssPath = path.join(ROOT, 'style.css');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const verJs = fs.readFileSync(verJsPath, 'utf8');
const assetMatch = verJs.match(/export const ASSET_VERSION = '(\d+)'/);
const curAsset = assetMatch ? parseInt(assetMatch[1], 10) : 1;

const argVer = process.argv[2]?.trim();
let nextVer;
if (argVer) {
  if (!/^\d+\.\d+\.\d+$/.test(argVer)) {
    console.error(`Invalid version "${argVer}". Use semver like 1.2.0.`);
    process.exit(1);
  }
  nextVer = argVer;
} else {
  const parts = String(pkg.version || '1.0.0').split('.').map((n) => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  nextVer = parts.join('.');
}
const nextAsset = String(curAsset + 1);

pkg.version = nextVer;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

const nextVerJs = verJs
  .replace(/export const APP_VERSION = '[^']+';/, `export const APP_VERSION = '${nextVer}';`)
  .replace(/export const ASSET_VERSION = '\d+';/, `export const ASSET_VERSION = '${nextAsset}';`);
fs.writeFileSync(verJsPath, nextVerJs);

const modules = [
  './index.html',
  './style.css',
  './styles/base-layout.css',
  './styles/build-bar.css',
  './styles/classic-png-skin.css',
  ...walkJs(path.join(ROOT, 'src')).sort(),
];
fs.writeFileSync(verJsonPath, JSON.stringify({ version: nextVer, assetVersion: nextAsset, modules }, null, 2) + '\n');

let html = fs.readFileSync(htmlPath, 'utf8');
html = html
  .replace(/(href="style\.css)(?:\?v=\d+)?(")/, `$1?v=${nextAsset}$2`)
  .replace(/Flagstead 2D · v[^<]+/, `Flagstead 2D · v${nextVer}`);
fs.writeFileSync(htmlPath, html);

let css = fs.readFileSync(cssPath, 'utf8');
css = css.replace(/(@import\s+'\.\/styles\/[^'?]+\.css)(?:\?v=\d+)?(')/g, `$1?v=${nextAsset}$2`);
fs.writeFileSync(cssPath, css);

console.log(`Bumped Flagstead 2D to v${nextVer} (asset v${nextAsset}, ${modules.length} cached files listed).`);
