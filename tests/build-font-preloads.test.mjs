import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { offlineCacheVersion } from '../scripts/offline-cache-version.mjs';

const dist = resolve('dist');
const expected = [
  'alexandria-arabic-800-normal.woff2',
  'tajawal-arabic-400-normal.woff2',
  'tajawal-arabic-700-normal.woff2',
  'tajawal-arabic-800-normal.woff2',
  'tajawal-latin-400-normal.woff2',
  'tajawal-latin-800-normal.woff2',
];

async function htmlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? htmlFiles(path) : entry.name.endsWith('.html') ? [path] : [];
  }));
  return nested.flat();
}

test('all built font preloads resolve inside dist, stay offline-cached, and no page points at node_modules', async () => {
  const pages = await htmlFiles(dist);
  assert.ok(pages.length > 0, 'production HTML pages were built');
  const allHtml = [];
  for (const page of pages) {
    const html = await readFile(page, 'utf8');
    assert.doesNotMatch(html, /(?:href|src)=["']\/node_modules\//, `${page} references an unpackaged dependency path`);
    allHtml.push(html);
  }
  const sw = await readFile(join(dist, 'sw.js'), 'utf8');
  const core = JSON.parse(sw.match(/const OFFLINE_CORE = ([^;]+);/)[1]);
  for (const file of expected) {
    const extension = file.slice(file.lastIndexOf('.'));
    const stem = file.slice(0, -extension.length);
    const pattern = new RegExp(`^/assets/preloaded-fonts/${stem}-[a-f0-9]{12}${extension.replace('.', '\\.')}$`);
    const paths = core.filter(path => pattern.test(path));
    assert.equal(paths.length, 1, `exactly one versioned offline asset exists for ${file}`);
    await access(join(dist, paths[0].slice(1)));
    assert.ok(allHtml.some(html => html.includes(paths[0])), `built pages preload ${file}`);
  }
  const version = sw.match(/const VERSION = "([^"]+)";/)[1];
  assert.equal(version, offlineCacheVersion(core));
});
