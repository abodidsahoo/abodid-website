import {afterAll,beforeAll,describe,it,expect} from 'vitest';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import ffmpeg from 'ffmpeg-static';
import {nativeM4aSelector,prepareM4a,prepareMp3} from '../../src/lib/tools/audioExport';
import {probeMedia} from '../../src/lib/tools/mediaCompatibility';
import {saveToDownloads} from '../../src/lib/tools/downloadJobs';
const run=promisify(execFile);let directory:string;
beforeAll(async()=>{directory=await mkdtemp(join(tmpdir(),'mp3-export-test-'));});
afterAll(async()=>{await rm(directory,{recursive:true,force:true});});
async function hash(path:string){return (await run(ffmpeg!,['-v','error','-i',path,'-map','0:a:0','-c','copy','-f','hash','-hash','sha256','-'])).stdout;}
describe('source-preserving audio export',()=>{
 it.each([128,320])('does not re-encode an existing %i kbps MP3',async rate=>{
   const source=join(directory,`source-${rate}.mp3`),output=join(directory,`copy-${rate}.mp3`);
   await run(ffmpeg!,['-v','error','-f','lavfi','-i','sine=frequency=880:duration=0.5','-c:a','libmp3lame','-b:a',`${rate}k`,source]);
   expect(await prepareMp3(ffmpeg!,source,output)).toMatchObject({copied:true});
   expect(await hash(output)).toBe(await hash(source));
 });
 it('converts AAC to valid high-quality MP3 and reports real processing progress',async()=>{
   const source=join(directory,'audio.m4a'),output=join(directory,'audio.mp3');
   await run(ffmpeg!,['-v','error','-f','lavfi','-i','sine=frequency=880:duration=0.5','-c:a','aac',source]);
   const fractions:number[]=[];
   expect(await prepareMp3(ffmpeg!,source,output,value=>fractions.push(value))).toMatchObject({copied:false,encoding:'high-quality VBR'});
   expect((await probeMedia(ffmpeg!,output)).streams[0].codec_name).toBe('mp3');
   expect(fractions.at(-1)).toBe(1);
 });
 it('encodes MP3 at an explicitly requested bitrate',async()=>{
   const source=join(directory,'audio-cbr.m4a'),output=join(directory,'audio-192.mp3');
   await run(ffmpeg!,['-v','error','-f','lavfi','-i','sine=frequency=880:duration=0.5','-c:a','aac',source]);
   expect(await prepareMp3(ffmpeg!,source,output,undefined,undefined,192)).toMatchObject({copied:false,encoding:'192 kbps'});
   expect((await probeMedia(ffmpeg!,output)).streams[0].codec_name).toBe('mp3');
 });
 it('copies native AAC to M4A losslessly without re-encoding',async()=>{
   const source=join(directory,'aac-src.m4a'),output=join(directory,'aac-copy.m4a');
   await run(ffmpeg!,['-v','error','-f','lavfi','-i','sine=frequency=880:duration=0.5','-c:a','aac',source]);
   expect(await prepareM4a(ffmpeg!,source,output)).toMatchObject({copied:true,encoding:'lossless copy'});
   expect(await hash(output)).toBe(await hash(source));
 });
 it('selects the highest-bitrate native AAC/M4A stream',()=>{
   expect(nativeM4aSelector([
     {format_id:'opus',vcodec:'none',acodec:'opus',abr:160},
     {format_id:'139',vcodec:'none',acodec:'mp4a.40.5',ext:'m4a',abr:48},
     {format_id:'140',vcodec:'none',acodec:'mp4a.40.2',ext:'m4a',abr:128},
   ])).toBe('140');
 });
 it('saves completed files without overwriting existing downloads or leaving partial files',async()=>{
   const source=join(directory,'prepared.mp3'),destination=join(directory,'downloads');
   await writeFile(source,'original');
   expect(await saveToDownloads(source,'Track.mp3',destination)).toBe('Track.mp3');
   await writeFile(source,'second');
   expect(await saveToDownloads(source,'Track.mp3',destination)).toBe('Track (1).mp3');
   expect(await readFile(join(destination,'Track.mp3'),'utf8')).toBe('original');
   expect((await readdir(destination)).some(name=>name.endsWith('.part'))).toBe(false);
 });
});
