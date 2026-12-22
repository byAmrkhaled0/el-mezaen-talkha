import assert from 'node:assert/strict';
import fs from 'node:fs';
import {assertApprovedAdminCssSequence as verify} from './helpers/qa-historical-contracts.mjs';

const original=fs.readFileSync(new URL('./fixtures/p0-admin-before.css', import.meta.url));
const current=fs.readFileSync(new URL('../src/admin.css', import.meta.url));
const approved=Buffer.from('LnBvcy1jYXJ0LWxpbmU+YnV0dG9uW2RhdGEtcG9zLXJlbW92ZV17d2lkdGg6MzJweDtoZWlnaHQ6MzJweDtib3JkZXI6MDtib3JkZXItcmFkaXVzOjhweDtjb2xvcjojZmZmO2JhY2tncm91bmQ6dmFyKC0tZGFuZ2VyKX0NCiNhZG1pbkFwcCAjcG9zIC5wb3MtbGluZS1jb250cm9scywNCiNhZG1pbkFwcCAjY2FzaGllclBvc0RyYXdlciAucG9zLWxpbmUtY29udHJvbHMgew0KICAgIG1pbi1pbmxpbmUtc2l6ZTogMDsNCn0NCg0KI2FkbWluQXBwICNwb3MgLnBvcy1saW5lLWNvbnRyb2xzIGJ1dHRvbltkYXRhLXNlcnZpY2UtZHJhZnQtd29ya2VyXSwNCiNhZG1pbkFwcCAjY2FzaGllclBvc0RyYXdlciAucG9zLWxpbmUtY29udHJvbHMgYnV0dG9uW2RhdGEtc2VydmljZS1kcmFmdC13b3JrZXJdIHsNCiAgICBncmlkLWNvbHVtbjogMSAvIC0xOw0KICAgIGlubGluZS1zaXplOiAxMDAlOw0KICAgIG1pbi1pbmxpbmUtc2l6ZTogMDsNCiAgICBtYXgtaW5saW5lLXNpemU6IDEwMCU7DQogICAgbWluLWJsb2NrLXNpemU6IDQ0cHg7DQogICAgYmxvY2stc2l6ZTogYXV0bzsNCiAgICBwYWRkaW5nOiA4cHggMTBweDsNCiAgICBib3gtc2l6aW5nOiBib3JkZXItYm94Ow0KICAgIHdoaXRlLXNwYWNlOiBub3JtYWw7DQogICAgb3ZlcmZsb3ctd3JhcDogbm9ybWFsOw0KICAgIHdvcmQtYnJlYWs6IG5vcm1hbDsNCiAgICB0ZXh0LWFsaWduOiBjZW50ZXI7DQogICAganVzdGlmeS1jb250ZW50OiBjZW50ZXI7DQogICAgbGluZS1oZWlnaHQ6IDEuNDsNCn0=','base64');
const offset=current.indexOf(approved);

assert.doesNotThrow(()=>verify(current));
assert.throws(()=>verify(original));

const modified=Buffer.from(current);
modified[offset+1]^=1;
assert.throws(()=>verify(modified));

assert.throws(()=>verify(Buffer.concat([current,approved])));

const unrelated=Buffer.from(current);
unrelated[0]^=1;
assert.throws(()=>verify(unrelated));

console.log('CSS GUARDS: 5/5 PASS');