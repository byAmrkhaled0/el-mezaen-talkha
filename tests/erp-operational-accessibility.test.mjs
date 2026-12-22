import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Markup contract only: not a browser/accessibility-tree or financial acceptance test.
const html=await readFile(new URL('../admin/index.html',import.meta.url),'utf8');
const controls=[
 ['dashboardMonthTargetProgress','progress',null],
 ['desktopMonthTargetProgress','progress',null],
 ['ownerTargetBar','progress',null],
 ['cashierTransactionSearch','input','search'],
 ['posItemSearch','input',null],
 ['posReceiptSearch','input',null],
 ['bookingSearch','input',null],
 ['bookingBranchFilter','select',null],
 ['bookingStatusFilter','select',null],
 ['calendarView','select',null],
 ['attendanceDate','input','date'],
 ['attendanceBranch','select',null]
];
for(const [id,tag,type] of controls)test('ERP operational control has an explicit Arabic name and keeps its native contract: '+id,()=>{
 const found=[...html.matchAll(new RegExp('<'+tag+'\\b[^>]*\\bid="'+id+'"[^>]*>','g'))];
 assert.equal(found.length,1,'Expected exactly one existing native control: '+id);
 const element=found[0][0],label=element.match(/\baria-label="([^"]+)"/)?.[1];
 assert.ok(label?.trim(),'Missing explicit accessible name: '+id);
 assert.match(label,/[ء-ي]/u,'Name must describe the Arabic operation');
 assert.doesNotMatch(element,/\b(?:hidden|disabled|tabindex="-1")\b/,'Control must stay available according to existing section permissions');
 if(type)assert.ok(element.includes('type="'+type+'"'),'Native input type changed');
 if(tag==='progress'){assert.ok(element.includes('max="100"'));assert.ok(element.includes('value="0"'));}
});
