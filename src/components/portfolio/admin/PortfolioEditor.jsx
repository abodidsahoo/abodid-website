import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import {
  ArrowLeft,
  ChevronDown,
  Columns2,
  ExternalLink,
  Image as ImageIcon,
  Images,
  Laptop,
  LayoutGrid,
  LoaderCircle,
  Maximize2,
  Plus,
  Smartphone,
  Tablet,
  Type,
  Video,
  X,
} from "lucide-react";
import PortfolioBlockEditor, { BLOCK_ICONS } from "./PortfolioBlockEditor";
import PortfolioMediaPicker from "./PortfolioMediaPicker";
import PhotoDetailsFields from "../../admin/PhotoDetailsFields";
import { photoDetails } from "../../../lib/media/photoCaption";
import { portfolioStudio } from "./projectStudio";
import {
  BLOCK_DESCRIPTIONS,
  BLOCK_LABELS,
  CASE_STUDY_META_SOURCES,
  createEmptyBlock,
  isVideoMediaUrl,
  markCollaboratorsPublished,
  normalizeCaseStudyConfig,
  normalizeTaxonomyTerm,
  slugify,
  validateProjectForPublish,
} from "../../../lib/portfolio/schema";
import "../../../styles/portfolio-admin.css";
import "./portfolio-story-editor.css";

const WORKSPACE_TABS = [
  { id: "story", label: "Story" },
  { id: "preview", label: "Preview" },
  { id: "details", label: "Details & SEO" },
];

const QUICK_ADD_ITEMS = [
  { id: "body_text", type: "body_text", label: "Writing", icon: Type },
  { id: "heading", type: "heading", label: "Heading", icon: BLOCK_ICONS.heading },
  { id: "single_image", type: "single_image", label: "Photo", icon: ImageIcon },
  { id: "image_grid", type: "image_grid", label: "Gallery", icon: LayoutGrid, preset: { displayMode: "grid", columns: 2 } },
  { id: "lightbox", type: "image_grid", label: "Lightbox", icon: Images, preset: { displayMode: "lightbox", columns: 2 } },
  { id: "video_embed", type: "video_embed", label: "Video", icon: Video },
  { id: "two_columns", type: "two_columns", label: "Columns", icon: Columns2 },
];

const BLOCK_PICKER_GROUPS = [
  {
    label: "Writing",
    items: [
      { id: "body_text", type: "body_text", label: "Body text", description: BLOCK_DESCRIPTIONS.body_text },
      { id: "heading", type: "heading", label: "Heading (H2 / H3)", description: BLOCK_DESCRIPTIONS.heading },
      { id: "quotation", type: "quotation", label: "Quotation", description: BLOCK_DESCRIPTIONS.quotation },
      { id: "highlight", type: "highlight", label: "Highlight", description: BLOCK_DESCRIPTIONS.highlight },
    ],
  },
  {
    label: "Visuals & media",
    items: [
      { id: "single_image", type: "single_image", label: "Single media", description: "An image, video, audio recording, or document" },
      { id: "image_grid", type: "image_grid", label: "Image grid", description: "Balanced multi-image grid", preset: { displayMode: "grid", columns: 2 } },
      { id: "lightbox", type: "image_grid", label: "Lightbox gallery", description: "Clickable gallery with fullscreen viewer", preset: { displayMode: "lightbox", columns: 2 } },
      { id: "media_text", type: "media_text", label: "Media with text", description: BLOCK_DESCRIPTIONS.media_text },
      { id: "video_embed", type: "video_embed", label: "Video embed", description: "YouTube or Vimeo player" },
      { id: "file", type: "single_image", label: "Audio or document", description: "Upload or reuse a recording, PDF, or other file" },
    ],
  },
  {
    label: "Layout",
    items: [
      { id: "two_columns", type: "two_columns", label: "Two columns", description: "Mix text, headings, images & links side by side" },
      { id: "divider", type: "divider", label: "Divider", description: BLOCK_DESCRIPTIONS.divider },
      { id: "spacer", type: "spacer", label: "Spacer", description: BLOCK_DESCRIPTIONS.spacer },
    ],
  },
  {
    label: "Context & links",
    items: [
      { id: "outcome", type: "outcome", label: "Outcome", description: BLOCK_DESCRIPTIONS.outcome },
      { id: "collaborator", type: "collaborator", label: "Collaborator", description: BLOCK_DESCRIPTIONS.collaborator },
      { id: "organisation", type: "organisation", label: "Organisation", description: BLOCK_DESCRIPTIONS.organisation },
      { id: "testimonial", type: "testimonial", label: "Testimonial", description: BLOCK_DESCRIPTIONS.testimonial },
      { id: "external_link", type: "external_link", label: "External link", description: BLOCK_DESCRIPTIONS.external_link },
    ],
  },
];

const TAXONOMY_GROUPS = [
  { groupType: "project_type", label: "Project type", placeholder: "e.g. Exhibition, Interactive…" },
  { groupType: "genre", label: "Genre", placeholder: "e.g. Film, Photography, Research…" },
  { groupType: "role", label: "Role", placeholder: "e.g. Director, Creative Producer…" },
];

const EMPTY_PENDING_TAGS = { project_type: "", genre: "", role: "" };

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

const mergePendingTags = (terms = [], pending = EMPTY_PENDING_TAGS) => {
  const next = [...terms];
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

const statusMeta = (status) => {
  switch (status) {
    case "published": return { label: "Published", className: "is-published" };
    case "wip": return { label: "In progress", className: "is-wip" };
    case "archived": return { label: "Archived", className: "is-archived" };
    default: return { label: "Draft", className: "is-draft" };
  }
};

function CaseStudyLayoutPanel({ config, onChange }) {
  const settings = normalizeCaseStudyConfig(config);
  const update = (patch) => onChange({ ...settings, ...patch });
  const updateSlot = (slotIndex, patch) => {
    const nextSlots = settings.metaSlots.map((slot, index) => (index === slotIndex ? { ...slot, ...patch } : slot));
    update({ metaSlots: nextSlots });
  };
  const addSlot = () => {
    if (settings.metaSlots.length >= 6) return;
    update({
      metaSlots: [
        ...settings.metaSlots,
        { id: `slot-${Date.now()}`, source: "custom", label: "", customValue: "", visible: true },
      ],
    });
  };
  const removeSlot = (slotIndex) => {
    if (settings.metaSlots.length <= 1) return;
    update({ metaSlots: settings.metaSlots.filter((_, index) => index !== slotIndex) });
  };
  const moveSlot = (slotIndex, delta) => {
    const target = slotIndex + delta;
    if (target < 0 || target >= settings.metaSlots.length) return;
    const next = [...settings.metaSlots];
    [next[slotIndex], next[target]] = [next[target], next[slotIndex]];
    update({ metaSlots: next });
  };

  return (
    <section className="pe-card pe-card-pad pe-layout-panel" aria-label="Case study layout controls">
      <div className="pe-field-head">
        <h2 className="pe-card-title">Case study layout</h2>
        <span className="pe-field-hint">Live in Preview</span>
      </div>

      <div className="pe-field">
        <span className="pe-field-label">Format</span>
        <div className="pe-layout-seg" role="radiogroup" aria-label="Case study layout format">
          <button
            type="button"
            role="radio"
            aria-checked={settings.layout === "split"}
            className={settings.layout === "split" ? "is-active" : ""}
            onClick={() => update({ layout: "split" })}
          >
            Sticky Split
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={settings.layout === "pop"}
            className={settings.layout === "pop" ? "is-active" : ""}
            onClick={() => update({ layout: "pop" })}
          >
            Pop Editorial
          </button>
        </div>
      </div>

      {settings.layout === "split" && (
        <>
          <div className="pe-layout-toggles">
            <label className="pe-toggle-row">
              <span><strong>Show short description</strong><small>Line below the title on the left</small></span>
              <input type="checkbox" checked={settings.showSubtitle} onChange={(e) => update({ showSubtitle: e.target.checked })} />
            </label>
            <label className="pe-toggle-row">
              <span><strong>Show metadata grid</strong><small>Hairline grid on the sticky left panel</small></span>
              <input type="checkbox" checked={settings.showMetaGrid} onChange={(e) => update({ showMetaGrid: e.target.checked })} />
            </label>
            <label className="pe-toggle-row">
              <span><strong>Show Brief / Contribution</strong><small>Displayed in the right stream below cover</small></span>
              <input type="checkbox" checked={settings.showOverview} onChange={(e) => update({ showOverview: e.target.checked })} />
            </label>
            <label className="pe-toggle-row">
              <span><strong>Show Explore link</strong><small>Scroll-down cue on the left panel</small></span>
              <input type="checkbox" checked={settings.showExploreLink} onChange={(e) => update({ showExploreLink: e.target.checked })} />
            </label>
            <label className="pe-toggle-row">
              <span><strong>Show section jump links</strong><small>Center links in the sticky top bar</small></span>
              <input type="checkbox" checked={settings.showSectionNav} onChange={(e) => update({ showSectionNav: e.target.checked })} />
            </label>
            <label className="pe-toggle-row">
              <span><strong>Show top bar CTA</strong><small>Right-aligned button in the sticky top bar</small></span>
              <input type="checkbox" checked={settings.showTopbarCta} onChange={(e) => update({ showTopbarCta: e.target.checked })} />
            </label>
          </div>

          {(settings.showExploreLink || settings.showTopbarCta) && (
            <div className="pe-field-row-3">
              {settings.showExploreLink && (
                <label className="pe-field">
                  <span className="pe-field-label">Explore label</span>
                  <input
                    className="pe-input"
                    type="text"
                    value={settings.exploreLabel}
                    placeholder="Explore Case Study"
                    onChange={(e) => update({ exploreLabel: e.target.value })}
                  />
                </label>
              )}
              {settings.showTopbarCta && (
                <>
                  <label className="pe-field">
                    <span className="pe-field-label">Top bar CTA label</span>
                    <input
                      className="pe-input"
                      type="text"
                      value={settings.topbarCtaLabel}
                      placeholder="Invite / Inquire"
                      onChange={(e) => update({ topbarCtaLabel: e.target.value })}
                    />
                  </label>
                  <label className="pe-field">
                    <span className="pe-field-label">Top bar CTA URL</span>
                    <input
                      className="pe-input"
                      type="text"
                      value={settings.topbarCtaHref}
                      placeholder="/contact"
                      onChange={(e) => update({ topbarCtaHref: e.target.value })}
                    />
                  </label>
                </>
              )}
            </div>
          )}

          {settings.showMetaGrid && (
            <div className="pe-meta-slots">
              <div className="pe-field-head">
                <span className="pe-field-label">Sticky left metadata grid</span>
                {settings.metaSlots.length < 6 && (
                  <button type="button" className="pe-link-btn" onClick={addSlot}>+ Add item</button>
                )}
              </div>
              <div className="pe-meta-slots-list">
                {settings.metaSlots.map((slot, index) => (
                  <div className={`pe-meta-slot-card${slot.visible === false ? " is-hidden" : ""}`} key={slot.id}>
                    <div className="pe-meta-slot-head">
                      <label className="pe-meta-slot-check">
                        <input
                          type="checkbox"
                          checked={slot.visible !== false}
                          onChange={(e) => updateSlot(index, { visible: e.target.checked })}
                        />
                        <span>Slot {index + 1}</span>
                      </label>
                      <div className="pe-meta-slot-actions">
                        <button type="button" onClick={() => moveSlot(index, -1)} disabled={index === 0} aria-label="Move metadata item up">↑</button>
                        <button type="button" onClick={() => moveSlot(index, 1)} disabled={index === settings.metaSlots.length - 1} aria-label="Move metadata item down">↓</button>
                        <button type="button" onClick={() => removeSlot(index)} disabled={settings.metaSlots.length <= 1} aria-label="Remove metadata item">×</button>
                      </div>
                    </div>
                    <div className="pe-field-row-3">
                      <label className="pe-field">
                        <span className="pe-field-label">Source</span>
                        <select
                          className="pe-select"
                          value={slot.source}
                          onChange={(e) => updateSlot(index, { source: e.target.value })}
                        >
                          {CASE_STUDY_META_SOURCES.map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                      </label>
                      <label className="pe-field">
                        <span className="pe-field-label">Label</span>
                        <input
                          className="pe-input"
                          type="text"
                          value={slot.label || ""}
                          placeholder="Auto label"
                          onChange={(e) => updateSlot(index, { label: e.target.value })}
                        />
                      </label>
                      <label className="pe-field">
                        <span className="pe-field-label">{slot.source === "custom" ? "Value" : "Override value"}</span>
                        <input
                          className="pe-input"
                          type="text"
                          value={slot.customValue || ""}
                          placeholder={slot.source === "custom" ? "Enter value" : "Auto from project"}
                          onChange={(e) => updateSlot(index, { customValue: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

const buildSeoStudioUrl = (project, draft, studio = portfolioStudio) => {
  const safeSlug = slugify(project.slug) || "project-slug";
  const pagePath = studio.publicItemPath ? studio.publicItemPath(safeSlug) : `${studio.publicBase}/${safeSlug}`;
  const values = {
    section: "page_metadata",
    edit: pagePath,
    prefill_page_title: draft.title || "Portfolio project",
    prefill_meta_title: draft.seoTitle || draft.title || "",
    prefill_meta_description: draft.metaDescription || draft.oneLineDescription || "",
    prefill_og_image_url: draft.socialImageUrl || draft.coverUrl || "",
    prefill_og_image_alt: draft.coverAlt || draft.title || "",
    prefill_robots_index: draft.searchVisible === false ? "false" : "true",
  };
  const params = new URLSearchParams(Object.entries(values).filter(([, value]) => value !== ""));
  return `/admin/dashboard?${params.toString()}`;
};

function InlineTagField({ groupType, label, placeholder, terms = [], inputValue = "", onInputChange, onChange }) {
  const fieldId = useId();
  const groupTerms = terms.filter((term) => (term.groupType || term.group_type) === groupType);

  const addTag = () => {
    const next = mergePendingTags(terms, { [groupType]: inputValue });
    if (next.length !== terms.length) onChange(next);
    onInputChange("");
  };

  const removeTag = (slug) => {
    onChange(terms.filter((term) => !(
      (term.groupType || term.group_type) === groupType
      && (term.slug || normalizeTaxonomyTerm(term, groupType)?.slug) === slug
    )));
  };

  return (
    <div className="pe-field">
      <label className="pe-field-label" htmlFor={fieldId}>{label}</label>
      <div className="pe-slug-row">
        <input
          id={fieldId}
          className="pe-input"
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
          <button type="button" className="pe-secondary-btn" onClick={addTag}>Add</button>
        )}
      </div>
      {groupTerms.length > 0 && (
        <div className="pe-tag-chips" aria-label={`${label} tags`}>
          {groupTerms.map((term) => {
            const slug = term.slug || normalizeTaxonomyTerm(term, groupType)?.slug;
            return (
              <button
                key={`${groupType}-${slug}`}
                type="button"
                className="pe-chip"
                onClick={() => removeTag(slug)}
                aria-label={`Remove ${term.label} from ${label}`}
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

function BlockPickerSheet({ onPick, onClose, title = "Add a block" }) {
  return (
    <div className="pe-picker-sheet" role="region" aria-label={title}>
      <div className="pe-picker-sheet-head">
        <strong>{title}</strong>
        <button type="button" className="pe-icon-btn" onClick={onClose} aria-label="Close block picker">
          <X size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
      <div className="pe-picker-groups">
        {BLOCK_PICKER_GROUPS.map((group) => (
          <div key={group.label} className="pe-picker-group">
            <span className="pe-picker-group-label">{group.label}</span>
            {group.items.map((item) => {
              const Icon = BLOCK_ICONS[item.type] || Type;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="pe-picker-item"
                  onClick={() => onPick(item.type, item.preset)}
                >
                  <span className="pe-picker-item-icon" aria-hidden="true">
                    <Icon size={15} strokeWidth={1.7} />
                  </span>
                  <span className="pe-picker-item-copy">
                    <strong>{item.label}</strong>
                    <small>{item.description}</small>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function DeleteBlockDialog({ block, onCancel, onConfirm }) {
  const dialogRef = useRef(null);
  const cancelButtonRef = useRef(null);
  const blockLabel = BLOCK_LABELS[block.blockType] || "Content block";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    dialog.showModal();
    cancelButtonRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="pe-dialog"
      aria-labelledby="pe-delete-dialog-title"
      onCancel={(event) => { event.preventDefault(); onCancel(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onCancel(); }}
    >
      <div className="pe-dialog-card">
        <h2 id="pe-delete-dialog-title">Remove “{blockLabel}”?</h2>
        <p>This removes the block from your draft. You can still reload or publish only when ready.</p>
        <div className="pe-dialog-actions">
          <button ref={cancelButtonRef} type="button" className="pe-secondary-btn" onClick={onCancel}>Keep block</button>
          <button type="button" className="pe-danger-solid-btn" onClick={onConfirm}>Remove</button>
        </div>
      </div>
    </dialog>
  );
}

class PortfolioEditorErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, retryKey: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Portfolio editor crashed:", error, info);
  }

  retry = () => this.setState(({ retryKey }) => ({ error: null, retryKey: retryKey + 1 }));

  render() {
    if (this.state.error) {
      return (
        <main className="pe-loading-screen">
          <div className="pe-card pe-card-pad" style={{ maxWidth: 440 }}>
            <strong>The editor hit an unexpected error.</strong>
            <span className="pe-field-hint">{this.state.error?.message || "Reopen to return to your last saved draft."}</span>
            <button type="button" className="pe-primary-btn" onClick={this.retry}>Reopen editor</button>
          </div>
        </main>
      );
    }
    return <PortfolioEditorContent key={this.state.retryKey} {...this.props} />;
  }
}

function PortfolioEditorContent({ projectId, studio = portfolioStudio }) {
  const { createPortfolioProject, loadAdminProject, publishPortfolioProject, savePortfolioDraft, updatePortfolioProjectIdentity, uploadPortfolioImage } = studio.services;
  const validateProject = studio.validate || validateProjectForPublish;
  const [project, setProject] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saveState, setSaveState] = useState("Saved");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [savedUnpublished, setSavedUnpublished] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState("story");
  const [spineOpen, setSpineOpen] = useState(false);
  const [expandedBlockId, setExpandedBlockId] = useState(null);
  const [pickerInsertIndex, setPickerInsertIndex] = useState(null); // number | 'bottom' | null
  const [activeDragId, setActiveDragId] = useState(null);
  const [previewDevice, setPreviewDevice] = useState("laptop");
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState(null);
  const [blockPendingRemovalId, setBlockPendingRemovalId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [slugDraft, setSlugDraft] = useState("");
  const [savingSlug, setSavingSlug] = useState(false);
  const slugFieldId = useId();
  const [pendingTags, setPendingTags] = useState(() => ({ ...EMPTY_PENDING_TAGS }));

  const closeMediaPicker = useCallback(() => setMediaPickerTarget(null), []);
  const coverUploadRef = useRef(null);
  const dirtyRef = useRef(false);
  const editVersionRef = useRef(0);
  const draftRef = useRef(null);
  const projectIdRef = useRef(null);
  const savePromiseRef = useRef(null);
  const allowUnloadRef = useRef(false);
  const uploadingRef = useRef(false);
  const interactionEpochRef = useRef(0);
  const inlinePreviewRef = useRef(null);
  const modalPreviewRef = useRef(null);
  const scrollRef = useRef(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  useEffect(() => { draftRef.current = draft; }, [draft]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setConflict(false);
    try {
      const result = await loadAdminProject(projectId);
      projectIdRef.current = result.project.id;
      if (window.location.pathname !== `${studio.editorBase}/${result.project.slug}`) {
        window.history.replaceState({}, "", `${studio.editorBase}/${result.project.slug}`);
      }
      draftRef.current = result.draft;
      dirtyRef.current = false;
      editVersionRef.current = 0;
      setProject(result.project);
      setDraft(result.draft);
      setSlugDraft(result.project.slug || "");
      setPendingTags({ ...EMPTY_PENDING_TAGS });
      setDirty(false);
      setSavedUnpublished(false);
      setSaveState("Saved");
      const spineIncomplete = !result.draft.context?.trim()
        || !result.draft.specificContribution?.trim();
      setSpineOpen(spineIncomplete || !(result.draft.blocks || []).length);
    } catch (err) {
      if (err.message === "ADMIN_AUTH_REQUIRED") {
        window.location.href = `/admin/login?next=${encodeURIComponent(`${studio.editorBase}/${projectId}`)}`;
      } else {
        setError(err.message || "Could not load this project.");
      }
    } finally {
      setLoading(false);
    }
  }, [projectId, studio]);

  useEffect(() => { load(); }, [load]);

  const updateDraft = (updater) => {
    const current = draftRef.current;
    const next = typeof updater === "function" ? updater(current) : { ...current, ...updater };
    editVersionRef.current += 1;
    draftRef.current = next;
    setDraft(next);
    setDirty(true);
    dirtyRef.current = true;
    setSaveState("Unsaved changes");
    setConflict(false);
    setNotice("");
  };

  const slugClean = slugify(slugDraft);
  const slugDirty = Boolean(project?.slug !== undefined && slugClean && slugClean !== project.slug);
  const hasPendingTags = Object.values(pendingTags).some((v) => String(v || "").trim().length > 0);
  const hasUnsaved = dirty || slugDirty || hasPendingTags;
  const isPublished = project?.status === "published" || project?.status === "wip";
  const hasUnpublishedDraft = isPublished && (
    savedUnpublished || hasContentDiff(project?.content, project?.published_content)
  );
  const showPublishButton = !isPublished || hasUnsaved || hasUnpublishedDraft;

  const saveNow = useCallback(async (overrideDraft) => {
    const targetDraft = overrideDraft || draftRef.current;
    if (!targetDraft || savePromiseRef.current) return savePromiseRef.current;
    setSaveState("Saving…");
    setError("");
    const savedEditVersion = editVersionRef.current;
    const promise = savePortfolioDraft(projectIdRef.current, targetDraft).then((nextLockVersion) => {
      const latestDraft = { ...targetDraft, ...draftRef.current, lockVersion: Number(nextLockVersion) };
      draftRef.current = latestDraft;
      setDraft(latestDraft);
      const savedLatestEdit = editVersionRef.current === savedEditVersion;
      if (savedLatestEdit) {
        setDirty(false);
        dirtyRef.current = false;
        setSaveState("Saved");
      } else {
        setDirty(true);
        dirtyRef.current = true;
        setSaveState("Unsaved changes");
      }
      setProject((value) => ({
        ...value,
        title: latestDraft.title,
        content: latestDraft,
        updated_at: new Date().toISOString(),
      }));
      return nextLockVersion;
    }).catch((err) => {
      if (err.code === "PORTFOLIO_CONFLICT" || err.message === "PORTFOLIO_CONFLICT") {
        setConflict(true);
        setSaveState("Conflict");
      } else {
        setSaveState("Save failed");
        setError(err.message || "Draft save failed.");
      }
      throw err;
    }).finally(() => {
      savePromiseRef.current = null;
    });
    savePromiseRef.current = promise;
    return promise;
  }, [savePortfolioDraft]);

  const saveDraft = useCallback(async ({ showConfirmation = true } = {}) => {
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const draftToSave = hasPendingTags
        ? { ...draftRef.current, taxonomies: mergePendingTags(draftRef.current.taxonomies || [], pendingTags) }
        : draftRef.current;
      if (hasPendingTags) {
        draftRef.current = draftToSave;
        setDraft(draftToSave);
        setPendingTags({ ...EMPTY_PENDING_TAGS });
      }
      if (dirtyRef.current || hasPendingTags) {
        await saveNow(draftToSave);
        if (isPublished) setSavedUnpublished(true);
      }
      if (slugDirty && slugClean) {
        await updatePortfolioProjectIdentity(projectIdRef.current, { slug: slugClean });
        setProject((current) => ({ ...current, slug: slugClean }));
        window.history.replaceState({}, "", `${studio.editorBase}/${slugClean}`);
      }
      if (showConfirmation) setNotice(isPublished ? "Draft saved. Publish when ready." : "Draft saved.");
    } finally {
      setSaving(false);
    }
  }, [hasPendingTags, pendingTags, saveNow, slugDirty, slugClean, isPublished]);

  const publish = async () => {
    setError("");
    setNotice("");
    const mergedDraft = hasPendingTags
      ? { ...draftRef.current, taxonomies: mergePendingTags(draftRef.current.taxonomies || [], pendingTags) }
      : draftRef.current;
    const validation = validateProject(mergedDraft);
    if (validation.length) {
      setError(`Before publishing: ${validation.join(" · ")}`);
      setWorkspaceTab("details");
      return;
    }
    setPublishing(true);
    try {
      if (hasPendingTags) {
        draftRef.current = mergedDraft;
        setDraft(mergedDraft);
        setPendingTags({ ...EMPTY_PENDING_TAGS });
      }
      if (dirtyRef.current || hasPendingTags || slugDirty) {
        await saveDraft({ showConfirmation: false });
      }
      await publishPortfolioProject(projectIdRef.current, draftRef.current?.lockVersion);
      const refreshed = await loadAdminProject(projectIdRef.current);
      setProject(refreshed.project);
      setSlugDraft(refreshed.project.slug || "");
      const publishedDraft = {
        ...refreshed.draft,
        collaborators: markCollaboratorsPublished(refreshed.draft.collaborators),
      };
      draftRef.current = publishedDraft;
      setDraft(publishedDraft);
      setDirty(false);
      dirtyRef.current = false;
      setSavedUnpublished(false);
      setSaveState("Saved");
      setNotice(refreshed.project.status === "wip" ? "Published (in progress)." : "Published live.");
    } catch (err) {
      setError(err.message || "Publishing failed. Your draft is safe.");
    } finally {
      setPublishing(false);
    }
  };

  const changeSlug = async () => {
    const clean = slugify(slugDraft);
    if (!clean || !projectIdRef.current) return;
    setSavingSlug(true);
    setError("");
    try {
      await updatePortfolioProjectIdentity(projectIdRef.current, { slug: clean });
      setProject((current) => ({ ...current, slug: clean }));
      setSlugDraft(clean);
      window.history.replaceState({}, "", `${studio.editorBase}/${clean}`);
      setNotice("URL slug updated.");
    } catch (err) {
      setError(err.message || "Slug update failed.");
    } finally {
      setSavingSlug(false);
    }
  };

  const writePreviewData = useCallback(({ refreshTheme = false } = {}) => {
    if (uploadingRef.current || !draftRef.current || !project) return false;
    try {
      const nextPreview = {
        ...studio.toPublic(draftRef.current),
        id: project.id,
        slug: project.slug,
        status: project.status,
      };
      window.sessionStorage.setItem(`portfolio:preview:${project.id}`, JSON.stringify(nextPreview));
      const message = { type: "portfolio:preview:update", projectId: project.id, project: nextPreview, refreshTheme };
      inlinePreviewRef.current?.contentWindow?.postMessage(message, window.location.origin);
      modalPreviewRef.current?.contentWindow?.postMessage(message, window.location.origin);
      return true;
    } catch {
      return false;
    }
  }, [project, studio]);

  useEffect(() => {
    if (!draft || !project) return undefined;
    const timer = window.setTimeout(writePreviewData, 100);
    return () => window.clearTimeout(timer);
  }, [draft, project, writePreviewData]);

  useEffect(() => {
    const beforeUnload = (event) => {
      if ((!dirtyRef.current && !hasPendingTags && !slugDirty) || allowUnloadRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [hasPendingTags, slugDirty]);

  const navigateBack = (event) => {
    event.preventDefault();
    if (hasUnsaved && !window.confirm("You have unsaved changes. Leave without saving them?")) return;
    allowUnloadRef.current = true;
    window.location.href = studio.listHref;
  };

  const duplicateConflict = async () => {
    try {
      const newId = await createPortfolioProject(`${draft.title} (conflict copy)`);
      const next = await loadAdminProject(newId);
      await savePortfolioDraft(newId, {
        ...draft,
        id: next.draft.id,
        lockVersion: next.draft.lockVersion,
        title: `${draft.title} (conflict copy)`,
      });
      allowUnloadRef.current = true;
      window.location.href = `${studio.editorBase}/${newId}`;
    } catch (err) {
      setError(err.message || "Could not duplicate local draft.");
    }
  };

  const insertBlockAt = (type, requestedIndex, preset = null) => {
    const block = createEmptyBlock(type);
    if (preset) {
      block.settings = { ...block.settings, ...preset };
    }
    updateDraft((current) => {
      const blocks = [...current.blocks];
      const idx = Number.isInteger(requestedIndex)
        ? Math.max(0, Math.min(requestedIndex, blocks.length))
        : blocks.length;
      blocks.splice(idx, 0, block);
      return { ...current, blocks };
    });
    setExpandedBlockId(block.id);
    setPickerInsertIndex(null);
    window.requestAnimationFrame(() => {
      document.getElementById(`pe-block-${block.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const onDragStart = ({ active }) => {
    setActiveDragId(active.id);
  };

  const onDragEnd = ({ active, over }) => {
    setActiveDragId(null);
    if (!over || active.id === over.id) return;
    updateDraft((current) => {
      const oldIndex = current.blocks.findIndex((item) => item.id === active.id);
      const newIndex = current.blocks.findIndex((item) => item.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return current;
      return { ...current, blocks: arrayMove(current.blocks, oldIndex, newIndex) };
    });
    writePreviewData();
  };

  const removePendingBlock = () => {
    if (!blockPendingRemovalId) return;
    if (expandedBlockId === blockPendingRemovalId) setExpandedBlockId(null);
    updateDraft((current) => ({ ...current, blocks: current.blocks.filter((item) => item.id !== blockPendingRemovalId) }));
    setBlockPendingRemovalId(null);
  };

  const attachLibraryMedia = (media) => {
    const target = mediaPickerTarget;
    if (!target || !media) return;
    const selectedMedia = (Array.isArray(media) ? media : [media]).filter(Boolean);
    if (!selectedMedia.length) return;
    if (target.kind === "cover") {
      const selected = selectedMedia[0];
      updateDraft((current) => ({
        ...current,
        coverUrl: selected.url,
        coverMedia: selected,
        coverAlt: current.coverAlt || selected.alt || current.title,
      }));
      return;
    }
    if (target.kind === "social") {
      const selected = selectedMedia[0];
      updateDraft({ socialImageUrl: selected.url, socialImageMedia: selected });
      return;
    }
    if (target.blockId && Number.isInteger(target.columnIndex) && Number.isInteger(target.itemIndex)) {
      const selected = selectedMedia[0];
      updateDraft((current) => ({
        ...current,
        blocks: current.blocks.map((block) => {
          if (block.id !== target.blockId) return block;
          const cols = Array.from({ length: 2 }, (_, idx) => {
            const col = block.content?.columns?.[idx] || { id: `column-${idx + 1}`, items: [] };
            if (idx !== target.columnIndex) return col;
            const items = [...(col.items || [])];
            if (items[target.itemIndex]) {
              items[target.itemIndex] = {
                ...items[target.itemIndex],
                mediaId: selected.id,
                mimeType: selected.mimeType,
                url: selected.url,
                ...photoDetails(selected),
                alt: items[target.itemIndex].alt || selected.alt || "",
              };
            }
            return { ...col, items };
          });
          return { ...block, content: { ...block.content, columns: cols } };
        }),
      }));
      return;
    }
    const targetBlock = draftRef.current?.blocks?.find((block) => block.id === target.blockId);
    const multiple = target.multiple || ["image_grid", "image_gallery"].includes(targetBlock?.blockType);
    updateDraft((current) => ({
      ...current,
      blocks: current.blocks.map((block) => {
        if (block.id !== target.blockId) return block;
        if (multiple) {
          const list = Array.isArray(block.content?.media) ? block.content.media : [];
          const next = [...list];
          selectedMedia.forEach((item) => {
            const key = item.id || item.objectKey || item.storagePath || item.url;
            const exists = next.some((existing) => (existing?.id || existing?.objectKey || existing?.storagePath || existing?.url) === key);
            if (!exists) next.push(item);
          });
          return { ...block, content: { ...block.content, media: next } };
        }
        return { ...block, content: { ...block.content, media: selectedMedia[0] } };
      }),
    }));
  };

  const upload = async (fileOrFiles, blockId = null) => {
    if (uploadingRef.current) throw new Error("Another upload is already in progress.");
    const token = interactionEpochRef.current + 1;
    interactionEpochRef.current = token;
    uploadingRef.current = true;
    setUploading(true);
    setError("");
    try {
      const files = (Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles]).filter(Boolean);
      if (!files.length) throw new Error("No files selected.");
      const targetBlock = blockId ? draftRef.current?.blocks?.find((block) => block.id === blockId) : null;
      const multiple = ["image_grid", "image_gallery"].includes(targetBlock?.blockType);
      const uploadedMedia = [];
      for (const file of files) {
        const visualOnly = !blockId || ["image_grid", "image_gallery"].includes(targetBlock?.blockType);
        if (visualOnly && !file.type?.startsWith("image/") && !file.type?.startsWith("video/")) {
          throw new Error("Choose an image or video for this placement.");
        }
        const media = await uploadPortfolioImage(project, file);
        if (!media?.id || !media?.url) throw new Error("Upload finished without valid media data.");
        uploadedMedia.push(media);
        updateDraft((current) => {
          if (!blockId) {
            return { ...current, coverUrl: media.url, coverMedia: media, coverAlt: current.coverAlt || current.title };
          }
          return {
            ...current,
            blocks: current.blocks.map((block) => {
              if (block.id !== blockId) return block;
              if (multiple) {
                const list = Array.isArray(block.content?.media) ? block.content.media : [];
                return { ...block, content: { ...block.content, media: [...list, media] } };
              }
              return { ...block, content: { ...block.content, media } };
            }),
          };
        });
      }
      return uploadedMedia;
    } catch (err) {
      setError(err.message || "Upload failed.");
      throw err;
    } finally {
      if (interactionEpochRef.current === token) {
        uploadingRef.current = false;
        setUploading(false);
      }
    }
  };

  if (loading) {
    return (
      <div className="pe-loading-screen">
        <LoaderCircle size={20} strokeWidth={1.7} className="is-spinning" aria-hidden="true" />
        <span>Loading project…</span>
      </div>
    );
  }

  if (!draft || !project) {
    return (
      <main className="pe-loading-screen">
        <div className="pe-card pe-card-pad" style={{ maxWidth: 420 }}>
          <strong>{error || "Project not found."}</strong>
          <a className="pe-secondary-btn" href={studio.listHref}>Back to {studio.title.toLowerCase()}</a>
        </div>
      </main>
    );
  }

  const status = statusMeta(project.status);
  const validation = validateProject(
    hasPendingTags ? { ...draft, taxonomies: mergePendingTags(draft.taxonomies || [], pendingTags) } : draft,
  );
  const blocks = draft.blocks || [];
  const activeDragBlock = activeDragId ? blocks.find((b) => b.id === activeDragId) : null;
  const spineSummary = [
    draft.context?.trim() ? "Brief" : null,
    draft.specificContribution?.trim() ? "Contribution" : null,
  ].filter(Boolean).join(" · ") || "Add brief & contribution";
  const socialUrl = draft.socialImageUrl || draft.coverUrl;

  return (
    <div className="pe-shell">
      <header className="pe-topbar">
        <div className="pe-topbar-left">
          <a className="pe-back-link" href={studio.listHref} onClick={navigateBack}>
            <ArrowLeft size={16} strokeWidth={1.7} aria-hidden="true" />
            {studio.title}
          </a>
          <span className="pe-topbar-divider" aria-hidden="true" />
          <div className="pe-topbar-title-group">
            <h1>{draft.title || studio.untitledLabel || "Untitled project"}</h1>
            {hasUnsaved && <span className="pe-save-indicator is-unsaved">Unsaved</span>}
            {!hasUnsaved && saveState === "Saving…" && <span className="pe-save-indicator">Saving…</span>}
            {!hasUnsaved && saveState === "Save failed" && <span className="pe-save-indicator is-error">Save failed</span>}
          </div>
        </div>

        <nav className="pe-mode-tabs" role="tablist" aria-label="Editor views">
          {WORKSPACE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={workspaceTab === tab.id}
              className={`pe-mode-tab${workspaceTab === tab.id ? " is-active" : ""}`}
              onClick={() => {
                if (tab.id === "preview") writePreviewData({ refreshTheme: true });
                setWorkspaceTab(tab.id);
                requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: 0, behavior: "auto" }));
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="pe-topbar-right">
          <span className={`pe-status ${status.className}`}>
            <span className="pe-status-dot" aria-hidden="true" />
            {status.label}
          </span>
          {!showPublishButton && isPublished && project.slug && (
            <a className="pe-secondary-btn" href={studio.publicItemPath ? studio.publicItemPath(project.slug) : `${studio.publicBase}/${project.slug}`} target="_blank" rel="noopener noreferrer">
              View live
              <ExternalLink size={14} strokeWidth={1.7} aria-hidden="true" />
            </a>
          )}
          {(hasUnsaved || !isPublished) && (
            <button
              type="button"
              className="pe-secondary-btn"
              onClick={() => saveDraft().catch(() => {})}
              disabled={!hasUnsaved || saving || publishing || uploading || conflict}
            >
              {saving ? "Saving…" : "Save draft"}
            </button>
          )}
          {showPublishButton && (
            <button
              type="button"
              className="pe-primary-btn"
              onClick={publish}
              disabled={publishing || saving || uploading}
            >
              {publishing ? "Publishing…" : "Publish"}
            </button>
          )}
        </div>
      </header>

      <div className="pe-workspace">
        {(studio.EditorNotice || conflict) && (
          <div className="pe-banner-stack">
            {studio.EditorNotice && (
              <studio.EditorNotice draft={draft} project={project} />
            )}
            {conflict && (
              <div className="pe-banner is-warning" role="alert">
                <span><strong>Conflict detected.</strong> A newer draft was saved elsewhere.</span>
                <div className="pe-banner-actions">
                  <button type="button" className="pe-secondary-btn" onClick={load}>Reload latest</button>
                  <button type="button" className="pe-secondary-btn" onClick={duplicateConflict}>Duplicate copy</button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className={`pe-scroll${workspaceTab === "preview" ? " is-preview" : ""}`} ref={scrollRef}>
          {workspaceTab === "story" && (
            <div className="pe-story-column">
              {/* Collapsible Project Spine */}
              {studio.projectMetadata !== false && <section className="pe-card" aria-label="Project spine">
                <button
                  type="button"
                  className="pe-spine-toggle"
                  aria-expanded={spineOpen}
                  onClick={() => setSpineOpen((open) => !open)}
                >
                  <span className="pe-spine-toggle-copy">
                    <strong>Project spine</strong>
                    <span>{spineSummary}</span>
                  </span>
                  <ChevronDown size={17} strokeWidth={1.7} className="pe-spine-chevron" aria-hidden="true" />
                </button>
                <div className={`pe-disclosure-panel${spineOpen ? " is-open" : ""}`} aria-hidden={!spineOpen}>
                  <div className="pe-disclosure-inner">
                    <div className="pe-spine-fields">
                      <label className="pe-field">
                        <span className="pe-field-label">Brief</span>
                        <textarea
                          className="pe-textarea"
                          rows={3}
                          value={draft.context || ""}
                          placeholder="What question, commission, or cluster of work does this case study anchor?"
                          onChange={(event) => updateDraft({ context: event.target.value })}
                        />
                      </label>
                      <label className="pe-field">
                        <span className="pe-field-label">My contribution</span>
                        <textarea
                          className="pe-textarea"
                          rows={3}
                          value={draft.specificContribution || ""}
                          placeholder="Your role, decisions, and craft"
                          onChange={(event) => updateDraft({ specificContribution: event.target.value })}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </section>}

              {/* Story Sequence */}
              <div className="pe-sequence-head">
                <h2>Story sequence</h2>
                <span className="pe-sequence-meta">{blocks.length} {blocks.length === 1 ? "block" : "blocks"}</span>
              </div>

              {blocks.length === 0 ? (
                <div className="pe-empty-story">
                  <strong>Start writing your {studio.singularLabel || "project"}</strong>
                  <span>Add writing, photos, galleries, lightboxes, videos, embeds, or two-column layouts.</span>
                </div>
              ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd}>
                  <SortableContext items={blocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
                    <div className={`pe-block-list${activeDragId ? " is-reordering" : ""}`}>
                      {blocks.map((block, index) => (
                        <React.Fragment key={block.id}>
                          <div className={`pe-block-insert-gap${pickerInsertIndex === index ? " is-open" : ""}`}>
                            <button
                              type="button"
                              className="pe-insert-trigger"
                              aria-label={`Insert block before block ${index + 1}`}
                              onClick={() => setPickerInsertIndex((cur) => (cur === index ? null : index))}
                            >
                              <Plus size={12} strokeWidth={2} aria-hidden="true" />
                              Insert here
                            </button>
                          </div>
                          {pickerInsertIndex === index && (
                            <BlockPickerSheet
                              title={`Insert before block ${index + 1}`}
                              onPick={(type, preset) => insertBlockAt(type, index, preset)}
                              onClose={() => setPickerInsertIndex(null)}
                            />
                          )}
                          <div id={`pe-block-${block.id}`}>
                            <PortfolioBlockEditor
                              index={index}
                              block={block}
                              expanded={expandedBlockId === block.id}
                              onToggle={() => setExpandedBlockId((cur) => (cur === block.id ? null : block.id))}
                              uploading={uploading}
                              onUpload={(file) => upload(file, block.id)}
                              onChooseMedia={(options) => setMediaPickerTarget({ blockId: block.id, ...options })}
                              onChange={(next) => updateDraft((current) => ({
                                ...current,
                                blocks: current.blocks.map((item) => (item.id === block.id ? next : item)),
                              }))}
                              onDuplicate={() => {
                                const duplicate = { ...block, id: crypto.randomUUID() };
                                updateDraft((current) => {
                                  const sourceIndex = current.blocks.findIndex((item) => item.id === block.id);
                                  const next = [...current.blocks];
                                  next.splice(sourceIndex + 1, 0, duplicate);
                                  return { ...current, blocks: next };
                                });
                                setExpandedBlockId(duplicate.id);
                              }}
                              onDelete={() => setBlockPendingRemovalId(block.id)}
                            />
                          </div>
                        </React.Fragment>
                      ))}
                    </div>
                  </SortableContext>
                  <DragOverlay adjustScale={false}>
                    {activeDragBlock ? (
                      <div className="pe-drag-overlay">
                        {(() => {
                          const DragIcon = BLOCK_ICONS[activeDragBlock.blockType] || Type;
                          return <DragIcon size={16} strokeWidth={1.7} aria-hidden="true" />;
                        })()}
                        <span>{BLOCK_LABELS[activeDragBlock.blockType] || activeDragBlock.blockType}</span>
                      </div>
                    ) : null}
                  </DragOverlay>
                </DndContext>
              )}

              {/* Quick Add Bar */}
              <div>
                <div className="pe-add-bar" role="toolbar" aria-label="Add story block">
                  {QUICK_ADD_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="pe-add-chip"
                        onClick={() => insertBlockAt(item.type, blocks.length, item.preset)}
                      >
                        <Icon size={14} strokeWidth={1.7} aria-hidden="true" />
                        {item.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="pe-add-chip is-more"
                    onClick={() => setPickerInsertIndex((cur) => (cur === "bottom" ? null : "bottom"))}
                  >
                    <Plus size={14} strokeWidth={1.8} aria-hidden="true" />
                    More blocks
                  </button>
                </div>
                {pickerInsertIndex === "bottom" && (
                  <BlockPickerSheet
                    title="All story blocks"
                    onPick={(type, preset) => insertBlockAt(type, blocks.length, preset)}
                    onClose={() => setPickerInsertIndex(null)}
                  />
                )}
              </div>
            </div>
          )}

          {workspaceTab === "preview" && (
            <section className="pe-preview-pane" aria-label="Live project preview">
              <header className="pe-preview-bar">
                <div className="pe-device-switch" role="group" aria-label="Preview viewport">
                  <button type="button" className={previewDevice === "laptop" ? "is-active" : ""} onClick={() => setPreviewDevice("laptop")}>
                    <Laptop size={14} strokeWidth={1.7} aria-hidden="true" /> Laptop
                  </button>
                  <button type="button" className={previewDevice === "tablet" ? "is-active" : ""} onClick={() => setPreviewDevice("tablet")}>
                    <Tablet size={14} strokeWidth={1.7} aria-hidden="true" /> Tablet
                  </button>
                  <button type="button" className={previewDevice === "phone" ? "is-active" : ""} onClick={() => setPreviewDevice("phone")}>
                    <Smartphone size={14} strokeWidth={1.7} aria-hidden="true" /> Phone
                  </button>
                </div>
                <button type="button" className="pe-secondary-btn" onClick={() => { if (writePreviewData({ refreshTheme: true })) setFullscreenPreview(true); }}>
                  <Maximize2 size={14} strokeWidth={1.7} aria-hidden="true" />
                  Full screen
                </button>
              </header>
              <div className="pe-preview-stage">
                <div className={`pe-preview-frame-shell is-${previewDevice}`}>
                  <iframe
                    ref={inlinePreviewRef}
                    src={`${studio.previewHref}?project=${project.id}`}
                    onLoad={writePreviewData}
                    title={`${draft.title} live preview`}
                  />
                </div>
              </div>
            </section>
          )}

          {workspaceTab === "details" && (
            <div className="pe-details-sheet">
              <section className="pe-card pe-card-pad">
                <h2 className="pe-card-title">{studio.identityLabel || "Project identity"}</h2>
                <label className="pe-field">
                  <span className="pe-field-label">{studio.titleLabel || "Project title"}</span>
                  <input
                    className="pe-input"
                    type="text"
                    value={draft.title || ""}
                    placeholder={studio.untitledLabel || "Untitled project"}
                    onChange={(event) => updateDraft({ title: event.target.value })}
                  />
                </label>
                <label className="pe-field">
                  <span className="pe-field-label">{studio.descriptionLabel || "Short description"}</span>
                  <textarea
                    className="pe-textarea"
                    rows={3}
                    value={draft.oneLineDescription || ""}
                    placeholder={`One-line proposition shown on the ${studio.publicLabel} index`}
                    onChange={(event) => updateDraft({ oneLineDescription: event.target.value })}
                  />
                </label>
                <div className="pe-field">
                  <div className="pe-field-head">
                    <label className="pe-field-label" htmlFor={slugFieldId}>{studio.slugLabel || "URL slug"}</label>
                    <span className="pe-field-hint">{studio.publicItemPath ? studio.publicItemPath(slugify(slugDraft) || "project-slug") : `${studio.publicBase}/${slugify(slugDraft) || "project-slug"}`}</span>
                  </div>
                  <div className="pe-slug-row">
                    <input
                      id={slugFieldId}
                      className="pe-input"
                      type="text"
                      value={slugDraft}
                      onChange={(event) => setSlugDraft(event.target.value)}
                    />
                    {slugDirty && (
                      <button type="button" className="pe-secondary-btn" disabled={savingSlug} onClick={changeSlug}>
                        {savingSlug ? "Saving…" : "Update"}
                      </button>
                    )}
                  </div>
                </div>

                <div className="pe-field">
                  <div className="pe-field-head">
                    <span className="pe-field-label">Cover image</span>
                    <div className="pe-banner-actions">
                      <input
                        ref={coverUploadRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                        hidden
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) upload(file, null).catch(() => {});
                        }}
                      />
                      <button type="button" className="pe-link-btn" disabled={uploading} onClick={() => coverUploadRef.current?.click()}>
                        {uploading ? "Uploading…" : "Upload"}
                      </button>
                      <button type="button" className="pe-link-btn" disabled={uploading} onClick={() => setMediaPickerTarget({ kind: "cover", multiple: false })}>
                        Replace
                      </button>
                    </div>
                  </div>
                  <div className="pe-cover-frame">
                    {draft.coverUrl ? (
                      isVideoMediaUrl(draft.coverUrl) ? (
                        <video src={draft.coverUrl} controls muted loop playsInline />
                      ) : (
                        <img src={draft.coverUrl} alt={draft.coverAlt || ""} />
                      )
                    ) : (
                      <span>No cover media yet</span>
                    )}
                  </div>
                </div>

                <label className="pe-field">
                  <span className="pe-field-label">Cover alt text</span>
                  <input
                    className="pe-input"
                    type="text"
                    value={draft.coverAlt || ""}
                    placeholder="Describe the cover image for accessibility"
                    onChange={(event) => updateDraft({ coverAlt: event.target.value })}
                  />
                </label>
                {draft.coverUrl && !isVideoMediaUrl(draft.coverUrl) && (
                  <PhotoDetailsFields
                    legend="Cover image details (optional)"
                    value={draft.coverMedia}
                    onChange={(patch) => updateDraft((current) => ({
                      ...current,
                      coverMedia: { url: current.coverUrl, ...current.coverMedia, ...patch },
                    }))}
                  />
                )}
              </section>

              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <section className="pe-card pe-card-pad">
                  <h2 className="pe-card-title">Classification &amp; visibility</h2>
                  {studio.projectMetadata !== false && <div className="pe-field-row-3">
                    <label className="pe-field">
                      <span className="pe-field-label">Year</span>
                      <input
                        className="pe-input"
                        type="number"
                        value={draft.yearStart ?? ""}
                        onChange={(event) => updateDraft({ yearStart: event.target.value ? Number(event.target.value) : null, yearEnd: null })}
                      />
                    </label>
                    <label className="pe-field">
                      <span className="pe-field-label">Duration</span>
                      <input
                        className="pe-input"
                        type="text"
                        value={draft.duration || ""}
                        placeholder="e.g. 2 days"
                        onChange={(event) => updateDraft({ duration: event.target.value })}
                      />
                    </label>
                    <label className="pe-field">
                      <span className="pe-field-label">Location</span>
                      <input
                        className="pe-input"
                        type="text"
                        value={draft.location || ""}
                        placeholder="e.g. London"
                        onChange={(event) => updateDraft({ location: event.target.value })}
                      />
                    </label>
                  </div>}

                  {(studio.taxonomyGroups || TAXONOMY_GROUPS).map((group) => (
                    <InlineTagField
                      key={group.groupType}
                      {...group}
                      terms={draft.taxonomies || []}
                      inputValue={pendingTags[group.groupType] || ""}
                      onInputChange={(nextValue) => setPendingTags((prev) => ({ ...prev, [group.groupType]: nextValue }))}
                      onChange={(taxonomies) => updateDraft({ taxonomies })}
                    />
                  ))}

                  {studio.projectMetadata !== false && <label className="pe-toggle-row">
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
                        const wip = event.target.checked;
                        updateDraft({ workInProgress: wip, limitedPublic: wip });
                      }}
                    />
                  </label>}

                  {validation.length > 0 && showPublishButton && (
                    <div className="pe-validation-box">
                      <strong>{validation.length} {validation.length === 1 ? "item" : "items"} needed before publishing</strong>
                      <ul>{validation.map((item) => <li key={item}>{item}</li>)}</ul>
                    </div>
                  )}
                </section>

                {studio.DetailsFields && <studio.DetailsFields draft={draft} onChange={updateDraft} />}

                {studio.projectMetadata !== false && <CaseStudyLayoutPanel
                  config={draft.caseStudyConfig}
                  onChange={(caseStudyConfig) => updateDraft({
                    caseStudyConfig,
                    layoutStyle: caseStudyConfig.layout === "pop" ? 1 : 2,
                  })}
                />}

                <section className="pe-card pe-card-pad">
                  <div className="pe-field-head">
                    <h2 className="pe-card-title">SEO</h2>
                    <a className="pe-link-btn" href={buildSeoStudioUrl(project, draft, studio)} target="_blank" rel="noopener noreferrer">
                      Open in SEO Studio
                      <ExternalLink size={13} strokeWidth={1.7} aria-hidden="true" />
                    </a>
                  </div>
                  <label className="pe-field">
                    <span className="pe-field-label">SEO title</span>
                    <input
                      className="pe-input"
                      type="text"
                      value={draft.seoTitle || ""}
                      placeholder={draft.title || "Defaults to project title"}
                      onChange={(event) => updateDraft({ seoTitle: event.target.value })}
                    />
                  </label>
                  <label className="pe-field">
                    <div className="pe-field-head">
                      <span className="pe-field-label">Meta description</span>
                      <span className="pe-field-hint">{(draft.metaDescription || "").length} chars</span>
                    </div>
                    <textarea
                      className="pe-textarea"
                      rows={3}
                      value={draft.metaDescription || ""}
                      placeholder={draft.oneLineDescription || "Defaults to short description"}
                      onChange={(event) => updateDraft({ metaDescription: event.target.value })}
                    />
                  </label>
                  <div className="pe-field">
                    <div className="pe-field-head">
                      <span className="pe-field-label">Social share image</span>
                      <div className="pe-banner-actions">
                        {draft.socialImageUrl && (
                          <button type="button" className="pe-link-btn" onClick={() => updateDraft({ socialImageUrl: "", socialImageMedia: null })}>
                            Use cover
                          </button>
                        )}
                        <button type="button" className="pe-link-btn" onClick={() => setMediaPickerTarget({ kind: "social", multiple: false })}>
                          Replace
                        </button>
                      </div>
                    </div>
                    <div className="pe-cover-frame">
                      {socialUrl && !isVideoMediaUrl(socialUrl) ? (
                        <img src={socialUrl} alt="" />
                      ) : (
                        <span>Defaults to project cover</span>
                      )}
                    </div>
                  </div>
                  <label className="pe-toggle-row">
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
                </section>
              </div>
            </div>
          )}
        </div>
      </div>

      {(notice || error) && (
        <div className={`pe-toast${error ? " is-error" : ""}`} role={error ? "alert" : "status"} aria-live="polite">
          <span>{error || notice}</span>
          <button type="button" onClick={() => { setError(""); setNotice(""); }} aria-label="Dismiss notification">
            <X size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}

      <PortfolioMediaPicker
        open={Boolean(mediaPickerTarget)}
        multiple={Boolean(mediaPickerTarget?.multiple)}
        mediaTypes={mediaPickerTarget?.mediaTypes || "visual"}
        onClose={closeMediaPicker}
        onSelect={attachLibraryMedia}
      />

      {blockPendingRemovalId && (
        <DeleteBlockDialog
          block={blocks.find((block) => block.id === blockPendingRemovalId) || { blockType: "content" }}
          onCancel={() => setBlockPendingRemovalId(null)}
          onConfirm={removePendingBlock}
        />
      )}

      <div
        className={`pe-modal-preview${fullscreenPreview ? " is-open" : ""}`}
        role="dialog"
        aria-modal={fullscreenPreview ? "true" : undefined}
        aria-hidden={!fullscreenPreview}
        aria-label="Full screen project preview"
      >
        <header className="pe-preview-bar">
          <div className="pe-device-switch" role="group" aria-label="Preview viewport">
            <button type="button" className={previewDevice === "laptop" ? "is-active" : ""} onClick={() => setPreviewDevice("laptop")}>
              <Laptop size={14} strokeWidth={1.7} aria-hidden="true" /> Laptop
            </button>
            <button type="button" className={previewDevice === "tablet" ? "is-active" : ""} onClick={() => setPreviewDevice("tablet")}>
              <Tablet size={14} strokeWidth={1.7} aria-hidden="true" /> Tablet
            </button>
            <button type="button" className={previewDevice === "phone" ? "is-active" : ""} onClick={() => setPreviewDevice("phone")}>
              <Smartphone size={14} strokeWidth={1.7} aria-hidden="true" /> Phone
            </button>
          </div>
          <button type="button" className="pe-secondary-btn" onClick={() => setFullscreenPreview(false)}>
            <X size={14} strokeWidth={1.7} aria-hidden="true" />
            Close preview
          </button>
        </header>
        <div className="pe-preview-stage">
          <div className={`pe-preview-frame-shell is-${previewDevice}`}>
            <iframe
              ref={modalPreviewRef}
              src={`${studio.previewHref}?project=${project.id}`}
              onLoad={writePreviewData}
              title={`${draft.title} full screen preview`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PortfolioEditor(props) {
  return <PortfolioEditorErrorBoundary {...props} />;
}
