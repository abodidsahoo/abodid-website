import { execFile, type ExecFileOptions } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';

const execute = promisify(execFile);
const binaries = [resolve(process.cwd(), '.tools/yt-dlp'), '/opt/homebrew/bin/yt-dlp', 'yt-dlp', '/usr/local/bin/yt-dlp'];

/** Only missing executables fall through; provider errors must stay visible. */
export async function runYtDlp(args: string[], options: ExecFileOptions & { allowPlaylist?: boolean } = {}) {
  const { allowPlaylist = false, ...execOptions } = options;
  const playlistFlag = allowPlaylist ? '--yes-playlist' : '--no-playlist';
  for (const binary of binaries) {
    try {
      const result = await execute(binary, ['--ignore-config', playlistFlag, '--force-ipv4', '--socket-timeout', '20', ...args], {
        encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024, ...execOptions,
      });
      return { stdout: result.stdout.toString(), stderr: result.stderr.toString() };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  throw new Error('The download engine is unavailable. Install yt-dlp on this server.');
}

export function mediaError(error: unknown, provider = 'video') {
  const detail = String((error as { stderr?: string })?.stderr || (error as Error)?.message || error);
  if (/DRM|encrypted/i.test(detail)) return 'This video is DRM-protected and cannot be downloaded. Try an unprotected video.';
  if (/no video in this post/i.test(detail)) return 'This Instagram post does not contain a downloadable video.';
  if (/no video formats found/i.test(detail)) {
    return /instagram/i.test(provider)
      ? 'This Instagram slide does not contain a downloadable video (it may be a photo). Copy the link for the slide with the video.'
      : 'This link does not contain a downloadable video.';
  }
  if (/rate.limit|empty media response/i.test(detail)) {
    return `The source temporarily rate-limited this ${provider} request. Wait a moment and click Retry, or use a public link.`;
  }
  if (/HTTP (?:Error )?403|SABR|sign in|not a bot/i.test(detail)) {
    return `The source temporarily blocked this ${provider} request (403). Click Retry—or update yt-dlp if it keeps happening.`;
  }
  if (/password|private|login|logged.in|log in|impersonat/i.test(detail)) {
    return `This ${provider} could not be accessed. Use a public, unrestricted link; for unlisted Vimeo videos, include the full link with its privacy code.`;
  }
  if (/format.*not available|does not contain any stream/i.test(detail)) return 'This format is unavailable. Try another quality or a video with an audio track.';
  if (/not available|not found|HTTP (?:Error )?404|removed/i.test(detail)) return 'This video is unavailable or has been removed. Try another link.';
  if (/abort|timeout|timed out|SIGTERM/i.test(detail)) return 'The request took too long or was cancelled. Try a shorter video or lower quality.';
  if (/download engine is unavailable/.test(detail)) return detail;
  return `Could not prepare this ${provider}. Check the link and try again.`;
}

export function videoSelector(height: number, includeAudio = true) {
  const limit = `[height<=${height}]`;
  return includeAudio ? `bv*${limit}+ba/b${limit}` : `bv*${limit}/b${limit}`;
}
