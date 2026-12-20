import React, { useEffect, useMemo, useRef, useState } from 'react';
import { parseSupportedMediaSource } from '../../lib/tools/mediaSource';
import '../../styles/native-select.css';
import '../../styles/youtube-downloader.css';

const STORAGE_KEY = 'abodid_active_media_download';
const AUDIO_OPTIONS = [
  { value: 'm4a', label: 'M4A · lossless copy', ext: 'm4a', bitrate: undefined },
  { value: 'mp3-vbr', label: 'MP3 · best quality (VBR)', ext: 'mp3', bitrate: undefined },
  { value: 'mp3-320', label: 'MP3 · 320 kbps', ext: 'mp3', bitrate: 320 },
  { value: 'mp3-192', label: 'MP3 · 192 kbps', ext: 'mp3', bitrate: 192 },
  { value: 'mp3-128', label: 'MP3 · 128 kbps', ext: 'mp3', bitrate: 128 },
];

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

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value <= 0) return '';
  if (value >= 1024 ** 3) return `~${(value / 1024 ** 3).toFixed(1)} GB`;
  if (value >= 1024 ** 2) return `~${Math.round(value / 1024 ** 2)} MB`;
  return `~${Math.max(1, Math.round(value / 1024))} KB`;
}

function formatHeightLabel(height) {
  if (height >= 2160) return `4K · ${height}p MP4`;
  if (height >= 1440) return `2K · ${height}p MP4`;
  if (height >= 1080) return `HD · ${height}p MP4`;
  return `${height}p MP4`;
}

function streamBytes(format, duration) {
  if (!format) return 0;
  const direct = Number(format.contentLength);
  if (direct > 0) return direct;
  const bitrate = Number(format.bitrate);
  if (bitrate > 0 && duration > 0) return (bitrate / 8) * duration;
  return 0;
}

function estimateSize(preview, mode, height, includeAudio, audioChoice) {
  if (!preview?.formats?.length) return 0;
  const duration = Number(preview.duration) || 0;
  const formats = preview.formats;
  if (mode === 'video') {
    const videos = formats.filter((f) => f.hasVideo && Number(f.height) === Number(height));
    const bestVideo = videos.sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0];
    let total = streamBytes(bestVideo, duration);
    if (includeAudio && bestVideo && !bestVideo.hasAudio) {
      const bestAudio = formats
        .filter((f) => !f.hasVideo && f.hasAudio)
        .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0];
      total += streamBytes(bestAudio, duration);
    }
    return total;
  }
  const option = AUDIO_OPTIONS.find((item) => item.value === audioChoice) || AUDIO_OPTIONS[0];
  if (option.ext === 'mp3' && option.bitrate && duration > 0) {
    return ((option.bitrate * 1000) / 8) * duration;
  }
  const m4aAudio = formats
    .filter((f) => !f.hasVideo && f.hasAudio && /mp4|m4a|aac/i.test(f.mimeType || ''))
    .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0];
  const anyAudio = formats
    .filter((f) => !f.hasVideo && f.hasAudio)
    .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0];
  return streamBytes(option.ext === 'm4a' ? m4aAudio || anyAudio : anyAudio, duration);
}

export default function YouTubeDownloader() {
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewState, setPreviewState] = useState('idle'); // idle | loading | ready | error
  const [previewError, setPreviewError] = useState('');
  const [thumbFailed, setThumbFailed] = useState(false);

  const [mode, setMode] = useState('video'); // video | audio
  const [height, setHeight] = useState('');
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
  const lastPreviewUrl = useRef('');
  const busy = starting || job?.state === 'working';

  const parsedSource = useMemo(() => parseSupportedMediaSource(url), [url]);

  const videoHeights = useMemo(() => {
    if (!preview?.formats?.length) return [];
    const unique = new Set();
    for (const format of preview.formats) {
      const value = Number(format.height);
      if (format.hasVideo && Number.isFinite(value) && value > 0) unique.add(value);
    }
    return [...unique].sort((a, b) => b - a);
  }, [preview]);

  const selectedAudio = useMemo(
    () => AUDIO_OPTIONS.find((item) => item.value === audioChoice) || AUDIO_OPTIONS[0],
    [audioChoice],
  );

  const estimatedLabel = useMemo(
    () => formatBytes(estimateSize(preview, mode, height, includeAudio, audioChoice)),
    [preview, mode, height, includeAudio, audioChoice],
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

  // Debounced metadata lookup; reuses cached yt-dlp JSON on download.
  useEffect(() => {
    const sourceUrl = parsedSource?.videoId ? parsedSource.sourceUrl : '';
    if (!sourceUrl) {
      lastPreviewUrl.current = '';
      setPreview(null);
      setPreviewState('idle');
      setPreviewError('');
      setThumbFailed(false);
      return;
    }
    if (sourceUrl === lastPreviewUrl.current && preview) return;
    if (busy) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setPreviewState('loading');
      setPreviewError('');
      setThumbFailed(false);
      try {
        const response = await fetch('/api/tools/yt-info', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: sourceUrl }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || result.type !== 'video' || !result.data) {
          throw new Error(result.error || 'Could not inspect this link.');
        }
        lastPreviewUrl.current = sourceUrl;
        setPreview(result.data);
        setPreviewState('ready');
        const heights = [...new Set(
          (result.data.formats || [])
            .filter((f) => f.hasVideo && Number(f.height) > 0)
            .map((f) => Number(f.height)),
        )].sort((a, b) => b - a);
        if (heights.length) setHeight(String(heights[0]));
        else setHeight('');
      } catch (err) {
        if (controller.signal.aborted || err.name === 'AbortError') return;
        setPreview(null);
        setPreviewState('error');
        setPreviewError(err.message || 'Could not inspect this link.');
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [parsedSource?.videoId, parsedSource?.sourceUrl, busy]);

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
        if (result.state === 'cancelled') {
          setCancelling(false);
          setNotice('Download cancelled.');
          remember(null);
          return;
        }
        if (result.state === 'failed') {
          setCancelling(false);
          setError(result.error || 'Download failed. Please try again.');
          return;
        }
        if (result.state === 'ready') {
          setCancelling(false);
          if (result.savedToDownloads) setNotice(`Saved to Downloads as ${result.filename}.`);
          else if (!delivered.current.has(active.id)) {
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
    const target = Number(job?.percent || 0);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      displayedRef.current = target;
      setDisplayed(target);
      return;
    }
    let frame;
    const initial = displayedRef.current;
    const start = performance.now();
    const animate = (now) => {
      const fraction = Math.min(1, (now - start) / 550);
      const value = initial + (target - initial) * (1 - (1 - fraction) ** 2);
      displayedRef.current = value;
      setDisplayed(value);
      if (fraction < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [job?.percent, job?.id]);

  function changeUrl(value) {
    setUrl(value);
    setError('');
    setNotice('');
    if (job?.state !== 'working') setJob(null);
  }

  async function paste() {
    if (busy || pasting) return;
    setPasting(true);
    setError('');
    setNotice('');
    try {
      const value = (await navigator.clipboard.readText()).trim();
      if (value) changeUrl(value);
      else setError('Copy a YouTube or Vimeo link first.');
    } catch {
      setError('Clipboard access is unavailable. Paste the link into the field.');
    } finally {
      setPasting(false);
      requestAnimationFrame(() => input.current?.focus());
    }
  }

  async function cancel() {
    if (!active?.id || cancelling || job?.state !== 'working') return;
    setCancelling(true);
    setNotice('Cancelling download...');
    try {
      await fetch(`/api/tools/yt-download?id=${active.id}`, { method: 'DELETE' });
    } catch {
      setCancelling(false);
      setError('Could not cancel right now.');
    }
  }

  async function download(event) {
    event.preventDefault();
    if (busy || pasting) return;
    const target = url.trim();
    setError('');
    setNotice('');
    if (!parseSupportedMediaSource(target)?.videoId) {
      setError('Enter a YouTube or Vimeo video link.');
      input.current?.focus();
      return;
    }
    if (preview?.isLive) {
      setError('Live video is not available for download.');
      return;
    }
    const payload = mode === 'video'
      ? {
          url: target,
          type: 'video',
          ext: 'mp4',
          height: height ? Number(height) : 8640,
          includeAudio,
        }
      : {
          url: target,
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
      const next = { id: result.id, type: mode, url: target, delivered: false };
      remember(next);
      setActive(next);
      setJob({
        id: result.id,
        type: mode,
        ext: payload.ext,
        state: 'working',
        phase: preview ? 'Using preview info' : 'Checking source',
        percent: 0,
        indeterminate: true,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  }

  const providerLabel = preview?.provider === 'vimeo' ? 'Vimeo' : 'YouTube';
  const durationLabel = formatDuration(preview?.duration);
  const compatLabel = mode === 'video'
    ? (includeAudio ? 'Quick Look ready' : 'Silent · Quick Look ready')
    : (selectedAudio.ext === 'm4a' ? 'No re-encoding' : 'Quick Look ready');

  const metaParts = [
    providerLabel,
    durationLabel,
    estimatedLabel,
    preview?.isLive ? 'Live stream (unavailable)' : compatLabel,
  ].filter(Boolean);

  const selectedHeightNum = Number(height) || videoHeights[0] || 0;
  const downloadLabel = mode === 'video'
    ? (selectedHeightNum
        ? `Download ${selectedHeightNum >= 2160 ? '4K' : `${selectedHeightNum}p`} MP4`
        : 'Download video')
    : (selectedAudio.ext === 'm4a' ? 'Download M4A' : 'Download MP3');

  const phase = job?.phase || (starting ? 'Starting download' : '');
  const speed = job?.speed > 0 ? ` · ${(job.speed / 1024 / 1024).toFixed(1)} MB/s` : '';

  return (
    <form className="yt-form" onSubmit={download} aria-label="Download video or audio">
      <div className="yt-field">
        <label htmlFor="yt-url-input">YouTube or Vimeo link</label>
        <div className="yt-link-field">
          <input
            id="yt-url-input"
            ref={input}
            name="url"
            type="url"
            required
            maxLength={2048}
            placeholder="Paste a video link"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            disabled={busy || pasting}
            value={url}
            onChange={(event) => changeUrl(event.target.value)}
            aria-describedby={error ? 'yt-error' : previewError ? 'yt-preview-error' : undefined}
          />
          <button className="yt-paste" type="button" onClick={paste} disabled={busy || pasting}>
            Paste
          </button>
        </div>
      </div>

      {previewState === 'loading' && (
        <p className="yt-preview-loading" role="status">Checking link details...</p>
      )}

      {previewState === 'error' && previewError && !error && (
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
            <p className="yt-preview-title">{preview.title || 'Untitled video'}</p>
            <p className="yt-preview-sub">{metaParts.join(' · ')}</p>
          </div>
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
          disabled={busy || pasting || Boolean(preview?.isLive)}
        >
          {downloadLabel}
        </button>
        {job?.state === 'working' && (
          <button
            className="yt-cancel"
            type="button"
            disabled={cancelling}
            onClick={cancel}
          >
            {cancelling ? 'Cancelling...' : 'Cancel'}
          </button>
        )}
      </div>

      {(job && job.state !== 'cancelled' || starting) && (
        <div className="yt-progress">
          <div className="yt-progress-label">
            <span>{phase}{speed}</span>
            <span aria-hidden="true">{job?.indeterminate || starting ? '—' : `${displayed.toFixed(1)}%`}</span>
          </div>
          <progress
            max="100"
            value={job?.indeterminate || starting ? undefined : displayed}
            aria-label="Overall download preparation progress"
          />
        </div>
      )}

      <p className="yt-status" role="status">{notice}</p>
      {error && <p className="yt-error" id="yt-error" role="alert">{error}</p>}
    </form>
  );
}
