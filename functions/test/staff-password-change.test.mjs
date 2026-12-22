import test from 'node:test';
import assert from 'node:assert/strict';
import { createStaffPasswordChangeHandler, isStrongStaffPassword } from '../src/staff-password-change.js';

class TestHttpsError extends Error { constructor(code,message){super(message);this.code=code;} }
test('server password policy rejects weak or oversized passwords and accepts a strong password',()=>{
 for(const value of ['short','alllowercase123!','ALLUPPERCASE123!','NoDigitsPassword!','NoSymbol123456','Abc123!'])assert.equal(isStrongStaffPassword(value),false);
 assert.equal(isStrongStaffPassword('A-Strong-Local-Password-123!'),true);
 assert.equal(isStrongStaffPassword('A'.repeat(127)+'a1!'),false);
});
test('callable requires App Check before identity reads or mutations when enabled',async()=>{
 let reads=0;
 const handler=createStaffPasswordChangeHandler({db:{doc(){reads++;}},auth:{},FieldValue:{},HttpsError:TestHttpsError,
  requireRole(){reads++;},isRecentAuthentication(){return true;},rateLimit:async()=>{},requireAppCheck:true});
 await assert.rejects(handler({auth:{uid:'ignored',token:{role:'manager'}},data:{newPassword:'StrongPassword123!'}}),error=>error.code==='unauthenticated');
 assert.equal(reads,0);
});
