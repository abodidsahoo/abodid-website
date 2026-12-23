import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

export async function runMediaProcess(binary: string, args: string[], options: {
  signal?: AbortSignal; timeout?: number; onLine?: (line: string) => void;
} = {}) {
  return new Promise<void>((accept, reject) => {
    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'], signal: options.signal });
    let detail = '', stdout = '', stderr = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), options.timeout || 60 * 60 * 1000);
    timer.unref();
    const read = (chunk: Buffer, error: boolean) => {
      if (error) { detail = (detail + chunk).slice(-12000); stderr += chunk; }
      else stdout += chunk;
      let buffer = error ? stderr : stdout;
      const lines = buffer.split(/[\r\n]+/); buffer = lines.pop() || '';
      for (const line of lines) options.onLine?.(line);
      if (error) stderr = buffer; else stdout = buffer;
    };
    child.stdout.on('data', chunk => read(chunk, false));
    child.stderr.on('data', chunk => read(chunk, true));
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      if (stdout) options.onLine?.(stdout);
      if (stderr) options.onLine?.(stderr);
      if (code === 0) accept();
      else reject(Object.assign(new Error(detail || `Media process exited with code ${code}`), { stderr: detail }));
    });
  });
}

export async function downloadWithProgress(
  args: string[],
  onProgress: (progress: Record<string, any>) => void,
  signal?: AbortSignal,
  options: { allowPlaylist?: boolean } = {},
) {
  const binaries = [resolve(process.cwd(), '.tools/yt-dlp'), '/opt/homebrew/bin/yt-dlp', 'yt-dlp', '/usr/local/bin/yt-dlp'];
  const playlistFlag = options.allowPlaylist ? '--yes-playlist' : '--no-playlist';
  for (const binary of binaries) {
    try {
      await runMediaProcess(binary, ['--ignore-config', playlistFlag, '--force-ipv4', '--socket-timeout', '20',
        '--quiet', '--no-warnings', '--progress', '--newline', '--progress-delta', '0.2',
        '--progress-template', 'download:__ABODID_PROGRESS__%(progress)j', ...args], {
        signal,
        onLine: line => {
          const start = line.indexOf('__ABODID_PROGRESS__');
          if (start < 0) return;
          try { onProgress(JSON.parse(line.slice(start + '__ABODID_PROGRESS__'.length))); } catch { /* Ignore non-progress output. */ }
        },
      });
      return;
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  throw new Error('The download engine is unavailable.');
}

export function ffmpegProgress(duration: number, update?: (fraction: number) => void) {
  return (line: string) => {
    const match = line.match(/^out_time_us=(\d+)$/);
    if (match && duration > 0) update?.(Math.min(1, Number(match[1]) / 1_000_000 / duration));
    if (line === 'progress=end') update?.(1);
  };
}
