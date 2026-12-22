from __future__ import annotations

import hashlib
import json
import os
import re
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
archive = root / 'ELMEZAEN-ACCEPTANCE-HOTFIX.zip'
stage = archive.with_suffix('.zip.tmp')
sidecar = root / (archive.name + '.sha256')
manifest_path = root / 'release-evidence' / 'ACCEPTANCE-HOTFIX-MANIFEST.json'

skip_dirs = {
    'node_modules', '.git', '.firebase', '.cache', '.vite', '.vite-local-review',
    'coverage', '__pycache__', 'playwright-report', 'test-results', 'browser-cache',
    'browser-profile', 'local-review-state', 'design-reference', 'tmp', 'temp',
}
secret_name = re.compile(r'(service[-_]?account|credentials|id_rsa|app[-_]?check[-_]?debug|firebase-debug|\.pem$|\.key$)', re.I)
skip_suffix = {'.log', '.tmp', '.pyc', '.pem', '.key', '.p12', '.pfx', '.zip', '.7z', '.tar', '.gz', '.sqlite', '.db'}
required = {
    'package.json', 'package-lock.json', 'firebase.json', 'firestore.rules',
    'firestore.indexes.json', 'storage.rules', 'vercel.json', 'vite.config.js',
    'vite.local.config.mjs', 'admin/index.html', 'src/admin.js',
    'src/cashier-reference-ui.js', 'src/pos-catalog-paging.js',
    'src/muzain-shell-wordmark.png', 'functions/package.json',
    'functions/package-lock.json', 'dist/admin/index.html',
    'tests/cashier-mount.test.mjs', 'scripts/verify-local-preview.mjs',
    'release-evidence/MASTER-ISSUE-REGISTER.md',
    'release-evidence/FINAL-RELEASE-DECISION.md',
    'release-evidence/OWNER-ACCEPTANCE-HOTFIX.md',
}

def safe_file(path: Path) -> bool:
    if path.is_symlink() or not path.is_file():
        return False
    rel = path.relative_to(root)
    if any(part.lower() in skip_dirs for part in rel.parts):
        return False
    if path == archive or path == sidecar or path == stage or path == manifest_path:
        return False
    if path.suffix.lower() in skip_suffix or secret_name.search(path.name):
        return False
    if path.name.startswith('.env') and path.name != '.env.example':
        return False
    if 'release-evidence' in rel.parts and path.suffix.lower() in {'.png', '.jpg', '.jpeg', '.webp', '.mp4', '.mov'}:
        return False
    if any(part.lower() in {'auth-cache', 'customer-exports', 'production-data'} for part in rel.parts):
        return False
    return True

files: dict[str, bytes] = {}
for path in root.rglob('*'):
    if not safe_file(path):
        continue
    rel = path.relative_to(root).as_posix()
    data = path.read_bytes()
    if path.suffix.lower() == '.json':
        try:
            parsed = json.loads(data.decode('utf-8-sig'))
            if isinstance(parsed, dict) and (parsed.get('type') == 'service_account' or 'private_key' in parsed):
                continue
        except (UnicodeDecodeError, json.JSONDecodeError):
            pass
    files[rel] = data

missing = sorted(required - files.keys())
if missing:
    raise SystemExit('Required release entries missing: ' + ', '.join(missing))

source_paths = sorted(
    name for name in files
    if name.startswith(('src/', 'admin/', 'functions/', 'tests/', 'scripts/', 'public/', 'dist/'))
    or name in {'package.json', 'package-lock.json', 'firebase.json', 'firestore.rules',
                'firestore.indexes.json', 'storage.rules', 'vercel.json', 'vite.config.js',
                'vite.local.config.mjs', 'vite.ux-preview.config.mjs'}
)
fingerprint = hashlib.sha256()
for name in source_paths:
    fingerprint.update(name.encode('utf-8') + b'\0' + hashlib.sha256(files[name]).digest())

manifest = {
    'artifact': archive.name,
    'createdUtc': '2026-12-04',
    'candidateFingerprint': fingerprint.hexdigest(),
    'sourceFileCount': len(source_paths),
    'distFileCount': sum(name.startswith('dist/') for name in files),
    'entryCountExcludingManifest': len(files),
    'files': [{'path': name, 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data)}
              for name, data in sorted(files.items())],
    'excluded': ['node_modules', 'design-reference screenshots containing customer information',
                 'credentials and private keys', 'runtime caches and logs', 'nested archives'],
    'releaseLimitations': [
        'Owner visual acceptance and real browser screenshots are pending.',
        'Genuine App Check callable transport verification remains blocked.',
        'Mixed-version booking-writer fencing and comprehensive financial reconciliation remain open.',
        'Unexecuted browser, role/branch and offline cases remain open; release decision is NO-GO.',
    ],
}
manifest_bytes = (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
manifest_path.parent.mkdir(parents=True, exist_ok=True)
manifest_path.write_bytes(manifest_bytes)
files[manifest_path.relative_to(root).as_posix()] = manifest_bytes

with zipfile.ZipFile(stage, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=7) as zf:
    for name, data in sorted(files.items()):
        zf.writestr(name, data)
os.replace(stage, archive)

with zipfile.ZipFile(archive) as zf:
    broken = zf.testzip()
    if broken:
        raise SystemExit('ZIP CRC verification failed at ' + broken)
    packaged = json.loads(zf.read('release-evidence/ACCEPTANCE-HOTFIX-MANIFEST.json'))
    for row in packaged['files']:
        data = zf.read(row['path'])
        if len(data) != row['bytes'] or hashlib.sha256(data).hexdigest() != row['sha256']:
            raise SystemExit('ZIP content hash verification failed at ' + row['path'])
    names = set(zf.namelist())
    if any(name.startswith('design-reference/') for name in names):
        raise SystemExit('Sensitive reference screenshots must not be packaged')

sha = hashlib.sha256(archive.read_bytes()).hexdigest()
sidecar.write_text(f'{sha}  {archive.name}\n', encoding='ascii')
print(json.dumps({
    'path': str(archive), 'sha256': sha, 'bytes': archive.stat().st_size,
    'entryCount': len(files), 'sourceFileCount': len(source_paths),
    'distFileCount': manifest['distFileCount'], 'candidateFingerprint': fingerprint.hexdigest(),
    'crc': 'passed', 'perFileHashes': 'passed', 'referenceScreenshotsExcluded': True,
}, indent=2))



