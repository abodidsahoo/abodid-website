import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runMediaProcess, ffmpegProgress } from './mediaProcess';
import { dirname, join } from 'node:path';

const execute = promisify(execFile);
type MediaFormat = Record<string, any>;
export const isAvc = (codec = '') => /^(avc1|h264)/i.test(codec);
export const isHevc = (codec = '') => /^(hev1|hvc1|hevc|h265)/i.test(codec);
const isAac = (codec = '') => /^(mp4a|aac)/i.test(codec);
const hasAudio = (f: MediaFormat) => f.acodec !== 'none' && !!(f.acodec || f.vcodec === 'none' || (f.audio_ext && f.audio_ext !== 'none'));

/** Preserve the highest requested resolution, preferring compatible codecs only within it. */
export function compatibleSourceSelector(formats: MediaFormat[], height: number, includeAudio: boolean) {
  const id = (f: MediaFormat) => {
    const value = String(f.format_id);
    if (!/^[a-zA-Z0-9_.-]{1,180}$/.test(value)) throw new Error('Unsupported media format identifier');
    return value;
  };
  const pickBestAudio = () => formats.filter(f => !f.has_drm && f.vcodec === 'none' && hasAudio(f)).sort((a, b) =>
    Number(b.language_preference || 0) - Number(a.language_preference || 0) || Number(b.quality || 0) - Number(a.quality || 0) || Number(b.abr || b.tbr || 0) - Number(a.abr || a.tbr || 0) || Number(isAac(b.acodec)) - Number(isAac(a.acodec)) || formats.indexOf(b) - formats.indexOf(a))[0];

  const videos = formats.filter(f => !f.has_drm && f.vcodec && f.vcodec !== 'none' && Number(f.height) <= height);
  if (!videos.length) {
    // Some extractors (e.g. Instagram) may expose only progressive MP4s without vcodec/height metadata.
    const hasTypedVideo = formats.some(f => !f.has_drm && f.vcodec && f.vcodec !== 'none');
    const fallback = !hasTypedVideo
      ? formats.filter(f => !f.has_drm && f.vcodec !== 'none' && !Number(f.height) && ['mp4', 'webm', 'mkv', 'mov'].includes(String(f.ext || '').toLowerCase()))
      : [];
    const picked = fallback[fallback.length - 1];
    if (picked) {
      if (!includeAudio || picked.acodec !== 'none') return id(picked);
      const audio = pickBestAudio();
      if (!audio) throw new Error('This video has no available audio track.');
      return `${id(picked)}+${id(audio)}`;
    }
  }
  const maximum = Math.max(...videos.map(f => Number(f.height)));
  const rank = (f: MediaFormat) => isAvc(f.vcodec) ? 2 : isHevc(f.vcodec) ? 1 : 0;
  const video = videos.filter(f => Number(f.height) === maximum).sort((a, b) =>
    rank(b) - rank(a) || Number(b.fps || 0) - Number(a.fps || 0) || Number(b.tbr || 0) - Number(a.tbr || 0) || formats.indexOf(b) - formats.indexOf(a))[0];
  if (!video) throw new Error('No video format is available at the requested quality.');
  if (!includeAudio || hasAudio(video)) return id(video);
  const audio = pickBestAudio();
  if (!audio) throw new Error('This video has no available audio track.');
  return `${id(video)}+${id(audio)}`;
}

export async function probeMedia(ffmpeg: string, file: string, signal?: AbortSignal) {
  for (const binary of [join(dirname(ffmpeg), 'ffprobe'), '/opt/homebrew/bin/ffprobe', 'ffprobe']) {
    try {
      const { stdout } = await execute(binary, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { signal, timeout: 30000, maxBuffer: 2 * 1024 * 1024 });
      return JSON.parse(stdout);
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  // ffmpeg-static includes no ffprobe. FFmpeg's input inspection still exposes codecs/pixels.
  let detail = '';
  try { await execute(ffmpeg, ['-nostdin', '-hide_banner', '-i', file], { signal, timeout: 30000 }); }
  catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    detail = String((error as { stderr?: string }).stderr || '');
  }
  const video = detail.split('\n').find(line => /Stream #.*Video:/.test(line));
  const audio = detail.split('\n').find(line => /Stream #.*Audio:/.test(line));
  if (!video && !audio) throw new Error('Could not inspect downloaded media');
  const dimensions = video?.match(/\b(\d{2,5})x(\d{2,5})\b/);
  return { format: { duration: (() => { const d=detail.match(/Duration: (\d+):(\d+):([\d.]+)/); return d ? Number(d[1])*3600+Number(d[2])*60+Number(d[3]) : 0; })() }, streams: [...(video ? [{ codec_type: 'video', codec_name: video?.match(/Video: (\w+)/)?.[1],
    pix_fmt: video?.match(/\b(yuv\w+|nv12|p010le)\b/)?.[1], width: Number(dimensions?.[1]), height: Number(dimensions?.[2]),
    color_transfer: /smpte2084/.test(video || '') ? 'smpte2084' : /arib-std-b67/.test(video || '') ? 'arib-std-b67' : undefined,
    avg_frame_rate: video?.match(/([\d.]+) fps/)?.[1] || '30',
  }] : []), ...(audio ? [{ codec_type: 'audio', codec_name: audio.match(/Audio: (\w+)/)?.[1] }] : [])] };
}

export function canCopyVideo(stream: MediaFormat) {
  return isAvc(stream.codec_name) && stream.pix_fmt === 'yuv420p' ||
    isHevc(stream.codec_name) && ['yuv420p', 'yuv420p10le'].includes(stream.pix_fmt);
}

let hardware: Promise<boolean> | undefined;
async function hardwareAvailable(ffmpeg: string) {
  if (process.platform !== 'darwin') return false;
  return hardware ??= execute(ffmpeg, ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'color=size=64x64:rate=1',
    '-frames:v', '1', '-c:v', 'h264_videotoolbox', '-allow_sw', '0', '-f', 'null', '-'], { timeout: 15000 })
    .then(() => true, () => false);
}

/** Copy safe streams; transcode unsupported video at its original resolution/frame rate. */
export async function prepareCompatibleVideo(ffmpeg: string, source: string, output: string, includeAudio: boolean, signal?: AbortSignal, allowHardware = true, progress?: (fraction: number) => void) {
  const input = await probeMedia(ffmpeg, source, signal);
  const video = input.streams.find((s: MediaFormat) => s.codec_type === 'video');
  const audio = input.streams.find((s: MediaFormat) => s.codec_type === 'audio');
  if (!video || includeAudio && !audio) throw new Error('The downloaded video or audio track is missing.');
  const copy = canCopyVideo(video);
  const audioArgs = audio?.codec_name === 'aac' && (!audio.profile || audio.profile === 'LC')
    ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-profile:a', 'aac_low', '-b:a', '320k'];
  const hdr = ['smpte2084', 'arib-std-b67'].includes(video.color_transfer);
  const filter = (hdr ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv,' : '') + 'pad=ceil(iw/2)*2:ceil(ih/2)*2,format=yuv420p';
  const base = ['-nostdin', '-v', 'error', '-y', '-i', source, '-map', '0:v:0', '-map', includeAudio ? '0:a:0' : '0:a:0?'];
  const tail = [...audioArgs, '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', output];
  const processing = { signal, timeout: 60 * 60 * 1000, onLine: ffmpegProgress(Number(input.format?.duration) || 0, progress) };
  let encoder = 'copy';
  const software = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-vf', filter, '-tag:v', 'avc1',
    ...(hdr ? ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'] : [])];
  if (copy) {
    await runMediaProcess(ffmpeg, [...base, '-c:v', 'copy', '-tag:v', isHevc(video.codec_name) ? 'hvc1' : 'avc1', ...tail], processing);
  } else {
    let completed = false;
    if (allowHardware && await hardwareAvailable(ffmpeg)) {
      const [numerator, denominator = '1'] = String(video.avg_frame_rate || '30').split('/');
      const fps = Number(numerator) / Number(denominator) || 30;
      const targetBitrate = Math.round(Math.max(8_000_000, video.width * video.height * fps * 0.16));
      try {
        await runMediaProcess(ffmpeg, [...base, '-c:v', 'h264_videotoolbox', '-allow_sw', '0', '-b:v', String(targetBitrate), '-vf', filter, '-tag:v', 'avc1',
          ...(hdr ? ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'] : []), ...tail], processing);
        completed = true; encoder = 'h264_videotoolbox';
      } catch (error) { if (signal?.aborted) throw error; /* Retry with the bundled software encoder. */ }
    }
    if (!completed) {
      await runMediaProcess(ffmpeg, [...base, ...software, ...tail], processing);
      encoder = 'libx264';
    }
  }
  const result = await probeMedia(ffmpeg, output, signal);
  const checked = result.streams.find((s: MediaFormat) => s.codec_type === 'video');
  const checkedAudio = result.streams.find((s: MediaFormat) => s.codec_type === 'audio');
  if (!checked || !canCopyVideo(checked) || checked.width < video.width || checked.height < video.height ||
      (checkedAudio && checkedAudio.codec_name !== 'aac') || (includeAudio && !checkedAudio)) {
    throw new Error('The prepared file failed the Quick Look compatibility check.');
  }
  return { transcoded: !copy, encoder, videoCodec: checked.codec_name, width: checked.width, height: checked.height };
}
