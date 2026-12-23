import { describe, it, expect } from 'vitest';
import { parseSupportedMediaSource } from '../../src/lib/tools/mediaSource';
import { videoSelector, mediaError } from '../../src/lib/tools/mediaEngine';
import { extractPlaylistFromInitialData, mapPlaylistEntries, mapYtDlpFormat } from '../../src/pages/api/tools/yt-info';
import { DELETE, GET, PATCH, POST } from '../../src/pages/api/tools/yt-download';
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
  it('normalizes scheme-less and tracking-heavy YouTube/Vimeo links cleanly', () => {
    expect(parseSupportedMediaSource('youtube.com/watch?v=HzPj_T6lyhg&list=PLPwp-pBJMQ8M&index=1&pp=iAQB'))
      .toMatchObject({ provider: 'youtube', videoId: 'HzPj_T6lyhg', sourceUrl: 'https://www.youtube.com/watch?v=HzPj_T6lyhg' });
    expect(parseSupportedMediaSource('youtu.be/HzPj_T6lyhg?si=abc123&t=42'))
      .toMatchObject({ provider: 'youtube', videoId: 'HzPj_T6lyhg', sourceUrl: 'https://www.youtube.com/watch?v=HzPj_T6lyhg' });
    expect(parseSupportedMediaSource('vimeo.com/22439234'))
      .toMatchObject({ provider: 'vimeo', videoId: '22439234', sourceUrl: 'https://vimeo.com/22439234' });
  });
  it('normalizes Instagram post, reel, and TV links while stripping tracking params', () => {
    expect(parseSupportedMediaSource('https://www.instagram.com/p/DR4mRJbDFd5/?igsh=abc123'))
      .toMatchObject({ provider: 'instagram', videoId: 'DR4mRJbDFd5', sourceUrl: 'https://www.instagram.com/p/DR4mRJbDFd5/', playlistId: null });
    expect(parseSupportedMediaSource('https://www.instagram.com/reel/DR4mRJbDFd5/'))
      .toMatchObject({ provider: 'instagram', videoId: 'DR4mRJbDFd5', sourceUrl: 'https://www.instagram.com/reel/DR4mRJbDFd5/' });
    expect(parseSupportedMediaSource('https://www.instagram.com/reels/DR4mRJbDFd5/'))
      .toMatchObject({ provider: 'instagram', videoId: 'DR4mRJbDFd5', sourceUrl: 'https://www.instagram.com/reel/DR4mRJbDFd5/' });
    expect(parseSupportedMediaSource('https://www.instagram.com/naksssh/reel/DR4mRJbDFd5/?utm_source=ig_web_copy_link'))
      .toMatchObject({ provider: 'instagram', videoId: 'DR4mRJbDFd5', sourceUrl: 'https://www.instagram.com/reel/DR4mRJbDFd5/' });
    expect(parseSupportedMediaSource('instagram.com/tv/DR4mRJbDFd5'))
      .toMatchObject({ provider: 'instagram', videoId: 'DR4mRJbDFd5', sourceUrl: 'https://www.instagram.com/tv/DR4mRJbDFd5/' });
    expect(parseSupportedMediaSource('instagr.am/p/DR4mRJbDFd5'))
      .toMatchObject({ provider: 'instagram', videoId: 'DR4mRJbDFd5', sourceUrl: 'https://www.instagram.com/p/DR4mRJbDFd5/' });
    expect(parseSupportedMediaSource('https://www.instagram.com/p/DL73p0UibFx/?img_index=1&igsh=abc'))
      .toMatchObject({ provider: 'instagram', videoId: 'DL73p0UibFx', slideIndex: 1, sourceUrl: 'https://www.instagram.com/p/DL73p0UibFx/?img_index=1' });
    expect(parseSupportedMediaSource('https://www.instagram.com/p/DL73p0UibFx/?img_index=3'))
      .toMatchObject({ provider: 'instagram', videoId: 'DL73p0UibFx', slideIndex: 3, sourceUrl: 'https://www.instagram.com/p/DL73p0UibFx/?img_index=3' });
    expect(parseSupportedMediaSource('https://www.instagram.com/p/DL73p0UibFx/?img_index=0'))
      .toEqual({ provider: 'instagram', videoId: 'DL73p0UibFx', playlistId: null, sourceUrl: 'https://www.instagram.com/p/DL73p0UibFx/' });
  });
  it.each([
    'https://vimeo.com.evil.test/1234',
    'https://instagram.com.evil.test/p/DR4mRJbDFd5/',
    'https://www.instagram.com/naksssh/',
    'https://www.instagram.com/stories/naksssh/1234567890/',
    'https://example.org/1234',
    'https://user:password@vimeo.com/1234',
    'https://vimeo.com:8080/1234',
  ])('rejects unsupported media URLs: %s', link => {
    expect(parseSupportedMediaSource(link)).toBeNull();
  });
  it('recognizes Vimeo HLS audio even when the codec is unspecified', () => {
    expect(mapYtDlpFormat({ url: 'https://example.test/audio.m3u8', vcodec: 'none', acodec: null, audio_ext: 'mp4', ext: 'mp4' })).toMatchObject({ hasAudio: true, hasVideo: false });
  });
  it('requests separate audio when needed, with combined video fallback', () => {
    expect(videoSelector(720)).toBe('bv*[height<=720]+ba/b[height<=720]');
    expect(videoSelector(720, false)).toBe('bv*[height<=720]/b[height<=720]');
  });
  it('keeps provider authentication and Instagram errors actionable', () => {
    expect(mediaError({ stderr: 'The web client only works when logged-in' }, 'Vimeo video')).toContain('full link');
    expect(mediaError({ stderr: 'ERROR: [Instagram] DR4mRJbDFd5: There is no video in this post' }, 'Instagram video')).toContain('does not contain a downloadable video');
    expect(mediaError({ stderr: 'ERROR: [Instagram] DR4mRJbDFd5: Requested content is not available, rate-limit reached or login required.' }, 'Instagram video')).toContain('rate-limited');
    expect(mediaError({ stderr: 'ERROR: [Instagram] DL73pXEi8eQ: No video formats found!' }, 'Instagram video')).toContain('Instagram slide does not contain a downloadable video');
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
  it('validates local file open/preview/reveal actions strictly', async () => {
    const crossOrigin = await PATCH({ request: new Request('http://localhost:4321/api/tools/yt-download', {
      method: 'PATCH', headers: { Origin: 'https://example.org', 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: '00000000-0000-0000-0000-000000000000', action: 'reveal' }),
    }) });
    expect(crossOrigin.status).toBe(403);
    const remote = await PATCH({ request: new Request('https://abodid.com/api/tools/yt-download', {
      method: 'PATCH', headers: { Origin: 'https://abodid.com', 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: '00000000-0000-0000-0000-000000000000', action: 'reveal' }),
    }) });
    expect(remote.status).toBe(403);
    const badAction = await PATCH({ request: new Request('http://localhost:4321/api/tools/yt-download', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: '00000000-0000-0000-0000-000000000000', action: 'rm -rf' }),
    }) });
    expect(badAction.status).toBe(400);
    const missing = await PATCH({ request: new Request('http://localhost:4321/api/tools/yt-download', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: '00000000-0000-0000-0000-000000000000', action: 'reveal' }),
    }) });
    expect(missing.status).toBe(404);
  });
  it('extracts playlists from modern lockupViewModel data quickly', () => {
    const parsed = extractPlaylistFromInitialData({
      metadata: { playlistMetadataRenderer: { title: 'OCW Updates' } },
      sidebar: { playlistSidebarRenderer: { items: [{}, { playlistSidebarSecondaryInfoRenderer: { videoOwner: { videoOwnerRenderer: { title: { runs: [{ text: 'MIT OpenCourseWare' }] } } } } }] } },
      contents: [{ lockupViewModel: { contentId: 'HzPj_T6lyhg', metadata: { lockupMetadataViewModel: { title: { content: 'The OCW Update - November 2026' } } }, contentImage: { text: '2:18' } } }],
    }, 'PLPwp-pBJMQ8M');
    expect(parsed.hasContinuation).toBe(false);
    expect(parsed.playlist).toMatchObject({ title: 'OCW Updates', author: 'MIT OpenCourseWare', videoCount: 1 });
    expect(parsed.playlist.videos[0]).toMatchObject({ id: 'HzPj_T6lyhg', duration: 138 });
  });
  it('maps playlist entries cleanly while skipping deleted or private videos', () => {
    const playlist = mapPlaylistEntries({
      title: 'OCW Updates',
      uploader: 'MIT OpenCourseWare',
      entries: [
        { id: 'HzPj_T6lyhg', title: 'The OCW Update - November 2026', duration: 138, thumbnails: [{ url: 'https://i.ytimg.com/vi/HzPj_T6lyhg/hqdefault.jpg' }] },
        { id: 'abcDEF12345', title: '[Private video]', duration: 0 },
        { id: 'bad', title: 'Invalid ID', duration: 10 },
      ],
    }, 'PLPwp-pBJMQ8M');
    expect(playlist).toMatchObject({ id: 'PLPwp-pBJMQ8M', title: 'OCW Updates', author: 'MIT OpenCourseWare', videoCount: 1 });
    expect(playlist.videos[0]).toMatchObject({ id: 'HzPj_T6lyhg', duration: 138, index: 1 });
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
