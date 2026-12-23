import React, { useEffect, useMemo, useRef, useState } from 'react';
import { parseSupportedMediaSource } from '../../lib/tools/mediaSource';
import '../../styles/native-select.css';
import '../../styles/youtube-downloader.css';

const STORAGE_KEY = 'abodid_active_media_download';
const AUDIO_OPTIONS = [
  { value: 'm4a', label: 'M4A', ext: 'm4a', bitrate: undefined },
  { value: 'mp3-vbr', label: 'MP3 · best quality', ext: 'mp3', bitrate: undefined },
  { value: 'mp3-320', label: 'MP3 · 320 kbps', ext: 'mp3', bitrate: 320 },
  { value: 'mp3-192', label: 'MP3 · 192 kbps', ext: 'mp3', bitrate: 192 },
  { value: 'mp3-128', label: 'MP3 · 128 kbps', ext: 'mp3', bitrate: 128 },
];
const VIDEO_HEIGHT_PRESETS = [8640, 2160, 1440, 1080, 720, 480, 360];

function remember(value) {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    else localStorage.removeItem(STORAGE_KEY);
  } catch { /* Downloads still work without browser storage. */ }
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (!total) return '';
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours
    ? `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatHeightLabel(height) {
  if (height >= 8640) return 'Best quality · MP4';
  if (height >= 2160) return `4K · ${height}p MP4`;
  if (height >= 1440) return `2K · ${height}p MP4`;
  if (height >= 1080) return `HD · ${height}p MP4`;
  return `${height}p MP4`;
}

export default function YouTubeDownloader() {
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState(null);
  const [playlist, setPlaylist] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [itemStatuses, setItemStatuses] = useState({});
  const [queueRunning, setQueueRunning] = useState(false);
  const [queueProgress, setQueueProgress] = useState({ current: 0, total: 0 });
  const [previewState, setPreviewState] = useState('idle'); // idle | loading | ready | error
  const [previewError, setPreviewError] = useState('');
  const [thumbFailed, setThumbFailed] = useState(false);
  const [previewPending, setPreviewPending] = useState(false);

  const [mode, setMode] = useState('video'); // video | audio
  const [height, setHeight] = useState(String(VIDEO_HEIGHT_PRESETS[0]));
  const [includeAudio, setIncludeAudio] = useState(true);
  const [audioChoice, setAudioChoice] = useState('m4a');

  const [active, setActive] = useState(null);
  const [job, setJob] = useState(null);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [displayed, setDisplayed] = useState(0);

  const displayedRef = useRef(0);
  const delivered = useRef(new Set());
  const input = useRef(null);
  const activeRowRef = useRef(null);
  const lastPreviewUrl = useRef('');
  const instantLookup = useRef(false);
  const queueRef = useRef([]);
  const queueCancelled = useRef(false);
  const busy = starting || queueRunning || job?.state === 'working';

  const parsedSource = useMemo(() => parseSupportedMediaSource(url), [url]);
  const isPlaylistUrl = Boolean(parsedSource?.provider === 'youtube' && !parsedSource.videoId && parsedSource.playlistId);

  const videoHeights = VIDEO_HEIGHT_PRESETS;

  const selectedAudio = useMemo(
    () => AUDIO_OPTIONS.find((item) => item.value === audioChoice) || AUDIO_OPTIONS[0],
    [audioChoice],
  );

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && /^[a-f0-9-]{36}$/.test(saved.id) && ['video', 'audio'].includes(saved.type)) {
        if (saved.delivered) delivered.current.add(saved.id);
        setActive(saved);
        setMode(saved.type);
        setUrl(typeof saved.url === 'string' ? saved.url : '');
      }
    } catch { /* Optional session recovery. */ }
  }, []);

  // Fast preview only: instant thumbnail + lightweight oEmbed (~200-1000ms).
  // No blocking yt-dlp lookup on paste — clicking Download starts immediately.
  useEffect(() => {
    const canInspect = Boolean(parsedSource?.videoId || (parsedSource?.provider === 'youtube' && parsedSource?.playlistId));
    const sourceUrl = canInspect ? parsedSource.sourceUrl : '';
    if (!sourceUrl) {
      lastPreviewUrl.current = '';
      setPreview(null);
      setPlaylist(null);
      setSelectedIds([]);
      setItemStatuses({});
      setPreviewState('idle');
      setPreviewError('');
      setThumbFailed(false);
      setPreviewPending(false);
      return;
    }
    if (sourceUrl === lastPreviewUrl.current && (preview || playlist)) return;
    if (busy) return;

    const delay = instantLookup.current ? 0 : 180;
    instantLookup.current = false;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setPreviewError('');
      setThumbFailed(false);

      if (parsedSource.videoId) {
        setPlaylist(null);
        setSelectedIds([]);
        setItemStatuses({});
        setPreview({
          id: parsedSource.videoId,
          provider: parsedSource.provider,
          sourceUrl,
          ...(parsedSource.slideIndex ? { slideIndex: parsedSource.slideIndex } : {}),
          title: '',
          author: '',
          duration: 0,
          thumbnail: parsedSource.provider === 'youtube'
            ? `https://i.ytimg.com/vi/${parsedSource.videoId}/hqdefault.jpg`
            : '',
        });
        setPreviewState('ready');
        setPreviewPending(true);
        try {
          const response = await fetch('/api/tools/yt-info', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: sourceUrl, quick: true }),
            signal: controller.signal,
          });
          if (!response.ok) return;
          const result = await response.json();
          if (controller.signal.aborted || !result?.data) return;
          lastPreviewUrl.current = sourceUrl;
          setPreview((prev) => (prev && prev.sourceUrl === sourceUrl ? { ...prev, ...result.data } : result.data));
        } catch {
          // Download still works directly even if quick metadata is slow/unavailable.
        } finally {
          if (!controller.signal.aborted) setPreviewPending(false);
        }
        return;
      }

      // Pure playlist link.
      setPreviewState('loading');
      try {
        const response = await fetch('/api/tools/yt-info', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: sourceUrl }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || result.type !== 'playlist' || !result.data) {
          throw new Error(result.error || 'Could not inspect this playlist.');
        }
        lastPreviewUrl.current = sourceUrl;
        setPreview(null);
        setPlaylist(result.data);
        setSelectedIds((result.data.videos || []).map((video) => video.id));
        setItemStatuses({});
        setHeight(String(VIDEO_HEIGHT_PRESETS[0]));
        setPreviewState('ready');
      } catch (err) {
        if (controller.signal.aborted || err.name === 'AbortError') return;
        setPreview(null);
        setPlaylist(null);
        setSelectedIds([]);
        setPreviewState('error');
        setPreviewError(err.message || 'Could not inspect this playlist.');
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [parsedSource?.videoId, parsedSource?.playlistId, parsedSource?.provider, parsedSource?.sourceUrl, busy]);

  function startNextQueuedItem() {
    if (queueCancelled.current || queueRef.current.length === 0) {
      const done = queueRef.current.length === 0 && !queueCancelled.current;
      queueRef.current = [];
      setQueueRunning(false);
      setCancelling(false);
      if (queueCancelled.current) {
        setNotice('Playlist download cancelled.');
        queueCancelled.current = false;
      } else if (done) {
        setNotice('Finished downloading selected playlist items.');
      }
      return;
    }
    const nextItem = queueRef.current.shift();
    setQueueProgress((prev) => ({ current: prev.current + 1, total: prev.total }));
    setItemStatuses((prev) => ({ ...prev, [nextItem.id]: 'Starting' }));
    void launchSingleDownload(`https://www.youtube.com/watch?v=${nextItem.id}`, nextItem.id);
  }

  useEffect(() => {
    if (!active?.id) return;
    let stopped = false;
    let timer;
    const controller = new AbortController();
    const poll = async () => {
      try {
        const response = await fetch(`/api/tools/yt-download?id=${active.id}&status=1`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await response.json();
        if (stopped) return;
        if (!response.ok) throw new Error(result.error || 'Could not check the download.');
        setJob(result);
        if (active.playlistVideoId) {
          const pctLabel = result.state === 'working' && !result.indeterminate
            ? `${Math.round(Number(result.percent || 0))}%`
            : result.phase;
          setItemStatuses((prev) => ({ ...prev, [active.playlistVideoId]: pctLabel }));
        }
        if (result.state === 'cancelled') {
          setCancelling(false);
          if (active.playlistVideoId) {
            setItemStatuses((prev) => {
              const next = { ...prev, [active.playlistVideoId]: 'Cancelled' };
              for (const queued of queueRef.current) next[queued.id] = 'Cancelled';
              for (const [key, val] of Object.entries(next)) if (val === 'Queued') next[key] = 'Cancelled';
              return next;
            });
            queueRef.current = [];
            setQueueRunning(false);
            queueCancelled.current = false;
          }
          setNotice('Download cancelled.');
          remember(null);
          return;
        }
        if (result.state === 'failed') {
          setCancelling(false);
          if (active.playlistVideoId) {
            setItemStatuses((prev) => ({ ...prev, [active.playlistVideoId]: 'Failed' }));
            remember(null);
            startNextQueuedItem();
            return;
          }
          setError(result.error || 'Download failed. Please try again.');
          return;
        }
        if (result.state === 'ready') {
          setCancelling(false);
          if (active.playlistVideoId) {
            setItemStatuses((prev) => ({
              ...prev,
              [active.playlistVideoId]: result.savedToDownloads ? 'Saved' : 'Ready',
            }));
          }
          if (result.savedToDownloads) {
            setNotice(`Saved to Downloads as ${result.filename}.`);
          } else if (!delivered.current.has(active.id)) {
            delivered.current.add(active.id);
            const anchor = document.createElement('a');
            anchor.href = result.downloadUrl;
            anchor.download = result.filename;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setNotice('File ready. Your browser has started the download.');
          } else {
            setNotice('File ready.');
          }
          remember({ ...active, delivered: true });
          if (active.playlistVideoId) {
            remember(null);
            startNextQueuedItem();
          }
          return;
        }
        timer = setTimeout(poll, document.hidden ? 1500 : 650);
      } catch (err) {
        if (stopped || err.name === 'AbortError') return;
        if (err.message?.includes('expired')) {
          setCancelling(false);
          setError(err.message);
          setJob(null);
          remember(null);
          return;
        }
        setNotice('Connection interrupted. The download continues in the background.');
        timer = setTimeout(poll, 2500);
      }
    };
    poll();
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [active?.id]);

  useEffect(() => {
    if (!active?.playlistVideoId) return;
    activeRowRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [active?.playlistVideoId]);

  // Continuous monotonic progress ticker: smoothly accelerates toward real server
  // progress and gently glides forward between updates so it never feels stalled.
  useEffect(() => {
    const isWorking = starting || job?.state === 'working';
    const isReady = job?.state === 'ready';
    const serverPct = Math.max(0, Math.min(100, Number(job?.percent || 0)));

    if (!isWorking && !isReady) return;
    if (isReady && displayedRef.current >= 100) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      const next = isReady ? 100 : Math.max(displayedRef.current, serverPct || 1);
      displayedRef.current = next;
      setDisplayed(next);
      return;
    }

    let frame;
    let lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.12, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const current = displayedRef.current;
      let next = current;

      if (isReady) {
        const diff = 100 - current;
        next = diff < 0.25 ? 100 : current + Math.max(diff * 0.16, 28 * dt);
      } else if (serverPct > current) {
        // Real server progress moved ahead: catch up smoothly and quickly.
        const diff = serverPct - current;
        next = current + Math.max(diff * (1 - Math.exp(-5.5 * dt)), 6 * dt);
      } else {
        // Gentle asymptotic glide while waiting on yt-dlp/FFmpeg so movement stays continuous.
        const ceiling = serverPct >= 86 ? 97.5 : serverPct >= 5 ? Math.min(92, serverPct + 12) : 14;
        if (current < ceiling) {
          const remaining = ceiling - current;
          const creepRate = serverPct < 5 ? 0.55 : serverPct >= 86 ? 0.22 : 0.18;
          next = current + Math.max(0.12, remaining * creepRate) * dt;
        }
      }

      next = Math.max(current, Math.min(isReady ? 100 : 98.5, next));
      displayedRef.current = next;
      setDisplayed(next);
      if (!(isReady && next >= 100)) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [starting, job?.state, job?.percent, job?.id]);

  function changeUrl(value, immediate = false) {
    if (immediate) instantLookup.current = true;
    const normalized = parseSupportedMediaSource(value);
    const nextValue = immediate && normalized?.sourceUrl ? normalized.sourceUrl : value;
    setUrl(nextValue);
    setError('');
    setNotice('');
    if (job?.state !== 'working') setJob(null);
  }

  function handleInputPaste(event) {
    const raw = event.clipboardData?.getData('text')?.trim();
    if (!raw) return;
    const normalized = parseSupportedMediaSource(raw);
    if (normalized?.sourceUrl) {
      event.preventDefault();
      changeUrl(normalized.sourceUrl, true);
    } else {
      instantLookup.current = true;
    }
  }

  async function paste() {
    if (busy || pasting) return;
    setPasting(true);
    setError('');
    setNotice('');
    try {
      const value = (await navigator.clipboard.readText()).trim();
      if (value) changeUrl(value, true);
      else setError('Copy a YouTube, Vimeo, or Instagram link first.');
    } catch {
      setError('Clipboard access is unavailable. Paste the link into the field.');
    } finally {
      setPasting(false);
      requestAnimationFrame(() => input.current?.focus());
    }
  }

  function toggleVideoSelection(videoId) {
    if (busy) return;
    setSelectedIds((prev) => (
      prev.includes(videoId) ? prev.filter((id) => id !== videoId) : [...prev, videoId]
    ));
  }

  async function cancel() {
    if (cancelling) return;
    if (queueRunning) {
      queueCancelled.current = true;
    }
    if (!active?.id || job?.state !== 'working') {
      if (queueRunning) {
        queueRef.current = [];
        setQueueRunning(false);
        setNotice('Download cancelled.');
      }
      return;
    }
    setCancelling(true);
    setNotice('Cancelling download...');
    try {
      await fetch(`/api/tools/yt-download?id=${active.id}`, { method: 'DELETE' });
    } catch {
      setCancelling(false);
      setError('Could not cancel right now.');
    }
  }

  async function openLocal(action) {
    if (!job?.id || !job?.savedToDownloads) return;
    setError('');
    try {
      const response = await fetch('/api/tools/yt-download', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: job.id, action }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Could not open this file.');
      }
    } catch (err) {
      setError(err.message || 'Could not open this file.');
    }
  }

  const failedPlaylistVideos = useMemo(
    () => (playlist ? playlist.videos.filter((video) => itemStatuses[video.id] === 'Failed') : []),
    [playlist, itemStatuses],
  );

  async function retryFailed() {
    if (busy || !failedPlaylistVideos.length) return;
    setError('');
    setNotice('');
    queueCancelled.current = false;
    setItemStatuses((prev) => {
      const next = { ...prev };
      for (const video of failedPlaylistVideos) next[video.id] = 'Queued';
      return next;
    });
    queueRef.current = [...failedPlaylistVideos];
    setQueueProgress({ current: 0, total: failedPlaylistVideos.length });
    setQueueRunning(true);
    startNextQueuedItem();
  }

  async function retrySingle() {
    if (busy || !url.trim()) return;
    setError('');
    setNotice('');
    await launchSingleDownload(url.trim(), null);
  }

  async function launchSingleDownload(targetUrl, playlistVideoId = null) {
    const payload = mode === 'video'
      ? {
          url: targetUrl,
          type: 'video',
          ext: 'mp4',
          height: height ? Number(height) : 8640,
          includeAudio,
        }
      : {
          url: targetUrl,
          type: 'audio',
          ext: selectedAudio.ext,
          ...(selectedAudio.bitrate ? { bitrate: selectedAudio.bitrate } : {}),
        };

    setStarting(true);
    setCancelling(false);
    setJob(null);
    displayedRef.current = 0;
    setDisplayed(0);
    try {
      const response = await fetch('/api/tools/yt-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || 'Could not start the download.');
      const next = { id: result.id, type: mode, url: playlistVideoId ? url.trim() : targetUrl, delivered: false, playlistVideoId };
      if (!playlistVideoId) remember(next);
      setActive(next);
      setJob({
        id: result.id,
        type: mode,
        ext: payload.ext,
        state: 'working',
        phase: 'Preparing',
        percent: 0,
        indeterminate: true,
      });
    } catch (err) {
      if (playlistVideoId) {
        setItemStatuses((prev) => ({ ...prev, [playlistVideoId]: 'Failed' }));
        startNextQueuedItem();
      } else {
        setError(err.message);
      }
    } finally {
      setStarting(false);
    }
  }

  async function download(event) {
    event.preventDefault();
    if (busy || pasting) return;
    const target = url.trim();
    setError('');
    setNotice('');
    const source = parseSupportedMediaSource(target);

    if (playlist && isPlaylistUrl) {
      const chosen = playlist.videos.filter((video) => selectedIds.includes(video.id));
      if (!chosen.length) {
        setError('Select at least one video from the playlist.');
        return;
      }
      queueCancelled.current = false;
      const initialStatuses = {};
      for (const video of chosen) initialStatuses[video.id] = 'Queued';
      setItemStatuses(initialStatuses);
      queueRef.current = [...chosen];
      setQueueProgress({ current: 0, total: chosen.length });
      setQueueRunning(true);
      startNextQueuedItem();
      return;
    }

    if (!source?.videoId) {
      if (isPlaylistUrl) {
        setError('Wait for the playlist to finish loading.');
        return;
      }
      setError('Enter a YouTube, Vimeo, or Instagram video or playlist link.');
      input.current?.focus();
      return;
    }
    if (preview?.isLive) {
      setError('Live video is not available for download.');
      return;
    }
    await launchSingleDownload(target, null);
  }

  const providerLabel = preview?.provider === 'vimeo'
    ? 'Vimeo'
    : preview?.provider === 'instagram'
      ? 'Instagram'
      : 'YouTube';
  const fallbackPreviewTitle = preview?.provider === 'instagram'
    ? (preview.sourceUrl?.includes('/reel/') ? 'Instagram reel' : 'Instagram video')
    : `${providerLabel} video`;
  const durationLabel = formatDuration(preview?.duration);
  const compatLabel = mode === 'video'
    ? (includeAudio ? 'Quick Look ready' : 'Silent · Quick Look ready')
    : '';

  const metaParts = [
    providerLabel,
    preview?.slideIndex ? `Slide ${preview.slideIndex}` : '',
    durationLabel,
    compatLabel,
  ].filter(Boolean);

  const playlistCover = playlist?.videos?.[0]?.thumbnail || '';
  const playlistMeta = playlist
    ? [
        'YouTube playlist',
        playlist.author,
        `${playlist.videoCount} ${playlist.videoCount === 1 ? 'video' : 'videos'}`,
        compatLabel,
      ].filter(Boolean).join(' · ')
    : '';

  const selectedHeightNum = Number(height) || (videoHeights[0] || 0);
  const downloadLabel = playlist
    ? (selectedIds.length === 0
        ? 'Select videos'
        : mode === 'video'
          ? `Download ${selectedIds.length} ${selectedIds.length === 1 ? 'video' : 'videos'}`
          : `Download ${selectedIds.length} ${selectedAudio.ext.toUpperCase()}`)
    : mode === 'video'
      ? (selectedHeightNum && selectedHeightNum < 8640
          ? `Download ${selectedHeightNum >= 2160 ? '4K' : `${selectedHeightNum}p`} MP4`
          : 'Download video')
      : (selectedAudio.ext === 'm4a' ? 'Download M4A' : 'Download MP3');

  const phasePrefix = queueRunning && queueProgress.total > 0
    ? `${queueProgress.current}/${queueProgress.total} · `
    : '';
  const phase = `${phasePrefix}${job?.phase || (starting ? 'Starting download' : '')}`;
  const speed = job?.speed > 0 ? ` · ${(job.speed / 1024 / 1024).toFixed(1)} MB/s` : '';

  return (
    <form className="yt-form" onSubmit={download} aria-label="Download video, playlist, or audio">
      <div className="yt-field">
        <label htmlFor="yt-url-input">YouTube, Vimeo, or Instagram link</label>
        <div className="yt-link-field">
          <input
            id="yt-url-input"
            ref={input}
            name="url"
            type="text"
            inputMode="url"
            required
            maxLength={2048}
            placeholder="Paste a video, reel, or playlist link"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            disabled={busy || pasting}
            value={url}
            onPaste={handleInputPaste}
            onChange={(event) => changeUrl(event.target.value)}
            aria-describedby={error ? 'yt-error' : previewError ? 'yt-preview-error' : undefined}
          />
          <button className="yt-paste" type="button" onClick={paste} disabled={busy || pasting}>
            Paste
          </button>
        </div>
      </div>

      {previewState === 'loading' && (
        <p className="yt-preview-loading" role="status">
          {isPlaylistUrl ? 'Checking playlist videos...' : 'Checking link details...'}
        </p>
      )}

      {previewError && !error && (
        <p className="yt-preview-error" id="yt-preview-error" role="status">{previewError}</p>
      )}

      {preview && (
        <div className="yt-preview">
          <div className="yt-thumb" aria-hidden="true">
            {preview.thumbnail && !thumbFailed ? (
              <img
                src={preview.thumbnail}
                alt=""
                loading="eager"
                referrerPolicy="no-referrer"
                onError={() => setThumbFailed(true)}
              />
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <polygon points="8,5 19,12 8,19" />
              </svg>
            )}
          </div>
          <div className="yt-preview-meta">
            <p className="yt-preview-title">{preview.title || (previewPending ? 'Loading title...' : fallbackPreviewTitle)}</p>
            <p className="yt-preview-sub">{metaParts.join(' · ')}</p>
          </div>
        </div>
      )}

      {playlist && (
        <div className="yt-playlist">
          <div className="yt-preview">
            <div className="yt-thumb" aria-hidden="true">
              {playlistCover && !thumbFailed ? (
                <img
                  src={playlistCover}
                  alt=""
                  loading="eager"
                  referrerPolicy="no-referrer"
                  onError={() => setThumbFailed(true)}
                />
              ) : (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <polygon points="8,5 19,12 8,19" />
                </svg>
              )}
            </div>
            <div className="yt-preview-meta">
              <p className="yt-preview-title">{playlist.title}</p>
              <p className="yt-preview-sub">{playlistMeta}</p>
            </div>
          </div>

          <div className="yt-playlist-bar">
            <span>{selectedIds.length} of {playlist.videos.length} selected</span>
            <div className="yt-playlist-actions">
              <button
                type="button"
                className="yt-link-btn"
                disabled={busy || selectedIds.length === playlist.videos.length}
                onClick={() => setSelectedIds(playlist.videos.map((video) => video.id))}
              >
                Select all
              </button>
              <button
                type="button"
                className="yt-link-btn"
                disabled={busy || selectedIds.length === 0}
                onClick={() => setSelectedIds([])}
              >
                Clear
              </button>
            </div>
          </div>

          <ul className="yt-playlist-list" aria-label="Playlist videos">
            {playlist.videos.map((video) => {
              const checked = selectedIds.includes(video.id);
              const isActive = Boolean(
                active?.playlistVideoId === video.id && (starting || queueRunning || job?.state === 'working')
              );
              const status = itemStatuses[video.id];
              const pctText = isActive && displayed > 0 ? `${Math.round(displayed)}%` : '';
              return (
                <li
                  key={video.id}
                  ref={isActive ? activeRowRef : undefined}
                  className={`yt-playlist-item${isActive ? ' is-active' : ''}`}
                >
                  <label className="yt-playlist-label">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={busy}
                      onChange={() => toggleVideoSelection(video.id)}
                    />
                    <span className="yt-playlist-thumb" aria-hidden="true">
                      <img src={video.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" />
                    </span>
                    <span className="yt-playlist-info">
                      <span className="yt-playlist-title">{video.title}</span>
                      {formatDuration(video.duration) && (
                        <span className="yt-playlist-duration">{formatDuration(video.duration)}</span>
                      )}
                    </span>
                    {(isActive || status) && (
                      <span className={`yt-playlist-status${isActive ? ' is-active' : ''}`}>
                        {isActive ? (
                          <>
                            <span className="yt-downloading-now">
                              <span>downloading now</span>
                              <span className="yt-wave-dots" aria-hidden="true">
                                <span>.</span><span>.</span><span>.</span>
                              </span>
                            </span>
                            {pctText && <span className="yt-playlist-pct">{pctText}</span>}
                          </>
                        ) : (
                          <span>{status}</span>
                        )}
                      </span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="yt-options">
        <div className="yt-mode-group" role="group" aria-label="Download type">
          <button
            type="button"
            className="yt-mode-btn"
            aria-pressed={mode === 'video'}
            disabled={busy || pasting}
            onClick={() => { setMode('video'); setNotice(''); setError(''); }}
          >
            Video
          </button>
          <button
            type="button"
            className="yt-mode-btn"
            aria-pressed={mode === 'audio'}
            disabled={busy || pasting}
            onClick={() => { setMode('audio'); setNotice(''); setError(''); }}
          >
            Audio
          </button>
        </div>

        {mode === 'video' ? (
          <>
            {videoHeights.length > 0 && (
              <div className="native-select yt-select-wrap">
                <select
                  className="yt-select"
                  aria-label="Video quality"
                  disabled={busy || pasting}
                  value={height}
                  onChange={(event) => setHeight(event.target.value)}
                >
                  {videoHeights.map((h) => (
                    <option key={h} value={String(h)}>{formatHeightLabel(h)}</option>
                  ))}
                </select>
                <svg className="native-select__chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <path d="M4 6l4 4 4-4" />
                </svg>
              </div>
            )}
            <label className="yt-check">
              <input
                type="checkbox"
                checked={includeAudio}
                disabled={busy || pasting}
                onChange={(event) => setIncludeAudio(event.target.checked)}
              />
              <span>With sound</span>
            </label>
          </>
        ) : (
          <div className="native-select yt-select-wrap">
            <select
              className="yt-select"
              aria-label="Audio format and quality"
              disabled={busy || pasting}
              value={audioChoice}
              onChange={(event) => setAudioChoice(event.target.value)}
            >
              {AUDIO_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <svg className="native-select__chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <path d="M4 6l4 4 4-4" />
            </svg>
          </div>
        )}
      </div>

      <div className="yt-actions">
        <button
          className="yt-download"
          type="submit"
          disabled={busy || pasting || Boolean(preview?.isLive) || Boolean(playlist && selectedIds.length === 0)}
        >
          {downloadLabel}
        </button>
      </div>

      {(job && job.state !== 'cancelled' || starting) && (
        <div className="yt-progress">
          <div className="yt-progress-label">
            <span>{phase}{speed}</span>
          </div>
          <div className="yt-progress-row">
            <div
              className={`yt-progress-bar${starting || job?.state === 'working' ? ' is-working' : ''}`}
              role="progressbar"
              aria-label="Overall download preparation progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(displayed)}
            >
              <span className="yt-progress-fill" style={{ inlineSize: `${displayed}%` }} />
            </div>
            <span className="yt-progress-percent" aria-hidden="true">{`${displayed.toFixed(1)}%`}</span>
          </div>
          {(job?.state === 'working' || queueRunning) && (
            <div className="yt-cancel-row">
              <button
                className="yt-cancel"
                type="button"
                disabled={cancelling}
                onClick={cancel}
              >
                {cancelling ? 'Cancelling...' : 'Cancel'}
              </button>
            </div>
          )}
        </div>
      )}

      <p className="yt-status" role="status">{notice}</p>
      {job?.state === 'ready' && job?.savedToDownloads && job?.id && (
        <div className="yt-file-actions">
          <button type="button" className="yt-link-btn" onClick={() => openLocal('reveal')}>
            Open Downloads
          </button>
        </div>
      )}
      {error && <p className="yt-error" id="yt-error" role="alert">{error}</p>}
      {!busy && !playlist && job?.state === 'failed' && (
        <div className="yt-file-actions">
          <button type="button" className="yt-link-btn" onClick={retrySingle}>
            Retry download
          </button>
        </div>
      )}
      {!busy && playlist && failedPlaylistVideos.length > 0 && (
        <div className="yt-file-actions">
          <button type="button" className="yt-link-btn" onClick={retryFailed}>
            Retry failed ({failedPlaylistVideos.length})
          </button>
        </div>
      )}
    </form>
  );
}
