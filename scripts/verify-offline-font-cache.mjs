import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, access } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { offlineCacheVersion } from './offline-cache-version.mjs';

const root = process.cwd();
const fonts = [
  '@fontsource/alexandria/files/alexandria-arabic-800-normal.woff2',
  '@fontsource/tajawal/files/tajawal-arabic-400-normal.woff2',
  '@fontsource/tajawal/files/tajawal-arabic-700-normal.woff2',
  '@fontsource/tajawal/files/tajawal-arabic-800-normal.woff2',
  '@fontsource/tajawal/files/tajawal-latin-400-normal.woff2',
  '@fontsource/tajawal/files/tajawal-latin-800-normal.woff2',
];
async function htmlFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await htmlFiles(path));
    else if (entry.name.endsWith('.html')) files.push(path);
  }
  return files;
}
const html = await htmlFiles(join(root, 'dist'));
const assetsRoot = join(root, 'dist', 'assets');
const assets = (await readdir(assetsRoot, { withFileTypes: true })).filter(entry => entry.isFile());
const sw = await readFile(join(root, 'dist', 'sw.js'), 'utf8');
const coreMatch = sw.match(/const OFFLINE_CORE = (\[[^;]+\]);/);
const versionMatch = sw.match(/const VERSION = "(offline-[a-f0-9]{16})";/);
assert.ok(coreMatch && versionMatch, 'service worker offline cache metadata');
const core = JSON.parse(coreMatch[1]);
const version = versionMatch[1];
const verified = [];
for (const font of fonts) {
  const source = await readFile(join(root, 'node_modules', font));
  const basename = font.split('/').at(-1);
  const extension = basename.slice(basename.lastIndexOf('.'));
  const stem = basename.slice(0, -extension.length);
  const sourceHash = createHash('sha256').update(source).digest('hex');
  const matches = [];
  for (const entry of assets) {
    if (!entry.name.startsWith(`${stem}-`) || !entry.name.endsWith(extension)) continue;
    const assetPath = join(assetsRoot, entry.name);
    if (createHash('sha256').update(await readFile(assetPath)).digest('hex') === sourceHash) matches.push(assetPath);
  }
  assert.equal(matches.length, 1, `Vite asset must be a unique byte-identical copy: ${basename}`);
  const url = `/${relative(join(root, 'dist'), matches[0]).split('\\').join('/')}`;
  assert.ok(core.includes(url), `font must be in OFFLINE_CORE: ${url}`);
  await access(join(root, 'dist', url.slice(1)));
  for (const page of html) {
    const contents = await readFile(page, 'utf8');
    assert.ok(contents.includes(`rel="preload" href="${url}" as="font" type="font/woff2" crossorigin`), `preload missing in ${relative(root, page)}: ${url}`);
  }
  verified.push({ font: basename, url, sha256: sourceHash });
}
assert.equal(version, offlineCacheVersion(core), 'service-worker version must match its offline asset list');
console.log(JSON.stringify({ result: 'PASS', htmlEntries: html.length, verifiedFontAssets: verified.length, serviceWorkerVersion: version, fonts: verified }, null, 2));
