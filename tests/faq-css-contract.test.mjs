import fs from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {test} from 'node:test';
import {assertApprovedAdminCssSequence,verifyApprovedPosCssContract} from './helpers/qa-historical-contracts.mjs';
const raw=fs.readFileSync(new URL('../src/admin.css',import.meta.url));
const faq=raw.subarray(-2788),beforeFaq=raw.subarray(0,-2788),pos=beforeFaq.subarray(-314),original=beforeFaq.subarray(0,-314);
const join=(...parts)=>Buffer.concat(parts.map(x=>Buffer.from(x)));
const changed=b=>{const copy=Buffer.from(b);copy[0]^=1;return copy};
export const cssContractCases=[
 ['exact approved sequence',raw,true],
 ['changed original bytes',join(changed(original),pos,faq),false],
 ['extra original bytes',join(original,' ',pos,faq),false],
 ['changed POS bytes',join(original,changed(pos),faq),false],
 ['changed FAQ bytes',join(original,pos,changed(faq)),false],
 ['missing original',join(pos,faq),false],
 ['missing POS',join(original,faq),false],
 ['missing FAQ',join(original,pos),false],
 ['duplicate POS',join(original,pos,pos,faq),false],
 ['duplicate FAQ',join(original,pos,faq,faq),false],
 ['reordered suffixes',join(original,faq,pos),false],
 ['unexpected appended CSS',join(raw,'body{display:none}'),false],
 ['unexpected appended whitespace',join(raw,' '),false],
 ['truncated FAQ',raw.subarray(0,-1),false],
 ['truncated original',join(original.subarray(1),pos,faq),false],
 ['POS line endings changed',join(original,pos.toString().replaceAll('\r\n','\n'),faq),false],
 ['FAQ line endings changed',join(original,pos,faq.toString().replaceAll('\n','\r\n')),false],
 ['empty CSS',Buffer.alloc(0),false],
 ['FAQ only',faq,false],
 ['inserted boundary newline',join(original,pos,'\n',faq),false]
];
export function checkCssContractCases(){
 const results=cssContractCases.map(([name,bytes,accept])=>{let accepted=true,error=null;try{assertApprovedAdminCssSequence(bytes)}catch(e){accepted=false;error=e.message}assert.equal(accepted,accept,name);return{name,status:'PASS',expectedAcceptance:accept,actualAcceptance:accepted,rejection:error}});
 verifyApprovedPosCssContract();
 return{passed:results.length+1,failed:0,skipped:0,actualFileGuard:'PASS',results};
}
if(typeof process!=='undefined'&&process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 for(const [name,bytes,accept]of cssContractCases)test('FAQ CSS contract: '+name,()=>{if(accept)assert.doesNotThrow(()=>assertApprovedAdminCssSequence(bytes));else assert.throws(()=>assertApprovedAdminCssSequence(bytes));});
 test('FAQ CSS contract: real current file and original normalized POS contract',verifyApprovedPosCssContract);
}
