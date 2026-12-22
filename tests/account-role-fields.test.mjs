import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Execute the existing form synchronizer without bootstrapping Firebase or the page.
const source = readFileSync(new URL('../src/admin.js', import.meta.url), 'utf8');
const start = source.indexOf('function syncWorkerAccountFields(');
const end = source.indexOf('\nfunction syncAccessWorkerField(', start);
assert.ok(start >= 0 && end > start);
function harness() {
  const fields = Object.fromEntries(['#accountEmailField', '#accountEmailField input', '#accountUsernameField', '#accountUsernameField input', '#accountStaffField', '#accountStaff'].map(id => [id, {disabled:false, required:false, value:''}]));
  const context = vm.createContext({$:id=>fields[id], workerSelectOptions:()=>'<option value="staff-1">Worker</option>'});
  vm.runInContext(source.slice(start, end), context);
  return {fields, sync:role=>context.syncWorkerAccountFields(role)};
}
test('switching to worker excludes a stale invalid email from validation and submission', () => {
  const {fields:f,sync} = harness();
  f['#accountEmailField input'].value = 'invalid-email';
  sync('worker');
  assert.equal(f['#accountEmailField'].hidden,true);
  assert.equal(f['#accountEmailField input'].disabled,true);
  assert.equal(f['#accountEmailField input'].required,false);
  assert.equal(f['#accountUsernameField input'].disabled,false);
  assert.equal(f['#accountUsernameField input'].required,true);
  assert.equal(f['#accountStaff'].disabled,false);
  assert.equal(f['#accountStaff'].required,true);
  assert.equal(f['#accountEmailField input'].value,'invalid-email');
});
for (const role of ['cashier','manager','media']) test(`switching back to ${role} excludes stale worker fields and restores email`,()=>{
  const {fields:f,sync} = harness();
  sync('worker');
  f['#accountUsernameField input'].value='invalid username';
  sync(role);
  assert.equal(f['#accountEmailField input'].disabled,false);
  assert.equal(f['#accountEmailField input'].required,true);
  assert.equal(f['#accountUsernameField input'].disabled,true);
  assert.equal(f['#accountUsernameField input'].required,false);
  assert.equal(f['#accountStaff'].disabled,true);
  assert.equal(f['#accountStaff'].required,false);
  assert.equal(f['#accountUsernameField input'].value,'invalid username');
});
