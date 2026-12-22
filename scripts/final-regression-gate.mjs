// Suites run in separate Emulator lifetimes so empty-scope fixtures stay isolated.
import {spawnSync} from 'node:child_process';

const executable=process.env.FIREBASE_CLI||'firebase';
const cliNode=process.env.QA_FIREBASE_NODE;
const cliScript=process.env.QA_FIREBASE_SCRIPT;
const config=process.env.QA_FIREBASE_CONFIG;
if(Boolean(cliNode)!==Boolean(cliScript))throw new Error('Set both QA_FIREBASE_NODE and QA_FIREBASE_SCRIPT, or neither.');

const suites=[
  {file:'tests/v6-1-production-gate.emulator.mjs',project:'demo-el-mezaen-gate',only:'auth,firestore'},
  {file:'tests/phase11.emulator.mjs',project:'demo-el-mezaen-gate',only:'auth,firestore'},
  {file:'tests/phase11-1.emulator.mjs',project:'demo-el-mezaen-gate',only:'auth,firestore'},
  {file:'tests/final-closure.emulator.mjs',project:'demo-el-mezaen-gate',only:'auth,firestore'},
  {file:'tests/production-security.emulator.mjs',project:'demo-el-mezaen-gate',only:'auth,firestore'},
  {file:'tests/offline-pos.emulator.mjs',project:'demo-el-mezaen-gate',only:'auth,firestore'},
  {file:'tests/staff-self-attendance.emulator.mjs',project:'demo-el-mezaen-gate',only:'auth,firestore'},
  {file:'tests/phase12-3e1-payroll.emulator.mjs',project:'demo-el-mezaen-verify',config:'firebase.final-ai.qa.json',only:'auth,firestore,storage,functions,eventarc,tasks',env:{FUNCTIONS_EMULATOR:'true'}},
  {file:'tests/firebase-rules.emulator.mjs',project:'demo-el-mezaen-rules',only:'firestore,storage'},
];

for(const suite of suites){
  const suiteConfig=suite.config||config;
  const args=['emulators:exec',...(suiteConfig?['--config',suiteConfig]:[]),'--project',suite.project,'--only',suite.only,`node --test --test-reporter=spec ${suite.file}`];
  console.log(`\n=== ${suite.file} | project=${suite.project} | emulators=${suite.only} | config=${suiteConfig||'(default)'} ===`);
  const result=spawnSync(cliNode||executable,cliNode?[cliScript,...args]:args,{stdio:'inherit',env:{...process.env,...suite.env}});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status||1);
}
process.exit(0);
