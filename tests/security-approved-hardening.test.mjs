import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const backend=readFileSync(new URL('../functions/src/index.js',import.meta.url),'utf8');
const passwordFlow=readFileSync(new URL('../functions/src/staff-password-change.js',import.meta.url),'utf8');
const workerAccess=readFileSync(new URL('../functions/src/worker-access.js',import.meta.url),'utf8');
const adminApi=readFileSync(new URL('../src/admin-api.js',import.meta.url),'utf8');
const login=readFileSync(new URL('../src/login.js',import.meta.url),'utf8');
const admin=readFileSync(new URL('../src/admin.js',import.meta.url),'utf8');

test('staff authorization fails closed on missing, inactive, inconsistent, or in-progress profiles',()=>{
 const block=backend.slice(backend.indexOf('async function requireLiveStaff'),backend.indexOf('async function requireLiveAdmin'));
 for(const pattern of [/!profile\.exists/,/account\?\.role!==role/,/account\?\.active!==true/,/account\?\.accessOperation/,/account\?\.roleChangePending/,/sameList\(account\?\.branchIds,user\.customClaims\?\.branchIds\)/,/sameList\(account\?\.permissions,user\.customClaims\?\.permissions\)/])assert.match(block,pattern);
 assert.match(block,/role!=='admin'/); // Admin keeps its global-branch contract; profile/status remain mandatory.
 const unregister=backend.slice(backend.indexOf('export const unregisterPushToken'),backend.indexOf('export const setUserRole'));
 assert.match(unregister,/await requireLiveStaff\(request\)/);assert.match(unregister,/snapshot\.data\(\)\?\.uid === request\.auth\.uid/);
});

test('temporary-password restriction applies only to newly tagged provisioning and is server enforced',()=>{
 assert.match(backend,/request\.auth\.token\.mustChangePassword === true \|\| request\.auth\.token\.passwordChangePending === true/);
 assert.match(passwordFlow,/requireRole\(request, ROLES, \{ allowTemporaryPassword: true \}\)/);
 assert.match(backend,/temporaryPasswordEnforcementVersion:1/);
 assert.match(backend,/account\?\.temporaryPasswordEnforcementVersion===1/);
 assert.match(admin,/access\.mustChangePassword\|\|access\.passwordChangePending\)\&\&access\.role!=='worker'/);
 assert.match(passwordFlow,/auth\.updateUser\(id\.uid, \{ password: request\.data\.newPassword \}\)/);
 assert.match(passwordFlow,/passwordChangeCompletedAt: FieldValue\.serverTimestamp\(\)/);
 assert.match(passwordFlow,/mustChangePasswordCleared: true/);
 assert.doesNotMatch(passwordFlow,/tokensValidAfterTime[^\n]*passwordChangeCompletedAt/);
 assert.match(passwordFlow,/request\.auth\?\.uid/);
 assert.doesNotMatch(passwordFlow,/request\.data\?\.uid/);
 assert.match(passwordFlow,/auth\.revokeRefreshTokens\(id\.uid\)/);
 assert.match(workerAccess,/auth\.revokeRefreshTokens\(user\.uid\)/);
});

test('activation failure is surfaced and retries are recent-admin authenticated and bounded',()=>{
 assert.match(backend,/activationPending: !username && !activationLink/);
 const retry=backend.slice(backend.indexOf('export const retryStaffActivation'),backend.indexOf('async function sendOperationalPush'));
 assert.match(retry,/requireLiveAdmin/);assert.match(retry,/requireRecentAdmin/);assert.match(retry,/staff-activation-retry/);assert.match(retry,/temporaryPasswordEnforcementVersion!==1/);
 assert.match(admin,/result\.activationPending/);assert.match(admin,/retryStaffActivation\(/);
});

test('password recovery uses Firebase provider reset with generic UI and a fixed origin allowlist',()=>{
 assert.match(adminApi,/sendPasswordResetEmail\(user,userEmail/);
 assert.match(adminApi,/el-mezaen-talkha\.vercel\.app/);
 assert.match(login,/لو البريد مرتبط بحساب مسموح له بكلمة مرور/);
 assert.match(login,/catch\{\/\* Keep the response generic to prevent account enumeration\. \*\/\}/);
 assert.match(login,/get\('passwordReset'\)==='1'/);assert.match(login,/login-notice-success/);
});

test('sensitive password forms are cleared after account creation and own-password attempts',()=>{
 assert.match(admin,/finally \{ formElement\.elements\.password\.value = ''; button\.disabled = false; \}/);
 assert.match(admin,/finally\(\(\)=>form\.reset\(\)\)/);
 assert.match(admin,/dialog\.addEventListener\('close'.*input\.value=''/);assert.match(admin,/details\.account-creation.*input\.value=''/);
});

test('legacy clients without optional compatibility metadata remain supported pending an approved write-fence contract',()=>{
 assert.match(adminApi,/minimumFrontendVersion \|\| "0\.0\.0"/);
 assert.match(backend,/const MIN_FRONTEND_VERSION = "2\.0\.0"/);
});
