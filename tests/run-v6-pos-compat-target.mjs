import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const result = spawnSync(process.execPath, [
  '--test',
  '--test-name-pattern=POS price preview remains read-only',
  resolve('tests/v6-1-production-gate.emulator.mjs'),
], { stdio: 'inherit', env: process.env, cwd: process.cwd() });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
