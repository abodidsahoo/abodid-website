/**
 * YouTube and Vimeo Video / YouTube Playlist Info API
 *
 * POST /api/tools/yt-info
 * Body: { url: string }
 *
 * Uses the same maintained extraction engine for both providers.
 */
export const prerender = false;

import { resolveVimeoSource } from '../../../lib/tools/vimeoSource';
import { runYtDlp, mediaError } from '../../../lib/tools/mediaEngine';
import { cacheMediaInfo } from '../../../lib/tools/downloadJobs';
import {
  parseSupportedMediaSource,
  type SupportedMediaProvider,
} from '../../../lib/tools/mediaSource';


interface VideoFormat {
  itag: number;
  formatId: string;
  url: string;
  mimeType: string;
  quality: string;
  qualityLabel: string;
  width?: number;
  height?: number;
  fps?: number;
  bitrate: number;
  contentLength?: string;
  audioQuality?: string;
  audioChannels?: number;
  audioSampleRate?: string;
  hasAudio: boolean;
  hasVideo: boolean;
}

interface VideoInfo {
  id: string;
  provider: SupportedMediaProvider;
  sourceUrl: string;
  title: string;
  author: string;
  duration: number;
  thumbnail: string;
  formats: VideoFormat[];
  isLive: boolean;
  isPlayable: boolean;
  downloadMode?: 'native' | 'proxy';
  error?: string;
}

interface PlaylistVideo {
  id: string;
  title: string;
  duration: number;
  thumbnail: string;
  index: number;
}

interface PlaylistInfo {
  id: string;
  title: string;
  author: string;
  videoCount: number;
  videos: PlaylistVideo[];
}

/* ── yt-dlp Native Extraction Helper ─────────────────────────────────── */

export function mapYtDlpFormat(f: Record<string, unknown>): VideoFormat | null {
  const url = f.url as string | undefined;
  if (!url) return null;
  const hasVideo = !!(f.vcodec && f.vcodec !== 'none');
  // HLS audio renditions may omit the codec while explicitly marking video as none.
  const hasAudio = f.acodec !== 'none' && !!(f.acodec || f.vcodec === 'none' || (f.audio_ext && f.audio_ext !== 'none'));
  if ((!hasVideo && !hasAudio) || f.has_drm) return null;

  const width = f.width as number | undefined;
  const height = f.height as number | undefined;
  const tbr = f.tbr as number | undefined;
  const vbr = f.vbr as number | undefined;
  const abr = f.abr as number | undefined;
  const fps = f.fps as number | undefined;

  let qualityLabel = (f.format_note as string) || '';
  if (!qualityLabel && height) {
    qualityLabel = `${height}p`;
  } else if (!qualityLabel && abr) {
    qualityLabel = `${Math.round(abr)}kbps`;
  }

  return {
    itag: Number(f.format_id) || 0,
    formatId: String(f.format_id || ''),
    url,
    mimeType: f.ext ? `${hasVideo ? 'video' : 'audio'}/${f.ext}` : '',
    quality: (f.format_note as string) || (height ? `${height}p` : ''),
    qualityLabel,
    width,
    height,
    fps,
    bitrate: tbr ? Math.round(tbr * 1000) : vbr ? Math.round(vbr * 1000) : 0,
    contentLength: f.filesize
      ? String(f.filesize)
      : f.filesize_approx
      ? String(f.filesize_approx)
      : undefined,
    audioQuality: abr ? `${Math.round(abr)}kbps` : undefined,
    hasAudio,
    hasVideo,
  };
}

async function tryYtDlp(
  sourceUrl: string,
  provider: SupportedMediaProvider,
  fallbackId: string,
  slideIndex?: number
): Promise<VideoInfo | null> {
  try {
    const vimeo = provider === 'vimeo' ? await resolveVimeoSource({ provider, videoId: fallbackId, playlistId: null, sourceUrl }) : null;
    const slideArgs = slideIndex ? ['--playlist-items', String(slideIndex)] : [];
    const { stdout } = await runYtDlp(
      ['-j', '--no-warnings', ...(vimeo ? ['--check-formats'] : []), ...slideArgs, '--', vimeo?.url || sourceUrl],
      { allowPlaylist: Boolean(slideIndex) },
    );
    const data = JSON.parse(stdout);
    cacheMediaInfo(sourceUrl, data, vimeo);
    const rawFormats = (data.formats || []) as Record<string, unknown>[];
    const formats = rawFormats
      .map(mapYtDlpFormat)
      .filter(Boolean) as VideoFormat[];

    if (formats.length > 0) {
      return {
        id: fallbackId,
        provider,
        sourceUrl,
        title: vimeo?.title || (data.title as string) || '',
        author:
          vimeo?.author || (data.uploader as string) ||
          (data.channel as string) ||
          (data.creator as string) ||
          '',
        duration: Number(vimeo?.duration || data.duration) || 0,
        thumbnail: vimeo?.thumbnail || (data.thumbnail as string) || '',
        formats,
        isLive: !!data.is_live,
        isPlayable: true,
        downloadMode: 'native',
      };
    }
  } catch (error) {
    const providerLabel = provider === 'vimeo' ? 'Vimeo video' : provider === 'instagram' ? 'Instagram video' : 'YouTube video';
    throw new Error(mediaError(error, providerLabel));
  }
  return null;
}

/* ── Playlist fetch ──────────────────────────────────────────────────── */

export function mapPlaylistEntries(data: Record<string, unknown>, playlistId: string): PlaylistInfo {
  const entries = Array.isArray(data.entries) ? (data.entries as Record<string, unknown>[]) : [];
  const videos: PlaylistVideo[] = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
    const title = typeof entry?.title === 'string' ? entry.title.trim() : '';
    if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) continue;
    if (!title || title === '[Deleted video]' || title === '[Private video]') continue;
    const thumbs = Array.isArray(entry.thumbnails) ? (entry.thumbnails as Array<Record<string, unknown>>) : [];
    const bestThumb = [...thumbs]
      .reverse()
      .find((t) => typeof t?.url === 'string' && /^https?:\/\//.test(t.url))?.url as string | undefined;
    videos.push({
      id,
      title,
      duration: Math.max(0, Math.round(Number(entry.duration) || 0)),
      thumbnail: bestThumb || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      index: videos.length + 1,
    });
  }
  return {
    id: playlistId,
    title: String(data.title || 'Playlist'),
    author: String(data.uploader || data.channel || ''),
    videoCount: videos.length,
    videos,
  };
}

function parseClockDuration(text: string): number {
  const match = text.match(/\b(\d+):(\d{2})(?::(\d{2}))?\b/);
  if (!match) return 0;
  return match[3]
    ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
    : Number(match[1]) * 60 + Number(match[2]);
}

export function extractPlaylistFromInitialData(data: Record<string, any>, playlistId: string): { playlist: PlaylistInfo; hasContinuation: boolean } {
  const seen = new Set<string>();
  const videos: PlaylistVideo[] = [];
  let hasContinuation = false;

  const pushVideo = (id: string, title: string, duration: number, thumbnail?: string) => {
    const cleanId = id.trim();
    const cleanTitle = title.trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(cleanId) || seen.has(cleanId)) return;
    if (!cleanTitle || cleanTitle === '[Deleted video]' || cleanTitle === '[Private video]') return;
    seen.add(cleanId);
    videos.push({
      id: cleanId,
      title: cleanTitle,
      duration: Math.max(0, Math.round(duration || 0)),
      thumbnail: thumbnail && /^https?:\/\//.test(thumbnail)
        ? thumbnail
        : `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
      index: videos.length + 1,
    });
  };

  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (node.continuationItemRenderer) {
      hasContinuation = true;
    }
    if (node.playlistVideoRenderer) {
      const r = node.playlistVideoRenderer;
      const thumbs = r.thumbnail?.thumbnails as Array<{ url?: string }> | undefined;
      pushVideo(
        String(r.videoId || ''),
        String(r.title?.runs?.[0]?.text || r.title?.simpleText || ''),
        Number(r.lengthSeconds) || parseClockDuration(String(r.lengthText?.simpleText || '')),
        thumbs?.[thumbs.length - 1]?.url,
      );
      return;
    }
    if (node.lockupViewModel?.contentId) {
      const l = node.lockupViewModel;
      const id = String(l.contentId || '');
      const title = String(l.metadata?.lockupMetadataViewModel?.title?.content || '');
      const raw = JSON.stringify(l.contentImage || {});
      const duration = parseClockDuration(raw);
      const thumbs = l.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources
        || l.contentImage?.thumbnailViewModel?.image?.sources
        || [];
      const bestThumb = Array.isArray(thumbs) ? thumbs[thumbs.length - 1]?.url : undefined;
      pushVideo(id, title, duration, bestThumb);
      return;
    }
    for (const value of Object.values(node)) walk(value);
  };

  walk(data);

  const sidebarItems = data?.sidebar?.playlistSidebarRenderer?.items || [];
  const author = String(
    sidebarItems[1]?.playlistSidebarSecondaryInfoRenderer?.videoOwner?.videoOwnerRenderer?.title?.runs?.[0]?.text
    || data?.metadata?.playlistMetadataRenderer?.ownerName
    || '',
  );

  return {
    playlist: {
      id: playlistId,
      title: String(data?.metadata?.playlistMetadataRenderer?.title || 'Playlist'),
      author,
      videoCount: videos.length,
      videos,
    },
    hasContinuation,
  };
}

async function fetchPlaylistFast(playlistId: string): Promise<{ playlist: PlaylistInfo; hasContinuation: boolean } | null> {
  const url = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Cookie: 'CONSENT=YES+1',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/var\s+ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s);
    if (!match) return null;
    return extractPlaylistFromInitialData(JSON.parse(match[1]), playlistId);
  } catch {
    return null;
  }
}

async function fetchPlaylistInfo(playlistId: string): Promise<PlaylistInfo> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(playlistId)) {
    throw new Error('Invalid playlist link.');
  }
  // Fast path (~0.7s): parse YouTube's initial playlist data directly (modern lockupViewModel + legacy).
  const fast = await fetchPlaylistFast(playlistId);
  if (fast && fast.playlist.videos.length > 0 && !fast.hasContinuation) {
    return fast.playlist;
  }
  // Fallback for large (>100 video) or non-standard playlists: yt-dlp flat-playlist.
  const url = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
  try {
    const { stdout } = await runYtDlp(
      ['--flat-playlist', '-J', '--no-warnings', '--', url],
      { allowPlaylist: true, timeout: 60000 },
    );
    const data = JSON.parse(stdout) as Record<string, unknown>;
    const playlist = mapPlaylistEntries(data, playlistId);
    if (playlist.videos.length === 0) {
      if (fast?.playlist.videos.length) return fast.playlist;
      throw new Error('No public playable videos were found in this playlist.');
    }
    return playlist;
  } catch (error) {
    if (fast?.playlist.videos.length) return fast.playlist;
    if (error instanceof Error && error.message.includes('No public playable videos')) throw error;
    throw new Error(mediaError(error, 'YouTube playlist'));
  }
}

/* ── Quick preview (instant oEmbed / player metadata) ────────────────── */

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

async function fetchQuickPreview(
  source: NonNullable<ReturnType<typeof parseSupportedMediaSource>>,
): Promise<Record<string, unknown> | null> {
  if (!source.videoId) return null;
  if (source.provider === 'instagram') {
    try {
      const embedUrl = `https://www.instagram.com/p/${encodeURIComponent(source.videoId)}/embed/captioned/`;
      const res = await fetch(embedUrl, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      const html = await res.text();
      const authorMatch = html.match(/class="UsernameText"[^>]*>([^<]+)</);
      const author = authorMatch ? decodeHtmlEntities(authorMatch[1]).trim() : '';
      const imgMatch = html.match(/class="EmbeddedMediaImage"[^>]+src="([^"]+)"/);
      const rawThumb = imgMatch ? decodeHtmlEntities(imgMatch[1]).trim() : '';
      const thumbnail = /^https:\/\//.test(rawThumb) ? rawThumb : '';
      const captionMatch = html.match(/class="Caption"[^>]*>([\s\S]*?)<\/div>/);
      let caption = '';
      if (captionMatch) {
        caption = decodeHtmlEntities(captionMatch[1].replace(/<[^>]+>/g, ' '))
          .replace(/\s+/g, ' ')
          .replace(/\s*View all [\d,]+ comments.*$/i, '')
          .trim();
        if (author && caption.toLowerCase().startsWith(`${author.toLowerCase()} `)) {
          caption = caption.slice(author.length).trim();
        }
      }
      const isReel = source.sourceUrl.includes('/reel/');
      const title = caption || (author ? `${isReel ? 'Reel' : 'Video'} by ${author}` : isReel ? 'Instagram reel' : 'Instagram video');
      if (!thumbnail && !author && !caption) return null;
      return {
        id: source.videoId,
        provider: 'instagram',
        sourceUrl: source.sourceUrl,
        ...(source.slideIndex ? { slideIndex: source.slideIndex } : {}),
        title: title.slice(0, 140),
        author,
        duration: 0,
        thumbnail,
      };
    } catch {
      return null;
    }
  }
  if (source.provider === 'youtube') {
    const fallbackThumb = `https://i.ytimg.com/vi/${source.videoId}/hqdefault.jpg`;
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(source.sourceUrl)}&format=json`;
      const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const data = (await res.json()) as Record<string, unknown>;
      return {
        id: source.videoId,
        provider: 'youtube',
        sourceUrl: source.sourceUrl,
        title: String(data.title || ''),
        author: String(data.author_name || ''),
        duration: 0,
        thumbnail: typeof data.thumbnail_url === 'string' && /^https?:\/\//.test(data.thumbnail_url)
          ? data.thumbnail_url
          : fallbackThumb,
      };
    } catch {
      return {
        id: source.videoId,
        provider: 'youtube',
        sourceUrl: source.sourceUrl,
        title: '',
        author: '',
        duration: 0,
        thumbnail: fallbackThumb,
      };
    }
  }
  try {
    const vimeo = await resolveVimeoSource(source);
    if (vimeo?.title || vimeo?.thumbnail) {
      return {
        id: source.videoId,
        provider: 'vimeo',
        sourceUrl: source.sourceUrl,
        title: String(vimeo.title || ''),
        author: String(vimeo.author || ''),
        duration: Number(vimeo.duration) || 0,
        thumbnail: String(vimeo.thumbnail || ''),
      };
    }
  } catch { /* Fall through to oEmbed. */ }
  try {
    const oembedUrl = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(source.sourceUrl)}`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    return {
      id: source.videoId,
      provider: 'vimeo',
      sourceUrl: source.sourceUrl,
      title: String(data.title || ''),
      author: String(data.author_name || ''),
      duration: Number(data.duration) || 0,
      thumbnail: typeof data.thumbnail_url === 'string' && /^https?:\/\//.test(data.thumbnail_url)
        ? data.thumbnail_url
        : '',
    };
  } catch {
    return null;
  }
}

/* ── Handler ─────────────────────────────────────────────────────────── */

export async function POST({ request }: { request: Request }) {
  // Basic referer check
  const referer = request.headers.get('Referer') || '';
  const isLocal = ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname);
  const isSameOrigin =
    referer.startsWith(`${new URL(request.url).origin}/`);
  if (!isLocal && !isSameOrigin) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const { url, quick } = (await request.json()) as { url?: string; quick?: boolean };

    if (!url || typeof url !== 'string') {
      return jsonError('A YouTube, Vimeo, or Instagram URL is required.', 400);
    }

    const source = parseSupportedMediaSource(url);
    if (!source) {
      return jsonError(
        'Invalid URL. Paste a YouTube video or playlist link, a public Vimeo link, or an Instagram video or reel link.',
        400
      );
    }

    const { videoId, playlistId } = source;

    // Fast Stage-1 preview (oEmbed / player config — ~150-400ms, no yt-dlp spin-up).
    if (quick && videoId) {
      const quickData = await fetchQuickPreview(source);
      if (quickData) return jsonOk({ type: 'quick', data: quickData });
      return jsonError('Quick preview unavailable.', 404);
    }

    // Pure playlist URL (no video ID)
    if (source.provider === 'youtube' && !videoId && playlistId) {
      const playlist = await fetchPlaylistInfo(playlistId);
      return jsonOk({ type: 'playlist', data: playlist });
    }

    // Video URL (normalized without playlist clutter so extraction stays fast)
    if (videoId) {
      const info = await tryYtDlp(source.sourceUrl, source.provider, videoId, source.slideIndex);

      if (!info || info.formats.length === 0) {
        return jsonError(
          'No downloadable video or audio was found. Try a public, unrestricted video.',
          422
        );
      }
      return jsonOk({ type: 'video', data: info });
    }

    return jsonError(
      'Invalid URL. Paste a YouTube video or playlist link, a public Vimeo link, or an Instagram video or reel link.',
      400
    );
  } catch (err) {
    console.error('[yt-info]', err);
    return jsonError(
      err instanceof Error ? err.message : 'Failed to fetch video information. Please try again.',
      500
    );
  }
}

/* ── Response helpers ────────────────────────────────────────────────── */

function jsonOk(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
  });
}

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
