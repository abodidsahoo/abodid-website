import { probeMedia } from './mediaCompatibility';
import { runMediaProcess, ffmpegProgress } from './mediaProcess';

const isAacCodec = (codec = '') => /^(mp4a|aac)/i.test(codec);

/** Prefer genuine MP3 sources without manufacturing a higher bitrate. */
export function nativeMp3Selector(formats: Record<string, any>[]) {
  return formats.filter(f=>!f.has_drm && f.vcodec==='none' && /^(mp3|mp3float)$/.test(f.acodec || f.ext || ''))
    .sort((a,b)=>Number(b.abr||b.tbr||0)-Number(a.abr||a.tbr||0))[0]?.format_id;
}

/** Prefer native AAC/M4A audio streams so M4A export can stream-copy losslessly. */
export function nativeM4aSelector(formats: Record<string, any>[]) {
  return formats.filter(f=>!f.has_drm && f.vcodec==='none' && (isAacCodec(f.acodec) || f.ext==='m4a'))
    .sort((a,b)=>Number(b.language_preference||0)-Number(a.language_preference||0)
      || Number(b.quality||0)-Number(a.quality||0)
      || Number(b.abr||b.tbr||0)-Number(a.abr||a.tbr||0)
      || Number(isAacCodec(b.acodec))-Number(isAacCodec(a.acodec)))[0]?.format_id;
}

export async function prepareMp3(
  ffmpeg: string,
  source: string,
  output: string,
  progress?: (fraction: number)=>void,
  signal?: AbortSignal,
  bitrate?: 128 | 192 | 320,
) {
  const info=await probeMedia(ffmpeg,source,signal);
  const audio=info.streams.find((stream: Record<string, any>)=>stream.codec_type==='audio');
  if(!audio)throw new Error('This source has no audio track.');
  const copy=['mp3','mp3float'].includes(audio.codec_name);
  const encodeArgs = copy
    ? ['-c:a','copy']
    : bitrate
      ? ['-c:a','libmp3lame','-b:a',`${bitrate}k`]
      : ['-c:a','libmp3lame','-q:a','0'];
  await runMediaProcess(ffmpeg,['-nostdin','-v','error','-y','-i',source,'-vn','-map','0:a:0',
    ...encodeArgs,'-progress','pipe:1','-nostats',output],{
    signal,
    onLine:ffmpegProgress(Number(info.format?.duration)||0,progress),
  });
  const checked=await probeMedia(ffmpeg,output,signal);
  if(!checked.streams.some((stream: Record<string, any>)=>['mp3','mp3float'].includes(stream.codec_name)))throw new Error('MP3 verification failed.');
  return {copied:copy,sourceCodec:audio.codec_name,encoding:copy?'original':bitrate?`${bitrate} kbps`:'high-quality VBR'};
}

export async function prepareM4a(
  ffmpeg: string,
  source: string,
  output: string,
  progress?: (fraction: number)=>void,
  signal?: AbortSignal,
) {
  const info=await probeMedia(ffmpeg,source,signal);
  const audio=info.streams.find((stream: Record<string, any>)=>stream.codec_type==='audio');
  if(!audio)throw new Error('This source has no audio track.');
  const copy=isAacCodec(audio.codec_name) && (!audio.profile || audio.profile==='LC');
  await runMediaProcess(ffmpeg,['-nostdin','-v','error','-y','-i',source,'-vn','-map','0:a:0',
    ...(copy?['-c:a','copy']:['-c:a','aac','-profile:a','aac_low','-b:a','256k']),
    '-movflags','+faststart','-progress','pipe:1','-nostats',output],{
    signal,
    onLine:ffmpegProgress(Number(info.format?.duration)||0,progress),
  });
  const checked=await probeMedia(ffmpeg,output,signal);
  if(!checked.streams.some((stream: Record<string, any>)=>isAacCodec(stream.codec_name)))throw new Error('M4A verification failed.');
  return {copied:copy,sourceCodec:audio.codec_name,encoding:copy?'lossless copy':'AAC 256 kbps'};
}
