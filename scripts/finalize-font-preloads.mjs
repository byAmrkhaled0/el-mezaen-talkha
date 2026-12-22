import { createHash } from 'node:crypto';
import { access, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { offlineCacheVersion } from './offline-cache-version.mjs';

const projectRoot = process.cwd();
const distRoot = resolve(projectRoot, 'dist');
const fontPaths = [
  '@fontsource/alexandria/files/alexandria-arabic-800-normal.woff2',
  '@fontsource/tajawal/files/tajawal-arabic-400-normal.woff2',
  '@fontsource/tajawal/files/tajawal-arabic-700-normal.woff2',
  '@fontsource/tajawal/files/tajawal-arabic-800-normal.woff2',
  '@fontsource/tajawal/files/tajawal-latin-400-normal.woff2',
  '@fontsource/tajawal/files/tajawal-latin-800-normal.woff2',
];

async function findDependencyRoot() {
  for (let directory = projectRoot; ; directory = dirname(directory)) {
    const candidate = join(directory, 'node_modules');
    try {
      await access(join(candidate, fontPaths[0]));
      return candidate;
    } catch {}
    const parent = dirname(directory);
    if (parent === directory) break;
  }
  throw new Error('APPROVED_FONT_DEPENDENCY_NOT_FOUND');
}

async function htmlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? htmlFiles(path) : entry.name.endsWith('.html') ? [path] : [];
  }));
  return nested.flat();
}

async function emittedFontAsset(expectedName, expectedBytes) {
  const extension = expectedName.slice(expectedName.lastIndexOf('.'));
  const stem = expectedName.slice(0, -extension.length);
  const assetsRoot = join(distRoot, 'assets');
  const entries = await readdir(assetsRoot, { withFileTypes: true });
  const candidates = entries
    .filter(entry => entry.isFile() && entry.name.startsWith(`${stem}-`) && entry.name.endsWith(extension))
    .map(entry => join(assetsRoot, entry.name));
  const expectedDigest = createHash('sha256').update(expectedBytes).digest('hex');
  const matches = [];
  for (const candidate of candidates) {
    const digest = createHash('sha256').update(await readFile(candidate)).digest('hex');
    if (digest === expectedDigest) matches.push(candidate);
  }
  if (matches.length > 1) throw new Error(`DUPLICATE_VITE_FONT_ASSET:${expectedName}`);
  return matches[0] || null;
}

async function ensureFontPreload(file, emittedUrl) {
  const contents = await readFile(file, 'utf8');
  const escapedUrl = emittedUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const link = `<link rel="preload" href="${emittedUrl}" as="font" type="font/woff2" crossorigin>`;
  if (new RegExp(`<link\\b(?=[^>]*\\brel=["']preload["'])(?=[^>]*\\bhref=["']${escapedUrl}["'])[^>]*>`, 'i').test(contents)) return false;
  if (!/<\/head>/i.test(contents)) throw new Error(`HTML_HEAD_NOT_FOUND:${relative(projectRoot, file)}`);
  await writeFile(file, contents.replace(/<\/head>/i, `${link}</head>`));
  return true;
}

const dependencyRoot = await findDependencyRoot();
const outputRoot = join(distRoot, 'assets', 'preloaded-fonts');
await mkdir(outputRoot, { recursive: true });
const html = await htmlFiles(distRoot);
let replaced = 0;
const emittedUrls = [];

for (const fontPath of fontPaths) {
  const originalUrl = `/node_modules/${fontPath}`;
  const source = join(dependencyRoot, fontPath);
  await access(source);
  const bytes = await readFile(source);
  const originalName = fontPath.split('/').at(-1);
  const extension = originalName.slice(originalName.lastIndexOf('.'));
  const stem = originalName.slice(0, -extension.length);
  let occurrences = 0;
  for (const file of html) {
    const contents = await readFile(file, 'utf8');
    const count = contents.split(originalUrl).length - 1;
    if (!count) continue;
    occurrences += count;
  }
  let emittedUrl;
  if (occurrences) {
    const fingerprint = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    const emittedName = `${stem}-${fingerprint}${extension}`;
    emittedUrl = `/assets/preloaded-fonts/${emittedName}`;
    await copyFile(source, join(outputRoot, emittedName));
    for (const file of html) {
      const contents = await readFile(file, 'utf8');
      if (contents.includes(originalUrl)) await writeFile(file, contents.split(originalUrl).join(emittedUrl));
    }
  } else {
    const viteAsset = await emittedFontAsset(originalName, bytes);
    if (!viteAsset) throw new Error(`FONT_PRELOAD_REFERENCE_AND_VITE_ASSET_MISSING:${fontPath}`);
    emittedUrl = `/${relative(distRoot, viteAsset).split('\\').join('/')}`;
    for (const file of html) await ensureFontPreload(file, emittedUrl);
  }
  replaced += occurrences;
  emittedUrls.push(emittedUrl);
}

const swPath = join(distRoot, 'sw.js');
let sw = await readFile(swPath, 'utf8');
const coreMatch = sw.match(/const OFFLINE_CORE = (\[[^;]*\]);/);
if (!coreMatch) throw new Error('OFFLINE_CORE_NOT_FOUND');
const core = JSON.parse(coreMatch[1]);
for (const url of emittedUrls) if (!core.includes(url)) core.push(url);
sw = sw.replace(coreMatch[0], `const OFFLINE_CORE = ${JSON.stringify(core)};`);
const nextVersion = offlineCacheVersion(core);
sw = sw.replace(/const VERSION = "offline-[a-f0-9]{16}";/, `const VERSION = "${nextVersion}";`);
if (!sw.includes(`const VERSION = "${nextVersion}";`)) throw new Error('OFFLINE_VERSION_NOT_UPDATED');
await writeFile(swPath, sw);

console.log(`Font preload assets emitted: ${fontPaths.length}; HTML references rewritten: ${replaced}; offline assets added: ${emittedUrls.length}; dist=${relative(projectRoot, distRoot)}`);
