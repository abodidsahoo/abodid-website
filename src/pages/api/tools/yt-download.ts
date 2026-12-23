/** Prepare real media files before offering an attachment, so failures stay visible. */
export const prerender = false;

import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { parseSupportedMediaSource } from '../../../lib/tools/mediaSource';
import { downloadRoot as root, jobLifetime as ttl, validJobId, startDownloadJob, readDownloadJob, cancelDownloadJob, openLocalDownload, type DownloadBitrate, type DownloadExt, type LocalOpenAction } from '../../../lib/tools/downloadJobs';
const headers = { 'Cache-Control': 'private, no-store' };

function authorized(request: Request) {
  const url = new URL(request.url);
  if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin) return false;
  return ['localhost', '127.0.0.1'].includes(url.hostname) ||
    request.headers.get('Origin') === url.origin ||
    (request.headers.get('Referer') || '').startsWith(`${url.origin}/`);
}

export async function POST({ request }: { request: Request }) {
  if (!authorized(request)) return Response.json({ error: 'Unauthorized' }, { status: 403 });
  let input;
  try { input = await request.json(); } catch { return Response.json({ error: 'Invalid request' }, { status: 400 }); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return Response.json({ error: 'Invalid request' }, { status: 400 });
  const source = typeof input.url === 'string' ? parseSupportedMediaSource(input.url) : null;
  const type = input.type;
  const height = Number(input.height || 8640);
  const ext = (type === 'video' ? 'mp4' : input.ext) as DownloadExt;
  const hasBitrate = input.bitrate !== undefined && input.bitrate !== null && input.bitrate !== '';
  const bitrate = hasBitrate ? Number(input.bitrate) : undefined;
  if (!source?.videoId || !['video', 'audio'].includes(type) ||
      !['mp4', 'mp3', 'm4a'].includes(ext) || (type === 'audio' && ext === 'mp4') ||
      !Number.isInteger(height) || height < 1 || height > 8640 ||
      (type === 'audio' && hasBitrate && ![128, 192, 320].includes(bitrate!)) ||
      (input.quickLookCompatibility !== undefined && typeof input.quickLookCompatibility !== 'boolean')) {
    return Response.json({ error: 'Choose a valid video link and download format.' }, { status: 400 });
  }
  try {
    const local = ['localhost','127.0.0.1'].includes(new URL(request.url).hostname) && !process.env.VERCEL;
    const job = await startDownloadJob({
      url: source.sourceUrl,
      type,
      ext,
      height,
      bitrate: type === 'audio' && ext === 'mp3' ? (bitrate as DownloadBitrate | undefined) : undefined,
      includeAudio: input.includeAudio,
    }, local);
    return Response.json({ id: job.id, statusUrl: `/api/tools/yt-download?id=${job.id}&status=1` }, {status:202, headers});
  } catch {
    return Response.json({error:'Could not start the download. Please try again.'},{status:503,headers});
  }
}

export async function DELETE({ request }: { request: Request }) {
  if (!authorized(request)) return Response.json({ error: 'Unauthorized' }, { status: 403 });
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!validJobId(id)) return Response.json({ error: 'Invalid download link' }, { status: 400 });
  const cancelled = await cancelDownloadJob(id);
  return Response.json({ cancelled }, { status: cancelled ? 200 : 404, headers });
}

export async function PATCH({ request }: { request: Request }) {
  if (!authorized(request)) return Response.json({ error: 'Unauthorized' }, { status: 403 });
  const reqUrl = new URL(request.url);
  const isLocal = ['localhost', '127.0.0.1'].includes(reqUrl.hostname) && !process.env.VERCEL;
  if (!isLocal) return Response.json({ error: 'Local file actions are only available on localhost.' }, { status: 403, headers });
  let body: { id?: string; action?: string } = {};
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid request' }, { status: 400, headers }); }
  const id = typeof body?.id === 'string' ? body.id : '';
  const action = typeof body?.action === 'string' ? body.action : '';
  if (!validJobId(id) || action !== 'reveal') {
    return Response.json({ error: 'Invalid local file action.' }, { status: 400, headers });
  }
  const result = await openLocalDownload(id, action as LocalOpenAction);
  return result.ok
    ? Response.json({ ok: true }, { status: 200, headers })
    : Response.json({ error: result.error }, { status: result.status, headers });
}

export async function GET({ request }: { request: Request }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!validJobId(id)) return Response.json({ error: 'Invalid download link' }, { status: 400 });
  if (new URL(request.url).searchParams.has('status')) {
    const job = await readDownloadJob(id);
    return job ? Response.json(job,{headers}) : Response.json({error:'This download has expired.'},{status:410,headers});
  }
  const directory = join(root, id);
  try {
    const metaPath = join(directory, 'meta.json');
    if (Date.now() - (await stat(metaPath)).mtimeMs > ttl) throw new Error('Expired');
    const meta = JSON.parse(await readFile(metaPath, 'utf8'));
    const file = join(directory, `download.${meta.ext}`);
    const size = (await stat(file)).size;
    const stream = createReadStream(file);
    request.signal.addEventListener('abort', () => stream.destroy(), { once: true });
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { headers: {
      ...headers, 'Content-Type': meta.ext === 'mp3' ? 'audio/mpeg' : meta.ext === 'm4a' ? 'audio/mp4' : 'video/mp4',
      'Content-Length': String(size), 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(meta.filename)}`,
      'X-Content-Type-Options': 'nosniff',
    } });
  } catch {
    return Response.json({ error: 'This download expired. Prepare the file again.' }, { status: 410, headers });
  }
}
