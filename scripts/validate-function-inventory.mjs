import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const sourcePath = resolve(root, 'functions/src/index.js');
const manifestPath = resolve(root, 'FUNCTIONS-DEPLOY-CANDIDATE.json');
const source = readFileSync(sourcePath, 'utf8');
const exportRows = [...source.matchAll(/^export const (\w+)\s*=\s*(onCall|onRequest|onDocumentCreated|onDocumentWritten|onSchedule|onTaskDispatched)\s*\(/gm)]
  .map(match => ({ name: match[1], type: match[2] }));
const counts = new Map();
for (const row of exportRows) counts.set(row.name, (counts.get(row.name) || 0) + 1);
const duplicateSource = [...counts].filter(([, count]) => count !== 1).map(([name]) => name);
if (duplicateSource.length) throw new Error(`Duplicate local export names: ${duplicateSource.join(', ')}`);

const excluded = ['customerAiAgent', 'adminBusinessAssistant'];
if (process.argv.includes('--emit-candidate')) {
  const types = Object.fromEntries(exportRows.map(row => [row.name, row.type]));
  const requiredSecrets = name => name === 'whatsappWebhook'
    ? ['WHATSAPP_WEBHOOK_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET']
    : ['previewWhatsappCampaign','sendWhatsappReceipt','processCampaignBatch'].includes(name)
      ? ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'] : [];
  const next = {
    schemaVersion: 1,
    purpose: 'Local source inventory candidate; not deployment authorization or production inventory.',
    approvalStatus: 'PENDING_OWNER_REVIEW',
    project: 'el-mezaen-talkha',
    source: 'functions/src/index.js',
    defaultRegion: 'europe-west1',
    generation: 2,
    historicalExpectedNonAiCount: 128,
    historicalLocalNonAiCount: 130,
    totalLocalExports: exportRows.length,
    explicitlyDeferred: excluded.map(name => ({ name, requiredSecrets: ['AI_AGENT_API_KEY'], reason: 'AI endpoints excluded from this candidate; deploy only after separate authorization.' })),
    functions: exportRows.filter(row => !excluded.includes(row.name)).map(row => ({ name: row.name, type: types[row.name], generation: 2, region: 'europe-west1', requiredSecrets: requiredSecrets(row.name) })).sort((a,b) => a.name.localeCompare(b.name)),
  };
  writeFileSync(manifestPath, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  process.stdout.write(`Wrote pending candidate manifest with ${next.functions.length} names; no deployment authorization.\n`);
  process.exit(0);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const declared = new Set(exportRows.map(row => row.name));
const manifestNames = manifest.functions.map(row => row.name);
const duplicateManifest = manifestNames.filter((name, index) => manifestNames.indexOf(name) !== index);
const expected = new Set(manifestNames);
const actual = new Set([...declared].filter(name => !excluded.includes(name)));
const missing = [...expected].filter(name => !actual.has(name)).sort();
const unexpected = [...actual].filter(name => !expected.has(name)).sort();
const badMetadata = manifest.functions.filter(row => row.generation !== 2 || row.region !== manifest.defaultRegion || row.type !== exportRows.find(item => item.name === row.name)?.type).map(row => row.name);
if (duplicateManifest.length || missing.length || unexpected.length || badMetadata.length || manifest.totalLocalExports !== exportRows.length) {
  throw new Error(JSON.stringify({ duplicateManifest, missing, unexpected, badMetadata, manifestTotal: manifest.totalLocalExports, actualTotal: exportRows.length }, null, 2));
}
if (process.argv.includes('--require-approved') && manifest.approvalStatus !== 'OWNER_APPROVED') {
  throw new Error('Deployment is fail-closed: FUNCTIONS-DEPLOY-CANDIDATE.json is pending owner review.');
}
process.stdout.write(`PASS: exact local candidate set (${expected.size}) matches ${manifestPath}; approval=${manifest.approvalStatus}.\n`);
