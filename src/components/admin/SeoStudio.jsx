import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Image as ImageIcon,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import {
  formatSeoTitle,
  getSeoReadiness,
  mergeManagedSeoPages,
  normalizeSeoPagePath,
  SEO_SITE_URL,
} from "../../lib/seoMetadata.js";
import AdminPageHeader from "./AdminPageHeader";
import "./seo-studio.css";

const EMPTY_FORM = {
  id: null,
  page_path: "/",
  page_title: "",
  focus_keyword: "",
  meta_title: "",
  meta_description: "",
  og_image_url: "",
  og_image_alt: "",
  og_type: "website",
  robots_index: true,
  is_active: true,
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "needs_setup", label: "Needs setup" },
  { id: "ready", label: "Ready" },
];

const cleanPayloadValue = (value) => {
  const cleaned = typeof value === "string" ? value.trim() : value;
  return cleaned === "" ? null : cleaned;
};

const buildOgFile = (file) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    const sourceUrl = URL.createObjectURL(file);

    image.onload = () => {
      try {
        const width = 1200;
        const height = 630;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Your browser could not prepare this image.");

        const scale = Math.max(width / image.width, height / image.height);
        const drawWidth = image.width * scale;
        const drawHeight = image.height * scale;
        const x = (width - drawWidth) / 2;
        const y = (height - drawHeight) / 2;

        context.drawImage(image, x, y, drawWidth, drawHeight);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(sourceUrl);
            if (!blob) {
              reject(new Error("The social image could not be processed."));
              return;
            }
            resolve(
              new File([blob], `og-${Date.now()}.jpg`, {
                type: "image/jpeg",
              }),
            );
          },
          "image/jpeg",
          0.9,
        );
      } catch (error) {
        URL.revokeObjectURL(sourceUrl);
        reject(error);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(sourceUrl);
      reject(new Error("Please choose a valid JPG, PNG, or WebP image."));
    };
    image.src = sourceUrl;
  });

const getPageKey = (page) => page?.id || page?.page_path || "";

const getPageStatus = (page) => {
  const readiness = getSeoReadiness(page);
  if (readiness.searchReady && readiness.socialReady) {
    return { tone: "ready", label: "Ready" };
  }
  if (readiness.searchReady) {
    return { tone: "partial", label: "Search ready" };
  }
  if (readiness.state === "draft") {
    return { tone: "draft", label: "Inactive" };
  }
  if (readiness.state === "warning") {
    return { tone: "partial", label: "Incomplete" };
  }
  return { tone: "missing", label: "Default" };
};

const buildSocialPreviewUrl = (page) => {
  if (!page) return "";
  return (
    page.og_image_url ||
    `/api/og?title=${encodeURIComponent(
      page.meta_title || page.page_title || "Abodid Sahoo",
    )}&description=${encodeURIComponent(page.meta_description || "")}`
  );
};

export default function SeoStudio() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState(null);
  const [selectedPageKey, setSelectedPageKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState(null);
  const [verification, setVerification] = useState(null);
  const noticeTimerRef = useRef(null);
  const requestedEditRef = useRef(
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("edit"),
  );
  const requestedPrefillRef = useRef(
    typeof window === "undefined"
      ? null
      : (() => {
          const params = new URLSearchParams(window.location.search);
          const pagePath = params.get("edit");
          if (!pagePath) return null;
          return {
            page_path: pagePath,
            page_title: params.get("prefill_page_title") || "",
            meta_title: params.get("prefill_meta_title") || "",
            meta_description: params.get("prefill_meta_description") || "",
            og_image_url: params.get("prefill_og_image_url") || "",
            og_image_alt: params.get("prefill_og_image_alt") || "",
            robots_index: params.get("prefill_robots_index") !== "false",
            is_active: true,
          };
        })(),
  );

  const pages = useMemo(() => mergeManagedSeoPages(rows), [rows]);

  const filterCounts = useMemo(() => {
    let ready = 0;
    pages.forEach((page) => {
      const readiness = getSeoReadiness(page);
      if (readiness.searchReady && readiness.socialReady) ready += 1;
    });
    return {
      all: pages.length,
      ready,
      needs_setup: pages.length - ready,
    };
  }, [pages]);

  const filteredPages = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return pages.filter((page) => {
      const readiness = getSeoReadiness(page);
      const isComplete = readiness.searchReady && readiness.socialReady;
      if (filter === "ready" && !isComplete) return false;
      if (filter === "needs_setup" && isComplete) return false;
      if (!normalizedQuery) return true;
      return [page.page_title, page.page_path, page.focus_keyword]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(normalizedQuery));
    });
  }, [pages, query, filter]);

  const selectedPage = useMemo(
    () =>
      pages.find((page) => getPageKey(page) === selectedPageKey) ||
      pages[0] ||
      null,
    [pages, selectedPageKey],
  );

  useEffect(() => {
    loadMetadata();
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const notify = (type, message) => {
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    setNotice({ type, message });
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 4500);
  };

  const setEditParam = (value) => {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set("edit", value);
    else url.searchParams.delete("edit");
    window.history.replaceState({}, "", url);
  };

  const openEditor = (page) => {
    setSelectedPageKey(getPageKey(page));
    setForm({
      ...EMPTY_FORM,
      ...page,
      id: page.id || null,
      page_path: normalizeSeoPagePath(page.page_path),
      page_title: page.page_title || "",
      focus_keyword: page.focus_keyword || "",
      meta_title: page.meta_title || "",
      meta_description: page.meta_description || "",
      og_image_url: page.og_image_url || "",
      og_image_alt: page.og_image_alt || "",
      robots_index: page.robots_index !== false,
      is_active: page.is_active ?? true,
    });
    setVerification(null);
    setEditParam(page.id || page.page_path);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const closeEditor = () => {
    setForm(null);
    setVerification(null);
    setEditParam(null);
  };

  const loadMetadata = async (preferredEdit = null) => {
    setLoading(true);
    setError("");
    const { data, error: loadError } = await supabase
      .from("page_metadata")
      .select("*")
      .order("page_path", { ascending: true });

    if (loadError) {
      setError(loadError.message);
      setLoading(false);
      return;
    }

    const nextRows = data || [];
    setRows(nextRows);
    setLoading(false);

    const merged = mergeManagedSeoPages(nextRows);
    setSelectedPageKey((current) =>
      merged.some((page) => getPageKey(page) === current)
        ? current
        : getPageKey(merged[0]),
    );

    const editKey = preferredEdit || requestedEditRef.current;
    requestedEditRef.current = null;
    if (editKey) {
      const requestedPage = merged.find(
        (page) => page.id === editKey || page.page_path === editKey,
      );
      const requestedPrefill = requestedPrefillRef.current;
      requestedPrefillRef.current = null;
      if (requestedPage || requestedPrefill) {
        const page = {
          ...EMPTY_FORM,
          ...(requestedPrefill || {}),
          ...(requestedPage || {}),
        };
        openEditor(page);
      }
    }
  };

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setVerification(null);
  };

  const validateForm = () => {
    if (!form.page_path.trim()) return "Add a page path.";
    if (!form.page_title.trim()) return "Add an internal page name.";
    if (form.is_active && !form.focus_keyword.trim()) {
      return "Add the main search phrase for this page.";
    }
    if (form.is_active && !form.meta_title.trim()) return "Add an SEO title.";
    if (form.is_active && !form.meta_description.trim()) {
      return "Add a search description.";
    }
    if (form.og_image_url && !form.og_image_alt.trim()) {
      return "Describe the social image for accessibility.";
    }
    return null;
  };

  const savePage = async () => {
    const validationError = validateForm();
    if (validationError) {
      notify("error", validationError);
      return;
    }

    setSaving(true);
    const normalizedPath = normalizeSeoPagePath(form.page_path);
    const payload = {
      page_path: normalizedPath,
      page_title: form.page_title.trim(),
      focus_keyword: cleanPayloadValue(form.focus_keyword),
      meta_title: cleanPayloadValue(form.meta_title),
      meta_description: cleanPayloadValue(form.meta_description),
      og_image_url: cleanPayloadValue(form.og_image_url),
      og_image_alt: cleanPayloadValue(form.og_image_alt),
      og_type:
        normalizedPath === "/blog" || normalizedPath.startsWith("/blog/")
          ? "article"
          : "website",
      robots_index: Boolean(form.robots_index),
      is_active: Boolean(form.is_active),
    };

    const queryBuilder = form.id
      ? supabase.from("page_metadata").update(payload).eq("id", form.id)
      : supabase.from("page_metadata").upsert(payload, {
          onConflict: "page_path",
        });
    const { data, error: saveError } = await queryBuilder.select().single();

    setSaving(false);
    if (saveError) {
      notify("error", saveError.message);
      return;
    }

    setForm((current) => ({ ...current, ...data }));
    notify(
      "success",
      data.is_active
        ? "SEO settings published. Cached pages can take a few minutes to refresh."
        : "SEO override saved as inactive.",
    );
    await loadMetadata(data.id);
  };

  const uploadOgImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify("error", "Please choose an image file.");
      return;
    }

    setUploading(true);
    try {
      const preparedFile = await buildOgFile(file);
      const uniquePart =
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : Math.random().toString(36).slice(2);
      const filePath = `og-images/${Date.now()}-${uniquePart}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from("page-assets")
        .upload(filePath, preparedFile, {
          contentType: "image/jpeg",
          cacheControl: "31536000",
          upsert: false,
        });
      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from("page-assets")
        .getPublicUrl(filePath);
      updateField("og_image_url", data.publicUrl);
      notify("success", "Social image prepared at 1200 × 630 pixels.");
    } catch (uploadError) {
      notify("error", uploadError.message || "Image upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const verifyLivePage = async (targetPage = form) => {
    if (!targetPage?.is_active) {
      notify("error", "Enable the live SEO override before verifying it.");
      return;
    }

    setVerification({ loading: true, checks: [] });
    try {
      const path = normalizeSeoPagePath(targetPage.page_path);
      const separator = path.includes("?") ? "&" : "?";
      const response = await fetch(`${path}${separator}seo_verify=${Date.now()}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`The live page returned ${response.status}.`);
      }

      const html = await response.text();
      const documentCopy = new DOMParser().parseFromString(html, "text/html");
      const actualTitle =
        documentCopy.querySelector("title")?.textContent?.trim() || "";
      const actualDescription =
        documentCopy
          .querySelector('meta[name="description"]')
          ?.getAttribute("content") || "";
      const actualImage =
        documentCopy
          .querySelector('meta[property="og:image"]')
          ?.getAttribute("content") || "";
      const robots =
        documentCopy.querySelector('meta[name="robots"]')?.getAttribute("content") ||
        "";
      const expectedTitle = formatSeoTitle(
        targetPage.meta_title || targetPage.page_title,
      );
      const expectedDescription = (targetPage.meta_description || "").trim();
      const allowIndex = targetPage.robots_index !== false;

      const checks = [
        { label: "SEO title is live", pass: actualTitle === expectedTitle },
        {
          label: "Search description is live",
          pass: actualDescription === expectedDescription,
        },
        {
          label: "Social image is live",
          pass: targetPage.og_image_url
            ? actualImage === targetPage.og_image_url
            : actualImage.includes("/api/og"),
        },
        {
          label: allowIndex ? "Page can be indexed" : "Page is noindex",
          pass: allowIndex
            ? !robots.includes("noindex")
            : robots.includes("noindex"),
        },
      ];
      setVerification({ loading: false, checks });
    } catch (verificationError) {
      setVerification({
        loading: false,
        error: verificationError.message || "Verification failed.",
        checks: [],
      });
    }
  };

  if (loading) {
    return (
      <div className="seo-studio-state">
        <LoaderCircle className="spin" size={20} /> Loading SEO pages…
      </div>
    );
  }

  if (error) {
    return (
      <div className="seo-studio-error">
        <strong>SEO Studio could not load.</strong>
        <span>{error}</span>
        <button type="button" onClick={() => loadMetadata()}>
          Try again
        </button>
      </div>
    );
  }

  if (form) {
    const normalizedPath = normalizeSeoPagePath(form.page_path);
    const formattedPreviewTitle = formatSeoTitle(form.meta_title || form.page_title);
    const pageUrl = `${SEO_SITE_URL}${normalizedPath === "/" ? "/" : normalizedPath}`;
    const socialPreviewUrl = buildSocialPreviewUrl(form);

    return (
      <section className="seo-studio seo-editor-view">
        {notice && (
          <div role="status" className={`seo-toast ${notice.type}`}>
            {notice.message}
          </div>
        )}

        <header className="seo-studio-header seo-editor-header">
          <div className="seo-editor-heading">
            <button type="button" className="seo-back-button" onClick={closeEditor}>
              <ArrowLeft size={15} /> All pages
            </button>
            <h2>{form.page_title || "New SEO page"}</h2>
            <p className="seo-editor-path">{normalizedPath}</p>
          </div>
          <div className="seo-header-actions">
            <a
              href={normalizedPath}
              target="_blank"
              rel="noreferrer"
              className="seo-button secondary"
            >
              Open page <ArrowUpRight size={15} />
            </a>
            <button
              type="button"
              className="seo-button primary"
              onClick={savePage}
              disabled={saving || uploading}
            >
              {saving ? (
                <LoaderCircle className="spin" size={15} />
              ) : (
                <Check size={15} />
              )}
              Save settings
            </button>
          </div>
        </header>

        <div className="seo-editor-grid">
          <div className="seo-form-column">
            <section className="seo-panel">
              <div className="seo-panel-heading">
                <h3>Search appearance</h3>
                <p>Tell search engines and AI search what this page is about.</p>
              </div>

              <div className="seo-field-grid two-columns">
                <label className="seo-field">
                  <span className="seo-field-label">Page URL</span>
                  <input
                    value={form.page_path}
                    onChange={(event) => updateField("page_path", event.target.value)}
                    onBlur={() =>
                      updateField("page_path", normalizeSeoPagePath(form.page_path))
                    }
                    placeholder="/about"
                  />
                </label>
                <label className="seo-field">
                  <span className="seo-field-label">Internal page name</span>
                  <input
                    value={form.page_title}
                    onChange={(event) => updateField("page_title", event.target.value)}
                    placeholder="About"
                  />
                </label>
              </div>

              <label className="seo-field">
                <span className="seo-field-label">Main search phrase</span>
                <input
                  value={form.focus_keyword}
                  onChange={(event) => updateField("focus_keyword", event.target.value)}
                  placeholder="e.g. creative technology consultant"
                />
                <small>Planning only — not emitted as a meta-keywords tag.</small>
              </label>

              <label className="seo-field">
                <span className="seo-field-label-row">
                  <span className="seo-field-label">SEO title</span>
                  <span className="seo-char-count">{form.meta_title.length} chars</span>
                </span>
                <input
                  value={form.meta_title}
                  onChange={(event) => updateField("meta_title", event.target.value)}
                  placeholder="Creative Technology Consulting"
                />
                <small>The site name is appended automatically when missing.</small>
              </label>

              <label className="seo-field">
                <span className="seo-field-label-row">
                  <span className="seo-field-label">Search description</span>
                  <span className="seo-char-count">
                    {form.meta_description.length} chars
                  </span>
                </span>
                <textarea
                  value={form.meta_description}
                  onChange={(event) =>
                    updateField("meta_description", event.target.value)
                  }
                  placeholder="A clear, specific summary of what visitors will find on this page."
                  rows={4}
                />
                <small>Aim for a concise, useful one or two sentence summary.</small>
              </label>

              <div className="seo-divider" />

              <div className="seo-toggle-row">
                <div>
                  <strong>Allow search engines to index this page</strong>
                  <span>Turn off only for pages that should stay out of search.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.robots_index}
                  className={`seo-switch ${form.robots_index ? "on" : ""}`}
                  onClick={() => updateField("robots_index", !form.robots_index)}
                >
                  <span />
                </button>
              </div>
            </section>

            <section className="seo-panel">
              <div className="seo-panel-heading">
                <h3>Social sharing image</h3>
                <p>One image and alt text for LinkedIn, X, Facebook, and messages.</p>
              </div>

              {form.og_image_url ? (
                <div className="seo-image-editor">
                  <img
                    src={form.og_image_url}
                    alt={form.og_image_alt || "Current social preview"}
                  />
                  <div className="seo-image-actions">
                    <label
                      className="seo-button secondary compact"
                      htmlFor="seo-og-replace"
                    >
                      <Upload size={14} /> Replace image
                    </label>
                    <input
                      id="seo-og-replace"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={uploadOgImage}
                      hidden
                    />
                    <button
                      type="button"
                      className="seo-button danger compact"
                      onClick={() => updateField("og_image_url", "")}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  className={`seo-upload-zone ${uploading ? "uploading" : ""}`}
                  htmlFor="seo-og-upload"
                >
                  {uploading ? (
                    <LoaderCircle className="spin" size={22} />
                  ) : (
                    <ImageIcon size={22} />
                  )}
                  <strong>
                    {uploading ? "Preparing image…" : "Upload social image"}
                  </strong>
                  <span>JPG, PNG, or WebP · automatically fitted to 1200 × 630</span>
                  <input
                    id="seo-og-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={uploadOgImage}
                    hidden
                    disabled={uploading}
                  />
                </label>
              )}

              {form.og_image_url && (
                <label className="seo-field seo-field-after-media">
                  <span className="seo-field-label">Image description (alt text)</span>
                  <input
                    value={form.og_image_alt}
                    onChange={(event) => updateField("og_image_alt", event.target.value)}
                    placeholder="Describe the image clearly for screen readers"
                  />
                </label>
              )}
            </section>

            <section className="seo-panel compact-panel">
              <div className="seo-toggle-row">
                <div>
                  <strong>Use these settings on the live page</strong>
                  <span>When off, the page falls back to its built-in metadata.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.is_active}
                  className={`seo-switch ${form.is_active ? "on" : ""}`}
                  onClick={() => updateField("is_active", !form.is_active)}
                >
                  <span />
                </button>
              </div>
            </section>
          </div>

          <aside className="seo-editor-sidebar" aria-label="Live previews and verification">
            <section className="seo-preview-panel">
              <div className="seo-preview-heading">
                <span>Google preview</span>
                <small>Approximate</small>
              </div>
              <div className="google-preview-card">
                <div className="google-source-row">
                  <span className="google-favicon" aria-hidden="true">A</span>
                  <div>
                    <strong>Abodid Sahoo</strong>
                    <span>{pageUrl}</span>
                  </div>
                </div>
                <div className="google-title">{formattedPreviewTitle}</div>
                <p>
                  {form.meta_description || "Your search description will appear here."}
                </p>
              </div>
            </section>

            <section className="seo-preview-panel">
              <div className="seo-preview-heading">
                <span>Social preview</span>
                <small>{form.og_image_url ? "Custom image" : "Auto-generated"}</small>
              </div>
              <div className="social-preview-card">
                <img src={socialPreviewUrl} alt="Social sharing preview" />
                <div className="social-preview-copy">
                  <span>ABODID.COM</span>
                  <strong>{formattedPreviewTitle}</strong>
                  <p>
                    {form.meta_description || "Your social description will appear here."}
                  </p>
                </div>
              </div>
            </section>

            <section className="seo-preview-panel verification-panel">
              <div className="seo-preview-heading">
                <span>Live check</span>
                <ShieldCheck size={16} aria-hidden="true" />
              </div>
              <p>After saving, compare these settings with the live public HTML.</p>
              <button
                type="button"
                className="seo-button secondary full-width"
                onClick={() => verifyLivePage(form)}
                disabled={verification?.loading}
              >
                {verification?.loading ? (
                  <LoaderCircle className="spin" size={15} />
                ) : (
                  <ShieldCheck size={15} />
                )}
                Verify live page
              </button>
              {verification?.error && (
                <div className="verification-error">{verification.error}</div>
              )}
              {verification?.checks?.length > 0 && (
                <ul className="verification-list">
                  {verification.checks.map((check) => (
                    <li key={check.label} className={check.pass ? "pass" : "fail"}>
                      {check.pass ? <Check size={14} /> : <X size={14} />}
                      {check.label}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </section>
    );
  }

  const activePage = selectedPage || EMPTY_FORM;
  const activePath = normalizeSeoPagePath(activePage.page_path);
  const activeUrl = `${SEO_SITE_URL}${activePath === "/" ? "/" : activePath}`;
  const activeTitle = formatSeoTitle(
    activePage.meta_title || activePage.page_title,
  );
  const activeReadiness = getSeoReadiness(activePage);
  const activeStatus = getPageStatus(activePage);
  const socialPreviewUrl = buildSocialPreviewUrl(activePage);

  return (
    <section className="seo-studio">
      {notice && (
        <div role="status" className={`seo-toast ${notice.type}`}>
          {notice.message}
        </div>
      )}

      <header className="seo-studio-header">
        <AdminPageHeader
          headingId="seo-studio-title"
          title="SEO Studio"
          description="Here's where the real magic happens."
        />
        <button
          type="button"
          className="seo-button primary"
          onClick={() =>
            openEditor({
              ...EMPTY_FORM,
              page_path: "/new-page",
              page_title: "New page",
            })
          }
        >
          <Plus size={15} /> Add page
        </button>
      </header>

      <div className="seo-overview-grid">
        <nav className="seo-page-browser" aria-label="Site pages">
          <div className="seo-search-row">
            <Search size={15} className="seo-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search pages"
              aria-label="Search pages"
            />
            {query && (
              <button
                type="button"
                className="seo-search-clear"
                onClick={() => setQuery("")}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="seo-filter-tabs" role="group" aria-label="Filter pages">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`seo-filter-tab ${filter === item.id ? "is-active" : ""}`}
                onClick={() => setFilter(item.id)}
                aria-pressed={filter === item.id}
              >
                <span>{item.label}</span>
                <span className="seo-filter-count">{filterCounts[item.id]}</span>
              </button>
            ))}
          </div>

          <ul className="seo-page-list">
            {filteredPages.map((page) => {
              const status = getPageStatus(page);
              const isSelected = getPageKey(page) === getPageKey(activePage);

              return (
                <li key={getPageKey(page)}>
                  <button
                    type="button"
                    className={`seo-page-row ${isSelected ? "is-selected" : ""}`}
                    onClick={() => {
                      setSelectedPageKey(getPageKey(page));
                      setVerification(null);
                    }}
                    aria-current={isSelected ? "true" : undefined}
                  >
                    <span className="seo-page-identity">
                      <span className="seo-page-name">{page.page_title}</span>
                      <span className="seo-page-path">{page.page_path}</span>
                    </span>
                    <span
                      className={`seo-status-dot is-${status.tone}`}
                      title={status.label}
                      aria-hidden="true"
                    />
                    <span className="sr-only">{status.label}</span>
                  </button>
                </li>
              );
            })}

            {filteredPages.length === 0 && (
              <li className="seo-page-empty">
                <span>No pages match this view.</span>
              </li>
            )}
          </ul>
        </nav>

        <section
          className="seo-detail-panel"
          aria-label={`SEO details for ${activePage.page_title || "selected page"}`}
        >
          <header className="seo-detail-header">
            <div className="seo-detail-heading">
              <h3>{activePage.page_title || "Select a page"}</h3>
              <div className="seo-detail-subline">
                <span className="seo-detail-path">{activePath}</span>
                <span className="seo-meta-sep" aria-hidden="true">·</span>
                <span className={`seo-inline-status is-${activeStatus.tone}`}>
                  <span className={`seo-status-dot is-${activeStatus.tone}`} aria-hidden="true" />
                  {activeStatus.label}
                </span>
                <span className="seo-meta-sep" aria-hidden="true">·</span>
                <span className="seo-detail-index">
                  {activePage.robots_index === false ? "Noindex" : "Indexed"}
                </span>
              </div>
            </div>

            <div className="seo-detail-actions">
              <a
                href={activePath}
                target="_blank"
                rel="noreferrer"
                className="seo-button secondary compact"
              >
                Open <ArrowUpRight size={14} />
              </a>
              <button
                type="button"
                className="seo-button primary compact"
                onClick={() => openEditor(activePage)}
              >
                <Pencil size={13} /> Edit SEO
              </button>
            </div>
          </header>

          <div className="seo-preview-grid">
            <div className="seo-preview-block">
              <div className="seo-preview-heading">
                <span>Google preview</span>
                <small>Approximate</small>
              </div>
              <div className="google-preview-card">
                <div className="google-source-row">
                  <span className="google-favicon" aria-hidden="true">A</span>
                  <div>
                    <strong>Abodid Sahoo</strong>
                    <span>{activeUrl}</span>
                  </div>
                </div>
                <div className="google-title">{activeTitle}</div>
                <p>
                  {activePage.meta_description ||
                    "No custom search description set yet."}
                </p>
              </div>
            </div>

            <div className="seo-preview-block">
              <div className="seo-preview-heading">
                <span>Social preview</span>
                <small>
                  {activePage.og_image_url ? "Custom image" : "Auto-generated"}
                </small>
              </div>
              <div className="social-preview-card">
                <img src={socialPreviewUrl} alt="Social sharing preview" />
                <div className="social-preview-copy">
                  <span>ABODID.COM</span>
                  <strong>{activeTitle}</strong>
                  <p>
                    {activePage.meta_description ||
                      "No custom social description set yet."}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="seo-metadata-summary">
            <div className="seo-summary-heading">
              <h4>Page metadata</h4>
              <span className="seo-summary-readiness">
                {activeReadiness.searchReady ? "Search configured" : "Search using defaults"}
                {" · "}
                {activeReadiness.socialReady ? "Custom social card" : "Auto social card"}
              </span>
            </div>

            <dl className="seo-meta-list">
              <div className="seo-meta-row">
                <dt>Main search phrase</dt>
                <dd className={activePage.focus_keyword ? "" : "is-empty"}>
                  {activePage.focus_keyword || "Not set"}
                </dd>
              </div>
              <div className="seo-meta-row">
                <dt>SEO title</dt>
                <dd className={activePage.meta_title ? "" : "is-empty"}>
                  {activePage.meta_title ? (
                    <>
                      <span>{activePage.meta_title}</span>
                      <small>{activePage.meta_title.length} chars</small>
                    </>
                  ) : (
                    "Using built-in page title"
                  )}
                </dd>
              </div>
              <div className="seo-meta-row">
                <dt>Search description</dt>
                <dd className={activePage.meta_description ? "" : "is-empty"}>
                  {activePage.meta_description ? (
                    <>
                      <span>{activePage.meta_description}</span>
                      <small>{activePage.meta_description.length} chars</small>
                    </>
                  ) : (
                    "Using built-in page description"
                  )}
                </dd>
              </div>
              <div className="seo-meta-row">
                <dt>Social image</dt>
                <dd className={activePage.og_image_url ? "" : "is-empty"}>
                  {activePage.og_image_url ? (
                    <>
                      <span>
                        Custom image (1200 × 630)
                        {activePage.og_image_alt
                          ? ` — ${activePage.og_image_alt}`
                          : ""}
                      </span>
                      {!activePage.og_image_alt && (
                        <small className="is-warn">Alt text missing</small>
                      )}
                    </>
                  ) : (
                    "Auto-generated from title & description"
                  )}
                </dd>
              </div>
              <div className="seo-meta-row">
                <dt>Override status</dt>
                <dd className={activePage.id && activePage.is_active ? "" : "is-empty"}>
                  {activePage.id
                    ? activePage.is_active
                      ? "Active on live page"
                      : "Saved as inactive"
                    : "Not yet configured"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="seo-detail-verify">
            <div className="seo-detail-verify-copy">
              <strong>Live HTML check</strong>
              <span>
                {activePage.id && activePage.is_active
                  ? "Compare saved settings against the live public page."
                  : "Activate custom SEO settings to verify them live."}
              </span>
            </div>
            <button
              type="button"
              className="seo-button secondary compact"
              onClick={() => verifyLivePage(activePage)}
              disabled={!activePage.id || !activePage.is_active || verification?.loading}
            >
              {verification?.loading ? (
                <LoaderCircle className="spin" size={14} />
              ) : (
                <ShieldCheck size={14} />
              )}
              Verify live
            </button>
            {verification?.error && (
              <div className="verification-error seo-verify-output">
                {verification.error}
              </div>
            )}
            {verification?.checks?.length > 0 && (
              <ul className="verification-list seo-verify-output">
                {verification.checks.map((check) => (
                  <li key={check.label} className={check.pass ? "pass" : "fail"}>
                    {check.pass ? <Check size={14} /> : <X size={14} />}
                    {check.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}
