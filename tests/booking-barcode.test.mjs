import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {BOOKING_BARCODE_OPTIONS,normalizeBookingScan,resolveScannedBooking,startBookingDecoder} from '../src/booking-barcode.js';
const require=createRequire(import.meta.url),JsBarcode=require('jsbarcode'),{MultiFormatReader,RGBLuminanceSource,BinaryBitmap,HybridBinarizer}=require('@zxing/library');
test('actual generated CODE128 bars decode to the exact Talkha, Mashaya and POS codes',()=>{for(const code of ['MZ-TK-20261027-ABC123','MZ-MS-20261027-21F5C9','POS-TAL-20261027-XYZ123']){const target={};JsBarcode(target,code,{...BOOKING_BARCODE_OPTIONS});const bits=target.encodings.map(item=>item.data).join(''),scale=BOOKING_BARCODE_OPTIONS.width,margin=BOOKING_BARCODE_OPTIONS.margin,width=bits.length*scale+margin*2,height=BOOKING_BARCODE_OPTIONS.height+margin*2,pixels=new Uint8ClampedArray(width*height);pixels.fill(255);for(let y=margin;y<height-margin;y++)for(let i=0;i<bits.length;i++)if(bits[i]==='1')for(let x=0;x<scale;x++)pixels[y*width+margin+i*scale+x]=0;const result=new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels,width,height))));assert.equal(result.getText(),code);}assert.equal(BOOKING_BARCODE_OPTIONS.lineColor,'#000000');assert.equal(BOOKING_BARCODE_OPTIONS.background,'#ffffff');});
test('normalization accepts scanner prefixes and booking QR URLs but rejects unrelated payloads',()=>{assert.equal(normalizeBookingScan(' ]C1mz-tk-20261027-abc123\r\n'),'MZ-TK-20261027-ABC123');assert.equal(normalizeBookingScan('https://example.test/account/?code=MZ-TK-20261027-ABC123'),'MZ-TK-20261027-ABC123');for(const value of ['','mzc_private','../../users','https://example.test/','<script>'])assert.throws(()=>normalizeBookingScan(value));});
test('scan resolves an unloaded booking from the scoped server lookup and never opens an unallowed branch',async()=>{let calls=0;const row={id:'booking1',code:'MZ-TK-20261027-ABC123',branchId:'talkha'};assert.equal(await resolveScannedBooking(row.code,{lookup:async code=>{calls++;assert.equal(code,row.code);return {items:[row]};},allowed:item=>item.branchId==='talkha'}),row);assert.equal(calls,1);assert.equal(await resolveScannedBooking(row.code,{cached:[row],lookup:()=>{throw Error('unnecessary read');}}),row);assert.equal(await resolveScannedBooking(row.code,{lookup:async()=>({items:[row]}),allowed:()=>false}),null);});
test('partial native barcode support uses ZXing for both CODE128 and QR, with callbacks stopped on close',async()=>{let fallback=0,callback,stops=0,values=[];class Partial{static async getSupportedFormats(){return ['qr_code'];}}const control=await startBookingDecoder({video:{},stream:{},NativeDetector:Partial,loadFallback:async()=>({decodeFromStream:async(stream,video,cb)=>{fallback++;callback=cb;return {stop(){stops++;}};}}),onValue:value=>values.push(value)});callback({getText:()=> 'MZ-TK-20261027-ABC123'});assert.equal(fallback,1);assert.equal(values.length,1);control.stop();callback({getText:()=> 'ignored'});assert.equal(values.length,1);assert.equal(stops,1);});
test('native decoder errors activate the fallback instead of silently swallowing detect failures',async()=>{let fallback=0;class Broken{static async getSupportedFormats(){return ['code_128','qr_code'];}async detect(){throw Error('unsupported native reader');}}const control=await startBookingDecoder({video:{},stream:{},NativeDetector:Broken,loadFallback:async()=>({decodeFromStream:async()=>{fallback++;return {stop(){}};}}),onValue(){},setTimer:()=>1,clearTimer(){},requestFrame:()=>1,cancelFrame(){}});await new Promise(resolve=>setImmediate(resolve));assert.equal(fallback,1);control.stop();});
test('a silent native decoder switches to the fallback after the bounded grace period',async()=>{let timeout,fallback=0;class Silent{static async getSupportedFormats(){return ['code_128','qr_code'];}async detect(){return [];}}const control=await startBookingDecoder({video:{},stream:{},NativeDetector:Silent,loadFallback:async()=>({decodeFromStream:async()=>{fallback++;return {stop(){}};}}),onValue(){},setTimer:fn=>{timeout=fn;return 1;},clearTimer(){},requestFrame:()=>1,cancelFrame(){}});timeout();await new Promise(resolve=>setImmediate(resolve));assert.equal(fallback,1);control.stop();});

test('CODE128 bars decode at reduced ticket widths with the configured quiet zones',()=>{
 const codes=['MZ-TK-20261127-AB12CD','MZ-MS-20261127-BADC01','MZ-TK-PREVIEW-MIW31YH234'];
 for(const code of codes){
  const target={};JsBarcode(target,code,{...BOOKING_BARCODE_OPTIONS});
  const bits=target.encodings.map(row=>row.data).join('');
  const {width:moduleWidth,margin,height}=BOOKING_BARCODE_OPTIONS;
  assert(margin>=10*moduleWidth);
  const natural=bits.length*moduleWidth+margin*2;
  for(const width of [natural/2,natural]){
   const scale=width/natural;
   const rows=Math.floor((height+2*margin)*scale);
   const raster=new Uint8ClampedArray(width*rows).fill(255);
   for(let y=0;y<rows;y++){
    if(y/scale<margin||y/scale>=margin+height)continue;
    for(let x=0;x<width;x++){
     const module=Math.floor(((x+.5)/scale-margin)/moduleWidth);
     if(bits[module]==='1')raster[y*width+x]=0;
    }
   }
   const bitmap=new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(raster,width,rows)));
   assert.equal(new MultiFormatReader().decode(bitmap).getText(),code);
  }
 }
});
test('lookup rejects unknown references and repeat scans only read an allowed booking',async()=>{
 const row={id:'fixture',code:'MZ-MS-20261127-BADC01',branchId:'mashaya'};
 let reads=0;
 const lookup=async code=>{reads++;return {items:code===row.code?[row]:[]};};
 const allowed=item=>item.branchId==='mashaya';
 const options={lookup,allowed};
 assert.equal(await resolveScannedBooking('MZ-MS-20261127-AB12CD',options),null);
 assert.equal(await resolveScannedBooking(row.code,options),row);
 assert.equal(await resolveScannedBooking(row.code,{...options,cached:[row]}),row);
 assert.equal(reads,2);
 assert.equal(await resolveScannedBooking(row.code,{...options,allowed:item=>item.branchId==='talkha'}),null);
});