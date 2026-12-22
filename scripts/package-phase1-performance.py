from __future__ import annotations

import hashlib
import json
import os
import re
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
archive = root / 'ELMEZAEN-PHASE-1-PERFORMANCE.zip'
stage = archive.with_suffix('.zip.tmp')
sidecar = root / 'ELMEZAEN-PHASE-1-PERFORMANCE.zip.sha256'
skip_dirs = {
    'node_modules', '.git', '.firebase', '.cache', '.vite', '.vite-local-review',
    'coverage', '__pycache__', 'playwright-report', 'test-results', 'browser-cache',
    'browser-profile', 'local-review-state', 'final-engineering-diagnostic-dist',
}
secret_name = re.compile(r'(service[-_]?account|credentials|id_rsa|app[-_]?check[-_]?debug|firebase-debug)', re.I)
skip_suffix = {'.log', '.tmp', '.pyc', '.pem', '.key', '.p12', '.pfx', '.zip', '.tar', '.gz'}

def safe_file(path: Path) -> bool:
    rel = path.relative_to(root)
    if any(part in skip_dirs for part in rel.parts):
        return False
    if path == archive or path == sidecar or path == stage:
        return False
    if path.suffix.lower() in skip_suffix or secret_name.search(path.name):
        return False
    if path.name.startswith('.env') and path.name != '.env.example':
        return False
    return True

files = {}
for path in root.rglob('*'):
    if not path.is_file() or not safe_file(path):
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

required = {
    'package.json', 'package-lock.json', 'firebase.json', 'firestore.rules',
    'firestore.indexes.json', 'storage.rules', 'src/admin.js',
    'functions/package.json', 'functions/package-lock.json', 'dist/admin/index.html',
    'tests/pos-cash-read.test.mjs', 'scripts/phase1-pos-opening-benchmark.mjs',
    'LOCAL-ACCEPTANCE.md', 'release-evidence/PERFORMANCE-BEFORE-AFTER.md',
    'release-evidence/MASTER-ISSUE-REGISTER.md', 'release-evidence/phase1-pos-opening-benchmark.json',
}
missing = sorted(required - files.keys())
if missing:
    raise SystemExit('Required archive entries missing: ' + ', '.join(missing))

source_paths = sorted(name for name in files if name.startswith(('src/', 'functions/src/', 'admin/', 'tests/', 'scripts/')) or name in {
    'package.json', 'package-lock.json', 'functions/package.json', 'functions/package-lock.json',
    'firebase.json', 'firestore.rules', 'firestore.indexes.json', 'storage.rules', 'vercel.json',
})
source_digest = hashlib.sha256()
for name in source_paths:
    source_digest.update(name.encode('utf-8') + b'\0' + hashlib.sha256(files[name]).digest())

manifest = {
    'artifact': archive.name,
    'candidateFingerprint': source_digest.hexdigest(),
    'sourceFileCount': len(source_paths),
    'distFileCount': sum(name.startswith('dist/') for name in files),
    'entryCountExcludingManifest': len(files),
    'files': [{'path': name, 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data)} for name, data in sorted(files.items())],
    'performanceEvidence': 'release-evidence/phase1-pos-opening-benchmark.json',
    'limitations': ['Source VM benchmark uses synthetic delays; it is not browser paint, emulator billing, or production latency evidence.'],
}
files['release-evidence/PHASE-1-RELEASE-MANIFEST.json'] = json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf-8') + b'\n'

with zipfile.ZipFile(stage, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=7) as zf:
    for name, data in sorted(files.items()):
        zf.writestr(name, data)
os.replace(stage, archive)

with zipfile.ZipFile(archive) as zf:
    broken = zf.testzip()
    names = set(zf.namelist())
    if broken:
        raise SystemExit(f'ZIP CRC verification failed at {broken}')
    if not required.issubset(names):
        raise SystemExit('ZIP verification failed: required entries absent')
    packaged = json.loads(zf.read('release-evidence/PHASE-1-RELEASE-MANIFEST.json'))
    for row in packaged['files']:
        data = zf.read(row['path'])
        if hashlib.sha256(data).hexdigest() != row['sha256'] or len(data) != row['bytes']:
            raise SystemExit('ZIP file integrity failed at ' + row['path'])

zip_sha = hashlib.sha256(archive.read_bytes()).hexdigest()
sidecar.write_text(f'{zip_sha}  {archive.name}\n', encoding='ascii')
print(json.dumps({'path': str(archive), 'sha256': zip_sha, 'bytes': archive.stat().st_size,
                  'entryCount': len(files), 'distFileCount': manifest['distFileCount'],
                  'candidateFingerprint': source_digest.hexdigest(), 'crc': 'passed', 'fileHashes': 'passed'}, indent=2))
