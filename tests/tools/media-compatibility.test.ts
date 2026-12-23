import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import ffmpeg from 'ffmpeg-static';
import { canCopyVideo, compatibleSourceSelector, prepareCompatibleVideo, probeMedia } from '../../src/lib/tools/mediaCompatibility';
const run = promisify(execFile);
const video = (id: string, height: number, codec: string) => ({ format_id: id, height, vcodec: codec, acodec: 'none' });
const audio = (id: string, codec: string) => ({ format_id: id, vcodec: 'none', acodec: codec });

describe('compatibility selection', () => {
  it('prefers compatible 4K without selecting lower-resolution AVC', () => {
    const formats = [video('vp9-4k',2160,'vp09'),video('avc-hd',1080,'avc1'),audio('aac','mp4a.40.2')];
    expect(compatibleSourceSelector(formats,2160,true)).toBe('vp9-4k+aac');
    expect(compatibleSourceSelector([...formats,video('avc-4k',2160,'avc1')],2160,true)).toBe('avc-4k+aac');
  });
  it('respects requested resolution and prefers AAC audio', () => {
    expect(compatibleSourceSelector([video('4k',2160,'avc1'),video('hd',1080,'avc1'),audio('opus','opus'),audio('aac','aac')],1080,true)).toBe('hd+aac');
  });
  it('keeps higher-quality audio rather than selecting a lower-bitrate AAC source', () => {
    expect(compatibleSourceSelector([video('v',2160,'avc1'),{...audio('aac','aac'),abr:48},{...audio('opus','opus'),abr:160}],2160,true)).toBe('v+opus');
  });
  it('retains the engine preference order for HLS audio with unknown codecs', () => {
    expect(compatibleSourceSelector([video('v',720,'avc1'),{format_id:'low',vcodec:'none',audio_ext:'mp4'},{format_id:'high',vcodec:'none',audio_ext:'mp4'}],720,true)).toBe('v+high');
  });
  it('keeps compatible HEVC at full resolution', () => {
    expect(compatibleSourceSelector([video('hevc',2160,'hvc1'),video('avc',1080,'avc1')],2160,false)).toBe('hevc');
  });
  it('selects Instagram DASH VP9 + HE-AAC and falls back to untyped progressive MP4 when needed', () => {
    const instagramFormats = [
      { format_id: 'dash-2135227287211160a', ext: 'm4a', vcodec: 'none', acodec: 'mp4a.40.5', tbr: 63.866 },
      { format_id: '1', ext: 'mp4', vcodec: null, acodec: null, height: null },
      { format_id: 'dash-828271623347128v', ext: 'mp4', vcodec: 'vp09.00.31.08.00.01.01.01.00', acodec: 'none', width: 1276, height: 720, tbr: 1141.178 },
      { format_id: 'dash-1209486304411599v', ext: 'mp4', vcodec: 'vp09.00.40.08.00.01.01.01.00', acodec: 'none', width: 1916, height: 1080, tbr: 1542.025 },
    ];
    expect(compatibleSourceSelector(instagramFormats, 8640, true)).toBe('dash-1209486304411599v+dash-2135227287211160a');
    expect(compatibleSourceSelector(instagramFormats, 720, true)).toBe('dash-828271623347128v+dash-2135227287211160a');
    expect(compatibleSourceSelector([
      { format_id: '1', ext: 'mp4', vcodec: null, acodec: null, height: null },
      { format_id: '2', ext: 'mp4', vcodec: null, acodec: null, height: null },
    ], 8640, true)).toBe('2');
  });
  it('rejects unavailable audio rather than silently downloading a muted video', () => {
    expect(()=>compatibleSourceSelector([video('v',1080,'avc1')],1080,true)).toThrow('audio');
  });
  it.each(['vp9','av1','h264'])('does not blindly copy unsupported pixels or codecs: %s', codec => {
    expect(canCopyVideo({codec_name:codec,pix_fmt:'yuv444p'})).toBe(false);
  });
});

let directory: string;
beforeAll(async()=>{directory=await mkdtemp(join(tmpdir(),'quicklook-test-'));});
afterAll(async()=>{await rm(directory,{recursive:true,force:true});});
async function fixture(name: string, encoder: string, size='128x72', extra: string[]=[], audioCodec='aac') {
  const path=join(directory,name+'.mkv');
  await run(ffmpeg!,['-nostdin','-v','error','-f','lavfi','-i',`testsrc2=size=${size}:rate=10:duration=0.3`,'-f','lavfi','-i','sine=frequency=880:duration=0.3','-shortest','-c:v',encoder,...extra,'-c:a',audioCodec,path],{timeout:60000,maxBuffer:4*1024*1024});
  return path;
}
async function nativeThumbnail(path: string) {
  if(process.platform!=='darwin')return;
  await run('/usr/bin/qlmanage',['-t','-s','128','-o',directory,path],{timeout:30000});
  expect((await readdir(directory)).some(file=>file===path.split('/').pop()+'.png')).toBe(true);
}
async function videoHash(path: string) {
  const {stdout}=await run(ffmpeg!,['-nostdin','-v','error','-i',path,'-map','0:v:0','-c','copy','-f','hash','-hash','sha256','-']);
  return stdout;
}

describe('real FFmpeg compatibility output',()=>{
  it('copies 4K H264 and AAC without re-encoding and produces a native thumbnail',async()=>{
    const source=await fixture('avc4k','libx264','3840x2160',['-preset','ultrafast','-pix_fmt','yuv420p']);
    const output=join(directory,'avc4k.mp4');
    const result=await prepareCompatibleVideo(ffmpeg!,source,output,true);
    expect(result).toMatchObject({transcoded:false,encoder:'copy',width:3840,height:2160});
    expect(await videoHash(output)).toBe(await videoHash(source));
    expect((await probeMedia(ffmpeg!,output)).streams.find(s=>s.codec_type==='audio').codec_name).toBe('aac');
    await nativeThumbnail(output);
  },90000);
  it('transcodes VP9/Opus to AVC/AAC at unchanged resolution using available acceleration',async()=>{
    const source=await fixture('vp9','libvpx-vp9','128x72',['-deadline','realtime','-cpu-used','8'],'libopus');
    const output=join(directory,'vp9.mp4');
    const result=await prepareCompatibleVideo(ffmpeg!,source,output,true);
    expect(result).toMatchObject({transcoded:true,videoCodec:'h264',width:128,height:72});
    console.log('VP9 encoder:',result.encoder);
    const probe=await probeMedia(ffmpeg!,output);
    expect(probe.streams.find(s=>s.codec_type==='video').codec_tag_string).toBe('avc1');
    expect(probe.streams.find(s=>s.codec_type==='audio').codec_name).toBe('aac');
    await nativeThumbnail(output);
  },90000);
  it('transcodes AV1 using the portable software path and preserves frame rate',async()=>{
    const source=await fixture('av1','libaom-av1','128x72',['-cpu-used','8','-threads','2']);
    const output=join(directory,'av1.mp4');
    const result=await prepareCompatibleVideo(ffmpeg!,source,output,true,undefined,false);
    expect(result).toMatchObject({transcoded:true,encoder:'libx264',width:128,height:72});
    const probe=await probeMedia(ffmpeg!,output);
    expect(probe.streams.find(s=>s.codec_type==='video').avg_frame_rate).toBe('10/1');
    await nativeThumbnail(output);
  },90000);
  it('tone maps unsupported HDR video while retaining dimensions',async()=>{
    const source=await fixture('vp9hdr','libvpx-vp9','128x72',['-deadline','realtime','-cpu-used','8','-pix_fmt','yuv420p10le','-color_primaries','bt2020','-color_trc','smpte2084','-colorspace','bt2020nc']);
    const output=join(directory,'hdr.mp4');
    expect(await prepareCompatibleVideo(ffmpeg!,source,output,true,undefined,false)).toMatchObject({transcoded:true,width:128,height:72});
    const probe=await probeMedia(ffmpeg!,output);
    expect(probe.streams.find(s=>s.codec_type==='video').color_transfer).toBe('bt709');
  },90000);
  it('keeps 10-bit HEVC and tags it hvc1 for Apple playback',async()=>{
    const source=await fixture('hevc','libx265','128x72',['-preset','ultrafast','-pix_fmt','yuv420p10le','-x265-params','log-level=error:pools=1']);
    const output=join(directory,'hevc.mp4');
    expect(await prepareCompatibleVideo(ffmpeg!,source,output,true)).toMatchObject({transcoded:false,videoCodec:'hevc'});
    expect((await probeMedia(ffmpeg!,output)).streams.find(s=>s.codec_type==='video').codec_tag_string).toBe('hvc1');
    await nativeThumbnail(output);
  },90000);
});
