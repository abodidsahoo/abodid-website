import {describe,it,expect} from 'vitest';
import {downloadMeter} from '../../src/lib/tools/downloadProgress';
import {nativeMp3Selector} from '../../src/lib/tools/audioExport';
import {ffmpegProgress} from '../../src/lib/tools/mediaProcess';

describe('measured download progress',()=>{
 it('weights video/audio byte sizes and never goes backwards when estimates change',()=>{
   const update=downloadMeter([900,100]);
   expect(update({filename:'video',downloaded_bytes:450,total_bytes:900}).fraction).toBeCloseTo(.45);
   expect(update({filename:'video',downloaded_bytes:450,total_bytes_estimate:1800}).fraction).toBeCloseTo(.45);
   expect(update({filename:'video',status:'finished',downloaded_bytes:900}).fraction).toBeCloseTo(.9);
   expect(update({filename:'audio',downloaded_bytes:50,total_bytes:100}).fraction).toBeCloseTo(.95);
   expect(update({filename:'audio',status:'finished',downloaded_bytes:100})).toMatchObject({fraction:1,finished:true,bytes:1000});
 });
 it('does not invent a percentage for missing totals',()=>{
   const update=downloadMeter([0]);
   expect(update({downloaded_bytes:12,speed:2000})).toMatchObject({known:false,fraction:0,speed:2000});
 });
 it('uses actual conversion timestamps',()=>{
   const values:number[]=[];const parse=ffmpegProgress(10,value=>values.push(value));
   parse('out_time_us=2500000');parse('out_time_us=5000000');parse('progress=end');
   expect(values).toEqual([.25,.5,1]);
 });
});
describe('native MP3 quality selection',()=>{
 const mp3=(rate:number)=>({format_id:String(rate),vcodec:'none',acodec:'mp3',abr:rate});
 it('takes genuine 320kbps MP3 first, otherwise preserves the best actual MP3 available',()=>{
   expect(nativeMp3Selector([mp3(128),mp3(320),mp3(64)])).toBe('320');
   expect(nativeMp3Selector([mp3(128),mp3(64)])).toBe('128');
 });
 it('does not label AAC as MP3',()=>{
   expect(nativeMp3Selector([{format_id:'aac',vcodec:'none',acodec:'mp4a.40.2',ext:'m4a',abr:320}])).toBeUndefined();
 });
});
