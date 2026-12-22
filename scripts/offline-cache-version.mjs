import { createHash } from 'node:crypto';

export function offlineCacheVersion(assets) {
  if (!Array.isArray(assets) || assets.some(asset => typeof asset !== 'string' || !asset.startsWith('/'))) {
    throw new TypeError('Offline cache assets must be an array of absolute paths');
  }
  const digest = createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0, 16);
  return `offline-${digest}`;
}
