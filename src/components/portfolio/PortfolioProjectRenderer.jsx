import { mediaKind } from "../../lib/media/uploadPolicy";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isExternalPortfolioHref, isVideoMediaUrl, normalizeCaseStudyConfig, normalizePortfolioHref, serializeFilters } from "../../lib/portfolio/schema";
import { getOptimizedImageSrcSet, getOptimizedImageUrl } from "../../lib/imageOptimization.js";
import UiIcon from "../ui/UiIcon.jsx";
import { resolveArrowIconName } from "../ui/icons.js";
import "../../styles/portfolio.css";
import "../../styles/portfolio-pop-editorial.css";
import "../../styles/portfolio-split-editorial.css";

function safeHref(value) {
  return normalizePortfolioHref(value);
}

const externalLinkProps = (href) => isExternalPortfolioHref(href)
  ? { target: "_blank", rel: "noopener noreferrer" }
  : {};

function OptimizedImage({ src, widths = [480, 800, 1200, 1600], quality = 76, sizes = "100vw", ...props }) {
  const fallbackWidth = Math.max(...widths);
  return (
    <img
      {...props}
      src={getOptimizedImageUrl(src, { width: fallbackWidth, quality })}
      srcSet={getOptimizedImageSrcSet(src, { widths, quality })}
      sizes={sizes}
    />
  );
}

function ResponsiveMediaImage({ media, src = media?.url, widths = [480, 800, 1200, 1600], quality = 76, sizes = "100vw", ...props }) {
  const variants = Object.values(media?.variants || {})
    .filter((variant) => variant?.url && Number(variant.width) > 0)
    .sort((first, second) => Number(first.width) - Number(second.width));
  if (!variants.length) return <OptimizedImage src={src} widths={widths} quality={quality} sizes={sizes} {...props} />;
  return (
    <img
      {...props}
      src={variants.at(-1)?.url || src}
      srcSet={variants.map((variant) => `${variant.url} ${variant.width}w`).join(", ")}
      sizes={sizes}
    />
  );
}

function PortfolioLightboxCover({ mediaList, onOpen, triggerRef }) {
  const cover = mediaList[0];
  if (!cover?.url) return null;
  return <figure className="portfolio-lightbox-cover">
    <div className="rp-case__media">
      <button type="button" ref={triggerRef} onClick={() => onOpen(0)} aria-label={`Open lightbox with ${mediaList.length} image${mediaList.length === 1 ? "" : "s"}`}>
        <ResponsiveMediaImage media={cover} src={cover.url} widths={[480, 800, 1200, 1600]} quality={76} sizes="(max-width: 760px) 100vw, 1200px" alt={cover.decorative ? "" : cover.alt || ""} loading="lazy" decoding="async" />
        <span className="portfolio-lightbox-count">{mediaList.length} image{mediaList.length === 1 ? "" : "s"}</span>
        <span className="portfolio-lightbox-open">Open lightbox <b aria-hidden="true">+</b></span>
      </button>
    </div>
    {(cover.caption || cover.credit) && (
      <figcaption className="rp-case__showcase-caption">
        <span className="rp-case__caption-text">
          {cover.caption}{cover.caption && cover.credit ? " " : ""}{cover.credit && <span>Credit: {cover.credit}</span>}
        </span>
      </figcaption>
    )}
  </figure>;
}


function ProjectCoverImage({ project }) {
  return (
    <ResponsiveMediaImage
      media={project.coverMedia}
      src={project.coverMedia?.url || project.coverUrl}
      widths={[480, 800, 1200, 1600]}
      quality={74}
      sizes="(max-width: 760px) 100vw, 1200px"
      alt={project.coverAlt || ""}
      loading="lazy"
      decoding="async"
      width="1600"
      height="900"
      style={{ objectPosition: `${project.coverFocalX ?? 50}% ${project.coverFocalY ?? 50}%` }}
    />
  );
}

function ProjectCoverMedia({ project }) {
  const source = project.coverMedia?.url || project.coverUrl;
  if (!source) return null;
  if (isVideoMediaUrl(source)) {
    return <video
      key={source}
      ref={(el) => {
        if (el) {
          el.muted = true;
          el.play().catch(() => {});
        }
      }}
      src={source}
      aria-label={project.coverAlt || `${project.title} project cover`}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      style={{ objectPosition: `${project.coverFocalX ?? 50}% ${project.coverFocalY ?? 50}%` }}
    />;
  }
  return <ProjectCoverImage project={project} />;
}

function inlineMarkup(text = "") {
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  return String(text).split(pattern).filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const href = safeHref(link[2]);
      return href ? <a key={index} href={href} {...externalLinkProps(href)}>{link[1]}</a> : link[1];
    }
    return part;
  });
}

function RichText({ text = "" }) {
  const blocks = String(text).split(/\n\s*\n/).filter(Boolean);
  return blocks.map((block, index) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const isUnordered = lines.length > 0 && lines.every((l) => /^[-*•]\s+/.test(l));
    const isOrdered = lines.length > 0 && lines.every((l) => /^\d+\.\s+/.test(l));

    if (isUnordered) {
      return (
        <ul key={index}>
          {lines.map((line, liIdx) => (
            <li key={liIdx}>{inlineMarkup(line.replace(/^[-*•]\s+/, ""))}</li>
          ))}
        </ul>
      );
    }
    if (isOrdered) {
      return (
        <ol key={index}>
          {lines.map((line, liIdx) => (
            <li key={liIdx}>{inlineMarkup(line.replace(/^\d+\.\s+/, ""))}</li>
          ))}
        </ol>
      );
    }
    return <p key={index}>{inlineMarkup(block.replace(/\n/g, " "))}</p>;
  });
}

function ExternalProjectLink({ href, label, className = "" }) {
  if (!href) return null;
  const iconName = resolveArrowIconName({ href });
  return <a className={`portfolio-external-link ${className}`.trim()} href={href} {...externalLinkProps(href)}>
    <span>{label || "Open link"}</span><UiIcon name={iconName} className="link-destination-arrow" />
  </a>;
}

function parseVideo(value) {
  const href = safeHref(value);
  if (!href) return null;
  try {
    const url = new URL(href);
    if (url.hostname.includes("youtu.be")) {
      const id = url.pathname.slice(1).split("?")[0];
      return { provider: "youtube", id, embedSrc: `https://www.youtube-nocookie.com/embed/${id}?iv_load_policy=3&modestbranding=1&playsinline=1&rel=0&enablejsapi=1`, poster: `https://img.youtube.com/vi/${id}/maxresdefault.jpg` };
    }
    if (url.hostname.includes("youtube.com")) {
      const id = url.searchParams.get("v") || url.pathname.split("/").pop();
      if (!id) return null;
      return { provider: "youtube", id, embedSrc: `https://www.youtube-nocookie.com/embed/${id}?iv_load_policy=3&modestbranding=1&playsinline=1&rel=0&enablejsapi=1`, poster: `https://img.youtube.com/vi/${id}/maxresdefault.jpg` };
    }
    if (url.hostname.includes("vimeo.com")) {
      const id = url.pathname.split("/").filter(Boolean).pop();
      if (!id) return null;
      return { provider: "vimeo", id, embedSrc: `https://player.vimeo.com/video/${id}?loop=false&byline=false&portrait=false&title=false&speed=true&transparent=0&gesture=media`, poster: null };
    }
  } catch {
    return null;
  }
  return null;
}


function VideoModal({ video, onClose }) {
  const playerRef = useRef(null);
  const plyrRef = useRef(null);
  const iframeRef = useRef(null);

  const destroy = useCallback(() => {
    if (plyrRef.current) {
      try { plyrRef.current.stop(); } catch {}
      try { plyrRef.current.destroy(); } catch {}
      plyrRef.current = null;
    }
    if (iframeRef.current) iframeRef.current.src = "";
  }, []);

  const handleClose = useCallback(() => {
    destroy();
    document.body.style.overflow = "";
    onClose();
  }, [destroy, onClose]);

  useEffect(() => {
    document.body.style.overflow = "hidden";

    const initPlyr = () => {
      if (!playerRef.current || plyrRef.current) return;
      /* global Plyr */
      plyrRef.current = new Plyr(playerRef.current, {
        controls: ["play-large", "play", "progress", "current-time", "mute", "volume", "fullscreen"],
        hideControls: true,
        resetOnEnd: true,
        youtube: { noCookie: true, rel: 0, showinfo: 0, iv_load_policy: 3, modestbranding: 1 },
        vimeo: { byline: false, portrait: false, title: false, speed: true, transparent: false },
      });
      plyrRef.current.on("ready", () => { try { plyrRef.current.play(); } catch {} });
    };

    if (typeof Plyr !== "undefined") {
      initPlyr();
    } else {
      // Load Plyr CSS if not already present
      if (!document.querySelector("link[href*='plyr']")) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "https://cdn.plyr.io/3.7.8/plyr.css";
        document.head.appendChild(link);
      }
      // Load Plyr JS
      if (!document.querySelector("script[src*='plyr']")) {
        const script = document.createElement("script");
        script.src = "https://cdn.plyr.io/3.7.8/plyr.polyfilled.js";
        script.onload = initPlyr;
        document.head.appendChild(script);
      } else {
        // Script tag exists but Plyr not yet defined — wait
        const poll = setInterval(() => {
          if (typeof Plyr !== "undefined") { clearInterval(poll); initPlyr(); }
        }, 80);
      }
    }

    const onKey = (event) => { if (event.key === "Escape") handleClose(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      destroy();
      document.body.style.overflow = "";
    };
  }, [destroy, handleClose]);

  return (
    <div className="pf-video-modal" role="dialog" aria-modal="true" aria-label="Video player" onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}>
      <div className="pf-video-wrapper">
        <div className="pf-video-topbar">
          <button type="button" className="pf-video-close" onClick={handleClose} aria-label="Close video">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="pf-video-container">
          <div className="plyr__video-embed" ref={playerRef}>
            <iframe ref={iframeRef} src={video.embedSrc} allowFullScreen allow="autoplay; fullscreen; picture-in-picture" title="Project video" />
          </div>
        </div>
      </div>
    </div>
  );
}

function VideoEmbed({ content }) {
  const [open, setOpen] = useState(false);
  const [vimeoPoster, setVimeoPoster] = useState(null);
  const video = useMemo(() => parseVideo(content.url), [content.url]);

  // Fetch Vimeo thumbnail via oEmbed
  useEffect(() => {
    if (video?.provider !== "vimeo" || !video.id) return;
    fetch(`https://vimeo.com/api/oembed.json?url=https://vimeo.com/${video.id}&width=1280`)
      .then((res) => res.json())
      .then((data) => { if (data.thumbnail_url) setVimeoPoster(data.thumbnail_url); })
      .catch(() => {});
  }, [video]);

  if (!video) return null;
  const poster = video.provider === "vimeo" ? vimeoPoster : video.poster;

  return (
    <>
      <figure className="pf-video-figure">
        <div className="rp-case__media">
          <button type="button" className="pf-video-thumb" onClick={() => setOpen(true)} aria-label={`Play video${content.caption ? `: ${content.caption}` : ""}`}>
            {poster && <OptimizedImage
              src={poster}
              widths={[480, 800, 1200]}
              quality={74}
              sizes="(max-width: 760px) 100vw, 960px"
              alt=""
              className="pf-video-poster"
              loading="lazy"
              decoding="async"
              width="1280"
              height="720"
            />}
            {!poster && <div className="pf-video-poster pf-video-poster--empty" />}
            <span className="pf-play-btn" aria-hidden="true">
              <svg viewBox="0 0 60 60" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="30" cy="30" r="29" stroke="white" strokeOpacity="0.5" strokeWidth="1"/><path d="M24 20.5L42 30L24 39.5V20.5Z" fill="white"/></svg>
            </span>
          </button>
        </div>
        {content.caption && (
          <figcaption className="rp-case__showcase-caption">
            <span className="rp-case__caption-text">{content.caption}</span>
          </figcaption>
        )}
      </figure>
      {open && <VideoModal video={video} onClose={() => setOpen(false)} />}
    </>
  );
}

function ImageFigure({ media, fit = "cover", onOpen, index, triggerRef, onImageLoad }) {
  if (!media?.url) return null;
  const kind = mediaKind(media);
  if (kind === "audio" || kind === "document") {
    const href = safeHref(media.url);
    if (!href) return null;
    const name = media.originalFilename || media.name || "Open document";
    return (
      <figure className="portfolio-media-figure">
        {kind === "audio"
          ? <audio src={href} controls preload="metadata" aria-label={media.caption || name} />
          : <a href={href} {...externalLinkProps(href)}>{name}</a>}
        {(media.caption || media.credit) && (
          <figcaption className="rp-case__showcase-caption">
            <span className="rp-case__caption-text">{media.caption}{media.caption && media.credit ? " " : ""}{media.credit}</span>
          </figcaption>
        )}
      </figure>
    );
  }
  const style = { objectPosition: `${media.focalX ?? 50}% ${media.focalY ?? 50}%`, objectFit: fit };
  const image = (
    <ResponsiveMediaImage
      media={media}
      src={media.url}
      widths={[480, 800, 1200, 1600]}
      quality={76}
      sizes="(max-width: 760px) 100vw, 1200px"
      alt={media.decorative ? "" : media.alt || ""}
      loading="lazy"
      decoding="async"
      onLoad={onImageLoad}
      width={media.width || undefined}
      height={media.height || undefined}
      style={style}
    />
  );
  const canOpenLightbox = Boolean(onOpen) && kind !== "video";
  return (
    <figure className="portfolio-media-figure">
      <div className="rp-case__media">
        {canOpenLightbox ? (
          <button
            ref={triggerRef}
            type="button"
            className="portfolio-media-button"
            onClick={() => onOpen(index)}
            aria-label={`View ${media.alt || "image"} in lightbox`}
          >
            {image}
            <span className="portfolio-media-zoom" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7" />
                <line x1="20" y1="20" x2="16.2" y2="16.2" />
                <line x1="11" y1="8" x2="11" y2="14" />
                <line x1="8" y1="11" x2="14" y2="11" />
              </svg>
            </span>
          </button>
        ) : image}
      </div>
      {(media.caption || media.credit) && (
        <figcaption className="rp-case__showcase-caption">
          <span className="rp-case__caption-text">
            {media.caption}{media.caption && media.credit ? " " : ""}{media.credit && <span>Credit: {media.credit}</span>}
          </span>
        </figcaption>
      )}
    </figure>
  );
}

function lightboxFilename(item) {
  const explicit = item?.originalFilename || item?.filename || item?.name;
  if (explicit) return String(explicit);
  const path = String(item?.url || item?.storagePath || "").split(/[?#]/)[0];
  const base = path.split("/").filter(Boolean).pop() || "";
  if (!base) return "";
  try { return decodeURIComponent(base); }
  catch { return base; }
}

function Lightbox({ media, index, onIndex, onClose, title = "" }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const thumbRefs = useRef([]);
  const dragRef = useRef(null);
  const didPanRef = useRef(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);

  const hasSiblings = media.length > 1;
  const current = media[index] || {};
  const filename = useMemo(() => lightboxFilename(current), [current]);

  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
    dragRef.current = null;
  }, []);

  const toggleZoom = useCallback(() => {
    setZoom((prev) => {
      if (prev > 1) {
        setPan({ x: 0, y: 0 });
        return 1;
      }
      return 2;
    });
  }, []);

  const goNext = useCallback(() => {
    if (!hasSiblings) return;
    onIndex((index + 1) % media.length);
  }, [hasSiblings, index, media.length, onIndex]);

  const goPrev = useCallback(() => {
    if (!hasSiblings) return;
    onIndex((index - 1 + media.length) % media.length);
  }, [hasSiblings, index, media.length, onIndex]);

  const handleClose = useCallback(() => {
    if (typeof document !== "undefined" && document.fullscreenElement === dialogRef.current) {
      document.exitFullscreen?.().catch(() => {});
    }
    onClose();
  }, [onClose]);

  const toggleFullscreen = useCallback(() => {
    const node = dialogRef.current;
    if (!node || typeof document === "undefined") return;
    if (document.fullscreenElement === node) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      node.requestFullscreen?.().catch(() => {});
    }
  }, []);

  // Reset zoom/pan whenever the active image changes and keep active thumbnail visible.
  useEffect(() => {
    resetZoom();
    thumbRefs.current[index]?.scrollIntoView?.({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [index, resetZoom]);

  // Track browser fullscreen capability and state.
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    setCanFullscreen(Boolean(document.fullscreenEnabled && dialogRef.current?.requestFullscreen));
    const onFullscreenChange = () => setIsFullscreen(document.fullscreenElement === dialogRef.current);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // Lock page scroll and focus the close button when opening.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Keyboard shortcuts and focus trap.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") {
        if (showInfo) { setShowInfo(false); return; }
        if (zoom > 1) { resetZoom(); return; }
        handleClose();
        return;
      }
      if (event.key === "ArrowRight") { goNext(); return; }
      if (event.key === "ArrowLeft") { goPrev(); return; }
      if (event.key === "+" || event.key === "=") { setZoom(2); return; }
      if (event.key === "-" || event.key === "0") { resetZoom(); return; }
      if (event.key.toLowerCase() === "i" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        setShowInfo((open) => !open);
        return;
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusable = [...dialogRef.current.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")]
          .filter((el) => !el.disabled && el.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, handleClose, resetZoom, showInfo, zoom]);

  const handlePointerDown = (event) => {
    if (event.button !== 0 || event.target.closest("button, a, .lightbox-info-panel")) return;
    didPanRef.current = false;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    if (zoom > 1) {
      setIsDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
  };

  const handlePointerMove = (event) => {
    const state = dragRef.current;
    if (!state || zoom <= 1) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) didPanRef.current = true;
    const maxOffsetX = Math.max(240, window.innerWidth * 0.45);
    const maxOffsetY = Math.max(180, window.innerHeight * 0.4);
    setPan({
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, state.originX + dx)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, state.originY + dy)),
    });
  };

  const handlePointerUp = (event) => {
    const state = dragRef.current;
    if (!state) return;
    if (zoom > 1) {
      setIsDragging(false);
      event.currentTarget.releasePointerCapture?.(state.pointerId);
    } else if (hasSiblings) {
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) goNext();
        else goPrev();
      }
    }
    dragRef.current = null;
  };

  const handleBackdropClick = (event) => {
    if (didPanRef.current) { didPanRef.current = false; return; }
    if (zoom > 1) return;
    if (event.target === event.currentTarget) handleClose();
  };

  const captionText = current.caption || current.alt || "";
  const hasDetails = Boolean(current.caption || current.alt || current.credit || (current.width && current.height) || filename);

  return (
    <div
      className={`portfolio-lightbox${isFullscreen ? " is-fullscreen" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title ? `${title} image gallery` : "Image gallery"}
      ref={dialogRef}
    >
      <header className="lightbox-topbar">
        <div className="lightbox-heading">
          {title && <span className="lightbox-title">{title}</span>}
          <span className="lightbox-counter" aria-live="polite">{index + 1} / {media.length}</span>
        </div>
        <div className="lightbox-actions">
          <button
            type="button"
            className={`lightbox-icon-btn${zoom > 1 ? " is-active" : ""}`}
            onClick={toggleZoom}
            aria-pressed={zoom > 1}
            aria-label={zoom > 1 ? "Zoom out" : "Zoom in"}
            title={zoom > 1 ? "Zoom out (−)" : "Zoom in (+)"}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.2" y2="16.2" />
              <line x1="8" y1="11" x2="14" y2="11" />
              {zoom <= 1 && <line x1="11" y1="8" x2="11" y2="14" />}
            </svg>
          </button>
          <button
            type="button"
            className={`lightbox-icon-btn${showInfo ? " is-active" : ""}`}
            onClick={() => setShowInfo((open) => !open)}
            aria-pressed={showInfo}
            aria-expanded={showInfo}
            aria-label={showInfo ? "Hide image details" : "Show image details"}
            title="Image details (i)"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8.2" x2="12.01" y2="8.2" />
            </svg>
          </button>
          {canFullscreen && (
            <button
              type="button"
              className={`lightbox-icon-btn${isFullscreen ? " is-active" : ""}`}
              onClick={toggleFullscreen}
              aria-pressed={isFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="4 14 10 14 10 20" />
                  <polyline points="20 10 14 10 14 4" />
                  <line x1="14" y1="10" x2="21" y2="3" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              )}
            </button>
          )}
          <button
            ref={closeRef}
            type="button"
            className="lightbox-icon-btn lightbox-close"
            onClick={handleClose}
            aria-label="Close image gallery"
            title="Close (Esc)"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </header>

      {showInfo && (
        <aside className="lightbox-info-panel" aria-label="Image details">
          <div className="lightbox-info-header">
            <strong>Image details</strong>
            <span>{index + 1} of {media.length}</span>
          </div>
          {hasDetails ? (
            <dl className="lightbox-info-list">
              {current.caption && <div><dt>Caption</dt><dd>{current.caption}</dd></div>}
              {current.alt && current.alt !== current.caption && <div><dt>Alt text</dt><dd>{current.alt}</dd></div>}
              {current.credit && <div><dt>Credit</dt><dd>{current.credit}</dd></div>}
              {current.width && current.height && <div><dt>Dimensions</dt><dd>{current.width} × {current.height} px</dd></div>}
              {filename && <div><dt>File</dt><dd>{filename}</dd></div>}
            </dl>
          ) : (
            <p className="lightbox-info-empty">No additional metadata for this image.</p>
          )}
        </aside>
      )}

      <div
        className="lightbox-stage"
        onClick={handleBackdropClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {hasSiblings && (
          <button
            type="button"
            className="lightbox-nav lightbox-prev"
            onClick={(event) => { event.stopPropagation(); goPrev(); }}
            aria-label="Previous image"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        )}
        <figure className="lightbox-figure" onClick={handleBackdropClick}>
          <div
            className={`lightbox-media-frame${zoom > 1 ? " is-zoomed" : ""}${isDragging ? " is-dragging" : ""}`}
            onClick={handleBackdropClick}
          >
            <ResponsiveMediaImage
              media={current}
              src={current.url}
              widths={[800, 1200, 1600, 2000]}
              quality={86}
              sizes="100vw"
              alt={current.decorative ? "" : current.alt || ""}
              decoding="async"
              draggable={false}
              onDoubleClick={(event) => { event.stopPropagation(); toggleZoom(); }}
              style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` }}
            />
          </div>
          {(captionText || current.credit) && (
            <figcaption className="lightbox-caption">
              {captionText}
              {current.credit && (
                <span className="lightbox-credit">
                  {captionText ? " · " : ""}Credit: {current.credit}
                </span>
              )}
            </figcaption>
          )}
        </figure>
        {hasSiblings && (
          <button
            type="button"
            className="lightbox-nav lightbox-next"
            onClick={(event) => { event.stopPropagation(); goNext(); }}
            aria-label="Next image"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        )}
      </div>

      {hasSiblings && (
        <nav className="lightbox-thumbbar" aria-label="Gallery thumbnails">
          <div className="lightbox-thumbs">
            {media.map((item, thumbIndex) => {
              const isActive = thumbIndex === index;
              return (
                <button
                  key={item.id || item.url || thumbIndex}
                  ref={(node) => { thumbRefs.current[thumbIndex] = node; }}
                  type="button"
                  className={`lightbox-thumb${isActive ? " is-active" : ""}`}
                  aria-current={isActive ? "true" : undefined}
                  aria-label={`View image ${thumbIndex + 1} of ${media.length}`}
                  onClick={() => onIndex(thumbIndex)}
                >
                  <ResponsiveMediaImage
                    media={item}
                    src={item.url}
                    widths={[160, 240, 320]}
                    quality={72}
                    sizes="96px"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

function Block({ block, projectTitle = "" }) {
  if (!block || block.visible === false) return null;
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const triggerRefs = useRef([]);
  const { content = {}, settings = {} } = block;
  const width = settings.width || "standard";
  const spacing = settings.spacing || "default";
  const className = `portfolio-block portfolio-block-${block.blockType} width-${width} spacing-${spacing} align-${settings.alignment || "left"}`;
  const mediaList = (Array.isArray(content.media) ? content.media : content.media ? [content.media] : [])
    .filter((item) => item && typeof item === "object" && (item.url || item.src));
  const openLightbox = (index) => { setLightboxIndex(index); };
  const closeLightbox = () => {
    const prior = lightboxIndex;
    setLightboxIndex(null);
    window.requestAnimationFrame(() => {
      (triggerRefs.current[prior] || triggerRefs.current[0])?.focus?.();
    });
  };

  let body = null;
  switch (block.blockType) {
    case "body_text":
    case "text":
    case "rich_text":
    case "paragraph": {
      const text = String(content.text || content.body || content.content || "").trim();
      if (!text) return null;
      body = <div className="portfolio-rich-text"><RichText text={text} /></div>;
      break;
    }
    case "heading": {
      const text = String(content.text || content.heading || content.title || "").trim();
      if (!text) return null;
      const Tag = Number(content.level) === 3 ? "h3" : "h2";
      const kicker = content.kicker || content.eyebrow || settings.kicker;
      body = (
        <div className="portfolio-heading-group">
          {kicker && <span className="portfolio-section-kicker">{kicker}</span>}
          <Tag>{text}</Tag>
        </div>
      );
      break;
    }
    case "section":
    case "content_block":
    case "editorial_block": {
      const title = String(content.title || content.heading || "").trim();
      const kicker = String(content.kicker || content.eyebrow || "").trim();
      const text = String(content.text || content.body || content.content || "").trim();
      const items = Array.isArray(content.items || content.bullets || content.list)
        ? (content.items || content.bullets || content.list).filter(Boolean)
        : [];
      if (!title && !text && items.length === 0) return null;
      const Tag = Number(content.level) === 3 ? "h3" : "h2";
      body = (
        <div className="portfolio-editorial-section">
          {kicker && <span className="portfolio-section-kicker">{kicker}</span>}
          {title && <Tag>{title}</Tag>}
          {text && <div className="portfolio-rich-text"><RichText text={text} /></div>}
          {items.length > 0 && (
            <ul className="portfolio-editorial-list">
              {items.map((item, idx) => (
                <li key={idx}>
                  {typeof item === "string" ? inlineMarkup(item) : (
                    <>
                      {item.title && <strong>{item.title} </strong>}
                      {item.text && inlineMarkup(item.text)}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      );
      break;
    }
    case "process":
    case "list":
    case "bullets": {
      const title = String(content.title || content.heading || "").trim();
      const kicker = String(content.kicker || content.eyebrow || "").trim();
      const items = (Array.isArray(content.items || content.bullets || content.list)
        ? (content.items || content.bullets || content.list)
        : String(content.text || "").split("\n")
      ).map((l) => typeof l === "string" ? l.trim() : l).filter(Boolean);
      if (items.length === 0 && !title) return null;
      body = (
        <div className="portfolio-list-block">
          {kicker && <span className="portfolio-section-kicker">{kicker}</span>}
          {title && <h2>{title}</h2>}
          {items.length > 0 && (
            <ul className="portfolio-editorial-list">
              {items.map((item, idx) => (
                <li key={idx}>{typeof item === "string" ? inlineMarkup(item) : inlineMarkup(item.text || item.title || "")}</li>
              ))}
            </ul>
          )}
        </div>
      );
      break;
    }
    case "two_columns": {
      const columns = Array.isArray(content.columns) ? content.columns.slice(0, 2) : [];
      const gap = Math.min(96, Math.max(0, Number(settings.columnGap) || 32));
      const hasAnyContent = columns.some((col) => {
        if (!col) return false;
        if (col.heading || col.text || col.linkText || col.linkUrl) return true;
        if (Array.isArray(col.items) && col.items.length > 0) return true;
        return false;
      });
      if (!hasAnyContent) return null;
      body = <div className="portfolio-two-columns" style={{ "--portfolio-column-gap": `${gap}px` }}>
        {Array.from({ length: 2 }, (_, index) => {
          const column = columns[index] || {};
          const legacyItems = [
            column.heading ? { type: "heading", text: column.heading } : null,
            column.text ? { type: "text", text: column.text } : null,
            column.linkText || column.linkUrl ? { type: "link", text: column.linkText, url: column.linkUrl } : null,
          ].filter(Boolean);
          const items = Array.isArray(column.items) ? column.items : legacyItems;
          if (items.length === 0) return null;
          return <article className="portfolio-two-column" key={column.id || index}>
            {items.map((item, itemIndex) => {
              const href = safeHref(item.url || item.linkUrl);
              if (item.type === "heading" && item.text) return <h3 key={item.id || itemIndex}>{item.text}</h3>;
              if (item.type === "text" && item.text) return <div className="portfolio-rich-text" key={item.id || itemIndex}><RichText text={item.text} /></div>;
              if (item.type === "image" && href) return <ImageFigure key={item.id || itemIndex} media={{ url: href, alt: item.alt, caption: item.caption }} fit="cover" />;
              if (item.type === "button" && href) return <a className="portfolio-cta portfolio-column-button" key={item.id || itemIndex} href={href} {...externalLinkProps(href)}><span>{item.label || "Open link"}</span><UiIcon name={resolveArrowIconName({ href })} className="link-destination-arrow" /></a>;
              if (["link", "external_link"].includes(item.type) && href && item.text) return <ExternalProjectLink className="is-column-link" key={item.id || itemIndex} href={href} label={item.text} />;
              return null;
            })}
          </article>;
        })}
      </div>;
      break;
    }
    case "quotation":
    case "quote": {
      const quote = String(content.quote || content.text || "").trim();
      if (!quote) return null;
      body = <blockquote className="portfolio-editorial-quote"><p>{quote}</p>{content.attribution && <cite>{content.attribution}</cite>}</blockquote>;
      break;
    }
    case "highlight":
    case "callout":
    case "note": {
      const text = String(content.text || content.quote || content.content || "").trim();
      const title = String(content.title || content.heading || "").trim();
      if (!text && !title) return null;
      body = (
        <aside className="portfolio-highlight">
          {title && <span className="portfolio-section-kicker portfolio-highlight__kicker">{title}</span>}
          {text && <p className="portfolio-highlight__text">{inlineMarkup(text)}</p>}
        </aside>
      );
      break;
    }
    case "testimonial": {
      const quote = String(content.quote || content.text || "").trim();
      if (!quote) return null;
      const heading = String(content.heading || "").trim() || "Testimonial";
      const linkHref = safeHref(content.link);
      body = (
        <div className="portfolio-contextual-block">
          <span className="portfolio-section-kicker portfolio-meta-kicker">{heading}</span>
          <blockquote className="portfolio-testimonial">
            <p>{quote}</p>
            {(content.name || content.role) && (
              <cite>
                {linkHref && content.name
                  ? <a href={linkHref} {...externalLinkProps(linkHref)}>{content.name}</a>
                  : content.name}
                {content.name && content.role ? `, ${content.role}` : content.role}
              </cite>
            )}
          </blockquote>
        </div>
      );
      break;
    }
    case "outcome": {
      const text = String(content.text || "").trim();
      const heading = String(content.heading || "").trim() || "Outcome";
      if (!text && !String(content.heading || "").trim()) return null;
      body = (
        <div className="portfolio-outcome-block">
          <span className="portfolio-section-kicker portfolio-meta-kicker">{heading}</span>
          {text && <div className="portfolio-rich-text"><RichText text={text} /></div>}
        </div>
      );
      break;
    }
    case "collaborator": {
      const name = String(content.name || "").trim();
      if (!name) return null;
      const heading = String(content.heading || "").trim() || "Collaborator";
      body = (
        <MetaBlockGroup
          blockType="collaborator"
          heading={heading}
          blocks={[block]}
        />
      );
      break;
    }
    case "organisation": {
      const name = String(content.name || "").trim();
      if (!name) return null;
      const heading = String(content.heading || "").trim() || "Organisation";
      body = (
        <MetaBlockGroup
          blockType="organisation"
          heading={heading}
          blocks={[block]}
        />
      );
      break;
    }
    case "single_image": {
      if (mediaList.length === 0) return null;
      body = (
        <ImageFigure
          media={mediaList[0]}
          fit={settings.mediaFit}
          onOpen={openLightbox}
          index={0}
          triggerRef={(node) => { triggerRefs.current[0] = node; }}
        />
      );
      break;
    }
    case "image_gallery":
    case "image_grid": {
      if (mediaList.length === 0) return null;
      const rawMode = settings.displayMode || (block.blockType === "image_gallery" || settings.lightbox === true ? "lightbox" : "grid");
      const displayMode = rawMode === "lightbox" ? "lightbox" : "grid";
      if (displayMode === "lightbox") {
        body = <PortfolioLightboxCover mediaList={mediaList} onOpen={openLightbox} triggerRef={(node) => { triggerRefs.current[0] = node; }} />;
      } else {
        body = (
          <div className={`portfolio-image-grid columns-${Math.min(3, Math.max(1, Number(settings.columns) || 2))}`}>
            {mediaList.map((media, index) => (
              <div key={media.id || media.url || index}>
                <ImageFigure
                  media={media}
                  fit={settings.mediaFit}
                  onOpen={openLightbox}
                  index={index}
                  triggerRef={(node) => { triggerRefs.current[index] = node; }}
                />
              </div>
            ))}
          </div>
        );
      }
      break;
    }
    case "video_embed": {
      if (!content.url && !content.embedUrl && !content.src) return null;
      body = <VideoEmbed content={content} />;
      break;
    }
    case "media_text": {
      const text = String(content.text || "").trim();
      if (mediaList.length === 0 && !text) return null;
      body = (
        <div className={`portfolio-media-text media-${content.mediaPosition || "left"}`}>
          {mediaList[0] && <ImageFigure media={mediaList[0]} fit={settings.mediaFit} />}
          {text && <div className="portfolio-rich-text"><RichText text={text} /></div>}
        </div>
      );
      break;
    }
    case "external_link": {
      const href = safeHref(content.url);
      if (!href) return null;
      const heading = String(content.heading || "").trim() || "External link";
      body = (
        <MetaBlockGroup
          blockType="external_link"
          heading={heading}
          blocks={[block]}
        />
      );
      break;
    }
    case "link": {
      const href = safeHref(content.url);
      const text = String(content.text || content.label || "").trim();
      if (!href || !text) return null;
      body = <a className="portfolio-text-link" href={href} {...externalLinkProps(href)}><span className="ui-text-link__label">{text}</span><UiIcon name={resolveArrowIconName({ href })} className="link-destination-arrow" /></a>;
      break;
    }
    case "divider": body = <hr className="portfolio-divider" />; break;
    case "spacer": {
      const height = Math.min(480, Math.max(0, Number(content.height) || 0));
      if (height <= 0) return null;
      body = <div className="portfolio-spacer" style={{ height: `${height}px` }} aria-hidden="true" />;
      break;
    }
    default: body = null;
  }

  if (!body) return null;

  return (
    <section className={className}>
      {body}
      {lightboxIndex !== null && mediaList.length > 0 && (
        <Lightbox
          media={mediaList}
          index={lightboxIndex}
          onIndex={setLightboxIndex}
          onClose={closeLightbox}
          title={projectTitle}
        />
      )}
    </section>
  );
}

function getExperimentUrl(p) {
  const authoredLink = (p.blocks || []).find((block) =>
    block.visible !== false && ["external_link", "link"].includes(block.blockType) &&
    safeHref(block.content?.url || block.content?.href)
  );
  if (authoredLink) return safeHref(authoredLink.content.url || authoredLink.content.href);
  if (p.experimentUrl) return p.experimentUrl;
  if (p.experiment_url) return p.experiment_url;
  const slug = String(p.slug || p.id || "").toLowerCase();
  if (slug.includes("punctum")) return "/lab/punctum";
  if (slug.includes("sequence-room") || slug.includes("polaroid-hub")) return "/lab/sequence-room";
  if (slug.includes("gesture-control") || slug.includes("image-flick") || slug.includes("gesture-image-preview")) return "/lab/image-flick";
  if (slug.includes("obsidian")) return "/obsidian-vault";

  const linkBlock = (p.blocks || []).find((b) =>
    (b.content?.url && String(b.content.url).includes("/lab/")) ||
    (b.content?.href && String(b.content.href).includes("/lab/"))
  );
  if (linkBlock) return linkBlock.content?.url || linkBlock.content?.href;
  return null;
}

export default function PortfolioProjectRenderer({ project, nextProject }) {
  const visibleBlocks = (project.blocks || []).filter((block) => block.visible !== false);
  const config = normalizeCaseStudyConfig(project.caseStudyConfig);
  const normalizedProject = { ...project, blocks: visibleBlocks, caseStudyConfig: config };
  if (config.layout === "pop") {
    return <PopEditorialProject p={normalizedProject} nextProject={nextProject} />;
  }
  return <SplitEditorialProject p={normalizedProject} nextProject={nextProject} config={config} />;
}

const GROUPED_META_TYPES = new Set(["collaborator", "organisation", "external_link"]);

function defaultMetaHeading(blockType, count = 1) {
  if (blockType === "collaborator") return count > 1 ? "Collaborators" : "Collaborator";
  if (blockType === "organisation") return count > 1 ? "Organisations" : "Organisation";
  if (blockType === "external_link") return count > 1 ? "External links" : "External link";
  return "";
}

function buildRenderEntries(blocks = []) {
  const entries = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (!block || block.visible === false) continue;
    if (!GROUPED_META_TYPES.has(block.blockType)) {
      entries.push({ kind: "block", key: block.id || `block-${i}`, block });
      continue;
    }
    const content = block.content || {};
    const hasContent = block.blockType === "external_link"
      ? Boolean(safeHref(content.url))
      : Boolean(String(content.name || "").trim());
    if (!hasContent) continue;

    const customHeading = String(content.heading || "").trim();
    const prev = entries.at(-1);
    if (
      prev &&
      prev.kind === "meta_group" &&
      prev.blockType === block.blockType &&
      prev.customHeading === customHeading
    ) {
      prev.blocks.push(block);
    } else {
      entries.push({
        kind: "meta_group",
        key: `${block.blockType}-${block.id || i}`,
        blockType: block.blockType,
        customHeading,
        blocks: [block],
      });
    }
  }
  return entries;
}

function MetaBlockGroup({ blockType, heading, blocks }) {
  if (blockType === "external_link") {
    return (
      <div className="portfolio-meta-group portfolio-meta-group--links">
        <span className="portfolio-section-kicker portfolio-meta-kicker">{heading}</span>
        <div className="portfolio-external-links-row">
          {blocks.map((block, index) => {
            const content = block.content || {};
            const href = safeHref(content.url);
            if (!href) return null;
            return (
              <ExternalProjectLink
                key={block.id || index}
                href={href}
                label={content.label || content.text || href}
              />
            );
          })}
        </div>
      </div>
    );
  }

  const isOrg = blockType === "organisation";
  return (
    <div className={`portfolio-meta-group portfolio-meta-group--${blockType}`}>
      <span className="portfolio-section-kicker portfolio-meta-kicker">{heading}</span>
      <ul className="portfolio-profile-list">
        {blocks.map((block, index) => {
          const content = block.content || {};
          const name = String(content.name || "").trim();
          const detail = String((isOrg ? content.location : content.role) || "").trim();
          const href = safeHref(content.url);
          if (!name) return null;
          const inner = (
            <>
              <div className="portfolio-profile-row__copy">
                <strong className="portfolio-profile-row__name">{name}</strong>
                {detail && <span className="portfolio-profile-row__detail">{detail}</span>}
              </div>
              {href && <UiIcon name={resolveArrowIconName({ href })} className="link-destination-arrow portfolio-profile-row__arrow" />}
            </>
          );
          return (
            <li className="portfolio-profile-row" key={block.id || index}>
              {href ? (
                <a className="portfolio-profile-row__link" href={href} {...externalLinkProps(href)}>
                  {inner}
                </a>
              ) : (
                <div className="portfolio-profile-row__static">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ProjectBlocks({ project }) {
  const entries = buildRenderEntries(project.blocks || []);
  return (
    <div className="portfolio-project-body">
      {entries.length > 0 && (
        <div className="portfolio-blocks">
          {entries.map((entry) => {
            if (entry.kind === "meta_group") {
              const heading = entry.customHeading || defaultMetaHeading(entry.blockType, entry.blocks.length);
              return (
                <section
                  key={entry.key}
                  className={`portfolio-block portfolio-block-${entry.blockType} portfolio-block-meta-group`}
                  aria-label={heading}
                >
                  <MetaBlockGroup
                    blockType={entry.blockType}
                    heading={heading}
                    blocks={entry.blocks}
                  />
                </section>
              );
            }
            return <Block block={entry.block} projectTitle={project.title || ""} key={entry.key} />;
          })}
        </div>
      )}
    </div>
  );
}

/* ─── Shared helpers ──────────────────────────────────────── */
function yr(p) {
  if (!p.yearStart) return "";
  return String(p.yearStart);
}
const p_roles  = p => (p.taxonomies || []).filter(t => (t.groupType || t.group_type) === "role");
const p_genres = p => (p.taxonomies || []).filter(t => (t.groupType || t.group_type) === "genre");
const p_types  = p => (p.taxonomies || []).filter(t => (t.groupType || t.group_type) === "project_type");
const p_themes = p => (p.taxonomies || []).filter(t => (t.groupType || t.group_type) === "theme");

function TaxonomyTags({ terms, groupType }) {
  return <span className="lp-taxonomy-tags">{terms.map((term) => {
    const slug = term.slug || "";
    const href = `/work?${serializeFilters({ [groupType]: [slug] })}`;
    return <a className="lp-taxonomy-tag" href={href} key={`${groupType}-${slug}`}>{term.label}</a>;
  })}</span>;
}

function projectYear(p) {
  if (!p.yearStart) return "";
  if (p.yearEnd && String(p.yearEnd) !== String(p.yearStart)) return `${p.yearStart}—${p.yearEnd}`;
  return String(p.yearStart);
}

function toTitleCase(str = "") {
  return String(str).replace(/\b\w+/g, (word) => {
    if (/^(ai|bsa|bfi|ui|ux|api|llm|xr|ar|vr|id)$/i.test(word)) return word.toUpperCase();
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  });
}

function resolveSplitMetaValue(source, p, roles, genres, types, isResearch) {
  const blocks = p.blocks || [];
  const orgBlock = blocks.find((b) => b.blockType === "organisation" && b.content?.name?.trim());
  const orgList = Array.isArray(p.organisations) && p.organisations.length > 0
    ? p.organisations.map((o) => [o.name, o.location].filter(Boolean).join(", ")).filter(Boolean)
    : [];
  const collabNames = [
    ...(Array.isArray(p.collaborators) ? p.collaborators.map((c) => c.name).filter(Boolean) : []),
    ...blocks.filter((b) => b.blockType === "collaborator" && b.content?.name?.trim()).map((b) => b.content.name.trim()),
  ];
  const uniqueCollabs = [...new Set(collabNames)];
  const mediaCount = blocks.reduce((total, b) => {
    const media = b?.content?.media;
    if (Array.isArray(media)) return total + media.filter((m) => m?.url || m?.src).length;
    if (media?.url || media?.src) return total + 1;
    if (b.blockType === "video_embed" && b.content?.url) return total + 1;
    return total;
  }, p.coverUrl || p.coverMedia?.url ? 1 : 0);
  const statusLabel = p.workInProgress ? "In Progress" : p.status === "archived" ? "Archived" : "Published";

  switch (source) {
    case "role":
      return roles.length ? roles.map((r) => r.label).join(" & ") : p.role || "";
    case "institution": {
      if (orgBlock) {
        return [orgBlock.content.name.trim(), orgBlock.content.location?.trim()].filter(Boolean).join(", ");
      }
      if (orgList.length) return orgList[0];
      return p.location || "";
    }
    case "output": {
      const labels = [...types, ...genres].map((t) => t.label).filter(Boolean);
      const unique = [...new Set(labels)];
      if (unique.length) return unique.slice(0, 2).join(" & ");
      return p.category || (isResearch ? "Research Case Study" : "");
    }
    case "archive": {
      if (mediaCount > 0) return `${mediaCount} ${mediaCount === 1 ? "Work" : "Works"} · ${statusLabel}`;
      const year = projectYear(p);
      return year ? `${year} · ${statusLabel}` : statusLabel;
    }
    case "year":
      return projectYear(p);
    case "location":
      return p.location || "";
    case "duration":
      return p.duration || "";
    case "collaborators":
      return uniqueCollabs.join(", ");
    case "status":
      return statusLabel;
    default:
      return "";
  }
}

function defaultSplitMetaLabel(source) {
  switch (source) {
    case "role": return "Role";
    case "institution": return "Institution";
    case "output": return "Output";
    case "archive": return "Archive";
    case "year": return "Year";
    case "location": return "Location";
    case "duration": return "Duration";
    case "collaborators": return "Collaborators";
    case "status": return "Status";
    default: return "";
  }
}

function SplitEditorialProject({ p, nextProject, config }) {
  const roles = p_roles(p);
  const genres = p_genres(p);
  const types = p_types(p);
  const isResearch = Boolean(
    p.isResearch ||
    p.backHref?.includes("/research") ||
    p.backLabel?.toLowerCase().includes("research")
  );
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState("");

  const videoCandidate = p.video || p.videoUrl || (typeof p.coverUrl === "string" && (p.coverUrl.includes("youtu") || p.coverUrl.includes("vimeo")) ? p.coverUrl : null);
  const parsedVideo = useMemo(() => parseVideo(videoCandidate), [videoCandidate]);
  const rawCoverUrl = p.coverMedia?.url || p.coverUrl || (Array.isArray(p.images) ? p.images[0]?.src : "") || "";
  const directVideoUrl = p.video || (isVideoMediaUrl(rawCoverUrl) ? rawCoverUrl : null);
  const isDirectVideoMedia = !parsedVideo && isVideoMediaUrl(directVideoUrl);
  const coverMediaUrl = parsedVideo
    ? (rawCoverUrl && !rawCoverUrl.includes("youtube.com/watch") && !rawCoverUrl.includes("youtu.be/") ? rawCoverUrl : parsedVideo.poster)
    : (rawCoverUrl || p.video || "");

  const limited = Boolean(p.workInProgress && p.limitedPublic);
  const briefText = limited ? "" : String(p.context || p.premise || "").trim();
  const contributionText = limited ? "" : String(p.specificContribution || p.contribution || "").trim();
  // Work case studies author outcomes via the Outcome story block; keep overview outcome only for legacy research pages.
  const outcomeText = limited || !isResearch ? "" : String(p.outcomeText || p.outcome || "").trim();
  const outcomeHeading = p.outcomeHeading || "Research Outcome";
  const hasOverview = config.showOverview && Boolean(briefText || contributionText || outcomeText);

  const experimentUrl = getExperimentUrl(p);
  const experimentBlock = (p.blocks || []).find((block) =>
    ["external_link", "link"].includes(block.blockType) &&
    safeHref(block.content?.url || block.content?.href) === experimentUrl
  );
  const experimentLabel = experimentBlock?.content?.label || experimentBlock?.content?.text || p.liveLabel || "Open live project";

  // Build dynamic metadata grid cells from admin config + live project fields
  const metaItems = useMemo(() => {
    return (config.metaSlots || [])
      .filter((slot) => slot.visible !== false)
      .map((slot) => {
        const value = slot.source === "custom"
          ? String(slot.customValue || "").trim()
          : (String(slot.customValue || "").trim() || resolveSplitMetaValue(slot.source, p, roles, genres, types, isResearch));
        const label = String(slot.label || "").trim() || defaultSplitMetaLabel(slot.source);
        return value && label ? { id: slot.id, label, value } : null;
      })
      .filter(Boolean);
  }, [config.metaSlots, genres, isResearch, p, roles, types]);

  // Derive topbar jump links and anchor ids in the exact vertical order they appear on the page
  const { sectionNav, blockAnchors } = useMemo(() => {
    const blocks = p.blocks || [];
    const nav = [];
    const anchors = {};
    let hasGallery = false;
    let hasFilm = Boolean(parsedVideo || isDirectVideoMedia);
    let hasCredits = false;

    if (hasFilm) nav.push({ id: "se-film", label: "Film" });
    if (hasOverview) nav.push({ id: "se-brief", label: isResearch ? "Inquiry" : "Brief" });

    blocks.forEach((block, index) => {
      const key = block.id || `block-${index}`;
      if (!hasGallery && ["image_grid", "image_gallery", "single_image"].includes(block.blockType)) {
        anchors[key] = "se-gallery";
        nav.push({ id: "se-gallery", label: "Gallery" });
        hasGallery = true;
      } else if (!hasFilm && block.blockType === "video_embed") {
        anchors[key] = "se-film";
        nav.push({ id: "se-film", label: "Film" });
        hasFilm = true;
      } else if (!hasCredits && ["collaborator", "organisation", "external_link"].includes(block.blockType)) {
        anchors[key] = "se-credits";
        nav.push({ id: "se-credits", label: "Credits" });
        hasCredits = true;
      }
    });

    return { sectionNav: nav, blockAnchors: anchors };
  }, [hasOverview, isDirectVideoMedia, isResearch, p.blocks, parsedVideo]);

  // Highlight active section in topbar while scrolling
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || sectionNav.length < 2) return undefined;
    const targets = sectionNav.map((item) => document.getElementById(item.id)).filter(Boolean);
    if (!targets.length) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible?.target?.id) setActiveSectionId(visible.target.id);
      },
      { rootMargin: "-25% 0px -60% 0px", threshold: 0.01 },
    );
    targets.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [sectionNav]);

  const scrollToTarget = (id) => {
    const target = document.getElementById(id) || document.getElementById("se-content-start");
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const exploreTargetId = hasOverview ? "se-brief" : "se-story";
  const ctaHref = safeHref(config.topbarCtaHref) || "/contact";
  const backHref = p.backHref || (isResearch ? "/research" : "/work");
  const backLabel = String(p.backLabel || (isResearch ? "All Research" : "All Work")).replace(/^←\s*/, "");
  const entries = buildRenderEntries(p.blocks || []);

  return (
    <div
      className="se-shell"
      data-project-kind={isResearch ? "research" : "work"}
    >
      <header className="se-topbar">
        <a className="se-back" href={backHref}>
          <UiIcon name="arrow-left" />
          <span className="ui-text-link__label">{backLabel}</span>
        </a>

        {config.showSectionNav && sectionNav.length >= 2 ? (
          <nav aria-label="Case study sections">
            <ul className="se-section-nav">
              {sectionNav.map((item, idx) => (
                <li className="se-section-nav__item" key={item.id}>
                  {idx > 0 && <span className="se-section-nav__sep" aria-hidden="true">·</span>}
                  <a
                    href={`#${item.id}`}
                    className={`se-section-nav__link${activeSectionId === item.id ? " is-active" : ""}`}
                    onClick={(event) => {
                      event.preventDefault();
                      scrollToTarget(item.id);
                    }}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : <span />}

        {config.showTopbarCta ? (
          <a className="se-topbar-cta" href={ctaHref} {...externalLinkProps(ctaHref)}>
            {config.topbarCtaLabel}
          </a>
        ) : <span />}
      </header>

      <main className="se-grid">
        {/* Sticky Left Column */}
        <aside className="se-rail" aria-label="Project overview">
          <div className="se-rail__inner">
            <h1 className="se-title">{p.title}</h1>

            {config.showSubtitle && (p.oneLineDescription || p.premise || p.intro) && (
              <p className="se-subtitle">{p.oneLineDescription || p.premise || p.intro}</p>
            )}

            {config.showMetaGrid && metaItems.length > 0 && (
              <dl className="se-meta-grid">
                {metaItems.map((item) => (
                  <div className="se-meta-cell" key={item.id}>
                    <dt>{item.label}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {(config.showExploreLink || (experimentUrl && !experimentBlock)) && (
              <div className="se-rail__actions">
                {config.showExploreLink && (hasOverview || entries.length > 0) && (
                  <button
                    type="button"
                    className="se-explore-link"
                    onClick={() => scrollToTarget(exploreTargetId)}
                  >
                    <span>{config.exploreLabel}</span>
                    <span className="se-explore-arrow" aria-hidden="true">↓</span>
                  </button>
                )}
                {experimentUrl && !experimentBlock && (
                  <a className="se-rail-experiment" href={experimentUrl} {...externalLinkProps(experimentUrl)}>
                    <span>{experimentLabel}</span>
                    <UiIcon name={resolveArrowIconName({ href: experimentUrl })} />
                  </a>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Right Scrolling Content Stream */}
        <div className="se-stream">
          {(parsedVideo || coverMediaUrl) && (
            <figure
              className="se-cover"
              id={parsedVideo || isDirectVideoMedia ? "se-film" : "se-cover"}
            >
              <div className="se-cover__frame">
                {parsedVideo ? (
                  isPlayingVideo ? (
                    <iframe
                      src={`${parsedVideo.embedSrc}${parsedVideo.embedSrc.includes("?") ? "&" : "?"}autoplay=1`}
                      title={p.title || "Project video"}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      loading="lazy"
                    />
                  ) : (
                    <button
                      type="button"
                      className="se-cover__video-trigger"
                      onClick={() => setIsPlayingVideo(true)}
                      aria-label={`Play video: ${p.title}`}
                    >
                      <img
                        src={coverMediaUrl || parsedVideo.poster}
                        alt={p.coverDecorative ? "" : (p.coverAlt || p.coverMedia?.alt || "")}
                        loading="eager"
                        decoding="async"
                        style={{ objectPosition: `${p.coverFocalX ?? 50}% ${p.coverFocalY ?? 50}%` }}
                      />
                      <span className="se-cover__play" aria-hidden="true">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                      </span>
                    </button>
                  )
                ) : isDirectVideoMedia ? (
                  <video
                    key={directVideoUrl}
                    ref={(el) => {
                      if (el) {
                        el.muted = true;
                        el.play().catch(() => {});
                      }
                    }}
                    src={directVideoUrl}
                    poster={rawCoverUrl && rawCoverUrl !== directVideoUrl ? rawCoverUrl : undefined}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="auto"
                    style={{ objectPosition: `${p.coverFocalX ?? 50}% ${p.coverFocalY ?? 50}%` }}
                  />
                ) : (
                  <ResponsiveMediaImage
                    media={p.coverMedia}
                    src={coverMediaUrl}
                    widths={[640, 960, 1280, 1600]}
                    quality={80}
                    sizes="(max-width: 980px) 100vw, 55vw"
                    alt={p.coverDecorative ? "" : (p.coverAlt || p.coverMedia?.alt || "")}
                    loading="eager"
                    decoding="async"
                    style={{ objectPosition: `${p.coverFocalX ?? 50}% ${p.coverFocalY ?? 50}%` }}
                  />
                )}
              </div>
              {p.coverAlt && (
                <figcaption className="se-cover__caption">{p.coverAlt}</figcaption>
              )}
            </figure>
          )}

          <div id="se-content-start" />

          {hasOverview && (
            <section className="se-overview" id="se-brief" aria-label={isResearch ? "Research Inquiry and Outcome" : "Project Brief, Contribution and Outcome"}>
              {briefText && (
                <div className="se-overview__item">
                  <h2 className="se-overview__kicker">{isResearch ? "The Inquiry" : "Brief"}</h2>
                  <p className="se-overview__text">{briefText}</p>
                </div>
              )}
              {!isResearch && contributionText && (
                <div className="se-overview__item">
                  <h2 className="se-overview__kicker">My Contribution</h2>
                  <p className="se-overview__text">{contributionText}</p>
                </div>
              )}
              {outcomeText && (
                <div className="se-overview__item">
                  <h2 className="se-overview__kicker">{outcomeHeading}</h2>
                  <p className="se-overview__text">{outcomeText}</p>
                  {p.outcomeStatus && (
                    <span className="se-overview__status">
                      <span className="se-overview__status-dot" aria-hidden="true" />
                      <span>{p.outcomeStatus}</span>
                    </span>
                  )}
                </div>
              )}
            </section>
          )}

          {entries.length > 0 && (
            <div className="se-blocks" id="se-story">
              <div className="portfolio-project-body">
                <div className="portfolio-blocks">
                  {entries.map((entry) => {
                    if (entry.kind === "meta_group") {
                      const heading = entry.customHeading || defaultMetaHeading(entry.blockType, entry.blocks.length);
                      const firstKey = entry.blocks[0]?.id;
                      const anchorId = firstKey ? blockAnchors[firstKey] : undefined;
                      return (
                        <section
                          key={entry.key}
                          id={anchorId}
                          className={`portfolio-block portfolio-block-${entry.blockType} portfolio-block-meta-group`}
                          aria-label={heading}
                        >
                          <MetaBlockGroup
                            blockType={entry.blockType}
                            heading={heading}
                            blocks={entry.blocks}
                          />
                        </section>
                      );
                    }
                    const blockKey = entry.block.id || entry.key;
                    const anchorId = blockAnchors[blockKey];
                    if (anchorId) {
                      return (
                        <div id={anchorId} key={entry.key}>
                          <Block block={entry.block} projectTitle={p.title || ""} />
                        </div>
                      );
                    }
                    return <Block block={entry.block} projectTitle={p.title || ""} key={entry.key} />;
                  })}
                </div>
              </div>
            </div>
          )}

          {nextProject && (
            <a
              className="se-next"
              href={nextProject.href || (isResearch ? `/research/${nextProject.slug || nextProject.id}` : `/work/${nextProject.slug || nextProject.id}`)}
            >
              <div className="se-next__copy">
                <span className="se-next__eyebrow">{isResearch ? "Next Research Project" : "Next Project"}</span>
                <strong className="se-next__title">{nextProject.title}</strong>
                {nextProject.category && <span className="se-next__cat">{nextProject.category}</span>}
              </div>
              <span className="se-next__btn">
                <span>{isResearch ? "Next Research" : "Next Project"}</span>
                <UiIcon name="arrow-right" />
              </span>
            </a>
          )}
        </div>
      </main>
    </div>
  );
}

function PopEditorialProject({ p, nextProject }) {
  const roles = p_roles(p);
  const genres = p_genres(p);
  const types = p_types(p);
  const themes = p_themes(p);
  const isResearch = Boolean(
    p.isResearch ||
    p.backHref?.includes("/research") ||
    p.backLabel?.toLowerCase().includes("research")
  );

  const experimentUrl = getExperimentUrl(p);
  const experimentBlock = (p.blocks || []).find((block) =>
    ["external_link", "link"].includes(block.blockType) &&
    safeHref(block.content?.url || block.content?.href) === experimentUrl
  );
  const experimentLabel = experimentBlock?.content?.label || experimentBlock?.content?.text || p.liveLabel || "Go to the experiment";
  const outcomeBlock = (p.blocks || []).find((block) => block.blockType === "outcome");
  const outcomeNarrative = p.outcomeText || p.outcome || outcomeBlock?.content?.text || "";
  const outcomeHeading = p.outcomeHeading || outcomeBlock?.content?.heading || "Outcome";
  const accent = p.accent || "yellow";

  const roleText = roles.length
    ? roles.map((r) => r.label).join(" · ")
    : p.role || "Creative Technologist";

  const themeText = themes.length
    ? themes.map((t) => t.label).join(" · ")
    : genres.length
    ? genres.map((g) => g.label).join(" · ")
    : types.length
    ? types.map((t) => t.label).join(" · ")
    : p.category || "Visual Attention · Participatory AI";

  const [isPlayingVideo, setIsPlayingVideo] = useState(false);

  const videoCandidate = p.video || p.videoUrl || (typeof p.coverUrl === "string" && (p.coverUrl.includes("youtu") || p.coverUrl.includes("vimeo")) ? p.coverUrl : null);
  const parsedVideo = useMemo(() => parseVideo(videoCandidate), [videoCandidate]);

  const rawCoverUrl = p.coverMedia?.url || p.coverUrl || (Array.isArray(p.images) ? p.images[0]?.src : "") || "";
  const directVideoUrl = p.video || (isVideoMediaUrl(rawCoverUrl) ? rawCoverUrl : null);

  const isDirectVideoMedia = !parsedVideo && isVideoMediaUrl(directVideoUrl);

  const coverMediaUrl = parsedVideo
    ? (rawCoverUrl && !rawCoverUrl.includes("youtube.com/watch") && !rawCoverUrl.includes("youtu.be/") ? rawCoverUrl : parsedVideo.poster)
    : (rawCoverUrl || p.video || "");

  const galleryImages = useMemo(() => {
    const list = [];
    if (Array.isArray(p.images)) {
      p.images.forEach(img => {
        const url = img?.src || img?.url;
        if (url && url !== coverMediaUrl && (!parsedVideo || url !== parsedVideo.poster)) list.push({ url, alt: img.alt || "", caption: img.caption || "" });
      });
    }
    return list;
  }, [p, coverMediaUrl, parsedVideo]);

  const briefText = p.context || p.premise || p.oneLineDescription || "An interactive study of the details in photographs that move us, stay with us and shape memory.";
  const contributionText = p.specificContribution || p.contribution || p.role || "Contribution details are being documented.";

  // Determine a short distinct status badge — NEVER repeat the whole outcome paragraph!
  const rawStatus = (
    p.outcomeBadge ||
    p.outcomeStatus ||
    (p.metaValue && p.metaValue !== "Outcome" && !/^\d{4}$/.test(p.metaValue) ? p.metaValue : null) ||
    (outcomeBlock?.content?.text && outcomeBlock.content.text.trim() !== outcomeNarrative.trim() ? outcomeBlock.content.text : null)
  );

  const displayStatus = (
    rawStatus &&
    typeof rawStatus === "string" &&
    rawStatus.trim().length <= 60 &&
    rawStatus.trim().toLowerCase() !== outcomeNarrative.trim().toLowerCase() &&
    !outcomeNarrative.toLowerCase().includes(rawStatus.trim().toLowerCase())
  ) ? rawStatus.trim() : null;
  const hasResearchOutcome = Boolean(outcomeNarrative || displayStatus || experimentUrl || p.related);

  return (
    <main className="pe-shell">
      <article className="rp-case" data-accent={accent} data-project-kind={isResearch ? "research" : "work"}>
        {/* Hero Section */}
        <header className="rp-case__hero" data-pop-surface={accent}>
          <div className="rp-case__topline">
            <a className="rp-case__back" href={p.backHref || "/work"}>
              <UiIcon name="arrow-left" />
              <span className="ui-text-link__label">{String(p.backLabel || "All Work").replace(/^←\s*/, "")}</span>
            </a>
          </div>
          <div>
            <h1>{p.title}</h1>
            {(p.oneLineDescription || p.premise || p.intro) && (
              <p className="rp-case__intro">{p.oneLineDescription || p.premise || p.intro}</p>
            )}

            {/* In-hero metadata (clean text pills without "Role:" or "Themes:" prefixes) */}
            <div className="rp-case__hero-meta" aria-label="Project details">
              <div className="rp-case__meta-pill" data-pop-surface="blue">
                <span className="rp-case__meta-value">{toTitleCase(roleText)}</span>
              </div>
              {themeText && (
                <div className="rp-case__meta-pill" data-pop-surface="blue">
                  <span className="rp-case__meta-value">{toTitleCase(themeText)}</span>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Case Body: Editorial Blocks (2-Block for Research: Inquiry + Outcome; 3-Block for Work) */}
        <section className="rp-case__body">
          {isResearch ? (hasResearchOutcome ? (
            <div className="rp-case__trio-grid rp-case__trio-grid--duo" aria-label="Research Inquiry and Outcome">
              {/* Block 1: The Inquiry (Blue) */}
              <div className="rp-case__trio-card rp-case__trio-card--blue" data-pop-surface="blue">
                <div className="rp-case__card-top">
                  <h2 className="rp-case__card-heading">The Inquiry</h2>
                  <p className="rp-case__card-text">{briefText}</p>
                </div>
              </div>

              {/* Block 2: Outcome (Blue) */}
              <div className="rp-case__trio-card rp-case__trio-card--blue" data-pop-surface="blue">
                <div className="rp-case__card-top">
                  <h2 className="rp-case__card-heading">{outcomeHeading}</h2>
                  {outcomeNarrative && <p className="rp-case__outcome-narrative-text">{outcomeNarrative}</p>}
                </div>
                {(displayStatus || experimentUrl || p.related) && (
                  <div className="rp-case__outcome-bottom">
                    {displayStatus && (
                      <div className="rp-case__outcome-status">
                        <span className="status-dot" aria-hidden="true" />
                        <span>
                          {displayStatus.toLowerCase().startsWith("status")
                            ? displayStatus
                            : displayStatus.toLowerCase().includes("roundtable") ||
                              displayStatus.toLowerCase().includes("poster") ||
                              displayStatus.toLowerCase().includes("conference") ||
                              displayStatus.toLowerCase().includes("broadcast") ||
                              displayStatus.toLowerCase().includes("visitors")
                            ? displayStatus
                            : `Status: ${toTitleCase(displayStatus)}`}
                        </span>
                      </div>
                    )}
                    {experimentUrl && !experimentBlock && (
                      <a href={experimentUrl} className="rp-case__experiment-btn" data-pop-surface="yellow">
                        <span>{experimentLabel}</span>
                        <UiIcon name={resolveArrowIconName({ href: experimentUrl })} />
                      </a>
                    )}
                    {p.related && (
                      <a className="rp-case__related" href={p.related.href}>
                        <span className="ui-text-link__label">{p.related.label}</span>
                        <UiIcon name={resolveArrowIconName({ href: p.related.href })} />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : null) : (
            <div className="rp-case__trio-grid" aria-label="Project Brief, Contribution and Outcome">
              {/* Block 1: The Brief (Blue) */}
              <div className="rp-case__trio-card rp-case__trio-card--blue" data-pop-surface="blue">
                <div className="rp-case__card-top">
                  <h2 className="rp-case__card-heading">Brief</h2>
                  <p className="rp-case__card-text">{briefText}</p>
                </div>
              </div>

              {/* Block 2: My Contribution (Yellow with dark ink text) */}
              <div className="rp-case__trio-card rp-case__trio-card--yellow" data-pop-surface="yellow">
                <div className="rp-case__card-top">
                  <h2 className="rp-case__card-heading rp-case__card-heading--dark">My Contribution</h2>
                  <p className="rp-case__card-text rp-case__card-text--dark">{contributionText}</p>
                </div>
              </div>

              {/* Block 3: Outcome (Blue) */}
              <div className="rp-case__trio-card rp-case__trio-card--blue" data-pop-surface="blue">
                <div className="rp-case__card-top">
                  <h2 className="rp-case__card-heading">{outcomeHeading}</h2>
                  <p className="rp-case__outcome-narrative-text">{outcomeNarrative}</p>
                </div>
                {(displayStatus || experimentUrl || p.related) && (
                  <div className="rp-case__outcome-bottom">
                    {displayStatus && (
                      <div className="rp-case__outcome-status">
                        <span className="status-dot" aria-hidden="true" />
                        <span>
                          {displayStatus.toLowerCase().startsWith("status")
                            ? displayStatus
                            : displayStatus.toLowerCase().includes("broadcast") || displayStatus.toLowerCase().includes("visitors")
                            ? displayStatus
                            : `Status: ${toTitleCase(displayStatus)}`}
                        </span>
                      </div>
                    )}
                    {experimentUrl && !experimentBlock && (
                      <a href={experimentUrl} className="rp-case__experiment-btn" data-pop-surface="yellow">
                        <span>{experimentLabel}</span>
                        <UiIcon name={resolveArrowIconName({ href: experimentUrl })} />
                      </a>
                    )}
                    {p.related && (
                      <a className="rp-case__related" href={p.related.href}>
                        <span className="ui-text-link__label">{p.related.label}</span>
                        <UiIcon name={resolveArrowIconName({ href: p.related.href })} />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {(parsedVideo || coverMediaUrl) && (
            <figure className={`rp-case__showcase-media-full ${isPlayingVideo ? "rp-case__showcase-media-full--playing" : ""}`} aria-label="Visual showcase video">
              <div className="rp-case__media">
                {parsedVideo ? (
                  isPlayingVideo ? (
                    <iframe
                      src={`${parsedVideo.embedSrc}${parsedVideo.embedSrc.includes("?") ? "&" : "?"}autoplay=1`}
                      title={p.title || "Project Video"}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      loading="lazy"
                    />
                  ) : (
                    <button
                      type="button"
                      className="rp-case__video-trigger"
                      onClick={() => setIsPlayingVideo(true)}
                      aria-label={`Play video: ${p.title}`}
                    >
                      <img
                        src={coverMediaUrl || parsedVideo.poster}
                        alt={p.coverDecorative ? "" : (p.coverAlt || p.coverMedia?.alt || "")}
                        loading="eager"
                        decoding="async"
                      />
                      <span className="rp-case__play-btn" data-pop-surface="yellow" aria-hidden="true">
                        <svg className="rp-case__play-icon" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </span>
                    </button>
                  )
                ) : isDirectVideoMedia ? (
                  <video
                    key={directVideoUrl}
                    ref={(el) => {
                      if (el) {
                        el.muted = true;
                        el.play().catch(() => {});
                      }
                    }}
                    src={directVideoUrl}
                    poster={rawCoverUrl && rawCoverUrl !== directVideoUrl ? rawCoverUrl : undefined}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="auto"
                  />
                ) : (
                  <img src={coverMediaUrl} alt={p.coverDecorative ? "" : (p.coverAlt || p.coverMedia?.alt || "")} loading="eager" decoding="async" />
                )}
              </div>
              <figcaption className="rp-case__showcase-caption">
                <span className="rp-case__caption-text">{p.coverAlt || `${p.title} — ${p.category || "Interactive System & Visual Attention Experiment"}`}</span>
              </figcaption>
            </figure>
          )}

          {/* Additional Gallery Images (if any) */}
          {galleryImages.length > 0 && (() => {
            const galleryLayoutClass = p.galleryLayout === "single" || galleryImages.length === 1
              ? "rp-case__gallery--single"
              : galleryImages.length === 2 || (galleryImages.length % 2 === 0)
              ? "rp-case__gallery--duo"
              : "rp-case__gallery--hero-2";

            return (
              <div className={`rp-case__gallery ${galleryLayoutClass}`}>
                {galleryImages.map((img, idx) => (
                  <figure key={idx}>
                    <div className="rp-case__media">
                      <img src={img.url} alt={img.decorative ? "" : (img.alt || "")} loading="lazy" decoding="async" />
                    </div>
                    {(img.caption || img.alt) && (
                      <figcaption className="rp-case__showcase-caption">
                        <span className="rp-case__caption-text">{img.caption || img.alt}</span>
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            );
          })()}

          {/* Research Reading Card (if present) */}
          {p.reading && (
            <aside className="rp-case__reading-card" data-pop-surface="yellow" style={{ marginTop: "3.5rem" }}>
              {p.reading.thumbnail && (
                <div className="rp-case__reading-media">
                  <img src={p.reading.thumbnail} alt={p.reading.title || ""} loading="lazy" />
                </div>
              )}
              <div className="rp-case__reading-copy">
                <span className="rp-case__reading-badge" data-pop-surface="white">{p.reading.badge || "Work in Progress"}</span>
                <h3 style={{ margin: "0.5rem 0", font: "700 clamp(1.4rem, 2vw, 1.8rem)/1.2 var(--font-display, sans-serif)", letterSpacing: "-0.03em" }}>{p.reading.title}</h3>
                <p style={{ margin: "0 0 1.25rem", color: "var(--pe-ink)", opacity: 0.9 }}>{p.reading.description}</p>
                <div className="rp-case__reading-action">
                  <a href={p.reading.href} className="rp-case__experiment-btn" data-pop-surface="yellow">
                    <span>{p.reading.buttonText || "Read the Prelude"}</span>
                    <UiIcon name={resolveArrowIconName({ href: p.reading.href })} />
                  </a>
                </div>
              </div>
            </aside>
          )}

          {/* Render every authored block in story order. */}
          {p.blocks.length > 0 && (
            <div className="rp-case__blocks">
              <ProjectBlocks project={p} />
            </div>
          )}
        </section>
      </article>

        {/* Dedicated Next Project Button Block (Standalone Card outside the project article) */}
        {nextProject && (
          <section className="rp-case__next-section" aria-label={isResearch ? "Next research project" : "Next project"}>
            <a
              className="rp-case__next-card"
              data-pop-surface="cream"
              href={nextProject.href || (isResearch ? `/research/${nextProject.slug || nextProject.id}` : `/work/${nextProject.slug || nextProject.id}`)}
            >
              <div className="rp-case__next-copy">
                <span className="rp-case__next-eyebrow">
                  {isResearch ? "Next Research Project" : "Next Project"}
                </span>
                <strong className="rp-case__next-title">{nextProject.title}</strong>
                {nextProject.category && <span className="rp-case__next-cat">{nextProject.category}</span>}
              </div>
              <div className="rp-case__next-action">
                <span className="rp-case__next-button" data-pop-surface="yellow">
                  <span>{isResearch ? "Next Research" : "Next Project"}</span>
                  <UiIcon name="arrow-right" className="rp-case__next-arrow" />
                </span>
              </div>
            </a>
          </section>
        )}
      </main>
  );
}

/* Shared prose + blocks wrapper used by every layout */
export function Body({ p, className = "", skipContext = false }) {
  return (
    <div className={`lp-body ${className}`}>
      {!skipContext && p.context && <p className="lp-context">{p.context}</p>}
      {p.specificContribution && <p className="lp-contribution">{p.specificContribution}</p>}
      <ProjectBlocks project={p} />
    </div>
  );
}

/* ─── 1. Typographic Grid (Context as Hero) ─────────────── */
function L1({ p }) {
  return (
    <article className="lp-article l1-article">
      <header className="l1-header">
        <div className="l1-meta-col">
          <h1 className="l1-title">{p.title}</h1>
          {yr(p) && <div className="l1-row"><span>Year</span><strong>{yr(p)}</strong></div>}
          {p_roles(p).length > 0 && <div className="l1-row"><span>Role</span><strong><TaxonomyTags terms={p_roles(p)} groupType="role" /></strong></div>}
          {p_genres(p).length > 0 && <div className="l1-row"><span>Genre</span><strong><TaxonomyTags terms={p_genres(p)} groupType="genre" /></strong></div>}
          {p_types(p).length > 0 && <div className="l1-row"><span>Project Type</span><strong><TaxonomyTags terms={p_types(p)} groupType="project_type" /></strong></div>}
        </div>
        <div className="l1-context-col">
          {p.context ? (
            <h2 className="l1-hero-context">{p.context}</h2>
          ) : (
            <h2 className="l1-hero-context">{p.oneLineDescription}</h2>
          )}
        </div>
      </header>
      {p.coverUrl && (
        <figure className="l1-cover">
          <ProjectCoverImage project={p} />
        </figure>
      )}
      <Body p={p} className="l1-body" skipContext={true} />
    </article>
  );
}

/* ─── 3. Columnar Narrative ──────────────────────────────── */
function L3({ p }) {
  return (
    <article className="lp-article">
      <header className="l3-header">
        <h1 className="l3-title">{p.title}</h1>
      </header>
      {p.coverUrl && (
        <figure className="l3-cover-wide">
          <ProjectCoverImage project={p} />
        </figure>
      )}
      <div className="l3-columns">
        <aside className="l3-sidebar">
          {p.oneLineDescription && <p className="l3-prop">{p.oneLineDescription}</p>}
          <dl className="l3-dl">
            {yr(p)             && <><dt>Year</dt><dd>{yr(p)}</dd></>}
            {p_roles(p).length > 0 && <><dt>Role</dt><dd><TaxonomyTags terms={p_roles(p)} groupType="role" /></dd></>}
            {p_genres(p).length > 0 && <><dt>Genre</dt><dd><TaxonomyTags terms={p_genres(p)} groupType="genre" /></dd></>}
            {p_types(p).length > 0 && <><dt>Project Type</dt><dd><TaxonomyTags terms={p_types(p)} groupType="project_type" /></dd></>}
          </dl>
        </aside>
        <div className="l3-main">
          {p.context && <p className="l3-prose">{p.context}</p>}
          {p.specificContribution && <blockquote className="l3-contrib"><p>{p.specificContribution}</p></blockquote>}
          <ProjectBlocks project={p} />
        </div>
      </div>
    </article>
  );
}

/* ─── 4. Manifesto Block (Split screen text heavy) ──────── */
function L4({ p }) {
  return (
    <article className="lp-article l4-article">
      <div className="l4-split">
        <div className="l4-text-side">
          <h1 className="l4-title">{p.title}</h1>
          {p.context ? (
            <p className="l4-hero-context">{p.context}</p>
          ) : (
            <p className="l4-hero-context">{p.oneLineDescription}</p>
          )}
          <div className="l4-meta">
            {p_roles(p).length > 0 && <span className="lp-taxonomy-meta"><b>Role</b><TaxonomyTags terms={p_roles(p)} groupType="role" /></span>}
            {p_genres(p).length > 0 && <span className="lp-taxonomy-meta"><b>Genre</b><TaxonomyTags terms={p_genres(p)} groupType="genre" /></span>}
            {yr(p) && <span className="lp-meta-year">{yr(p)}</span>}
            {p_types(p).length > 0 && <span className="lp-taxonomy-meta"><b>Project type</b><TaxonomyTags terms={p_types(p)} groupType="project_type" /></span>}
          </div>
        </div>
        <div className="l4-image-side">
          {p.coverUrl && <ProjectCoverImage project={p} />}
        </div>
      </div>
      <Body p={p} className="l4-body" skipContext={true} />
    </article>
  );
}

/* ─── 6. Centered Statement (Massive width) ─────────────── */
function L6({ p }) {
  return (
    <article className="lp-article l6-article">
      <header className="l6-header">
        <h1 className="l6-title">{p.title}</h1>
        <div className="l6-meta">
          {p_roles(p).length > 0 && <span className="lp-taxonomy-meta"><b>Role</b><TaxonomyTags terms={p_roles(p)} groupType="role" /></span>}
          {p_genres(p).length > 0 && <span className="lp-taxonomy-meta"><b>Genre</b><TaxonomyTags terms={p_genres(p)} groupType="genre" /></span>}
          {yr(p) && <span className="lp-meta-year">{yr(p)}</span>}
          {p_types(p).length > 0 && <span className="lp-taxonomy-meta"><b>Project type</b><TaxonomyTags terms={p_types(p)} groupType="project_type" /></span>}
        </div>
      </header>
      {p.coverUrl && (
        <figure className="l6-cover">
          <ProjectCoverImage project={p} />
        </figure>
      )}
      <div className="l6-statement-wrap">
        <Body p={p} className="l6-body" />
      </div>
    </article>
  );
}

/* ─── 7. Swiss Hairline Grid ─────────────────────────────── */
function L7({ p }) {
  return (
    <article className="lp-article l7-article">
      <div className="l7-hero">
        <div className="l7-grid-lines" aria-hidden="true" />
        <div className="l7-content">
          <div className="l7-left">
            <h1 className="l7-title">{p.title}</h1>
            {p.oneLineDescription && <p className="l7-sub">{p.oneLineDescription}</p>}
          </div>
          <aside className="l7-right">
            {yr(p)   && <div className="l7-row"><span>Year</span><strong>{yr(p)}</strong></div>}
            {p_roles(p).length > 0 && <div className="l7-row"><span>Role</span><strong><TaxonomyTags terms={p_roles(p)} groupType="role" /></strong></div>}
            {p_genres(p).length > 0 && <div className="l7-row"><span>Genre</span><strong><TaxonomyTags terms={p_genres(p)} groupType="genre" /></strong></div>}
            {p_types(p).length > 0 && <div className="l7-row"><span>Project Type</span><strong><TaxonomyTags terms={p_types(p)} groupType="project_type" /></strong></div>}
          </aside>
        </div>
      </div>
      {p.coverUrl && (
        <figure className="l7-cover">
          <ProjectCoverImage project={p} />
        </figure>
      )}
      <Body p={p} className="l7-body" />
    </article>
  );
}

export const LAYOUTS = [
  { id: 2, label: "Sticky Split Editorial", Component: SplitEditorialProject },
  { id: 1, label: "Abodid Pop Editorial", Component: PopEditorialProject },
];
