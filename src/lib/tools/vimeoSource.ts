import type { SupportedMediaSource } from './mediaSource';

/** Use Vimeo's public player configuration, including the supplied unlisted hash. */
async function publicPlayerSource(source: SupportedMediaSource) {
  const original = new URL(source.sourceUrl);
  const segments = original.pathname.split('/').filter(Boolean);
  const index = segments.indexOf(source.videoId!);
  const hash = original.searchParams.get('h') || segments[index + 1];
  const configUrl = new URL(`https://player.vimeo.com/video/${source.videoId}/config`);
  if (hash && /^[a-zA-Z0-9]+$/.test(hash)) configUrl.searchParams.set('h', hash);
  const response = await fetch(configUrl, { signal: AbortSignal.timeout(20000) });
  let config;
  if (response.ok) {
    config = await response.json();
  } else {
    // Some public videos expose config only in their ordinary player page.
    const playerUrl = new URL(`https://player.vimeo.com/video/${source.videoId}`);
    if (hash && /^[a-zA-Z0-9]+$/.test(hash)) playerUrl.searchParams.set('h', hash);
    const player = await fetch(playerUrl, { signal: AbortSignal.timeout(20000) });
    if (!player.ok) throw new Error(`Vimeo player returned HTTP ${player.status}`);
    const html = await player.text();
    const match = html.match(/<script[^>]*>\s*window\.playerConfig\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/);
    if (!match) throw new Error('Vimeo did not provide a public player configuration.');
    config = JSON.parse(match[1]);
  }
  const files = config.request?.files;
  const hls = files?.hls;
  const cdn = hls?.cdns?.[hls.default_cdn];
  const progressive = [...(files?.progressive || [])].sort((a, b) => b.height - a.height)[0];
  const candidate = cdn?.avc_url || cdn?.url || progressive?.url;
  if (!candidate) throw new Error('Vimeo has no public downloadable streams for this video.');
  const mediaUrl = new URL(candidate);
  if (mediaUrl.protocol !== 'https:' || !mediaUrl.hostname.endsWith('.vimeocdn.com') || mediaUrl.port || mediaUrl.username || mediaUrl.password) {
    throw new Error('Vimeo returned an unsupported media host.');
  }
  return { url: mediaUrl.toString(), title: config.video?.title, author: config.video?.owner?.name,
    duration: config.video?.duration, thumbnail: config.video?.thumbnail_url };
}

/** Native extraction remains available for videos whose public config is restricted. */
export async function resolveVimeoSource(source: SupportedMediaSource) {
  try { return await publicPlayerSource(source); }
  catch { return { url: source.sourceUrl, title: undefined, author: undefined, duration: undefined, thumbnail: undefined }; }
}
