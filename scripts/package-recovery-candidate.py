from __future__ import annotations
import hashlib, json, os, re, zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
archive = root / 'ELMEZAEN-RECOVERY-CANDIDATE.zip'
stage = archive.with_suffix('.zip.tmp')
sidecar = root / (archive.name + '.sha256')
skip_dirs = {'node_modules', '.git', '.firebase', '.cache', '.vite', '.vite-local-review', 'coverage', '__pycache__', 'playwright-report', 'test-results', 'browser-cache', 'browser-profile', 'local-review-state', 'final-engineering-diagnostic-dist', 'booking-management-diagnostic-dist', 'workspace-diagnostic-dist', 'automatic-booking-diagnostic-dist'}
secret_name = re.compile(r'(service[-_]?account|credentials|id_rsa|app[-_]?check[-_]?debug|firebase-debug|\.pem$|\.key$)', re.I)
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
    if 'release-evidence' in rel.parts and path.suffix.lower() in {'.png', '.jpg', '.jpeg', '.webp', '.mp4', '.mov'}:
        return False
    if any(part.lower() in {'browser-profile', 'auth-cache', 'customer-exports', 'production-data'} for part in rel.parts):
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

required = {'package.json', 'package-lock.json', 'firebase.json', 'firestore.rules', 'firestore.indexes.json', 'storage.rules', 'vercel.json', 'src/admin.js', 'src/cashier-reference-ui.js', 'src/muzain-shell-wordmark.png', 'functions/package.json', 'functions/package-lock.json', 'dist/admin/index.html', 'tests/cashier-mount.test.mjs', 'release-evidence/PHASE-2-REFERENCE-UI-IMPLEMENTATION.md', 'release-evidence/PHASE-2B-VISUAL-CORRECTION.md', 'release-evidence/RECOVERY-CANDIDATE.md'}
missing = sorted(required - files.keys())
if missing:
    raise SystemExit('Required archive entries missing: ' + ', '.join(missing))

source_roots = ('src/', 'admin/', 'functions/src/', 'tests/', 'scripts/')
source_paths = sorted(name for name in files if name.startswith(source_roots) or name in {'package.json','package-lock.json','functions/package.json','functions/package-lock.json','firebase.json','firestore.rules','firestore.indexes.json','storage.rules','vercel.json','vite.config.js'})
fingerprint = hashlib.sha256()
for name in source_paths:
    fingerprint.update(name.encode('utf-8') + b'\0' + hashlib.sha256(files[name]).digest())
manifest = {'artifact': archive.name, 'candidateFingerprint': fingerprint.hexdigest(), 'sourceFileCount': len(source_paths), 'distFileCount': sum(name.startswith('dist/') for name in files), 'entryCountExcludingManifest': len(files), 'files': [{'path': name, 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data)} for name, data in sorted(files.items())], 'limitations': ['Browser rendering was not executed in Phase 2; owner visual acceptance is pending.', 'Existing production release blockers remain open.']}
files['release-evidence/RECOVERY-RELEASE-MANIFEST.json'] = json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf-8') + b'\n'

with zipfile.ZipFile(stage, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=7) as zf:
    for name, data in sorted(files.items()):
        zf.writestr(name, data)
os.replace(stage, archive)
with zipfile.ZipFile(archive) as zf:
    broken = zf.testzip()
    if broken:
        raise SystemExit('ZIP CRC verification failed at ' + broken)
    packaged = json.loads(zf.read('release-evidence/RECOVERY-RELEASE-MANIFEST.json'))
    for row in packaged['files']:
        data = zf.read(row['path'])
        if len(data) != row['bytes'] or hashlib.sha256(data).hexdigest() != row['sha256']:
            raise SystemExit('ZIP hash verification failed at ' + row['path'])
sha = hashlib.sha256(archive.read_bytes()).hexdigest()
sidecar.write_text(f'{sha}  {archive.name}\n', encoding='ascii')
print(json.dumps({'path': str(archive), 'sha256': sha, 'bytes': archive.stat().st_size, 'entryCount': len(files), 'sourceFileCount': len(source_paths), 'distFileCount': manifest['distFileCount'], 'candidateFingerprint': fingerprint.hexdigest(), 'crc': 'passed', 'perFileHashes': 'passed'}, indent=2))
