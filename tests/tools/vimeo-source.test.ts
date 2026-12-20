import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveVimeoSource } from '../../src/lib/tools/vimeoSource';
import { parseSupportedMediaSource } from '../../src/lib/tools/mediaSource';

afterEach(() => vi.unstubAllGlobals());
const config = { video: { title: 'Sample Vimeo', duration: 10 }, request: { files: { hls: {
  default_cdn: 'public', cdns: { public: { url: 'https://video.vimeocdn.com/playlist.m3u8' } },
} } } };

describe('Vimeo public player resolution', () => {
  it('preserves unlisted privacy codes in config requests', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(config));
    vi.stubGlobal('fetch', fetcher);
    const result = await resolveVimeoSource(parseSupportedMediaSource('https://vimeo.com/123456789/abcdef')!);
    expect(String(fetcher.mock.calls[0][0])).toBe('https://player.vimeo.com/video/123456789/config?h=abcdef');
    expect(result).toMatchObject({ title: 'Sample Vimeo', url: 'https://video.vimeocdn.com/playlist.m3u8' });
  });
  it('reads player-page JSON when the separate config endpoint rejects public access', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('', { status: 403 }))
      .mockResolvedValueOnce(new Response(`<script>window.playerConfig = ${JSON.stringify(config)}</script>`)));
    expect(await resolveVimeoSource(parseSupportedMediaSource('https://vimeo.com/27246366')!))
      .toMatchObject({ title: 'Sample Vimeo', duration: 10 });
  });
  it('does not trust arbitrary media hosts from configuration', async () => {
    const untrusted = structuredClone(config);
    untrusted.request.files.hls.cdns.public.url = 'https://attacker.example/private';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(untrusted)));
    const source = parseSupportedMediaSource('https://vimeo.com/27246366')!;
    expect((await resolveVimeoSource(source)).url).toBe(source.sourceUrl);
  });
});
