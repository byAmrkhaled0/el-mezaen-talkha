import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const app=read('src/app.js'),admin=read('src/admin.js'),worker=read('src/worker.js'),css=read('src/targeted-closure.css');

test('public catalog tabs expose roving selection and RTL keyboard navigation',()=>{
 assert.match(app,/role="tab" aria-selected="\$\{state\.category === "all"\}" tabindex=/);
 assert.match(app,/event\.key === "ArrowRight"[\s\S]*?event\.key === "ArrowLeft"/);
 assert.match(app,/tabs\[next\]\.click\(\)/);
 assert.match(css,/body\[data-public-refinement\] #categoryFilters[\s\S]*?overflow-x: auto/);
 assert.match(css,/flex-wrap: nowrap/);
});

test('booking progress labels have enough line height and programmatic headings remain focusable without UA outline',()=>{
 assert.match(css,/bookingProgress li b[\s\S]*?min-block-size: 1\.45em[\s\S]*?overflow: visible/);
 assert.match(app,/heading\?\.setAttribute\('tabindex','-1'\);heading\?\.focus\(\{preventScroll:true\}\)/);
 assert.match(css,/\.booking-step h3:focus\s*\{\s*outline: none/);
});

test('branch hero brings branch title above its image on mobile and keeps image',()=>{
 assert.match(css,/branch-landing-photo\s*\{[\s\S]*?order: 1/);
 for(const branch of ['talkha','mashaya'])assert.match(read(`branches/${branch}/index.html`),/branch-landing-photo/);
});

test('visible worker, dashboard, receipt and print dates use the shared Cairo date formatter',()=>{
 assert.match(worker,/formatBookingDate\(b\.bookingDate\)/);
 assert.match(admin,/formatBookingDate\(item\.bookingDate\)/);
 assert.match(admin,/formatBookingDate\(item\.bookingDate \|\| String\(item\.createdAt/);
 assert.match(admin,/timeZone: "Africa\/Cairo"/);
});
