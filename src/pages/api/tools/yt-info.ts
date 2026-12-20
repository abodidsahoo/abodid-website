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
  fallbackId: string
): Promise<VideoInfo | null> {
  try {
    const vimeo = provider === 'vimeo' ? await resolveVimeoSource({ provider, videoId: fallbackId, playlistId: null, sourceUrl }) : null;
    const { stdout } = await runYtDlp(['-j', '--no-warnings', ...(vimeo ? ['--check-formats'] : []), '--', vimeo?.url || sourceUrl]);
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
    throw new Error(mediaError(error, provider === 'vimeo' ? 'Vimeo video' : 'YouTube video'));
  }
  return null;
}

/* ── Playlist fetch ──────────────────────────────────────────────────── */

async function fetchPlaylistInfo(playlistId: string): Promise<PlaylistInfo> {
  const res = await fetch(
    `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`,
    {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Cookie: 'CONSENT=YES+1',
      },
    }
  );

  const html = await res.text();

  // Extract ytInitialData
  const match = html.match(/var\s+ytInitialData\s*=\s*({.*?});\s*<\/script>/s);
  if (!match) throw new Error('Could not parse playlist page.');

  const data = JSON.parse(match[1]);

  // Navigate to playlist contents
  const tabs =
    data?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
  const tab = tabs[0]?.tabRenderer;
  const sections =
    tab?.content?.sectionListRenderer?.contents || [];
  const items =
    sections[0]?.itemSectionRenderer?.contents?.[0]
      ?.playlistVideoListRenderer?.contents || [];

  const videos: PlaylistVideo[] = items
    .filter((i: Record<string, unknown>) => i.playlistVideoRenderer)
    .map((i: Record<string, unknown>) => {
      const r = i.playlistVideoRenderer as Record<string, unknown>;
      const thumbs = (r.thumbnail as Record<string, unknown>)?.thumbnails as Array<Record<string, string>> | undefined;
      return {
        id: r.videoId as string,
        title:
          ((r.title as Record<string, unknown>)?.runs as Array<Record<string, string>>)?.[0]
            ?.text || '',
        duration: parseInt((r.lengthSeconds as string) || '0', 10),
        thumbnail: thumbs?.[thumbs.length - 1]?.url || '',
        index: parseInt(
          (r.index as Record<string, string>)?.simpleText || '0',
          10
        ),
      };
    });

  const playlistTitle =
    (data?.metadata?.playlistMetadataRenderer?.title as string) || 'Playlist';
  const sidebarItems =
    data?.sidebar?.playlistSidebarRenderer?.items || [];
  const playlistAuthor =
    sidebarItems[1]?.playlistSidebarSecondaryInfoRenderer?.videoOwner
      ?.videoOwnerRenderer?.title?.runs?.[0]?.text || '';

  return {
    id: playlistId,
    title: playlistTitle,
    author: playlistAuthor,
    videoCount: videos.length,
    videos,
  };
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
    const { url } = (await request.json()) as { url?: string };

    if (!url || typeof url !== 'string') {
      return jsonError('A YouTube or Vimeo URL is required.', 400);
    }

    const source = parseSupportedMediaSource(url);
    if (!source) {
      return jsonError(
        'Invalid URL. Paste a YouTube video or playlist link, or a public Vimeo video link.',
        400
      );
    }

    const { videoId, playlistId } = source;

    // Pure playlist URL (no video ID)
    if (source.provider === 'youtube' && !videoId && playlistId) {
      const playlist = await fetchPlaylistInfo(playlistId);
      return jsonOk({ type: 'playlist', data: playlist });
    }

    // Video URL (may also contain a playlist ID)
    if (videoId) {
      const info = await tryYtDlp(source.sourceUrl, source.provider, videoId);

      if (!info || info.formats.length === 0) {
        return jsonError(
          'No downloadable video or audio was found. Try a public, unrestricted video.',
          422
        );
      }
      const payload: Record<string, unknown> = { type: 'video', data: info };

      // Attach playlist data if present
      if (source.provider === 'youtube' && playlistId) {
        try {
          const playlist = await fetchPlaylistInfo(playlistId);
          payload.playlist = playlist;
        } catch {
          // Playlist fetch is best-effort
        }
      }

      return jsonOk(payload);
    }

    return jsonError(
      'Invalid URL. Paste a YouTube video or playlist link, or a public Vimeo video link.',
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
