export type SupportedMediaProvider = 'youtube' | 'vimeo' | 'instagram';

export interface SupportedMediaSource {
  provider: SupportedMediaProvider;
  sourceUrl: string;
  videoId: string | null;
  playlistId: string | null;
  slideIndex?: number;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

const VIMEO_HOSTS = new Set([
  'vimeo.com',
  'www.vimeo.com',
  'player.vimeo.com',
]);

const INSTAGRAM_HOSTS = new Set([
  'instagram.com',
  'www.instagram.com',
  'm.instagram.com',
  'instagr.am',
]);

const INSTAGRAM_MEDIA_KINDS = new Set(['p', 'reel', 'reels', 'tv']);
const INSTAGRAM_SHORTCODE = /^[a-zA-Z0-9_-]{5,64}$/;
const INSTAGRAM_USERNAME = /^[a-zA-Z0-9._]{1,30}$/;

function cleanVideoId(value: string | null): string | null {
  return value && /^[a-zA-Z0-9_-]{11}$/.test(value) ? value : null;
}

/**
 * Parse only the media hosts this tool intentionally supports. Returning a
 * validated URL here keeps the yt-dlp endpoints from becoming open proxies.
 */
export function parseSupportedMediaSource(
  input: string
): SupportedMediaSource | null {
  const value = input.trim();
  if (!value || value.length > 2048) return null;

  const rawYouTubeId = cleanVideoId(value);
  if (rawYouTubeId) {
    return {
      provider: 'youtube',
      sourceUrl: `https://www.youtube.com/watch?v=${rawYouTubeId}`,
      videoId: rawYouTubeId,
      playlistId: null,
    };
  }

  let candidate = value;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    const bareHost = candidate.split(/[/?#]/, 1)[0].toLowerCase();
    if (YOUTUBE_HOSTS.has(bareHost) || VIMEO_HOSTS.has(bareHost) || INSTAGRAM_HOSTS.has(bareHost)) {
      candidate = `https://${candidate}`;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) return null;
  if (parsed.username || parsed.password || parsed.port) return null;

  const hostname = parsed.hostname.toLowerCase();
  parsed.protocol = 'https:';
  parsed.hash = '';

  if (YOUTUBE_HOSTS.has(hostname)) {
    const pathParts = parsed.pathname.split('/').filter(Boolean);
    let videoId: string | null = null;

    if (hostname === 'youtu.be') {
      videoId = cleanVideoId(pathParts[0] || null);
    } else if (['embed', 'v', 'shorts', 'live'].includes(pathParts[0] || '')) {
      videoId = cleanVideoId(pathParts[1] || null);
    } else {
      videoId = cleanVideoId(parsed.searchParams.get('v'));
    }

    const rawPlaylistId = parsed.searchParams.get('list');
    const playlistId = rawPlaylistId && /^[a-zA-Z0-9_-]+$/.test(rawPlaylistId) ? rawPlaylistId : null;
    if (!videoId && !playlistId) return null;

    // Strip playlist/tracking clutter (&list=, &index=, &pp=, &si=, etc.) for single video links.
    const cleanSourceUrl = videoId
      ? `https://www.youtube.com/watch?v=${videoId}`
      : `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId!)}`;

    return {
      provider: 'youtube',
      sourceUrl: cleanSourceUrl,
      videoId,
      playlistId,
    };
  }

  if (VIMEO_HOSTS.has(hostname)) {
    const pathParts = parsed.pathname.split('/').filter(Boolean);
    const videoId = /^\d+$/.test(pathParts[0] || '')
      ? pathParts[0]
      : [...pathParts].reverse().find((part) => /^\d+$/.test(part));
    if (!videoId) return null;

    return {
      provider: 'vimeo',
      sourceUrl: parsed.toString(),
      videoId,
      playlistId: null,
    };
  }

  if (INSTAGRAM_HOSTS.has(hostname)) {
    const pathParts = parsed.pathname.split('/').filter(Boolean);
    let rawKind = '';
    let rawCode = '';
    if (pathParts.length >= 2 && INSTAGRAM_MEDIA_KINDS.has(pathParts[0].toLowerCase())) {
      rawKind = pathParts[0].toLowerCase();
      rawCode = pathParts[1];
    } else if (
      pathParts.length >= 3 &&
      INSTAGRAM_USERNAME.test(pathParts[0]) &&
      INSTAGRAM_MEDIA_KINDS.has(pathParts[1].toLowerCase())
    ) {
      rawKind = pathParts[1].toLowerCase();
      rawCode = pathParts[2];
    }
    if (!rawKind || !INSTAGRAM_SHORTCODE.test(rawCode)) return null;
    const normalizedKind = rawKind === 'reels' ? 'reel' : rawKind;
    const rawSlideIndex = parsed.searchParams.get('img_index');
    const parsedSlideIndex = rawSlideIndex && /^\d+$/.test(rawSlideIndex) ? Number(rawSlideIndex) : 0;
    const slideIndex = Number.isInteger(parsedSlideIndex) && parsedSlideIndex >= 1 && parsedSlideIndex <= 100
      ? parsedSlideIndex
      : undefined;
    const query = slideIndex ? `?img_index=${slideIndex}` : '';

    return {
      provider: 'instagram',
      sourceUrl: `https://www.instagram.com/${normalizedKind}/${rawCode}/${query}`,
      videoId: rawCode,
      playlistId: null,
      ...(slideIndex ? { slideIndex } : {}),
    };
  }

  return null;
}
