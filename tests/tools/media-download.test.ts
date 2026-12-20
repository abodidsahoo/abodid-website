import { describe, it, expect } from 'vitest';
import { parseSupportedMediaSource } from '../../src/lib/tools/mediaSource';
import { videoSelector, mediaError } from '../../src/lib/tools/mediaEngine';
import { mapYtDlpFormat } from '../../src/pages/api/tools/yt-info';
import { DELETE, GET, POST } from '../../src/pages/api/tools/yt-download';
import { cacheMediaInfo, getCachedMediaInfo } from '../../src/lib/tools/downloadJobs';

const post = (body: unknown) => POST({ request: new Request('http://localhost:4321/api/tools/yt-download', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}) });

describe('download source validation', () => {
  it('keeps Vimeo unlisted privacy hashes in full links', () => {
    for (const link of ['https://vimeo.com/123456789/abcdef1234', 'https://vimeo.com/123456789/9876543210', 'https://player.vimeo.com/video/123456789?h=abcdef1234']) {
      expect(parseSupportedMediaSource(link)).toMatchObject({ provider: 'vimeo', videoId: '123456789', sourceUrl: link });
    }
  });
  it.each(['https://vimeo.com.evil.test/1234', 'https://example.org/1234', 'https://user:password@vimeo.com/1234', 'https://vimeo.com:8080/1234'])('rejects unsupported media URLs: %s', link => {
    expect(parseSupportedMediaSource(link)).toBeNull();
  });
  it('recognizes Vimeo HLS audio even when the codec is unspecified', () => {
    expect(mapYtDlpFormat({ url: 'https://example.test/audio.m3u8', vcodec: 'none', acodec: null, audio_ext: 'mp4', ext: 'mp4' })).toMatchObject({ hasAudio: true, hasVideo: false });
  });
  it('requests separate audio when needed, with combined video fallback', () => {
    expect(videoSelector(720)).toBe('bv*[height<=720]+ba/b[height<=720]');
    expect(videoSelector(720, false)).toBe('bv*[height<=720]/b[height<=720]');
  });
  it('keeps provider authentication errors actionable', () => {
    expect(mediaError({ stderr: 'The web client only works when logged-in' }, 'Vimeo video')).toContain('full link');
  });
});

describe('download endpoints', () => {
  it.each([
    { url: 'https://example.com/file', type: 'video' },
    { url: 'https://vimeo.com/123456789', type: 'video', quickLookCompatibility: 'false' },
    { url: 'https://vimeo.com/123456789', type: 'audio', ext: 'mp3', bitrate: '192k -i file' },
    { url: 'https://vimeo.com/123456789', type: 'audio', ext: 'm4a', bitrate: 999 },
    { url: 'https://vimeo.com/123456789', type: 'video', height: '720]+best' },
    { url: 'https://vimeo.com/123456789', type: 'audio', ext: '../../etc/passwd' },
    { url: 'https://vimeo.com/123456789', type: 'audio', ext: 'mp4' },
  ])('rejects invalid preparation options before running a process', async body => {
    expect((await post(body)).status).toBe(400);
  });
  it('rejects null preparation payloads', async () => {
    expect((await post(null)).status).toBe(400);
  });
  it('reports DRM protection without claiming download success', () => {
    expect(mediaError({ stderr: 'This format is DRM protected' })).toContain('DRM-protected');
  });
  it('rejects cross-origin preparation', async () => {
    const response = await POST({ request: new Request('https://abodid.com/api/tools/yt-download', { method: 'POST', headers: { Origin: 'https://example.org' } }) });
    expect(response.status).toBe(403);
  });
  it('rejects cross-origin requests to the local Downloads writer', async () => {
    const response=await POST({request:new Request('http://localhost:4321/api/tools/yt-download',{method:'POST',headers:{Origin:'https://example.org'}})});
    expect(response.status).toBe(403);
  });
  it('rejects malformed JSON', async () => {
    const response = await POST({ request: new Request('http://localhost:4321/api/tools/yt-download', { method: 'POST', body: '{broken' }) });
    expect(response.status).toBe(400);
  });
  it('rejects attachment path traversal', async () => {
    const response = await GET({ request: new Request('http://localhost:4321/api/tools/yt-download?id=../../etc/passwd') });
    expect(response.status).toBe(400);
  });
  it('returns an error instead of an empty successful attachment for expired files', async () => {
    const response = await GET({ request: new Request('http://localhost:4321/api/tools/yt-download?id=00000000-0000-0000-0000-000000000000') });
    expect(response.status).toBe(410);
    expect(response.headers.get('Content-Type')).toContain('application/json');
  });
  it('validates cancellation requests and caches preview metadata', async () => {
    const bad = await DELETE({ request: new Request('http://localhost:4321/api/tools/yt-download?id=bad', { method: 'DELETE' }) });
    expect(bad.status).toBe(400);
    const missing = await DELETE({ request: new Request('http://localhost:4321/api/tools/yt-download?id=00000000-0000-0000-0000-000000000000', { method: 'DELETE' }) });
    expect(missing.status).toBe(404);
    const crossOrigin = await DELETE({ request: new Request('http://localhost:4321/api/tools/yt-download?id=00000000-0000-0000-0000-000000000000', { method: 'DELETE', headers: { Origin: 'https://example.org' } }) });
    expect(crossOrigin.status).toBe(403);
    cacheMediaInfo('https://www.youtube.com/watch?v=test1234567', { title: 'Cached', formats: [] }, null);
    expect(getCachedMediaInfo('https://www.youtube.com/watch?v=test1234567')?.info.title).toBe('Cached');
  });
});
