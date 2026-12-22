import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const source=readFileSync('public/sw.js','utf8');
function fixture({cached,network}){const handlers={},stored=[],removed=[],calls=[];const context=vm.createContext({URL,Response,fetch:async request=>{calls.push(request.url);if(network instanceof Error)throw network;return network.clone();},caches:{match:async()=>cached?.clone(),keys:async()=>['el-mezaen-runtime-final-closure-2'],open:async()=>({put:async(r,s)=>stored.push({url:r.url,type:s.headers.get('content-type')}),delete:async r=>removed.push(r.url)})},self:{location:{origin:'https://qa.example.test'},addEventListener:(n,h)=>handlers[n]=h}});vm.runInContext(source,context);return {stored,removed,calls,run:async(path,destination)=>{let response;handlers.fetch({request:{url:'https://qa.example.test'+path,method:'GET',destination,mode:'cors'},respondWith:p=>response=p});return response;}};}
for(const [path,destination,mime]of [['/assets/main.css','style','text/css'],['/assets/main.js','script','application/javascript']]){
 test('replaces cached HTML instead of '+path,async()=>{const f=fixture({cached:new Response('<html>wrong deployment</html>',{headers:{'content-type':'text/html'}}),network:new Response('valid asset',{headers:{'content-type':mime}})});assert.equal(await(await f.run(path,destination)).text(),'valid asset');assert.equal(f.calls.length,1);assert.equal(f.removed.length,1);assert.equal(f.stored[0].type,mime);});
 test('does not persist HTML returned as '+path,async()=>{const f=fixture({network:new Response('<html>fallback</html>',{headers:{'content-type':'text/html'}})});await f.run(path,destination);assert.equal(f.stored.length,0);});
 test('valid '+path+' remains available offline',async()=>{const f=fixture({cached:new Response('cached asset',{headers:{'content-type':mime}}),network:new Error('offline')});assert.equal(await(await f.run(path,destination)).text(),'cached asset');assert.equal(f.calls.length,0);});
}
test('offline poisoned stylesheet is discarded, not returned as HTML',async()=>{const f=fixture({cached:new Response('<html>bad</html>',{headers:{'content-type':'text/html'}}),network:new Error('offline')});assert.equal((await f.run('/assets/main.css','style')).status,503);assert.equal(f.removed.length,1);});
test('offline manifest assets ignore Vary while retaining MIME validation',async()=>{
 const code=source.replace('/*__OFFLINE_ASSETS__*/ []',JSON.stringify(['/assets/admin.js']));
 const handlers={};let optionsSeen=null,networkCalls=0,response;
 const cached=new Response('cached admin module',{headers:{'content-type':'text/javascript','vary':'Origin'}});
 const cache={match:async(_request,options)=>{optionsSeen=options;return cached.clone();}};
 const context=vm.createContext({URL,Response,fetch:async()=>{networkCalls++;throw Error('offline');},caches:{open:async()=>cache},self:{location:{origin:'https://qa.example.test'},addEventListener:(name,handler)=>handlers[name]=handler}});
 vm.runInContext(code,context);
 handlers.fetch({request:{url:'https://qa.example.test/assets/admin.js',method:'GET',destination:'script',mode:'cors'},respondWith:promise=>response=promise});
 assert.equal(await(await response).text(),'cached admin module');assert.equal(optionsSeen?.ignoreVary,true);assert.equal(networkCalls,0);
});
