const CAL_EMBED_SCRIPT_SRC = "https://app.cal.com/embed/embed.js";
const CAL_EMBED_SCRIPT_ID = "cal-embed-script";
const CAL_ORIGIN = "https://app.cal.com";
const CAL_NAMESPACE = "30min";
const CAL_DIRECT_EMBED_URL = "https://cal.com/abodid/30min?embed=true&layout=month_view";
const CAL_DIRECT_PAGE_URL = "https://cal.com/abodid/30min";
const REDIRECT_GUARD_KEY = "abodid-book-cal-redirected-once";
const TIER1_TIMEOUT_MS = 10000;
const TIER2_TIMEOUT_MS = 10000;
const REDIRECT_COUNTDOWN_SECONDS = 3;
const TOKEN_WAIT_MS = 600;
const MINIMUM_CONTRAST = 4.5;
const TOKEN_CACHE_KEY = "abodid-published-design-tokens-v1";

const pageBindings = new WeakMap();
let colorProbeCtx = null;

function getColorProbeContext() {
  if (colorProbeCtx) return colorProbeCtx;
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  colorProbeCtx = canvas.getContext("2d", { willReadFrequently: true });
  return colorProbeCtx;
}

function parseRgb(color) {
  const ctx = getColorProbeContext();
  if (!ctx || !color) return null;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "#000000";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  if (a === 0) return null;
  return [r, g, b];
}

function rgbToHex([r, g, b]) {
  return (
    "#" +
    [r, g, b]
      .map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0"))
      .join("")
  );
}

function mixRgb(first, second, weight) {
  const w = Math.max(0, Math.min(1, weight));
  return [
    first[0] * w + second[0] * (1 - w),
    first[1] * w + second[1] * (1 - w),
    first[2] * w + second[2] * (1 - w),
  ];
}

function luminance([r, g, b]) {
  const channels = [r, g, b].map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(first, second) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function resolveReadablePair() {
  const probe = document.createElement("span");
  probe.hidden = true;
  probe.style.backgroundColor = "var(--site-palette-paper, var(--bg-canvas, var(--color-background)))";
  probe.style.color = "var(--site-palette-ink, var(--text-primary, var(--color-text)))";
  // Probe on <html> so local contrast overrides on <body> never mask future theme changes.
  document.documentElement.append(probe);
  const computed = getComputedStyle(probe);
  const paperRgb = parseRgb(computed.backgroundColor) || [248, 250, 252];
  let inkRgb = parseRgb(computed.color) || [15, 23, 42];
  probe.remove();

  const paperLum = luminance(paperRgb);
  const isDark = paperLum < 0.35;
  let adjusted = false;

  if (contrastRatio(paperRgb, inkRgb) < MINIMUM_CONTRAST) {
    const preferred = [
      [248, 250, 252],
      [15, 23, 42],
    ].filter((candidate) => contrastRatio(paperRgb, candidate) >= MINIMUM_CONTRAST);
    const pool = preferred.length ? preferred : [[255, 255, 255], [0, 0, 0]];
    inkRgb = pool.sort((a, b) => contrastRatio(paperRgb, b) - contrastRatio(paperRgb, a))[0];
    adjusted = true;
  }

  return { paperRgb, inkRgb, isDark, adjusted };
}

function pickSubtleText(inkRgb, paperRgb, emphasisRgb, minRatio, weight) {
  const candidate = mixRgb(inkRgb, paperRgb, weight);
  if (
    contrastRatio(candidate, paperRgb) >= minRatio &&
    contrastRatio(candidate, emphasisRgb) >= minRatio
  ) {
    return rgbToHex(candidate);
  }
  return rgbToHex(inkRgb);
}

function buildCalThemeVars(pair) {
  const { paperRgb, inkRgb, isDark } = pair;
  const paper = rgbToHex(paperRgb);
  const ink = rgbToHex(inkRgb);
  const bgSubtle = mixRgb(inkRgb, paperRgb, isDark ? 0.06 : 0.04);
  const bgEmphasis = mixRgb(inkRgb, paperRgb, isDark ? 0.12 : 0.08);
  const bgMuted = mixRgb(inkRgb, paperRgb, isDark ? 0.09 : 0.06);
  const border = rgbToHex(mixRgb(inkRgb, paperRgb, 0.36));
  const borderSubtle = rgbToHex(mixRgb(inkRgb, paperRgb, 0.24));
  const borderBooker = rgbToHex(mixRgb(inkRgb, paperRgb, 0.42));
  const borderEmphasis = rgbToHex(mixRgb(inkRgb, paperRgb, 0.65));
  const brandEmphasis = rgbToHex(mixRgb(inkRgb, paperRgb, 0.86));
  const textSubtle = ink;
  const textMuted = pickSubtleText(inkRgb, paperRgb, bgEmphasis, 7.0, 0.88);
  const isSharp = document.documentElement.hasAttribute("data-sharp-corners");

  return {
    "cal-bg": paper,
    "cal-bg-subtle": rgbToHex(bgSubtle),
    "cal-bg-emphasis": rgbToHex(bgEmphasis),
    "cal-bg-muted": rgbToHex(bgMuted),
    "cal-bg-info": rgbToHex(bgSubtle),
    "cal-text": ink,
    "cal-text-emphasis": ink,
    "cal-text-subtle": textSubtle,
    "cal-text-muted": textMuted,
    "cal-text-inverted": paper,
    "cal-border": border,
    "cal-border-subtle": borderSubtle,
    "cal-border-booker": borderBooker,
    "cal-border-emphasis": borderEmphasis,
    "cal-brand": ink,
    "cal-brand-emphasis": brandEmphasis,
    "cal-brand-text": paper,
    "cal-brand-subtle": rgbToHex(bgEmphasis),
    "cal-border-radius": isSharp ? "0px" : "12px",
  };
}

function trackBookingEvent(name, metadata = {}) {
  try {
    if (window.abodidJourneyTracker && typeof window.abodidJourneyTracker.track === "function") {
      window.abodidJourneyTracker.track(name, metadata);
      return;
    }
    if (typeof window.gtag === "function") {
      window.gtag("event", name, metadata);
    }
  } catch {
    // Analytics must never interrupt booking.
  }
}

function ensureCalLoader(onScriptError) {
  (function (C, A, L) {
    const p = function (a, ar) {
      a.q.push(ar);
    };
    const d = C.document;
    C.Cal =
      C.Cal ||
      function () {
        const cal = C.Cal;
        const ar = arguments;
        if (!cal.loaded) {
          cal.ns = {};
          cal.q = cal.q || [];
          const alreadyDefined = Boolean(C.customElements?.get("cal-modal-box"));
          if (!alreadyDefined && !d.getElementById(CAL_EMBED_SCRIPT_ID)) {
            const script = d.createElement("script");
            script.id = CAL_EMBED_SCRIPT_ID;
            script.src = A;
            script.async = true;
            // Remove after execution so Astro ClientRouter never clones/re-runs embed.js
            // (which throws when re-registering <cal-modal-box>).
            script.addEventListener("load", () => script.remove(), { once: true });
            script.addEventListener(
              "error",
              () => {
                script.remove();
                cal.loaded = false;
                onScriptError("blocked");
              },
              { once: true },
            );
            d.head.appendChild(script);
          }
          cal.loaded = true;
        }
        if (ar[0] === L) {
          const api = function () {
            p(api, arguments);
          };
          const namespace = ar[1];
          api.q = api.q || [];
          if (typeof namespace === "string") {
            cal.ns[namespace] = cal.ns[namespace] || api;
            p(cal.ns[namespace], ar);
            p(cal, ["initNamespace", namespace]);
          } else {
            p(cal, ar);
          }
          return;
        }
        p(cal, ar);
      };
  })(window, CAL_EMBED_SCRIPT_SRC, "init");

  if (!window.Cal.ns?.[CAL_NAMESPACE]) {
    window.Cal("init", CAL_NAMESPACE, { origin: CAL_ORIGIN });
  }
  return window.Cal.ns[CAL_NAMESPACE];
}

function initBookPage() {
  const root = document.querySelector("[data-book-page]");
  if (!root || pageBindings.has(root)) return;

  const lifecycle = new AbortController();
  const options = { signal: lifecycle.signal };
  pageBindings.set(root, lifecycle);

  const frame = root.querySelector(".book-calendar-frame");
  const embed = root.querySelector("[data-book-embed]");
  const directHost = root.querySelector("[data-book-direct]");
  const loading = root.querySelector("[data-book-loading]");
  const redirectPanel = root.querySelector("[data-book-redirect]");
  const redirectTitle = root.querySelector("[data-book-redirect-title]");
  const redirectCopy = root.querySelector("[data-book-redirect-copy]");
  const redirectLink = root.querySelector("[data-book-redirect-link]");
  const cancelRedirectBtn = root.querySelector("[data-book-cancel-redirect]");
  const retryBtn = root.querySelector("[data-book-retry]");
  const confirmation = root.querySelector("[data-book-confirmation]");
  const timezoneEl = root.querySelector("[data-book-timezone]");
  const calLink = root.dataset.bookCalLink || "abodid/30min";
  const html = document.documentElement;
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  const originalScheme = html.style.colorScheme;
  const originalThemeColor = themeColorMeta?.getAttribute("content") || "";
  const originalPaperOverride = document.body.style.getPropertyValue("--book-paper");
  const originalInkOverride = document.body.style.getPropertyValue("--book-ink");
  const originalInverseBg = document.body.style.getPropertyValue("--book-inverse-bg");
  const originalInverseFg = document.body.style.getPropertyValue("--book-inverse-fg");
  const originalSiteInk = document.body.style.getPropertyValue("--site-palette-ink");

  // Detect visitor timezone and update fallback links + readout.
  let visitorTimeZone = "";
  let displayTimeZone = "";
  try {
    visitorTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    displayTimeZone = visitorTimeZone === "Asia/Calcutta" ? "Asia/Kolkata" : visitorTimeZone;
  } catch {
    visitorTimeZone = "";
    displayTimeZone = "";
  }

  root.querySelectorAll("[data-book-external]").forEach((link) => {
    if (displayTimeZone) {
      try {
        const url = new URL(link.href);
        url.searchParams.set("timeZone", displayTimeZone);
        link.href = url.href;
      } catch {
        // Keep base URL if parsing fails.
      }
    }
    link.addEventListener("click", () => {
      trackBookingEvent("booking_external_clicked", { route: "/book" });
    }, options);
  });

  if (timezoneEl && displayTimeZone) {
    try {
      const date = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      const formatter = new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
        timeZone: visitorTimeZone,
      });
      const startHour = String(timezoneEl.dataset.startHour || "9").padStart(2, "0");
      const endHour = String(timezoneEl.dataset.endHour || "21").padStart(2, "0");
      const start = new Date(`${date}T${startHour}:00:00+05:30`);
      const end = new Date(`${date}T${endHour}:00:00+05:30`);
      timezoneEl.textContent = `Showing times in ${displayTimeZone}. Typical hours: ${formatter.format(start)}–${formatter.format(end)} locally (09:00–21:00 IST).`;
    } catch {
      timezoneEl.textContent = `All times in the calendar adjust automatically to your local time zone (${displayTimeZone}).`;
    }
  }

  const calPageUrl = (() => {
    try {
      const url = new URL(CAL_DIRECT_PAGE_URL);
      if (displayTimeZone) url.searchParams.set("timeZone", displayTimeZone);
      return url.href;
    } catch {
      return CAL_DIRECT_PAGE_URL;
    }
  })();

  let calApi = null;
  let lastThemeSignature = "";
  let themeFrame = 0;

  const setEmbedState = (state) => {
    if (!frame) return;
    frame.dataset.calendarState = state;
    if (loading) loading.hidden = state !== "loading";
    if (directHost) directHost.hidden = state !== "official";
    if (redirectPanel) redirectPanel.hidden = state !== "redirect";
  };

  const applyThemeSync = (pushToCal = true) => {
    const pair = resolveReadablePair();
    const paperHex = rgbToHex(pair.paperRgb);
    const inkHex = rgbToHex(pair.inkRgb);
    const mode = pair.isDark ? "dark" : "light";
    const isSharp = html.hasAttribute("data-sharp-corners");

    html.style.colorScheme = mode;
    if (frame) frame.style.colorScheme = mode;
    themeColorMeta?.setAttribute("content", paperHex);

    if (pair.adjusted) {
      document.body.style.setProperty("--site-palette-ink", inkHex);
      document.body.style.setProperty("--book-ink", inkHex);
      document.body.style.setProperty("--book-inverse-bg", inkHex);
      document.body.style.setProperty("--book-inverse-fg", paperHex);
      document.body.dataset.bookContrast = "adjusted";
    } else {
      if (originalSiteInk) document.body.style.setProperty("--site-palette-ink", originalSiteInk);
      else document.body.style.removeProperty("--site-palette-ink");
      if (originalInkOverride) document.body.style.setProperty("--book-ink", originalInkOverride);
      else document.body.style.removeProperty("--book-ink");
      if (originalInverseBg) document.body.style.setProperty("--book-inverse-bg", originalInverseBg);
      else document.body.style.removeProperty("--book-inverse-bg");
      if (originalInverseFg) document.body.style.setProperty("--book-inverse-fg", originalInverseFg);
      else document.body.style.removeProperty("--book-inverse-fg");
      delete document.body.dataset.bookContrast;
    }

    const signature = `${paperHex}|${inkHex}|${mode}|${isSharp}`;
    if (pushToCal && calApi && signature !== lastThemeSignature) {
      lastThemeSignature = signature;
      const vars = buildCalThemeVars(pair);
      calApi("ui", {
        theme: mode,
        cssVarsPerTheme: {
          light: vars,
          dark: vars,
        },
        hideEventTypeDetails: false,
        layout: "month_view",
      });
    }

    return { pair, mode };
  };

  const scheduleThemeSync = () => {
    cancelAnimationFrame(themeFrame);
    queueMicrotask(() => {
      if (!lifecycle.signal.aborted) applyThemeSync(true);
    });
    themeFrame = requestAnimationFrame(() => applyThemeSync(true));
  };

  applyThemeSync(false);

  // 3-tier resilient loading:
  //   Tier 1: Themed inline Cal.com embed (default).
  //   Tier 2: Plain official Cal.com direct iframe (no custom theme, no embed.js).
  //   Tier 3: Smooth redirect straight to cal.com/abodid/30min (guarded against Back loops).
  let tier = "loading";
  let tier1Timer = 0;
  let tier2Timer = 0;
  let redirectInterval = 0;
  let iframeObserver = null;

  const clearTimers = () => {
    clearTimeout(tier1Timer);
    clearTimeout(tier2Timer);
    clearInterval(redirectInterval);
  };

  const stopRedirect = () => {
    clearInterval(redirectInterval);
    if (redirectTitle) redirectTitle.textContent = "Book directly on Cal.com.";
    if (redirectCopy) {
      redirectCopy.textContent =
        "The calendar could not be embedded in this browser. Open Cal.com directly to pick your 30-minute Google Meet slot, try loading it again, or email me.";
    }
    if (cancelRedirectBtn) cancelRedirectBtn.hidden = true;
    if (retryBtn) retryBtn.hidden = false;
  };

  const markThemedReady = () => {
    if (lifecycle.signal.aborted || tier === "ready") return;
    tier = "ready";
    clearTimers();
    directHost?.replaceChildren();
    setEmbedState("ready");
  };

  const startTier3Redirect = () => {
    if (lifecycle.signal.aborted || tier === "ready" || tier === "official" || tier === "redirect") return;
    tier = "redirect";
    clearTimers();
    directHost?.replaceChildren();
    if (redirectLink) redirectLink.href = calPageUrl;
    setEmbedState("redirect");
    trackBookingEvent("booking_embed_redirect_fallback", { route: "/book" });

    // Avoid trapping visitors who hit Back from Cal.com.
    let alreadyRedirected = false;
    try {
      alreadyRedirected = sessionStorage.getItem(REDIRECT_GUARD_KEY) === "1";
    } catch {
      alreadyRedirected = false;
    }

    if (alreadyRedirected) {
      stopRedirect();
      return;
    }

    let remaining = REDIRECT_COUNTDOWN_SECONDS;
    if (cancelRedirectBtn) cancelRedirectBtn.hidden = false;
    if (retryBtn) retryBtn.hidden = true;
    if (redirectTitle) redirectTitle.textContent = "Opening the booking calendar…";
    if (redirectCopy) {
      redirectCopy.textContent = `Taking you straight to Cal.com to pick your 30-minute Google Meet slot in ${remaining} seconds…`;
    }

    redirectInterval = setInterval(() => {
      if (lifecycle.signal.aborted || tier !== "redirect") {
        clearInterval(redirectInterval);
        return;
      }
      remaining -= 1;
      if (remaining > 0) {
        if (redirectCopy) {
          redirectCopy.textContent = `Taking you straight to Cal.com to pick your 30-minute Google Meet slot in ${remaining} second${remaining === 1 ? "" : "s"}…`;
        }
        return;
      }
      clearInterval(redirectInterval);
      try {
        sessionStorage.setItem(REDIRECT_GUARD_KEY, "1");
      } catch {
        // Ignore storage errors in restricted browsing modes.
      }
      window.location.assign(calPageUrl);
    }, 1000);
  };

  const startTier2Official = () => {
    if (lifecycle.signal.aborted || tier === "ready" || tier === "official-loading" || tier === "official") return;
    tier = "official-loading";
    clearTimers();
    iframeObserver?.disconnect();
    trackBookingEvent("booking_embed_official_fallback", { route: "/book" });

    if (!directHost) {
      startTier3Redirect();
      return;
    }

    directHost.replaceChildren();
    const directIframe = document.createElement("iframe");
    directIframe.className = "book-cal-direct-iframe";
    directIframe.title = "Book a 30-minute call with Abodid Sahoo via Cal.com";
    directIframe.loading = "eager";
    directIframe.setAttribute("allow", "camera; microphone; fullscreen");
    let directSettled = false;
    const probeController = new AbortController();
    const onDirectAbort = () => probeController.abort();
    lifecycle.signal.addEventListener("abort", onDirectAbort, { once: true });

    const confirmDirectReady = () => {
      if (directSettled || lifecycle.signal.aborted || tier !== "official-loading") return;
      directSettled = true;
      probeController.abort();
      clearTimeout(tier2Timer);
      tier = "official";
      setEmbedState("official");
    };

    const failDirect = () => {
      if (directSettled || lifecycle.signal.aborted || tier !== "official-loading") return;
      directSettled = true;
      probeController.abort();
      window.removeEventListener("message", onDirectMessage);
      startTier3Redirect();
    };

    const onDirectMessage = (event) => {
      if (event.origin !== "https://cal.com" && event.origin !== CAL_ORIGIN) return;
      const payload = event.data;
      if (!payload || payload.originator !== "CAL") return;
      confirmDirectReady();
      if (payload.type === "__dimensionChanged") {
        const nextHeight = Number(payload.data?.iframeHeight);
        if (Number.isFinite(nextHeight) && nextHeight >= 480 && nextHeight <= 2400) {
          directIframe.style.height = `${Math.ceil(nextHeight)}px`;
        }
      }
      if (payload.type === "bookingSuccessful" || payload.type === "bookingSuccessfulV2") {
        if (confirmation) {
          confirmation.hidden = false;
          confirmation.scrollIntoView({
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
            block: "nearest",
          });
        }
        trackBookingEvent("booking_completed", { route: "/book", duration_minutes: 30, tier: "official" });
      }
    };

    window.addEventListener("message", onDirectMessage, options);

    // Note: Chromium fires iframe "load" even for blocked error pages, so rely on
    // Cal.com's postMessage handshake and a lightweight reachability probe instead.
    directIframe.addEventListener("error", failDirect, { once: true, signal: lifecycle.signal });

    const directUrl = (() => {
      try {
        const url = new URL(CAL_DIRECT_EMBED_URL);
        if (displayTimeZone) url.searchParams.set("timeZone", displayTimeZone);
        return url.href;
      } catch {
        return CAL_DIRECT_EMBED_URL;
      }
    })();
    directIframe.src = directUrl;
    directHost.append(directIframe);
    setEmbedState("official");

    fetch(directUrl, { mode: "no-cors", signal: probeController.signal }).catch((err) => {
      if (err?.name === "AbortError") return;
      failDirect();
    });

    tier2Timer = setTimeout(() => {
      if (!directSettled && !lifecycle.signal.aborted && tier === "official-loading") {
        failDirect();
      }
    }, TIER2_TIMEOUT_MS);
  };

  // Mount Tier 1: themed inline Cal.com embed (reusing abodid/30min from /club/book).
  const mountTier1Themed = () => {
    if (!embed || lifecycle.signal.aborted) return;
    tier = "loading";
    clearTimers();
    directHost?.replaceChildren();
    setEmbedState("loading");

    tier1Timer = setTimeout(() => {
      if (tier === "loading") startTier2Official();
    }, TIER1_TIMEOUT_MS);

    const { mode: initialMode } = applyThemeSync(false);
    embed.replaceChildren();
    iframeObserver?.disconnect();
    try {
      calApi = ensureCalLoader(() => {
        if (tier === "loading") startTier2Official();
      });

      calApi("on", {
        action: "linkReady",
        callback: () => {
          if (tier === "loading" || tier === "official-loading") markThemedReady();
        },
      });

      calApi("on", {
        action: "linkFailed",
        callback: () => {
          if (tier === "loading") startTier2Official();
        },
      });

      const onBooked = () => {
        if (lifecycle.signal.aborted) return;
        if (confirmation) {
          confirmation.hidden = false;
          confirmation.scrollIntoView({
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
            block: "nearest",
          });
        }
        trackBookingEvent("booking_completed", { route: "/book", duration_minutes: 30 });
      };

      calApi("on", { action: "bookingSuccessful", callback: onBooked });
      calApi("on", { action: "bookingSuccessfulV2", callback: onBooked });

      calApi("inline", {
        elementOrSelector: embed,
        config: {
          layout: "month_view",
          useSlotsViewOnSmallScreen: "true",
          theme: initialMode,
        },
        calLink,
      });

      lastThemeSignature = "";
      applyThemeSync(true);

      // Fallback readiness detection if the iframe loads without firing linkReady.
      iframeObserver = new MutationObserver(() => {
        const iframe = embed.querySelector("iframe");
        if (!iframe) return;
        iframeObserver.disconnect();
        iframe.setAttribute("title", "Book a 30-minute call with Abodid Sahoo via Cal.com");
        iframe.addEventListener(
          "load",
          () => {
            if (tier === "loading") markThemedReady();
          },
          { once: true, signal: lifecycle.signal },
        );
        iframe.addEventListener(
          "error",
          () => {
            if (tier === "loading") startTier2Official();
          },
          { once: true, signal: lifecycle.signal },
        );
      });
      iframeObserver.observe(embed, { childList: true, subtree: true });
    } catch {
      startTier2Official();
    }
  };

  cancelRedirectBtn?.addEventListener("click", stopRedirect, options);

  retryBtn?.addEventListener(
    "click",
    () => {
      try {
        sessionStorage.removeItem(REDIRECT_GUARD_KEY);
      } catch {
        // Ignore storage errors.
      }
      if (!window.customElements?.get("cal-modal-box")) {
        delete window.Cal;
      }
      mountTier1Themed();
    },
    options,
  );

  let hasCachedTokens = false;
  try {
    hasCachedTokens = Boolean(localStorage.getItem(TOKEN_CACHE_KEY));
  } catch {
    hasCachedTokens = false;
  }

  // On a cold first visit with no cached theme, wait briefly for DesignTokenRuntime
  // so Cal.com mounts with the published theme's light/dark polarity on the first paint.
  if (!hasCachedTokens && !html.hasAttribute("data-site-palette")) {
    let mounted = false;
    const startMount = () => {
      if (mounted || lifecycle.signal.aborted) return;
      mounted = true;
      clearTimeout(tokenWaitTimer);
      mountTier1Themed();
    };
    const tokenWaitTimer = setTimeout(startMount, TOKEN_WAIT_MS);
    lifecycle.signal.addEventListener("abort", () => clearTimeout(tokenWaitTimer), { once: true });
    window.addEventListener("design-tokens:loaded", startMount, { once: true, signal: lifecycle.signal });
    window.addEventListener("site-theme:published", startMount, { once: true, signal: lifecycle.signal });
  } else {
    mountTier1Themed();
  }

  const themeObserver = new MutationObserver(scheduleThemeSync);
  themeObserver.observe(html, {
    attributes: true,
    attributeFilter: ["data-theme", "data-site-palette", "data-sharp-corners", "style"],
  });
  window.addEventListener("site-theme:published", scheduleThemeSync, options);
  window.addEventListener("design-tokens:loaded", scheduleThemeSync, options);
  window.addEventListener("design-tokens:published", scheduleThemeSync, options);

  document.addEventListener(
    "astro:before-swap",
    () => {
      themeObserver.disconnect();
      iframeObserver?.disconnect();
      cancelAnimationFrame(themeFrame);
      clearTimers();
      html.style.colorScheme = originalScheme;
      if (originalThemeColor) themeColorMeta?.setAttribute("content", originalThemeColor);
      if (originalPaperOverride) document.body.style.setProperty("--book-paper", originalPaperOverride);
      else document.body.style.removeProperty("--book-paper");
      if (originalInkOverride) document.body.style.setProperty("--book-ink", originalInkOverride);
      else document.body.style.removeProperty("--book-ink");
      if (originalInverseBg) document.body.style.setProperty("--book-inverse-bg", originalInverseBg);
      else document.body.style.removeProperty("--book-inverse-bg");
      if (originalInverseFg) document.body.style.setProperty("--book-inverse-fg", originalInverseFg);
      else document.body.style.removeProperty("--book-inverse-fg");
      if (originalSiteInk) document.body.style.setProperty("--site-palette-ink", originalSiteInk);
      else document.body.style.removeProperty("--site-palette-ink");
      delete document.body.dataset.bookContrast;
      lifecycle.abort();
    },
    { once: true, signal: lifecycle.signal },
  );
}

initBookPage();
document.addEventListener("astro:page-load", initBookPage);
