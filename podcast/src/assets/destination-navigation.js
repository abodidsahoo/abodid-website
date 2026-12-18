(() => {
  if (window.siteDestination) return;

  const config = document.currentScript?.dataset || {};
  const headings = new Map(Object.entries(JSON.parse(config.destinations || "{}")));
  function addHeadings(values) {
    for (const [path, title] of Object.entries(values)) headings.set(path, title);
  }
  if (config.destinationHeadings?.startsWith("{")) addHeadings(JSON.parse(config.destinationHeadings));
  if (config.catalog) {
    // Also covers server-rendered pages and links added by a client-side filter.
    fetch(config.catalog, { priority: "low" }).then(response => response.ok ? response.json() : {}).then(addHeadings).catch(() => {});
  }
  const handoffKey = "site-destination-handoff";
  const siteHosts = new Set(["abodid.com", "www.abodid.com", "lab.abodid.com", "curation.abodid.com", "photos.abodid.com", "podcast.abodid.com"]);
  let active;
  let slowTimer;
  let hydration;
  let repaint;
  let shapeId = 0;
  const masked = new Map();
  const shapeSelector = "figure,picture,img,video,canvas,iframe,h1,h2,h3,h4,h5,h6,p,li,dt,dd,label,button,input,select,textarea";
  let nativeSource;

  const pathKey = url => url.origin + (url.pathname.replace(/\/+$/, "") || "/") + url.search;
  const clean = text => text?.replace(/\s+/g, " ").trim();
  function isPage(from, to) {
    if (!/^https?:$/.test(to.protocol) || (to.origin !== from.origin && !siteHosts.has(to.hostname))) return false;
    if (from.origin === to.origin && from.pathname === to.pathname && from.search === to.search) return false;
    if (/^\/(?:api|_astro|_image|_vercel|downloads|images|fonts|audio|scripts|icons)(?:\/|$)/i.test(to.pathname)) return false;
    return !/\.(?:pdf|zip|gz|dmg|exe|docx?|xlsx?|pptx?|csv|tsv|ics|vcf|epub|json|xml|rss|txt|md|css|m?js|wasm|woff2?|ttf|otf|svg|jpe?g|png|webp|avif|gif|ico|heic|mp[34]|webm|mov|wav|m4a|glb|gltf)$/i.test(to.pathname);
  }

  // Titles are browser metadata only. Never lift a clicked card's copy into the loader.
  function titleFor(url) {
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return headings.get(pathKey(url)) || headings.get(path) || "Loading page…";
  }

  const mainFor = doc => doc.querySelector("main, [role=main], .admin-wrapper");

  // Use the actual DOM and its styles. There are no route presets, viewport
  // guesses, cloned documents, or cached coordinates to become out of date.
  function prepare(doc, stage = "incoming") {
    const main = mainFor(doc);
    if (!main || masked.has(main)) return main;
    const record = { attributes: {}, targets: new Map() };
    for (const name of ["aria-busy", "aria-hidden", "inert", "data-destination-stage"]) record.attributes[name] = main.getAttribute(name);
    masked.set(main, record);
    main.setAttribute("aria-busy", "true");
    main.setAttribute("aria-hidden", "true");
    main.setAttribute("inert", "");
    main.dataset.destinationStage = stage;
    coverTargets(main);
    return main;
  }

  function coverTargets(main) {
    const record = masked.get(main);
    if (!record) return [];
    for (const target of main.querySelectorAll(shapeSelector)) {
      if (target.closest("template,[hidden],#destination-view") || target.parentElement?.closest("[data-destination-covered]")) continue;
      if (!record.targets.has(target)) {
        record.targets.set(target, target.style.getPropertyValue("--destination-delay"));
        target.dataset.destinationCovered = String(++shapeId);
      }
    }
    return [...record.targets.keys()].filter(target => target.isConnected);
  }

  function rectangles(target) {
    const bounds = target.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1 || bounds.bottom <= 0 || bounds.top >= innerHeight) return [];
    if (!target.matches("h1,h2,h3,h4,h5,h6,p,li,dt,dd,label") || target.querySelector("input,select,textarea")) return [bounds];
    // Text-node ranges preserve the real font, wrapping, indentation and final
    // line length. Selecting an inline wrapper would also return its whole box.
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    const lines = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.width < 1 || rect.height < 1 || rect.bottom <= 0 || rect.top >= innerHeight) continue;
        const line = lines.find(line => Math.abs(line.y - rect.y) < 2 && Math.abs(line.height - rect.height) < 2);
        if (line) {
          const right = Math.max(line.x + line.width, rect.right);
          line.x = Math.min(line.x, rect.x);
          line.width = right - line.x;
        } else lines.push({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });
      }
    }
    return lines;
  }

  function paint(view) {
    if (active !== view || !view.main?.isConnected || !view.dialog.isConnected) return;
    const content = view.dialog.querySelector(".destination-content");
    const fragment = document.createDocumentFragment();
    for (const target of coverTargets(view.main)) {
      const rects = rectangles(target);
      if (!rects.length) continue;
      const delay = Math.round(Math.max(0, Math.min(1, rects[0].y / innerHeight)) * 60);
      target.style.setProperty("--destination-delay", delay + "ms");
      target.setAttribute("data-destination-visible", "");
      const radius = getComputedStyle(target).borderRadius;
      for (const rect of rects) {
        const shape = document.createElement("i");
        shape.className = "destination-shape";
        shape.dataset.destinationFor = target.dataset.destinationCovered;
        shape.style.cssText = `left:${rect.x}px;top:${rect.y}px;width:${rect.width}px;height:${rect.height}px;border-radius:${radius};--destination-delay:${delay}ms`;
        fragment.append(shape);
      }
    }
    content.replaceChildren(fragment);
  }

  function schedulePaint() {
    cancelAnimationFrame(repaint);
    const view = active;
    if (view && view.phase !== "revealing") repaint = requestAnimationFrame(() => paint(view));
  }
  window.addEventListener("resize", schedulePaint, { passive: true });
  window.addEventListener("scroll", schedulePaint, { passive: true });

  function remember() {
    const heading = document.querySelector("main h1, [role=main] h1") || document.querySelector("body h1");
    const title = clean(heading?.textContent) || clean(document.title);
    if (title && !heading?.closest("#destination-view")) headings.set(pathKey(new URL(location.href)), title);
  }

  function markPendingImages(container) {
    for (const image of container.querySelectorAll("figure img, picture img, img[loading], img[width][height]")) {
      if (!image.complete) image.setAttribute("data-destination-image", "");
    }
  }
  function imageSettled(event) {
    if (event.target instanceof HTMLImageElement) event.target.removeAttribute("data-destination-image");
  }
  document.addEventListener("load", imageSettled, true);
  document.addEventListener("error", imageSettled, true);
  document.addEventListener("astro:hydrate", event => {
    if (event.target.closest("main, [role=main]")) markPendingImages(event.target);
  }, true);

  function clear() {
    clearTimeout(slowTimer);
    cancelAnimationFrame(repaint);
    hydration?.abort();
    hydration = undefined;
    active?.observer?.disconnect();
    active?.resize?.disconnect();
    if (active?.dialog.open) active.dialog.close();
    active?.dialog.remove();
    active = undefined;
    for (const [main, record] of masked) {
      for (const [name, value] of Object.entries(record.attributes)) {
        if (value === null) main.removeAttribute(name);
        else main.setAttribute(name, value);
      }
      for (const [target, delay] of record.targets) {
        target.removeAttribute("data-destination-covered");
        target.removeAttribute("data-destination-visible");
        if (delay) target.style.setProperty("--destination-delay", delay);
        else target.style.removeProperty("--destination-delay");
      }
    }
    masked.clear();
    document.documentElement.removeAttribute("data-destination-pending");
  }

  function mountDialog(view) {
    const dialog = document.createElement("dialog");
    dialog.id = "destination-view";
    dialog.setAttribute("aria-label", "Loading page");
    dialog.dataset.phase = view.phase;
    dialog.innerHTML = '<span class="destination-sr-only" tabindex="-1" autofocus>Loading page…</span><div class="destination-content" aria-busy="true" aria-hidden="true" inert></div><div class="destination-status" hidden><span>This page is taking a little longer.</span><a data-destination-retry>Reload page</a></div>';
    const retry = dialog.querySelector("a");
    retry.href = view.url.href;
    retry.addEventListener("click", event => {
      event.preventDefault();
      if (location.href === view.url.href) location.reload();
      else location.assign(view.url.href);
    });
    dialog.addEventListener("cancel", event => { event.preventDefault(); history.back(); });
    (document.body || document.documentElement).append(dialog);
    dialog.showModal();
    view.dialog = dialog;
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => { dialog.querySelector(".destination-status").hidden = false; }, Math.max(0, 8000 - (Date.now() - view.startedAt)));
  }

  function show(url, source, title = titleFor(url), startedAt = Date.now()) {
    if (active?.url.href === url.href && active.dialog.isConnected) return active;
    clear();
    const view = { url, title, startedAt, phase: "outgoing", main: prepare(document, "outgoing") };
    active = view;
    document.documentElement.setAttribute("data-destination-pending", "");
    mountDialog(view);
    paint(view);
    return view;
  }

  async function arrived() {
    const main = mainFor(document) || document.body;
    const view = active;
    if (!view) {
      remember();
      markPendingImages(main);
      return;
    }
    if (view.settling === main) return;
    view.settling = main;
    view.main = prepare(document) || main;
    view.phase = "incoming";
    if (!view.dialog.isConnected) mountDialog(view);
    else view.dialog.dataset.phase = "incoming";
    // Remove the old page's strips before measuring the new page. Wait for its
    // real typography and visible apps so a fallback layout is never advertised.
    view.dialog.querySelector(".destination-content").replaceChildren();
    hydration?.abort();
    hydration = new AbortController();
    const { signal } = hydration;
    view.observer = new MutationObserver(() => { coverTargets(main); schedulePaint(); });
    view.observer.observe(main, { childList: true, subtree: true });
    const pending = [...main.querySelectorAll("astro-island[ssr]")].filter(island => {
      if (!/^(?:load|only|visible)$/.test(island.getAttribute("client") || "")) return false;
      const range = document.createRange();
      range.selectNodeContents(island);
      const rect = range.getBoundingClientRect();
      return island.getAttribute("client") === "only" || (rect.bottom > 0 && rect.top < innerHeight);
    });
    const hydrated = pending.map(island => new Promise(resolve => {
      island.addEventListener("astro:hydrate", resolve, { once: true, signal });
      signal.addEventListener("abort", resolve, { once: true });
    }));
    await Promise.all([document.fonts?.ready, ...hydrated]);
    if (signal.aborted || active !== view || !main.isConnected) return;
    // Both layers use the same measured elements: the short crossfade changes
    // opacity only. No skeleton width, height, grid or typography can move them.
    paint(view);
    markPendingImages(main);
    view.phase = "revealing";
    main.dataset.destinationStage = "revealing";
    view.dialog.dataset.phase = "revealing";
    const animations = [...main.querySelectorAll("[data-destination-visible]")].flatMap(target => target.getAnimations());
    await Promise.allSettled(animations.map(animation => animation.finished));
    if (signal.aborted || active !== view) return;
    clear();
    remember();
    const focus = main.querySelector("h1") || main;
    if (!focus.hasAttribute("tabindex")) {
      focus.setAttribute("tabindex", "-1");
      focus.focus({ preventScroll: true });
      focus.removeAttribute("tabindex");
    } else focus.focus({ preventScroll: true });
  }

  // A new document can take over a native navigation before its app or body is ready.
  function carry(url, title) {
    try { sessionStorage.setItem(handoffKey, JSON.stringify({ url: pathKey(url), title, time: active?.startedAt || Date.now() })); } catch { /* Storage is optional. */ }
  }
  try {
    const handoff = JSON.parse(sessionStorage.getItem(handoffKey) || "null");
    sessionStorage.removeItem(handoffKey);
    if (handoff?.url === pathKey(new URL(location.href)) && Date.now() - handoff.time < 120000) {
      show(new URL(location.href), null, handoff.title, handoff.time);
    }
  } catch { /* An ordinary direct visit needs no handoff. */ }

  window.siteDestination = { isPage, show, clear, arrived, carry, remember, prepare };
  document.addEventListener("DOMContentLoaded", arrived, { once: true });
  window.addEventListener("pageshow", event => { if (event.persisted) { clear(); remember(); } });
  window.addEventListener("pagehide", () => {
    clear();
    if (nativeSource) document.title = nativeSource.title;
    nativeSource = undefined;
  });
  window.addEventListener("popstate", () => {
    if (nativeSource && location.href === nativeSource.url) {
      document.title = nativeSource.title;
      nativeSource = undefined;
      clear();
    }
  });

  // Runs after page controls and Astro have accepted or cancelled their own clicks.
  window.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.composedPath().find(node => node instanceof Element && node.matches("a[href],area[href]"));
    if (!link || link.closest("#destination-view") || link.hasAttribute("download")) return;
    const target = link.getAttribute("target") || document.querySelector("base[target]")?.target;
    if (target && target.toLowerCase() !== "_self") return;
    const url = new URL(link.getAttribute("href"), link.baseURI);
    const from = new URL(location.href);
    if (!isPage(from, url)) return;
    const view = show(url, link);
    if (url.origin !== from.origin) return;
    carry(url, view.title);
    // The native reload fills the entry we just opened, so Back returns to the source once.
    event.preventDefault();
    nativeSource = { url: from.href, title: document.title };
    try {
      if (link.dataset.astroHistory === "replace") history.replaceState(history.state, "", url);
      else history.pushState(null, "", url);
      document.title = view.title;
      location.reload();
    } catch { location.assign(url.href); }
  });
  // Covers location.assign/replace from app controls, and native browser traversals.
  window.navigation?.addEventListener("navigate", event => {
    if (event.destination.sameDocument || event.hashChange || event.downloadRequest != null || event.formData) return;
    const url = new URL(event.destination.url);
    if (!isPage(new URL(location.href), url)) return;
    const view = show(url, event.sourceElement);
    if (url.origin === location.origin) carry(url, view.title);
    event.signal.addEventListener("abort", () => { if (active === view) clear(); }, { once: true });
  });
})();
