import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Archive,
  ChevronDown,
  ExternalLink,
  Image as ImageIcon,
  LoaderCircle,
  Maximize2,
  X,
} from "lucide-react";
import {
  BLOCK_LABELS,
  getPortfolioBlockSummary,
  isVideoMediaUrl,
  normalizeTaxonomyTerm,
  slugify,
  validateProjectForPublish,
} from "../../../lib/portfolio/schema";
import { portfolioStudio } from "./projectStudio";
import PortfolioMediaPicker from "./PortfolioMediaPicker";
import PhotoDetailsFields from "../../admin/PhotoDetailsFields";

const TABS = [
  { id: "details", label: "Details" },
  { id: "story", label: "Story" },
  { id: "seo", label: "SEO" },
];

const TAXONOMY_GROUPS = [
  { groupType: "project_type", label: "Project type", placeholder: "e.g. Interactive, Exhibition…" },
  { groupType: "genre", label: "Genre", placeholder: "e.g. Film, Photography, Research…" },
  { groupType: "role", label: "Role", placeholder: "e.g. Director, Creative Producer…" },
];

const statusMeta = (status) => {
  switch (status) {
    case "published": return { label: "Published", className: "is-published" };
    case "wip": return { label: "In progress", className: "is-wip" };
    case "archived": return { label: "Archived", className: "is-archived" };
    default: return { label: "Draft", className: "is-draft" };
  }
};

const buildSeoStudioUrl = (slug, draft, studio = portfolioStudio) => {
  const safeSlug = slugify(slug) || "project-slug";
  const pagePath = studio.publicItemPath ? studio.publicItemPath(safeSlug) : `${studio.publicBase}/${safeSlug}`;
  const values = {
    section: "page_metadata",
    edit: pagePath,
    prefill_page_title: draft?.title || "Portfolio project",
    prefill_meta_title: draft?.seoTitle || draft?.title || "",
    prefill_meta_description: draft?.metaDescription || draft?.oneLineDescription || "",
    prefill_og_image_url: draft?.socialImageUrl || draft?.coverUrl || "",
    prefill_og_image_alt: draft?.coverAlt || draft?.title || "",
    prefill_robots_index: draft?.searchVisible === false ? "false" : "true",
  };
  const params = new URLSearchParams(Object.entries(values).filter(([, value]) => value !== ""));
  return `/admin/dashboard?${params.toString()}`;
};

const canonicalJson = (value) => {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        if (["id", "lockVersion", "revisionNumber"].includes(key)) return acc;
        if (value[key] !== undefined) acc[key] = canonicalJson(value[key]);
        return acc;
      }, {});
  }
  return value;
};

const hasContentDiff = (a, b) => {
  if (!a || !b) return false;
  return JSON.stringify(canonicalJson(a)) !== JSON.stringify(canonicalJson(b));
};

const EMPTY_PENDING_TAGS = { project_type: "", genre: "", role: "" };

const mergePendingTags = (terms = [], pending = EMPTY_PENDING_TAGS) => {
  let next = [...terms];
  for (const [groupType, rawValue] of Object.entries(pending || {})) {
    const parts = String(rawValue || "").split(",").map((part) => part.trim()).filter(Boolean);
    for (const part of parts) {
      const term = normalizeTaxonomyTerm(part, groupType);
      if (!term) continue;
      const exists = next.some(
        (item) => (item.groupType || item.group_type) === groupType
          && (item.slug || normalizeTaxonomyTerm(item, groupType)?.slug) === term.slug,
      );
      if (!exists) next.push(term);
    }
  }
  return next;
};

const pickProjectTypeLabel = (terms = []) => (
  terms.find((item) => (item.groupType || item.group_type) === "project_type")?.label
  || terms.find((item) => (item.groupType || item.group_type) === "genre")?.label
  || ""
);

function InlineTagField({ groupType, label, placeholder, terms = [], inputValue = "", onInputChange, onChange }) {
  const fieldId = useId();
  const groupTerms = terms.filter((term) => (term.groupType || term.group_type) === groupType);

  const addTag = () => {
    const nextTerms = mergePendingTags(terms, { [groupType]: inputValue });
    if (nextTerms.length !== terms.length) onChange(nextTerms);
    onInputChange("");
  };

  const removeTag = (slug) => {
    onChange(terms.filter((term) => !(
      (term.groupType || term.group_type) === groupType
      && (term.slug || normalizeTaxonomyTerm(term, groupType)?.slug) === slug
    )));
  };

  return (
    <div className="ps-field-group">
      <label className="ps-field-label" htmlFor={fieldId}>{label}</label>
      <div className="ps-slug-row">
        <input
          id={fieldId}
          className="ps-input"
          type="text"
          value={inputValue}
          placeholder={placeholder}
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent?.isComposing) return;
            event.preventDefault();
            addTag();
          }}
        />
        {inputValue.trim() && (
          <button type="button" className="ps-secondary-btn" onClick={addTag}>
            Add
          </button>
        )}
      </div>
      {groupTerms.length > 0 && (
        <div className="ps-tag-chips" aria-label={`${label} tags`}>
          {groupTerms.map((term) => {
            const slug = term.slug || normalizeTaxonomyTerm(term, groupType)?.slug;
            return (
              <button
                key={`${groupType}-${slug}`}
                type="button"
                className="ps-chip"
                onClick={() => removeTag(slug)}
                aria-label={`Remove ${term.label} from ${label}`}
                title="Remove tag"
              >
                <span>{term.label}</span>
                <X size={12} strokeWidth={2} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function PortfolioProjectInspector({
  summaryProject,
  studio = portfolioStudio,
  onClose,
  onProjectUpdated,
  onArchiveProject,
  onDirtyChange,
}) {
  const { loadAdminProject, publishPortfolioProject, savePortfolioDraft, updatePortfolioProjectIdentity, uploadPortfolioImage } = studio.services;
  const validateProject = studio.validate || validateProjectForPublish;
  const headingId = useId();
  const tabPanelId = useId();
  const altId = useId();
  const titleId = useId();
  const descId = useId();
  const yearId = useId();
  const locationId = useId();
  const durationId = useId();
  const slugId = useId();
  const briefId = useId();
  const contributionId = useId();
  const seoTitleId = useId();
  const metaDescId = useId();
  const uploadInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState("details");
  const [moreOpen, setMoreOpen] = useState(false);
  const [loadedProject, setLoadedProject] = useState(summaryProject);
  const [draft, setDraft] = useState(null);
  const [baselineDraft, setBaselineDraft] = useState(null);
  const [slugDraft, setSlugDraft] = useState(summaryProject?.slug || "");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);
  const [savingSlug, setSavingSlug] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [hasConflict, setHasConflict] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedUnpublished, setSavedUnpublished] = useState(false);
  const [pickerTarget, setPickerTarget] = useState(null); // 'cover' | 'social' | null
  const [pendingTags, setPendingTags] = useState(() => ({ ...EMPTY_PENDING_TAGS }));

  const draftRef = useRef(null);
  useEffect(() => { draftRef.current = draft; }, [draft]);

  const activeProject = loadedProject || summaryProject;
  const isPublished = activeProject?.status === "published" || activeProject?.status === "wip";
  const hasUnpublishedDraft = isPublished && (
    savedUnpublished || hasContentDiff(activeProject?.content, activeProject?.published_content)
  );
  const slugClean = slugify(slugDraft);
  const slugDirty = Boolean(slugClean && activeProject?.slug !== undefined && slugClean !== activeProject.slug);
  const hasPendingTags = Object.values(pendingTags).some((value) => String(value || "").trim().length > 0);
  const hasUnsaved = dirty || slugDirty || hasPendingTags;
  const showPublishButton = !isPublished || hasUnsaved || hasUnpublishedDraft;
  useEffect(() => { onDirtyChange?.(hasUnsaved); }, [hasUnsaved, onDirtyChange]);

  const hydrate = useCallback(async (projectId) => {
    setLoading(true);
    setError("");
    setHasConflict(false);
    setNotice("");
    setSavedUnpublished(false);
    setDirty(false);
    setPendingTags({ ...EMPTY_PENDING_TAGS });
    try {
      const result = await loadAdminProject(projectId);
      setLoadedProject(result.project);
      setDraft(result.draft);
      setBaselineDraft(result.draft);
      setSlugDraft(result.project.slug || "");
    } catch (err) {
      setError(err.message || "Could not load project details.");
    } finally {
      setLoading(false);
    }
  }, [loadAdminProject]);

  useEffect(() => {
    if (!summaryProject?.id) return;
    setLoadedProject(summaryProject);
    setSlugDraft(summaryProject.slug || "");
    setActiveTab("details");
    setMoreOpen(false);
    setDraft(null);
    setBaselineDraft(null);
    hydrate(summaryProject.id);
  }, [summaryProject?.id, hydrate]);

  const updateDraft = (patch) => {
    setDraft((current) => {
      if (!current) return current;
      const next = typeof patch === "function" ? patch(current) : { ...current, ...patch };
      return next;
    });
    setDirty(true);
    setNotice("");
    setError("");
  };

  const status = statusMeta(activeProject?.status);
  const fullEditorHref = `${studio.editorBase}/${activeProject?.slug || activeProject?.id}`;
  const coverUrl = draft?.coverUrl ?? summaryProject?.draft?.cover_url ?? "";
  const coverIsVideo = isVideoMediaUrl(coverUrl);
  const socialUrl = draft?.socialImageUrl || coverUrl;

  const handleSave = async () => {
    if (!draft || !activeProject?.id || saving) return;
    if (!dirty && !slugDirty && !hasPendingTags) return;
    setSaving(true);
    setError("");
    setHasConflict(false);
    setNotice("");
    try {
      const mergedTaxonomies = hasPendingTags
        ? mergePendingTags(draft.taxonomies || [], pendingTags)
        : (draft.taxonomies || []);
      const draftToSave = hasPendingTags ? { ...draft, taxonomies: mergedTaxonomies } : draft;
      let nextLockVersion = draftToSave.lockVersion;
      let savedDraft = draftToSave;
      let nextSlug = activeProject.slug;
      const now = new Date().toISOString();

      if (dirty || hasPendingTags) {
        nextLockVersion = await savePortfolioDraft(activeProject.id, draftToSave);
        savedDraft = { ...draftToSave, lockVersion: Number(nextLockVersion) };
        setDraft(savedDraft);
        setBaselineDraft(savedDraft);
        setPendingTags({ ...EMPTY_PENDING_TAGS });
        setDirty(false);
      }

      if (slugDirty && slugClean) {
        await updatePortfolioProjectIdentity(activeProject.id, { slug: slugClean });
        nextSlug = slugClean;
        setSlugDraft(slugClean);
      }

      setLoadedProject((prev) => ({
        ...prev,
        title: savedDraft.title,
        slug: nextSlug,
        updated_at: now,
      }));
      onProjectUpdated?.({
        id: activeProject.id,
        slug: nextSlug,
        title: savedDraft.title,
        updated_at: now,
        draft: {
          title: savedDraft.title,
          one_line_description: savedDraft.oneLineDescription,
          cover_url: savedDraft.coverUrl,
          cover_alt: savedDraft.coverAlt,
          year_start: savedDraft.yearStart,
          project_type: pickProjectTypeLabel(savedDraft.taxonomies),
          work_in_progress: savedDraft.workInProgress === true,
          lock_version: Number(nextLockVersion),
        },
      });
      if (isPublished) {
        setSavedUnpublished(true);
        setNotice("Draft saved. Publish when ready to update the live page.");
      } else {
        setNotice("Changes saved.");
      }
    } catch (err) {
      if (err.code === "PORTFOLIO_CONFLICT" || err.message === "PORTFOLIO_CONFLICT") {
        setHasConflict(true);
        setError("A newer version was saved elsewhere. Reload to avoid overwriting changes.");
      } else {
        setError(err.message || "Could not save changes.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePublishUpdate = async () => {
    if (!draft || !activeProject?.id || publishing || saving) return;
    const mergedTaxonomies = hasPendingTags
      ? mergePendingTags(draft.taxonomies || [], pendingTags)
      : (draft.taxonomies || []);
    const draftToSave = hasPendingTags ? { ...draft, taxonomies: mergedTaxonomies } : draft;
    const issues = validateProject(draftToSave);
    if (issues.length) {
      setError(`Publish blocked: ${issues[0]}.`);
      return;
    }
    setPublishing(true);
    setError("");
    setHasConflict(false);
    try {
      let publishVersion = draftToSave.lockVersion;
      if (dirty || hasPendingTags) {
        const nextLockVersion = await savePortfolioDraft(activeProject.id, draftToSave);
        const savedDraft = { ...draftToSave, lockVersion: Number(nextLockVersion) };
        publishVersion = Number(nextLockVersion);
        setDraft(savedDraft);
        setBaselineDraft(savedDraft);
        setPendingTags({ ...EMPTY_PENDING_TAGS });
        setDirty(false);
      }
      if (slugDirty && slugClean) {
        await updatePortfolioProjectIdentity(activeProject.id, { slug: slugClean });
        setSlugDraft(slugClean);
      }
      await publishPortfolioProject(activeProject.id, publishVersion);
      const refreshed = await loadAdminProject(activeProject.id);
      setLoadedProject(refreshed.project);
      setDraft(refreshed.draft);
      setBaselineDraft(refreshed.draft);
      setPendingTags({ ...EMPTY_PENDING_TAGS });
      setSlugDraft(refreshed.project.slug || "");
      setDirty(false);
      setSavedUnpublished(false);
      setNotice(refreshed.project.status === "wip" ? "Published (in progress)." : "Published live.");
      onProjectUpdated?.({
        id: refreshed.project.id,
        slug: refreshed.project.slug,
        status: refreshed.project.status,
        title: refreshed.project.title,
        published_at: refreshed.project.published_at,
        updated_at: refreshed.project.updated_at,
        draft: {
          title: refreshed.draft.title,
          one_line_description: refreshed.draft.oneLineDescription,
          cover_url: refreshed.draft.coverUrl,
          cover_alt: refreshed.draft.coverAlt,
          year_start: refreshed.draft.yearStart,
          project_type: pickProjectTypeLabel(refreshed.draft.taxonomies),
          work_in_progress: refreshed.draft.workInProgress === true,
          lock_version: Number(refreshed.draft.lockVersion),
        },
      });
    } catch (err) {
      setError(err.message || "Publishing failed. Your draft is safe.");
    } finally {
      setPublishing(false);
    }
  };

  const handleSetStatus = async (nextStatus) => {
    if (!activeProject?.id || changingStatus) return;
    setChangingStatus(true);
    setError("");
    setNotice("");
    try {
      await updatePortfolioProjectIdentity(activeProject.id, { status: nextStatus });
      const now = new Date().toISOString();
      setLoadedProject((prev) => ({ ...prev, status: nextStatus, updated_at: now }));
      onProjectUpdated?.({ id: activeProject.id, status: nextStatus, updated_at: now });
      setSavedUnpublished(false);
      setNotice(nextStatus === "draft" ? "Moved to drafts." : `Status changed to ${nextStatus}.`);
    } catch (err) {
      setError(err.message || "Could not update project status.");
    } finally {
      setChangingStatus(false);
    }
  };

  const handleSaveSlug = async () => {
    const clean = slugify(slugDraft);
    if (!clean || !activeProject?.id || savingSlug) return;
    setSavingSlug(true);
    setError("");
    setNotice("");
    try {
      await updatePortfolioProjectIdentity(activeProject.id, { slug: clean });
      setLoadedProject((prev) => ({ ...prev, slug: clean }));
      setSlugDraft(clean);
      onProjectUpdated?.({ id: activeProject.id, slug: clean });
      setNotice("Slug updated. Old public URL redirects automatically.");
    } catch (err) {
      setError(err.message || "Could not update slug.");
    } finally {
      setSavingSlug(false);
    }
  };

  const handleCancel = () => {
    if (hasUnsaved && baselineDraft) {
      setDraft(baselineDraft);
      setSlugDraft(activeProject?.slug || "");
      setPendingTags({ ...EMPTY_PENDING_TAGS });
      setDirty(false);
      setError("");
      setHasConflict(false);
      setNotice("Unsaved edits discarded.");
      return;
    }
    onClose?.();
  };

  const handlePreview = () => {
    if (!activeProject?.id) return;
    if (isPublished && !hasUnsaved && !hasUnpublishedDraft && activeProject.slug) {
      const targetUrl = studio.publicItemPath ? studio.publicItemPath(activeProject.slug) : `${studio.publicBase}/${activeProject.slug}`;
      window.open(targetUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (!draftRef.current) return;
    try {
      const previewToken = crypto.randomUUID();
      const previewData = {
        ...studio.toPublic(draftRef.current),
        id: activeProject.id,
        slug: slugClean || activeProject.slug,
        status: activeProject.status,
      };
      // A one-use snapshot transfers the draft to a tab opened without an opener.
      window.localStorage.setItem(`portfolio:preview-transfer:${previewToken}`, JSON.stringify(previewData));
      window.open(`${studio.previewHref}?project=${encodeURIComponent(activeProject.id)}&snapshot=${previewToken}`, "_blank", "noopener,noreferrer");
    } catch {
      setError("Could not open the draft preview. Check browser storage access and try again.");
    }
  };

  const handleMediaSelect = (media) => {
    const selected = Array.isArray(media) ? media[0] : media;
    if (!selected) return;
    if (pickerTarget === "social") {
      updateDraft({ socialImageUrl: selected.url, socialImageMedia: selected });
    } else {
      updateDraft((current) => ({
        ...current,
        coverUrl: selected.url,
        coverMedia: selected,
        coverAlt: current.coverAlt || selected.alt || current.title || "",
      }));
    }
    setPickerTarget(null);
  };

  const handleUploadCover = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !activeProject) return;
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const media = await uploadPortfolioImage(activeProject, file);
      if (!media?.url) throw new Error("Upload completed without a valid URL.");
      updateDraft((current) => ({
        ...current,
        coverUrl: media.url,
        coverMedia: media,
        coverAlt: current.coverAlt || current.title || "",
      }));
      setNotice("Cover uploaded. Save changes to keep it.");
    } catch (err) {
      setError(err.message || "Could not upload cover image.");
    } finally {
      setUploading(false);
    }
  };

  const onTabKeyDown = (event, index) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (index + delta + TABS.length) % TABS.length;
    setActiveTab(TABS[nextIndex].id);
  };

  const blocks = draft?.blocks || [];

  return (
    <>
      <div className="ps-inspector-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="ps-inspector" aria-labelledby={headingId}>
        <header className="ps-inspector-header">
          <div className="ps-inspector-title-row">
            <h2 id={headingId}>{studio.detailsLabel || (studio.singularLabel ? `${studio.singularLabel.charAt(0).toUpperCase()}${studio.singularLabel.slice(1)} details` : "Project details")}</h2>
          </div>
          <div className="ps-inspector-actions">
            <a
              className="ps-icon-btn"
              href={fullEditorHref}
              title="Open full project editor"
              aria-label="Open full project editor"
            >
              <Maximize2 size={17} strokeWidth={1.7} aria-hidden="true" />
            </a>
            <button
              type="button"
              className="ps-icon-btn"
              onClick={onClose}
              title="Close details"
              aria-label="Close project details"
            >
              <X size={19} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="ps-inspector-tabs-bar">
          <div className="ps-underline-tabs" role="tablist" aria-label="Project details sections">
            {TABS.map((tab, index) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                aria-controls={tabPanelId}
                className={`ps-tab${activeTab === tab.id ? " is-active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className={`ps-status ps-inspector-tab-status ${status.className}`}>
            <span className="ps-status-dot" aria-hidden="true" />
            {status.label}
          </span>
        </div>

        <div className="ps-inspector-body" id={tabPanelId} role="tabpanel">
          {studio.EditorNotice && draft && (
            <studio.EditorNotice draft={draft} project={activeProject} compact />
          )}
          {loading ? (
            <div className="ps-empty">
              <LoaderCircle size={20} strokeWidth={1.7} className="is-spinning" aria-hidden="true" />
              <span>Loading details…</span>
            </div>
          ) : draft ? (
            <>
              {activeTab === "details" && (
                <>
                  <div className="ps-field-group">
                    <label className="ps-field-label" htmlFor={titleId}>{studio.titleLabel || "Project title"}</label>
                    <input
                      id={titleId}
                      className="ps-input"
                      type="text"
                      value={draft.title || ""}
                      placeholder={studio.untitledLabel || "Untitled project"}
                      onChange={(event) => updateDraft({ title: event.target.value })}
                    />
                  </div>

                  <div className="ps-field-group">
                    <label className="ps-field-label" htmlFor={descId}>{studio.descriptionLabel || "Short description"}</label>
                    <textarea
                      id={descId}
                      className="ps-textarea"
                      rows={2}
                      value={draft.oneLineDescription || ""}
                      placeholder={`One-line proposition shown on the ${studio.publicLabel} index`}
                      onChange={(event) => updateDraft({ oneLineDescription: event.target.value })}
                    />
                  </div>

                  <div className="ps-field-group">
                    <div className="ps-field-head">
                      <label className="ps-field-label" htmlFor={slugId}>{studio.slugLabel || "URL slug"}</label>
                      <span className="ps-slug-prefix">{studio.publicItemPath ? studio.publicItemPath(slugify(slugDraft) || "project-slug") : `${studio.publicBase}/${slugify(slugDraft) || "project-slug"}`}</span>
                    </div>
                    <div className="ps-slug-row">
                      <input
                        id={slugId}
                        className="ps-input"
                        type="text"
                        value={slugDraft}
                        onChange={(event) => setSlugDraft(event.target.value)}
                      />
                      {slugDirty && (
                        <button
                          type="button"
                          className="ps-secondary-btn"
                          disabled={savingSlug}
                          onClick={handleSaveSlug}
                        >
                          {savingSlug ? "Saving…" : "Update"}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="ps-field-group">
                    <div className="ps-field-head">
                      <span className="ps-field-label">Cover image</span>
                      <div className="ps-field-head-actions">
                        <input
                          ref={uploadInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                          hidden
                          onChange={handleUploadCover}
                        />
                        <button
                          type="button"
                          className="ps-link-btn"
                          onClick={() => uploadInputRef.current?.click()}
                          disabled={uploading}
                        >
                          {uploading ? "Uploading…" : "Upload"}
                        </button>
                        <button
                          type="button"
                          className="ps-link-btn"
                          onClick={() => setPickerTarget("cover")}
                          disabled={uploading}
                        >
                          Replace
                        </button>
                      </div>
                    </div>
                    <div className="ps-cover-frame">
                      {coverUrl ? (
                        coverIsVideo ? (
                          <video src={coverUrl} controls muted loop playsInline />
                        ) : (
                          <img src={coverUrl} alt={draft.coverAlt || ""} />
                        )
                      ) : (
                        <div className="ps-cover-empty">
                          <ImageIcon size={24} strokeWidth={1.5} aria-hidden="true" />
                          <span>No cover media yet</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="ps-field-group">
                    <label className="ps-field-label" htmlFor={altId}>Alt text</label>
                    <input
                      id={altId}
                      className="ps-input"
                      type="text"
                      value={draft.coverAlt || ""}
                      placeholder="Describe the cover image for accessibility"
                      onChange={(event) => updateDraft({ coverAlt: event.target.value })}
                    />
                  </div>
                  {coverUrl && !coverIsVideo && (
                    <PhotoDetailsFields
                      legend="Cover image details (optional)"
                      value={draft.coverMedia}
                      onChange={(patch) => updateDraft((current) => ({
                        ...current,
                        coverMedia: { url: current.coverUrl, ...current.coverMedia, ...patch },
                      }))}
                    />
                  )}

                  <div className="ps-disclosure">
                    <button
                      type="button"
                      className="ps-disclosure-trigger"
                      aria-expanded={moreOpen}
                      onClick={() => setMoreOpen((open) => !open)}
                    >
                      <span>More details</span>
                      <ChevronDown size={18} strokeWidth={1.7} aria-hidden="true" />
                    </button>
                    <div className={`ps-disclosure-panel${moreOpen ? " is-open" : ""}`} aria-hidden={!moreOpen}>
                      <div className="ps-disclosure-inner">
                        {studio.projectMetadata !== false && <>
                        <div className="ps-field-row">
                          <div className="ps-field-group">
                            <label className="ps-field-label" htmlFor={yearId}>Year</label>
                            <input
                              id={yearId}
                              className="ps-input"
                              type="number"
                              value={draft.yearStart ?? ""}
                              onChange={(event) => updateDraft({
                                yearStart: event.target.value ? Number(event.target.value) : null,
                                yearEnd: null,
                              })}
                            />
                          </div>
                          <div className="ps-field-group">
                            <label className="ps-field-label" htmlFor={durationId}>Duration</label>
                            <input
                              id={durationId}
                              className="ps-input"
                              type="text"
                              value={draft.duration || ""}
                              placeholder="e.g. 2 days, Ongoing"
                              onChange={(event) => updateDraft({ duration: event.target.value })}
                            />
                          </div>
                        </div>

                        <div className="ps-field-group">
                          <label className="ps-field-label" htmlFor={locationId}>Location</label>
                          <input
                            id={locationId}
                            className="ps-input"
                            type="text"
                            value={draft.location || ""}
                            placeholder="e.g. London, UK"
                            onChange={(event) => updateDraft({ location: event.target.value })}
                          />
                        </div>

                        </>}

                        {(studio.taxonomyGroups || TAXONOMY_GROUPS).map((group) => (
                          <InlineTagField
                            key={group.groupType}
                            {...group}
                            terms={draft.taxonomies || []}
                            inputValue={pendingTags[group.groupType] || ""}
                            onInputChange={(nextValue) => {
                              setPendingTags((prev) => ({ ...prev, [group.groupType]: nextValue }));
                              setNotice("");
                              setError("");
                            }}
                            onChange={(taxonomies) => updateDraft({ taxonomies })}
                          />
                        ))}

                        {studio.projectMetadata !== false && <label className="ps-toggle-row">
                          <span>
                            <strong>Work in progress</strong>
                            <small>
                              {draft.workInProgress
                                ? "Shown publicly in work-in-progress mode (brief, contribution, and outcome stay hidden)."
                                : "Defaults to full project. Turn on only if this is still a work in progress."}
                            </small>
                          </span>
                          <input
                            type="checkbox"
                            checked={Boolean(draft.workInProgress)}
                            onChange={(event) => {
                              const nextWip = event.target.checked;
                              updateDraft({ workInProgress: nextWip, limitedPublic: nextWip });
                            }}
                          />
                        </label>}

                        {studio.DetailsFields && <studio.DetailsFields draft={draft} onChange={updateDraft} compact />}

                        <div className="ps-danger-zone">
                          <span className="ps-field-hint">
                            {isPublished
                              ? "Unpublish back to a private draft or archive"
                              : activeProject?.status === "archived"
                                ? "Restore to drafts or publish directly"
                                : "Publish this draft when required fields are ready"}
                          </span>
                          <div className="ps-field-head-actions">
                            {isPublished ? (
                              <>
                                <button
                                  type="button"
                                  className="ps-secondary-btn"
                                  disabled={changingStatus}
                                  onClick={() => handleSetStatus("draft")}
                                >
                                  {changingStatus ? "Updating…" : "Move to draft"}
                                </button>
                                <button
                                  type="button"
                                  className="ps-danger-btn"
                                  onClick={() => onArchiveProject?.(activeProject)}
                                >
                                  <Archive size={15} strokeWidth={1.7} aria-hidden="true" />
                                  Archive
                                </button>
                              </>
                            ) : activeProject?.status === "archived" ? (
                              <button
                                type="button"
                                className="ps-secondary-btn"
                                disabled={changingStatus}
                                onClick={() => handleSetStatus("draft")}
                              >
                                {changingStatus ? "Restoring…" : "Restore to draft"}
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="ps-secondary-btn"
                                  disabled={publishing || saving}
                                  onClick={handlePublishUpdate}
                                >
                                  {publishing ? "Publishing…" : "Publish"}
                                </button>
                                <button
                                  type="button"
                                  className="ps-danger-btn"
                                  onClick={() => onArchiveProject?.(activeProject)}
                                >
                                  <Archive size={15} strokeWidth={1.7} aria-hidden="true" />
                                  Archive
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {activeTab === "story" && (
                <>
                  {studio.projectMetadata !== false && <>
                  <div className="ps-field-group">
                    <label className="ps-field-label" htmlFor={briefId}>Brief</label>
                    <textarea
                      id={briefId}
                      className="ps-textarea"
                      rows={4}
                      value={draft.context || ""}
                      placeholder="What question, commission, or cluster of work does this anchor?"
                      onChange={(event) => updateDraft({ context: event.target.value })}
                    />
                  </div>

                  <div className="ps-field-group">
                    <label className="ps-field-label" htmlFor={contributionId}>My contribution</label>
                    <textarea
                      id={contributionId}
                      className="ps-textarea"
                      rows={4}
                      value={draft.specificContribution || ""}
                      placeholder="Your role, decisions, and craft across the project"
                      onChange={(event) => updateDraft({ specificContribution: event.target.value })}
                    />
                  </div>

                  </>}
                  <div className="ps-story-blocks-card">
                    <div className="ps-field-head">
                      <span className="ps-field-label">Story blocks</span>
                      <span className="ps-field-hint">{blocks.length} {blocks.length === 1 ? "block" : "blocks"}</span>
                    </div>
                    {blocks.length > 0 ? (
                      <ol className="ps-story-blocks-list">
                        {blocks.slice(0, 8).map((block, index) => (
                          <li key={block.id || index}>
                            <span className="ps-story-block-index">{index + 1}</span>
                            <span className="ps-story-block-type">{BLOCK_LABELS[block.blockType] || block.blockType}</span>
                            <span className="ps-story-block-preview">{getPortfolioBlockSummary(block)}</span>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <span className="ps-field-hint">No story blocks yet. Open the full editor to compose the case study.</span>
                    )}
                    {blocks.length > 8 && (
                      <span className="ps-field-hint">+ {blocks.length - 8} more blocks in the full editor</span>
                    )}
                    <div>
                      <a className="ps-secondary-btn" href={fullEditorHref}>
                        Open full story editor
                        <ExternalLink size={14} strokeWidth={1.7} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </>
              )}

              {activeTab === "seo" && (
                <>
                  <div className="ps-field-group">
                    <label className="ps-field-label" htmlFor={seoTitleId}>SEO title</label>
                    <input
                      id={seoTitleId}
                      className="ps-input"
                      type="text"
                      value={draft.seoTitle || ""}
                      placeholder={draft.title || "Defaults to project title"}
                      onChange={(event) => updateDraft({ seoTitle: event.target.value })}
                    />
                  </div>

                  <div className="ps-field-group">
                    <div className="ps-field-head">
                      <label className="ps-field-label" htmlFor={metaDescId}>Meta description</label>
                      <span className="ps-field-hint">{(draft.metaDescription || "").length} chars</span>
                    </div>
                    <textarea
                      id={metaDescId}
                      className="ps-textarea"
                      rows={3}
                      value={draft.metaDescription || ""}
                      placeholder={draft.oneLineDescription || "Defaults to short description"}
                      onChange={(event) => updateDraft({ metaDescription: event.target.value })}
                    />
                  </div>

                  <div className="ps-field-group">
                    <div className="ps-field-head">
                      <span className="ps-field-label">Social share image</span>
                      <div className="ps-field-head-actions">
                        {draft.socialImageUrl && (
                          <button
                            type="button"
                            className="ps-link-btn"
                            onClick={() => updateDraft({ socialImageUrl: "", socialImageMedia: null })}
                          >
                            Use cover
                          </button>
                        )}
                        <button
                          type="button"
                          className="ps-link-btn"
                          onClick={() => setPickerTarget("social")}
                        >
                          Replace
                        </button>
                      </div>
                    </div>
                    <div className="ps-cover-frame">
                      {socialUrl && !isVideoMediaUrl(socialUrl) ? (
                        <img src={socialUrl} alt="" />
                      ) : (
                        <div className="ps-cover-empty">
                          <ImageIcon size={22} strokeWidth={1.5} aria-hidden="true" />
                          <span>Defaults to project cover</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <label className="ps-toggle-row">
                    <span>
                      <strong>Search engine indexing</strong>
                      <small>Allow this project page to appear in search results</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={draft.searchVisible !== false}
                      onChange={(event) => updateDraft({ searchVisible: event.target.checked })}
                    />
                  </label>

                  <div>
                    <a
                      className="ps-secondary-btn"
                      href={buildSeoStudioUrl(activeProject?.slug, draft, studio)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open in SEO Studio
                      <ExternalLink size={14} strokeWidth={1.7} aria-hidden="true" />
                    </a>
                  </div>
                </>
              )}
            </>
          ) : null}
        </div>

        {(error || notice) && (
          <div className="ps-inspector-status-bar">
            {error && (
              <div className="ps-inspector-note is-error" role="alert">
                <span>{error}</span>
                <div className="ps-field-head-actions">
                  {hasConflict && (
                    <button type="button" className="ps-link-btn" onClick={() => hydrate(activeProject.id)}>
                      Reload
                    </button>
                  )}
                  <button type="button" className="ps-icon-btn" onClick={() => setError("")} aria-label="Dismiss error">
                    <X size={14} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
            {notice && !error && (
              <div className="ps-inspector-note is-success" role="status" aria-live="polite">
                <span>{notice}</span>
              </div>
            )}
          </div>
        )}

        <footer className="ps-inspector-footer">
          <button type="button" className="ps-link-btn" onClick={handlePreview}>
            <ExternalLink size={15} strokeWidth={1.7} aria-hidden="true" />
            Preview
          </button>
          <div className="ps-inspector-footer-right">
            <button type="button" className="ps-text-link" onClick={handleCancel} disabled={saving || publishing}>
              {hasUnsaved ? "Cancel" : "Close"}
            </button>
            {(hasUnsaved || !isPublished) && (
              <button
                type="button"
                className="ps-secondary-btn"
                onClick={handleSave}
                disabled={!hasUnsaved || saving || publishing || loading || uploading}
              >
                {saving ? "Saving…" : "Save draft"}
              </button>
            )}
            {showPublishButton && (
              <button
                type="button"
                className="ps-primary-btn"
                onClick={handlePublishUpdate}
                disabled={saving || publishing || loading || uploading}
              >
                {publishing ? "Publishing…" : "Publish"}
              </button>
            )}
          </div>
        </footer>
      </aside>

      <PortfolioMediaPicker
        open={Boolean(pickerTarget)}
        multiple={false}
        onClose={() => setPickerTarget(null)}
        onSelect={handleMediaSelect}
      />
    </>
  );
}
