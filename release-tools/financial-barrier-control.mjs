import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PROJECT = 'el-mezaen-talkha';
const SOURCE_SHA256 = '29743ad9734b55574c1f013a1a98ba072319bd104296e89cb6fb8d2f3f46983e';
const BARRIER_SHA256 = 'e8b068bae7404c5710226683976b94b4028ce0f1b1f980e3d8035d24775d9e85';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CANDIDATE_FUNCTIONS = path.resolve(HERE, '../functions');
const requireFromFunctions = createRequire(path.join(CANDIDATE_FUNCTIONS, 'package.json'));

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (!key.startsWith('--')) throw new Error('INVALID_ARGUMENT');
    const name = key.slice(2);
    if (['help'].includes(name)) { out[name] = true; continue; }
    if (out[name] !== undefined || i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Error(`INVALID_OR_DUPLICATE_ARGUMENT:${name}`);
    out[name] = argv[++i];
  }
  return out;
}

function printHelp() {
  console.log([
    'Read-only status: --project el-mezaen-talkha --action status',
    'Initialize explicit OPEN: --project el-mezaen-talkha --action initialize-open --approval "APPROVE INITIALIZE FINANCIAL BARRIER OPEN FOR el-mezaen-talkha"',
    'Pause: --project el-mezaen-talkha --action pause --approval "APPROVE PAUSE FINANCIAL WRITES FOR el-mezaen-talkha" --coverage-attestation <reviewed-json>',
    'Reopen: --project el-mezaen-talkha --action reopen --approval "APPROVE REOPEN FINANCIAL WRITES FOR el-mezaen-talkha" --reconciliation <reviewed-json>',
    'The tool refuses Emulator hosts, unapproved actions, stale candidate hashes, incomplete attestations, and any other project.'
  ].join('\n'));
}

function assertExactProject(args) {
  if (args.project !== PROJECT) throw new Error('PROJECT_IDENTITY_MISMATCH');
  for (const key of ['GCLOUD_PROJECT', 'GOOGLE_CLOUD_PROJECT']) {
    const value = process.env[key];
    if (value && value !== PROJECT) throw new Error(`ENV_PROJECT_MISMATCH:${key}`);
  }
  if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('EMULATOR_ENVIRONMENT_PRESENT_REFUSING_PRODUCTION_CONTROL');
  }
}

function requireApproval(action, phrase) {
  const expected = {
    'initialize-open': 'APPROVE INITIALIZE FINANCIAL BARRIER OPEN FOR el-mezaen-talkha',
    pause: 'APPROVE PAUSE FINANCIAL WRITES FOR el-mezaen-talkha',
    reopen: 'APPROVE REOPEN FINANCIAL WRITES FOR el-mezaen-talkha'
  }[action];
  if (!expected || phrase !== expected) throw new Error('EXACT_ACTION_APPROVAL_REQUIRED');
}

async function readJson(pathValue, label) {
  if (!pathValue || path.isAbsolute(pathValue)) throw new Error(`${label}_PATH_MUST_BE_RELATIVE`);
  const full = path.resolve(process.cwd(), pathValue);
  const root = path.resolve(process.cwd()) + path.sep;
  if (!full.startsWith(root)) throw new Error(`${label}_PATH_ESCAPES_WORKSPACE`);
  return JSON.parse(await readFile(full, 'utf8'));
}

function assertFresh(value, label, maxAgeMinutes = 60) {
  const when = Date.parse(value.generatedAt || '');
  if (!Number.isFinite(when) || when > Date.now() + 60_000 || Date.now() - when > maxAgeMinutes * 60_000) {
    throw new Error(`${label}_MISSING_OR_STALE`);
  }
}

async function validateCoverage(pathValue) {
  const value = await readJson(pathValue, 'COVERAGE_ATTESTATION');
  assertFresh(value, 'COVERAGE_ATTESTATION');
  const revisionNames = new Set((value.activeRevisions || []).map(r => r?.functionName).filter(Boolean));
  const revisionRowsValid = Array.isArray(value.activeRevisions) && value.activeRevisions.length === 128
    && revisionNames.size === 128
    && value.activeRevisions.every(r => r && r.bridgeAware === true && typeof r.functionName === 'string'
      && typeof r.revision === 'string' && r.revision.length > 0
      && typeof r.group === 'string' && ['G1','G2','G3','G4'].includes(r.group)
      && typeof r.imageDigest === 'string' && /^(?:[^\s@]+@)?sha256:[a-f0-9]{64}$/.test(r.imageDigest));
  if (value.schema !== 'elmezaen.financial-writer-coverage-attestation.v1'
      || value.project !== PROJECT || value.status !== 'PASS'
      || value.sourceManifestSha256 !== SOURCE_SHA256
      || value.activeExistingFunctions !== 128 || value.bridgeAwareActiveFunctions !== 128
      || value.inFlightOperations !== 0 || value.inDoubtOperations !== 0
      || value.eventarcProtobufDelivery !== 'PASS' || value.schedulerWriter !== 'PASS'
      || value.pendingOfflineOperationInventoryPreserved !== true
      || !revisionRowsValid
      || !value.groupImageDigests || !['G1','G2','G3','G4'].every(g => /^[a-f0-9]{64}$/.test(value.groupImageDigests[g] || ''))) {
    throw new Error('COVERAGE_ATTESTATION_INCOMPLETE_OR_MISMATCHED');
  }
  return value;
}

async function validateReconciliation(pathValue) {
  const value = await readJson(pathValue, 'RECONCILIATION');
  assertFresh(value, 'RECONCILIATION', 120);
  if (value.schema !== 'elmezaen.financial-reconciliation-attestation.v1'
      || value.project !== PROJECT || value.status !== 'PASS'
      || value.sourceManifestSha256 !== SOURCE_SHA256
      || value.invoicesRevenueCashReconciled !== true
      || value.walletAndInventoryReconciled !== true
      || value.operationIdsPreserved !== true
      || value.pendingOfflineOperationsPreserved !== true
      || value.duplicateFinancialEffects === true
      || value.inDoubtOperations !== 0 || value.activeOperationCount !== 0) {
    throw new Error('RECONCILIATION_INCOMPLETE_OR_MISMATCHED');
  }
  return value;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { printHelp(); return; }
  assertExactProject(args);
  if (!['status','initialize-open','pause','reopen'].includes(args.action)) throw new Error('ACTION_REQUIRED');
  if (args.action !== 'status') requireApproval(args.action, args.approval);
  let coverage;
  let reconciliation;
  if (args.action === 'pause') coverage = await validateCoverage(args['coverage-attestation']);
  if (args.action === 'reopen') reconciliation = await validateReconciliation(args.reconciliation);

  const manifestPath = path.resolve(HERE, '../release-evidence/FINAL-R3-SOURCE-MANIFEST.json');
  const actualManifestHash = createHash('sha256').update(await readFile(manifestPath)).digest('hex');
  if (actualManifestHash !== SOURCE_SHA256) throw new Error('SOURCE_MANIFEST_FINGERPRINT_MISMATCH');
  const barrierPath = path.join(CANDIDATE_FUNCTIONS, 'src/financial-write-barrier.js');
  const actualBarrierHash = createHash('sha256').update(await readFile(barrierPath)).digest('hex');
  if (actualBarrierHash !== BARRIER_SHA256) throw new Error('BARRIER_SOURCE_FINGERPRINT_MISMATCH');
  const adminApp = requireFromFunctions('firebase-admin/app');
  const adminFirestore = requireFromFunctions('firebase-admin/firestore');
  const app = adminApp.initializeApp({ credential: adminApp.applicationDefault(), projectId: PROJECT }, `financial-barrier-owner-${Date.now()}`);
  if (app.options.projectId !== PROJECT) throw new Error('ADMIN_APP_PROJECT_MISMATCH');
  const db = adminFirestore.getFirestore(app);
  const barrier = await import(pathToFileURL(await realpath(barrierPath)).href);
  barrier.installFinancialWriteBarrier(db);
  const controlRef = db.doc('systemControls/financialWriteBarrier');
  const leasesQuery = db.collection('financialBarrierOperations').limit(1);

  if (args.action === 'status') {
    const [control, leases] = await Promise.all([controlRef.get(), leasesQuery.get()]);
    const state = control.exists ? control.data()?.state : 'MISSING';
    const count = control.exists ? control.data()?.activeOperationCount : null;
    console.log(JSON.stringify({ project: PROJECT, state, activeOperationCount: count, hasUnresolvedLease: !leases.empty, productionQueries: 2 }, null, 2));
    return;
  }
  if (args.action === 'initialize-open') {
    const result = await barrier.initializeFinancialWriteBarrier(db);
    if (result.state !== 'OPEN' || result.activeOperationCount !== 0) throw new Error('INITIALIZATION_NOT_EXPLICIT_OPEN');
    console.log(JSON.stringify({ project: PROJECT, action: args.action, result }, null, 2));
    return;
  }
  if (args.action === 'pause') {
    const leases = await leasesQuery.get();
    if (!leases.empty) throw new Error('UNRESOLVED_OPERATION_LEASE_PRESENT');
    const result = await barrier.pauseFinancialWrites(db);
    const check = await controlRef.get();
    if (!check.exists || check.data()?.state !== 'PAUSED' || check.data()?.activeOperationCount !== 0) throw new Error('PAUSE_READBACK_MISMATCH');
    console.log(JSON.stringify({ project: PROJECT, action: args.action, result, readback: 'PAUSED_ZERO_ACTIVE', coverageAttestationReviewed: Boolean(coverage) }, null, 2));
    return;
  }
  if (args.action === 'reopen') {
    const leases = await leasesQuery.get();
    if (!leases.empty) throw new Error('UNRESOLVED_OPERATION_LEASE_PRESENT');
    const result = await barrier.resumeFinancialWrites(db);
    const check = await controlRef.get();
    if (!check.exists || check.data()?.state !== 'OPEN' || check.data()?.activeOperationCount !== 0) throw new Error('REOPEN_READBACK_MISMATCH');
    console.log(JSON.stringify({ project: PROJECT, action: args.action, result, readback: 'OPEN_ZERO_ACTIVE', reconciliationReviewed: Boolean(reconciliation) }, null, 2));
  }
}

main().catch(error => {
  console.error(`FINANCIAL_BARRIER_CONTROL_FAILED:${error?.message || 'UNKNOWN'}`);
  process.exitCode = 1;
});


