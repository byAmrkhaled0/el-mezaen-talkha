import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {assertApprovedWorkerCssSequence} from './helpers/worker-css-contract.mjs';

const raw = fs.readFileSync(new URL('../src/worker.css', import.meta.url));
const original = raw.subarray(0, 8142), suffix = raw.subarray(8142);
const join = (...parts) => Buffer.concat(parts.map(part => Buffer.from(part)));
const changed = bytes => {const copy = Buffer.from(bytes); copy[0] ^= 1; return copy;};
const originalText = original.toString('utf8');
const timing = originalText.match(/\r?\n\/\* SERVICE_TIMING_DISPLAY_BEGIN \*\/[\s\S]*?\/\* SERVICE_TIMING_DISPLAY_END \*\/\r?\n/);
const decisions = originalText.match(/\r?\n\/\* BEGIN booking decision controls \*\/[\s\S]*?\/\* END booking decision controls \*\/\r?\n/);
assert.ok(timing && decisions, 'Existing protected Worker blocks must be present');
const reordered = originalText.replace(timing[0], '\0TIMING\0').replace(decisions[0], timing[0]).replace('\0TIMING\0', decisions[0]);

export const workerCssContractCases = [
  ['exact reviewed original and ERP suffix', raw, true],
  ['changed original bytes', join(changed(original), suffix), false],
  ['changed previously allowed service timing block', join(originalText.replace('task-service-timing', 'task-service-timinX'), suffix), false],
  ['removed protected service timing block', join(originalText.replace(timing[0], ''), suffix), false],
  ['removed protected decision block', join(originalText.replace(decisions[0], ''), suffix), false],
  ['reordered protected original blocks', join(reordered, suffix), false],
  ['changed reviewed suffix', join(original, changed(suffix)), false],
  ['changed reviewed layout declaration', join(original, suffix.toString().replace('padding:24px', 'padding:25px')), false],
  ['missing ERP suffix', original, false],
  ['duplicated ERP suffix', join(original, suffix, suffix), false],
  ['missing original', suffix, false],
  ['duplicated original', join(original, original, suffix), false],
  ['reordered original and suffix', join(suffix, original), false],
  ['unexpected appended CSS', join(raw, 'body{display:none}'), false],
  ['unexpected appended whitespace', join(raw, ' '), false],
  ['inserted boundary newline', join(original, '\n', suffix), false],
  ['unauthorized CSS inside original', join(original, 'body{display:none}', suffix), false],
  ['truncated original', join(original.subarray(1), suffix), false],
  ['truncated suffix', raw.subarray(0, -1), false],
  ['changed original line endings', join(originalText.replaceAll('\r\n', '\n'), suffix), false],
  ['changed suffix line endings', join(original, suffix.toString().replaceAll('\n', '\r\n')), false],
  ['empty CSS', Buffer.alloc(0), false]
];

export function checkWorkerCssContractCases() {
  return workerCssContractCases.map(([name, bytes, accept]) => {
    let accepted = true;
    try {assertApprovedWorkerCssSequence(bytes);} catch {accepted = false;}
    assert.equal(accepted, accept, name);
    return {name, status: 'PASS', expectedAcceptance: accept, actualAcceptance: accepted};
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, bytes, accept] of workerCssContractCases) {
    test('Worker CSS contract: ' + name, () => {
      if (accept) assert.doesNotThrow(() => assertApprovedWorkerCssSequence(bytes));
      else assert.throws(() => assertApprovedWorkerCssSequence(bytes));
    });
  }
}
