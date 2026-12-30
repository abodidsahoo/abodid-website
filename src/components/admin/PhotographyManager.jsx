import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  GripVertical,
  LayoutGrid,
  LayoutList,
  MoreHorizontal,
  Plus,
  Redo2,
  Search,
  Undo2,
  X,
} from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { supabase } from "../../lib/supabaseClient";
import { markPhotoStoryCacheStale } from "../../lib/services/photoStoriesCache";
import { getPhotoStoryByUrl, upsertPhotoStoryByUrl, upsertPhotoStoryLabelsByUrl } from "../../lib/services/photoStories";
import {
  PHOTOGRAPHY_CACHE_KEY,
  getCachedAdminData,
  prefetchAdminData,
  setCachedAdminData,
} from "../../lib/admin/adminDataCache";
import PhotoDetailsFields from "./PhotoDetailsFields";
import PortfolioMediaPicker from "../portfolio/admin/PortfolioMediaPicker";
import { readMediaResponse, uploadLibraryFile } from "../../lib/media/libraryTransfers";
import { maxUploadBytes } from "../../lib/media/uploadPolicy";
import "./photography-studio.css";

const EMPTY_PROJECT = {
  id: null,
  title: "",
  slug: "",
  intro: "",
  content: "",
  core_storyline: "",
  cover_image: "",
  gallery_images: [],
  category: [],
  tags: [],
  location: "",
  Collaborator: "",
  Year: null,
  published: false,
  published_at: null,
  sort_order: 0,
};

const slugify = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);

const normalizeTags = (value) => {
  const raw = Array.isArray(value) ? value : String(value || "").split(",");
  const seen = new Set();
  return raw
    .map((item) =>
      String(item || "")
        .replace(/^#+/, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((item) => {
      const key = item.toLowerCase();
      if (!item || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

const normalizeGallery = (value) => {
  const ids = new Set();
  if (!Array.isArray(value)) return [];

  return value
    .map((item, index) => {
      const source = typeof item === "string" ? { url: item } : item;
      const url = String(source?.url || "").trim();
      if (!url) return null;
      const id = source.id && !ids.has(source.id) ? source.id : `photo-${index}-${url}`;
      ids.add(id);
      return {
        ...source,
        id,
        url,
        caption: source.caption || "",
        sort_order: index,
        is_vertical: Boolean(source.is_vertical),
      };
    })
    .filter(Boolean);
};

const normalizeProject = (row) => ({
  ...EMPTY_PROJECT,
  ...row,
  title: String(row?.title || ""),
  slug: String(row?.slug || ""),
  intro: String(row?.intro || ""),
  content: String(row?.content || ""),
  core_storyline: String(row?.core_storyline || ""),
  cover_image: String(row?.cover_image || ""),
  location: String(row?.location || ""),
  Collaborator: String(row?.Collaborator || ""),
  category: normalizeTags(row?.category),
  tags: normalizeTags(row?.tags),
  gallery_images: normalizeGallery(row?.gallery_images),
  published: Boolean(row?.published),
});

const readImageDimensions = (file) =>
  new Promise((resolve) => {
    if (!file.type?.startsWith("image/")) {
      resolve({ width: null, height: null });
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    const timer = window.setTimeout(() => finish({ width: null, height: null }), 5000);
    const finish = (dimensions) => {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(objectUrl);
      resolve(dimensions);
    };
    image.onload = () => finish({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => finish({ width: null, height: null });
    image.src = objectUrl;
  });

const status = (item) => (item.published ? "Published" : item.published_at ? "Archived" : "Drafts");
const isMovie = (asset) =>
  asset.mimeType?.startsWith("video/") || /\.(mov|mp4|webm)(?:[?#]|$)/i.test(asset.url);
function Thumb({ asset, large = false }) {
  if (!asset?.url) return <span>No cover</span>;
  return isMovie(asset) ? (
    <video src={asset.url} muted controls={large} preload="metadata" playsInline />
  ) : (
    <img
      loading="lazy"
      src={large ? asset.url : asset.variants?.["800"]?.url || asset.url}
      onError={(e) => {
        if (e.currentTarget.getAttribute("src") !== asset.url) e.currentTarget.src = asset.url;
      }}
      alt={asset.alt || asset.caption || ""}
    />
  );
}
function Sortable({ id, label, disabled, children, className }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled });
  return (
    <article
      className={className}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.45 : 1 }}
    >
      {children(
        <button
          ref={setActivatorNodeRef}
          className="grip"
          disabled={disabled}
          {...attributes}
          {...listeners}
          aria-label={"Reorder " + label}
        >
          <GripVertical size={17} />
        </button>,
      )}
    </article>
  );
}
const CORE_PHOTO_CATEGORIES = ["Art", "Commercial", "Exhibition", "Fashion", "Street"];

function collectTagSuggestions(items, field) {
  const counts = new Map();
  for (const item of items) {
    for (const raw of normalizeTags(item[field] || [])) {
      if (raw.length > 32) continue;
      const key = raw.toLowerCase();
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { value: raw, count: 1 });
    }
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.value.localeCompare(b.value),
  );
}

function TagChipInput({ label, values = [], suggestions = [], placeholder, onChange }) {
  const inputId = useId();
  const listId = `${inputId}-listbox`;
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState(null);

  const addDraft = (raw = draft) => {
    const incoming = normalizeTags(raw);
    if (!incoming.length) return;
    const merged = normalizeTags([...values, ...incoming]);
    if (merged.length !== values.length) onChange(merged);
    setDraft("");
    setActiveIndex(-1);
  };

  const removeTag = (tag) => {
    onChange(values.filter((item) => item !== tag));
  };

  const needle = draft.trim().toLowerCase();
  const filteredSuggestions = suggestions.filter(
    (item) =>
      !values.some((existing) => existing.toLowerCase() === item.value.toLowerCase()) &&
      (!needle || item.value.toLowerCase().includes(needle)),
  );
  const showDropdown = open && filteredSuggestions.length > 0;

  const updatePosition = () => {
    const input = inputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const maxListHeight = 204;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < Math.min(maxListHeight, 160) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(96, Math.min(maxListHeight, openUpward ? spaceAbove - 6 : spaceBelow - 6));
    setPosition(
      openUpward
        ? { bottom: window.innerHeight - rect.top + 6, left: rect.left, width: rect.width, maxHeight }
        : { top: rect.bottom + 6, left: rect.left, width: rect.width, maxHeight },
    );
  };

  useEffect(() => {
    if (!showDropdown) return undefined;
    updatePosition();
    const onPointerDown = (event) => {
      if (
        !rootRef.current?.contains(event.target) &&
        !dropdownRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onScroll = (event) => {
      if (dropdownRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [showDropdown, values.length, draft]);

  return (
    <div className="ph-tag-field" ref={rootRef}>
      <label htmlFor={inputId}>{label}</label>
      {values.length > 0 && (
        <div className="ph-tag-chips" aria-label={`${label} list`}>
          {values.map((tag) => (
            <button
              key={tag}
              type="button"
              className="ph-chip"
              onClick={() => removeTag(tag)}
              aria-label={`Remove ${tag} from ${label}`}
              title={`Remove ${tag}`}
            >
              <span>{tag}</span>
              <X size={12} strokeWidth={2} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <div className="ph-tag-control">
        <div className="ph-tag-input-row">
          <input
            id={inputId}
            ref={inputRef}
            type="text"
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showDropdown}
            aria-controls={showDropdown ? listId : undefined}
            value={draft}
            placeholder={placeholder}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setDraft(e.target.value);
              setOpen(true);
              setActiveIndex(-1);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent?.isComposing) return;
              if (e.key === "ArrowDown" && showDropdown) {
                e.preventDefault();
                setActiveIndex((prev) => (prev + 1) % filteredSuggestions.length);
              } else if (e.key === "ArrowUp" && showDropdown) {
                e.preventDefault();
                setActiveIndex((prev) => (prev <= 0 ? filteredSuggestions.length - 1 : prev - 1));
              } else if (e.key === "Escape" && open) {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                setActiveIndex(-1);
              } else if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                if (e.key === "Enter" && showDropdown && activeIndex >= 0) {
                  addDraft([filteredSuggestions[activeIndex].value]);
                } else {
                  addDraft();
                }
              } else if (e.key === "Backspace" && !draft && values.length > 0) {
                onChange(values.slice(0, -1));
              }
            }}
            onBlur={() => {
              addDraft();
              setOpen(false);
              setActiveIndex(-1);
            }}
          />
          {draft.trim() && (
            <button
              type="button"
              className="ph-secondary-btn ph-btn-sm"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addDraft()}
            >
              Add
            </button>
          )}
        </div>
        {showDropdown && position && createPortal(
          <div
            className="ph-tag-suggestions"
            id={listId}
            ref={dropdownRef}
            role="listbox"
            aria-label={`${label} suggestions`}
            style={{
              top: position.top,
              bottom: position.bottom,
              left: position.left,
              inlineSize: position.width,
              maxBlockSize: position.maxHeight,
            }}
          >
            {filteredSuggestions.map((item, idx) => (
              <button
                key={item.value}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`ph-tag-option${idx === activeIndex ? " is-active" : ""}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => addDraft([item.value])}
              >
                <span>{item.value}</span>
                {item.count > 1 && <span className="ph-tag-option-count">{item.count}</span>}
              </button>
            ))}
          </div>,
          document.body,
        )}
      </div>
    </div>
  );
}

const YEAR_ITEM_HEIGHT = 36;

function YearPicker({ label = "Year", value, onChange }) {
  const triggerId = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const wheelRef = useRef(null);
  const scrollTimerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);

  const currentYear = new Date().getFullYear();
  const numericValue = value ? Number(value) : null;
  const maxYear = Math.max(currentYear + 1, Number.isFinite(numericValue) && numericValue ? numericValue : currentYear);
  const minYear = Math.min(1990, Number.isFinite(numericValue) && numericValue ? numericValue : 1990);
  const years = [];
  for (let y = maxYear; y >= minYear; y -= 1) years.push(y);

  const initialYear = numericValue && years.includes(numericValue) ? numericValue : currentYear;
  const [activeYear, setActiveYear] = useState(initialYear);

  const updatePosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = numericValue ? 222 : 184;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const width = Math.max(rect.width, 156);
    const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width));
    setPosition(
      openUpward
        ? { bottom: window.innerHeight - rect.top + 6, left, width }
        : { top: rect.bottom + 6, left, width },
    );
  };

  useEffect(() => {
    if (!open) return undefined;
    setActiveYear(initialYear);
    updatePosition();
    const raf = window.requestAnimationFrame(() => {
      const wheel = wheelRef.current;
      if (!wheel) return;
      const idx = years.indexOf(initialYear);
      if (idx >= 0) wheel.scrollTop = idx * YEAR_ITEM_HEIGHT;
    });
    const onPointerDown = (event) => {
      if (
        !rootRef.current?.contains(event.target) &&
        !popoverRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScroll = (event) => {
      if (wheelRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    };
  }, [open]);

  const scrollToYear = (year, behavior = "smooth") => {
    const idx = years.indexOf(year);
    if (idx < 0 || !wheelRef.current) return;
    wheelRef.current.scrollTo({ top: idx * YEAR_ITEM_HEIGHT, behavior });
    setActiveYear(year);
  };

  const handleScroll = () => {
    if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      const wheel = wheelRef.current;
      if (!wheel) return;
      const idx = Math.max(0, Math.min(years.length - 1, Math.round(wheel.scrollTop / YEAR_ITEM_HEIGHT)));
      setActiveYear(years[idx]);
    }, 60);
  };

  const commit = (year) => {
    onChange(year === null ? null : year);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="ph-year-field" ref={rootRef}>
      <label htmlFor={triggerId}>{label}</label>
      <button
        id={triggerId}
        ref={triggerRef}
        type="button"
        className={`ph-year-trigger${numericValue ? "" : " is-placeholder"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{numericValue || "Select year"}</span>
        <ChevronDown size={15} strokeWidth={1.7} aria-hidden="true" />
      </button>
      {open && position && createPortal(
        <div
          className="ph-year-popover"
          ref={popoverRef}
          style={{
            top: position.top,
            bottom: position.bottom,
            left: position.left,
            inlineSize: position.width,
          }}
        >
          <div className="ph-year-wheel-wrap">
            <div className="ph-year-band" aria-hidden="true" />
            <div
              className="ph-year-wheel"
              ref={wheelRef}
              role="listbox"
              aria-label="Choose year"
              tabIndex={0}
              onScroll={handleScroll}
              onKeyDown={(e) => {
                const idx = years.indexOf(activeYear);
                if (e.key === "ArrowDown" && idx < years.length - 1) {
                  e.preventDefault();
                  scrollToYear(years[idx + 1]);
                } else if (e.key === "ArrowUp" && idx > 0) {
                  e.preventDefault();
                  scrollToYear(years[idx - 1]);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  commit(activeYear);
                }
              }}
            >
              {years.map((year) => {
                const distance = Math.abs(years.indexOf(year) - years.indexOf(activeYear));
                return (
                  <button
                    key={year}
                    type="button"
                    role="option"
                    aria-selected={year === activeYear}
                    className={`ph-year-option${distance === 0 ? " is-active" : distance === 1 ? " is-near" : ""}`}
                    onClick={() => {
                      if (year === activeYear) {
                        commit(year);
                      } else {
                        scrollToYear(year);
                        commit(year);
                      }
                    }}
                  >
                    {year}
                  </button>
                );
              })}
            </div>
          </div>
          {numericValue && (
            <div className="ph-year-footer">
              <button type="button" className="ph-link-btn ph-year-clear" onClick={() => commit(null)}>
                Clear
              </button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}

function PhotoDetailsDrawer({ photo, index, total, coreStoryline = "", onChange, onNavigate, onClose }) {
  const [storyText, setStoryText] = useState("");
  const [savedStory, setSavedStory] = useState("");
  const [isArt, setIsArt] = useState(false);
  const [isCommercial, setIsCommercial] = useState(false);
  const [labelSaving, setLabelSaving] = useState(false);
  const [storyLoading, setStoryLoading] = useState(false);
  const [storySaving, setStorySaving] = useState(false);
  const [storyMessage, setStoryMessage] = useState("");
  const [storyError, setStoryError] = useState("");
  const storyTimerRef = useRef(null);

  const photoUrl = photo?.url || "";
  const storyDirty = storyText !== savedStory;

  useEffect(() => {
    if (!photoUrl) return undefined;
    let cancelled = false;
    setStoryText("");
    setSavedStory("");
    setIsArt(false);
    setIsCommercial(false);
    setStoryMessage("");
    setStoryError("");
    setStoryLoading(true);
    getPhotoStoryByUrl(photoUrl)
      .then((row) => {
        if (cancelled) return;
        const text = row?.story_markdown || "";
        setStoryText(text);
        setSavedStory(text);
        setIsArt(Boolean(row?.is_art));
        setIsCommercial(Boolean(row?.is_commercial));
      })
      .catch(() => {
        if (!cancelled) setStoryError("Could not load story.");
      })
      .finally(() => {
        if (!cancelled) setStoryLoading(false);
      });
    return () => {
      cancelled = true;
      if (storyTimerRef.current) window.clearTimeout(storyTimerRef.current);
    };
  }, [photoUrl]);

  const showTempMessage = (msg) => {
    setStoryMessage(msg);
    if (storyTimerRef.current) window.clearTimeout(storyTimerRef.current);
    storyTimerRef.current = window.setTimeout(() => setStoryMessage(""), 3000);
  };

  const handleSaveStory = async () => {
    if (!photoUrl || storySaving || !storyDirty) return true;
    setStorySaving(true);
    setStoryError("");
    setStoryMessage("");
    try {
      await upsertPhotoStoryByUrl(photoUrl, storyText);
      markPhotoStoryCacheStale();
      setSavedStory(storyText);
      showTempMessage("Story saved.");
      return true;
    } catch (err) {
      setStoryError(err?.message || "Could not save story.");
      return false;
    } finally {
      setStorySaving(false);
    }
  };

  const handleToggleLabel = async (key) => {
    if (!photoUrl || labelSaving || storyLoading) return;
    const nextArt = key === "isArt" ? !isArt : isArt;
    const nextCommercial = key === "isCommercial" ? !isCommercial : isCommercial;
    setIsArt(nextArt);
    setIsCommercial(nextCommercial);
    setLabelSaving(true);
    setStoryError("");
    try {
      await upsertPhotoStoryLabelsByUrl(photoUrl, { isArt: nextArt, isCommercial: nextCommercial });
      markPhotoStoryCacheStale();
      showTempMessage("Labels saved.");
    } catch (err) {
      setIsArt(isArt);
      setIsCommercial(isCommercial);
      setStoryError(err?.message || "Could not update labels.");
    } finally {
      setLabelSaving(false);
    }
  };

  const handleStep = async (delta) => {
    if (total <= 1 || storySaving) return;
    if (storyDirty) {
      const ok = await handleSaveStory();
      if (!ok) return;
    }
    onNavigate((index + delta + total) % total);
  };

  if (!photo) return null;

  return (
    <div className="ph-photo-drawer-inner">
      <div className="ph-photo-drawer-preview">
        <Thumb asset={photo} large />
        <button
          type="button"
          className="ph-photo-drawer-close"
          aria-label="Close image details"
          onClick={onClose}
        >
          <X size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>

      <div className="ph-photo-drawer-meta">
        <span>{String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}</span>
        <div className="ph-photo-drawer-nav">
          {(storyError || storyMessage) && (
            <small className={storyError ? "ph-status-inline is-error" : "ph-status-inline is-success"} role={storyError ? "alert" : "status"}>
              {storyError || storyMessage}
            </small>
          )}
          {total > 1 && (
            <>
              <button
                type="button"
                className="ph-drawer-arrow"
                aria-label="Previous photo"
                disabled={storySaving}
                onClick={() => handleStep(-1)}
              >
                <ArrowLeft size={14} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ph-drawer-arrow"
                aria-label="Next photo"
                disabled={storySaving}
                onClick={() => handleStep(1)}
              >
                <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="ph-photo-drawer-fields">
        <label>
          Alt text
          <textarea
            rows={2}
            value={photo.alt || ""}
            placeholder="Describe this image for screen readers and search"
            onChange={(e) => onChange({ alt: e.target.value })}
          />
        </label>

        <label>
          Caption
          <textarea
            rows={2}
            value={photo.caption || ""}
            placeholder="Add a short caption"
            onChange={(e) => onChange({ caption: e.target.value })}
          />
        </label>

        <div className="ph-photo-story-field">
          <label>
            Story
            <textarea
              rows={5}
              value={storyText}
              disabled={storyLoading || storySaving}
              placeholder={
                storyLoading
                  ? "Loading story…"
                  : coreStoryline
                    ? `Fallback: ${coreStoryline}`
                    : "Write the personal story behind this photograph…"
              }
              onChange={(e) => {
                setStoryText(e.target.value);
                setStoryMessage("");
              }}
            />
          </label>
          <div className="ph-photo-label-row" role="group" aria-label="Story classification">
            <button
              type="button"
              className={`ph-label-pill${isArt ? " is-active" : ""}`}
              aria-pressed={isArt}
              disabled={storyLoading || labelSaving}
              onClick={() => handleToggleLabel("isArt")}
            >
              Art
            </button>
            <button
              type="button"
              className={`ph-label-pill${isCommercial ? " is-active" : ""}`}
              aria-pressed={isCommercial}
              disabled={storyLoading || labelSaving}
              onClick={() => handleToggleLabel("isCommercial")}
            >
              Commercial
            </button>
            {storyDirty && (
              <button
                type="button"
                className="ph-primary-btn ph-btn-sm push"
                disabled={storySaving}
                onClick={handleSaveStory}
              >
                {storySaving ? "Saving…" : "Save story"}
              </button>
            )}
          </div>
        </div>

        <details className="ph-disclosure">
          <summary>Exhibition details</summary>
          <div className="ph-disclosure-inner">
            <PhotoDetailsFields legend="" value={photo} onChange={onChange} />
          </div>
        </details>
      </div>
    </div>
  );
}

function Preview({ photos, index, go }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  const move = (n) => go((index + n + photos.length) % photos.length);
  return (
    <dialog
      className="ph-preview"
      ref={ref}
      aria-label="Series photo preview"
      onClose={() => go(null)}
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}
    >
      <button
        type="button"
        className="ph-preview-close"
        aria-label="Close"
        autoFocus
        onClick={() => ref.current.close()}
      >
        <X size={20} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <div className="ph-preview-card">
        <Thumb asset={photos[index]} large />
        <div className="ph-preview-bar">
          <button
            type="button"
            className="ph-preview-nav"
            aria-label="Previous"
            disabled={photos.length <= 1}
            onClick={() => move(-1)}
          >
            <ArrowLeft size={18} strokeWidth={1.4} aria-hidden="true" />
          </button>
          <span className="ph-preview-count">{index + 1} / {photos.length}</span>
          <button
            type="button"
            className="ph-preview-nav"
            aria-label="Next"
            disabled={photos.length <= 1}
            onClick={() => move(1)}
          >
            <ArrowRight size={18} strokeWidth={1.4} aria-hidden="true" />
          </button>
        </div>
      </div>
    </dialog>
  );
}

async function authorizedFetch(url, options) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Please sign in again.");
  return fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
  });
}
function UploadTools({
  folder,
  openFolder,
  selected,
  setSelected,
  refresh,
  defaultFolder,
  multiple,
  imagesOnly,
  busy,
  setBusy,
  photos,
  insertAt,
  insert,
}) {
  const [message, say] = useState(""),
    [failed, retry] = useState([]);
  const input = useRef(null);
  const dest = folder || defaultFolder;
  async function createFolder() {
    const name = window.prompt("New folder in " + (folder || "photos/originals"));
    if (!name?.trim() || busy) return;
    setBusy(true);
    try {
      const data = await readMediaResponse(
        await authorizedFetch("/api/admin/media/folders", {
          method: "POST",
          body: JSON.stringify({ parentPath: folder || "photos/originals", name: name.trim() }),
        }),
      );
      refresh();
      openFolder(data.folder.path);
      say("");
    } catch (e) {
      say(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function upload(files, target = dest) {
    if (busy || !files.length) return;
    if (!multiple && files.length > 1) return say("Choose one file.");
    const errors = [];
    setBusy(true);
    try {
      for (const [i, file] of files.entries()) {
        say("Uploading " + (i + 1) + " of " + files.length + " to " + target);
        try {
          if (!(imagesOnly ? /^image\// : /^(image|video)\//).test(file.type) || !file.size || file.size > maxUploadBytes(file.type))
            throw new Error("Check the file type and size.");
          const { asset } = await uploadLibraryFile(
            file,
            target,
            await readImageDimensions(file),
            authorizedFetch,
          );
          if (!asset?.publicUrl) throw new Error("No public URL returned.");
          const media = { ...asset, url: asset.publicUrl, storagePath: asset.objectKey, alt: asset.altText || "", mimeType: file.type };
          setSelected((prev) => (multiple ? [...prev, media] : [media]));
        } catch (e) {
          errors.push({ file, target, message: file.name + " — " + e.message });
        }
      }
      refresh();
      retry(errors);
      say(errors.length ? errors[0].message : "Uploads selected. Confirm below to insert.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="ph-upload"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        upload([...e.dataTransfer.files]);
      }}
    >
      <div className="bar">
        <button type="button" className="ph-secondary-btn ph-btn-sm" disabled={busy} onClick={createFolder}>
          + New folder
        </button>
        <input
          hidden
          type="file"
          ref={input}
          multiple={multiple}
          accept={imagesOnly ? "image/*" : "image/*,video/mp4,video/webm,video/quicktime"}
          onChange={(e) => {
            upload([...e.target.files]);
            e.target.value = "";
          }}
        />
        <button type="button" className="ph-secondary-btn ph-btn-sm" disabled={busy} onClick={() => input.current.click()}>
          Upload from computer
        </button>
        {multiple && (
          <label className="ph-upload-insert">
            <span>Insert</span>
            <select value={insertAt ?? photos.length} onChange={(e) => insert(Number(e.target.value))}>
              <option value={photos.length}>At end</option>
              {photos.map((p, i) => (
                <option key={p.id} value={i}>
                  {i ? "After photo " + i : "At start"}
                </option>
              ))}
            </select>
          </label>
        )}
        {failed.length > 0 && (
          <button
            type="button"
            className="ph-secondary-btn ph-btn-sm"
            disabled={busy}
            onClick={() =>
              upload(
                failed.map((f) => f.file),
                failed[0].target,
              )
            }
          >
            Retry {failed.length}
          </button>
        )}
      </div>
      <small role="status">{message || "Drop files here · " + dest}</small>
      {multiple && selected.length > 0 && (
        <div className="strip">
          {selected.map((p, i) => (
            <button
              key={p.objectKey || p.url}
              title="Remove from selection"
              disabled={busy}
              onClick={() => setSelected((prev) => prev.filter((_, j) => j !== i))}
            >
              {i + 1}
              <Thumb asset={{ ...p, url: p.url || p.publicUrl }} /> ×
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ReplacementConfirmation({ plan, onCancel, onConfirm }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog className="ph-confirm" aria-labelledby="ph-replace-title" ref={ref} onClose={onCancel}>
      <h1 id="ph-replace-title">Replace image everywhere?</h1>
      <p>Replace {plan.original} with {plan.replacement} in {plan.uses.length} content records. Published uses update immediately. The original file is retained.</p>
      <p>This updates the editable site records below. Backups and material already sent or posted externally keep their original references.</p>
      <ul>
        {plan.uses.map(({ key, area, label, fields }) => (
          <li key={key}><strong>{area} · {label}</strong><br />{fields.join(", ")}</li>
        ))}
      </ul>
      <div className="ph-dialog-actions">
        <button type="button" className="ph-secondary-btn" autoFocus onClick={() => ref.current.close()}>Cancel</button>
        <button type="button" className="ph-primary-btn" onClick={onConfirm}>Replace image</button>
      </div>
    </dialog>
  );
}

export const prefetchPhotographyList = () =>
  prefetchAdminData(PHOTOGRAPHY_CACHE_KEY, async () => {
    const { data, error } = await supabase
      .from("photography")
      .select("*")
      .order("sort_order", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data || []).map(normalizeProject);
  });

export default function PhotographyManager() {
  const cachedItems = getCachedAdminData(PHOTOGRAPHY_CACHE_KEY);
  const [items, setItems] = useState(() => cachedItems || []);
  const [form, setForm] = useState(() => {
    if (!cachedItems?.length || typeof window === "undefined") return EMPTY_PROJECT;
    const params = new URLSearchParams(window.location.search);
    if (params.get("action") === "new") return { ...EMPTY_PROJECT, sort_order: cachedItems.length };
    const selectedId = params.get("project");
    return (
      cachedItems.find((item) => item.id === selectedId) ||
      cachedItems.find((item) => item.published) ||
      cachedItems[0] ||
      EMPTY_PROJECT
    );
  });
  const [loading, setLoading] = useState(() => !cachedItems);
  const [saving, setSaving] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState(null);
  const [replacement, setReplacement] = useState(null);
  const [detailsId, setDetailsId] = useState(null);
  const sheetRef = useRef(null);
  const inspectorRef = useRef(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const [view, show] = useState(() => {
    const p = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
    return p.has("project") || p.get("action") === "new" ? "inspect" : "list";
  });
  const [tab, filter] = useState("All"),
    [query, search] = useState(""),
    [grid, toggleGrid] = useState(false),
    [sort, sortBy] = useState("Manual order");
  const [ids, select] = useState([]),
    [size, resize] = useState(255),
    [past, undoStack] = useState([]),
    [future, redoStack] = useState([]);
  const [preview, previewAt] = useState(null),
    [insertAt, insert] = useState(null);
  const busy = saving || savingOrder || uploadingMedia || loading;
  const photos = form.gallery_images;
  const visibleItems = items.filter(
    (item) =>
      (tab === "All" || status(item) === tab) &&
      [item.title, item.location, item.slug, ...item.tags]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (sort === "Title") visibleItems.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "Newest")
    visibleItems.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const manual = !busy && !dirty && tab === "All" && !query.trim() && sort === "Manual order";
  const reset = () => {
    select([]);
    undoStack([]);
    redoStack([]);
    insert(null);
    previewAt(null);
    setDetailsId(null);
  };
  useEffect(() => {
    if (!notice || error) return;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice, error]);
  useEffect(() => {
    if (!dirty && !uploadingMedia && !saving) return;
    const guard = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, uploadingMedia, saving]);
  const updateUrl = ({ id = null, isNew = false } = {}) => {
    const url = new URL(window.location.href);
    url.searchParams.set("section", "photography");
    url.searchParams.delete("project");
    url.searchParams.delete("action");
    if (id) url.searchParams.set("project", id);
    if (isNew) url.searchParams.set("action", "new");
    window.history.replaceState({}, "", url);
  };

  const loadItems = async ({ selectId, startWithNew = false, silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError("");
    const { data, error: loadError } = await supabase
      .from("photography")
      .select("*")
      .order("sort_order", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });

    if (loadError) {
      setError(loadError.message);
      if (!silent) show("list");
      setLoading(false);
      return;
    }

    const normalized = (data || []).map(normalizeProject);
    setCachedAdminData(PHOTOGRAPHY_CACHE_KEY, normalized);
    setItems(normalized);
    if (selectId && !normalized.some((row) => row.id === selectId)) show("list");

    if (startWithNew) {
      if (!silent) {
        setForm({ ...EMPTY_PROJECT, sort_order: normalized.length });
        setDirty(false);
      }
      setLoading(false);
      return;
    }

    if (!silent) {
      const next =
        normalized.find((item) => item.id === selectId) ||
        normalized.find((item) => item.id === form.id) ||
        normalized.find((item) => item.published) ||
        normalized[0] ||
        null;
      setForm(next || { ...EMPTY_PROJECT, sort_order: 0 });
      setDirty(false);
    }
    setLoading(false);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    loadItems({
      selectId: params.get("project"),
      startWithNew: params.get("action") === "new",
      silent: Boolean(cachedItems),
    });
  }, []);

  const setField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true);
    setError("");
    setNotice("");
  };

  const selectProject = (item) => {
    if (item.id === form.id && view === "inspect") return;
    if (dirty && !window.confirm("Discard the unsaved changes in this series?")) return;
    reset();
    show("inspect");
    setForm(normalizeProject(item));
    setDirty(false);
    setError("");
    setNotice("");
    updateUrl({ id: item.id });
  };

  const startNew = () => {
    if (dirty && !window.confirm("Discard the unsaved changes in this series?")) return;
    reset();
    show("inspect");
    setForm({ ...EMPTY_PROJECT, sort_order: items.length });
    setDirty(false);
    setError("");
    setNotice("");
    updateUrl({ isNew: true });
  };

  const savedSlug = items.find((item) => item.id === form.id)?.slug;
  const slug = savedSlug && form.slug === savedSlug ? savedSlug : slugify(form.slug || form.title);
  const buildPayload = (published = form.published) => ({
    title: form.title.trim(),
    slug,
    intro: form.intro || "",
    content: form.content || "",
    core_storyline: form.core_storyline || "",
    cover_image: form.cover_image || null,
    gallery_images: normalizeGallery(form.gallery_images).map((photo, index) => ({
      ...photo,
      sort_order: index,
    })),
    category: normalizeTags(form.category),
    tags: normalizeTags(form.tags),
    location: form.location || null,
    Collaborator: form.Collaborator || null,
    Year: form.Year ? Number(form.Year) : null,
    published,
    published_at: published ? form.published_at || new Date().toISOString() : form.published_at,
    sort_order: Number.isFinite(Number(form.sort_order)) ? Number(form.sort_order) : items.length,
  });

  const refreshPublicListing = async () => {
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError || !session?.access_token) throw new Error("Your admin session has expired.");
      const response = await fetch("/api/admin/photography/revalidate", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) throw new Error("The public listing could not be refreshed.");
      return true;
    } catch {
      setNotice("");
      setError("Changes saved, but the public listing could not be refreshed. Save again to retry.");
      return false;
    }
  };

  const saveProject = async ({ publish = form.published } = {}) => {
    const payload = buildPayload(publish);
    if (!payload.title) {
      setError("Add a title before saving this photo series.");
      return;
    }
    if (payload.gallery_images.some(({ captureYear }) => captureYear && !/^[1-9][0-9]{3}$/.test(captureYear))) {
      setError("Enter a four-digit capture year for each photo, or leave it blank.");
      return;
    }
    if (!payload.slug) {
      setError("Add a usable title or slug before saving this photo series.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    if (items.some((x) => x.id !== form.id && x.slug === payload.slug)) {
      setError("That series URL is already in use.");
      setSaving(false);
      return;
    }
    const query = form.id
      ? supabase.from("photography").update(payload).eq("id", form.id).select("*").single()
      : supabase.from("photography").insert(payload).select("*").single();
    const { data, error: saveError } = await query;

    if (saveError) {
      setError(saveError.message);
      setSaving(false);
      return;
    }

    const saved = normalizeProject(data);
    markPhotoStoryCacheStale();
    reset();
    setForm(saved);
    setDirty(false);
    updateUrl({ id: saved.id });
    await loadItems({ selectId: saved.id });
    if (await refreshPublicListing()) {
      setNotice(form.id ? "Photo series saved." : "Photo series created.");
    }
    setSaving(false);
  };

  const deleteProject = async () => {
    if (
      !form.id ||
      !window.confirm(`Permanently delete “${form.title}”? Archive it instead if you may need it later.`)
    )
      return;
    setSaving(true);
    setError("");
    const { error: deleteError } = await supabase.from("photography").delete().eq("id", form.id);
    if (deleteError) {
      setError(deleteError.message);
      setSaving(false);
      return;
    }
    markPhotoStoryCacheStale();
    reset();
    show("list");
    setForm(EMPTY_PROJECT);
    updateUrl();
    await loadItems();
    if (await refreshPublicListing()) setNotice("Photo series permanently deleted.");
    setSaving(false);
  };

  const handleSeriesDragEnd = async ({ active, over }) => {
    if (!manual || !over || active.id === over.id) return;
    const oldIndex = visibleItems.findIndex((item) => item.id === active.id);
    const newIndex = visibleItems.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(visibleItems, oldIndex, newIndex);
    const orderById = new Map(reordered.map((item, index) => [item.id, index]));
    setItems((current) => {
      const updated = current
        .map((item) => (orderById.has(item.id) ? { ...item, sort_order: orderById.get(item.id) } : item))
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
      setCachedAdminData(PHOTOGRAPHY_CACHE_KEY, updated);
      return updated;
    });
    if (form.id && orderById.has(form.id)) {
      setForm((current) => ({ ...current, sort_order: orderById.get(form.id) }));
    }
    setSavingOrder(true);
    setError("");
    setNotice("");
    try {
      const results = await Promise.all(
        reordered.map((item, index) =>
          supabase.from("photography").update({ sort_order: index }).eq("id", item.id),
        ),
      );
      const failed = results.find((result) => result.error);
      if (failed?.error) {
        await loadItems({ selectId: form.id });
        await refreshPublicListing();
        setError(`Could not save the series order: ${failed.error.message}`);
      } else {
        markPhotoStoryCacheStale();
        if (await refreshPublicListing()) {
          setNotice("Series order saved.");
        }
      }
    } catch {
      await loadItems({ selectId: form.id });
      setError("Could not save the series order. Please try again.");
    } finally {
      setSavingOrder(false);
    }
  };

  const snapshot = { gallery_images: photos, cover_image: form.cover_image };
  function edit(next, cover = form.cover_image) {
    undoStack([...past.slice(-49), snapshot]);
    redoStack([]);
    select([]);
    setForm({ ...form, gallery_images: normalizeGallery(next), cover_image: cover });
    setDirty(true);
    setNotice("");
    setError("");
  }
  function changePhoto(id, patch) {
    edit(photos.map((photo) => photo.id === id ? { ...photo, ...patch } : photo));
  }
  function travel(back) {
    const from = back ? past : future,
      to = back ? future : past;
    if (!from.length) return;
    setForm({ ...form, ...from.at(-1) });
    setError("");
    setNotice("");
    (back ? undoStack : redoStack)(from.slice(0, -1));
    (back ? redoStack : undoStack)([...to, snapshot]);
    setDirty(true);
    select([]);
    setNotice("");
  }
  function move(group, to) {
    const picked = photos.filter((p) => group.includes(p.id)),
      rest = photos.filter((p) => !group.includes(p.id));
    rest.splice(to, 0, ...picked);
    edit(rest);
  }
  function drag({ active, over }) {
    if (!over || active.id === over.id || busy) return;
    const group = ids.includes(active.id) ? ids : [active.id];
    if (group.includes(over.id)) return;
    const index = (id) => photos.findIndex((p) => p.id === id);
    const target = photos.filter((p) => !group.includes(p.id)).findIndex((p) => p.id === over.id);
    if (target >= 0) move(group, target + Number(index(active.id) < index(over.id)));
  }
  function swap() {
    if (ids.length !== 2) return;
    const [a, b] = ids.map((id) => photos.findIndex((p) => p.id === id));
    const next = photos.slice();
    [next[a], next[b]] = [next[b], next[a]];
    edit(next);
  }
  const remove = (group) => {
    const remaining = photos.filter((photo) => !group.includes(photo.id));
    const removedCover = photos.some((photo) => group.includes(photo.id) && photo.url === form.cover_image);
    edit(remaining, removedCover && !remaining.some((photo) => photo.url === form.cover_image) ? "" : form.cover_image);
  };
  const pick = (target) => {
    insert(null);
    setMediaPickerTarget(target);
  };
  function choose(selection) {
    const list = [selection]
      .flat()
      .map((asset) => ({ ...asset, url: asset.url || asset.publicUrl || asset.originalUrl }))
      .filter((a) => a.url);
    if (!list.length) return;
    if (mediaPickerTarget === "cover") return edit(photos, list[0].url);
    if (mediaPickerTarget !== "gallery") return previewReplacement(mediaPickerTarget, list[0]);
    const keys = (p) => [p.id, p.objectKey, p.storagePath, p.url].filter(Boolean);
    const known = new Set(photos.flatMap(keys));
    const additions = [];
    for (const asset of list) {
      if (keys(asset).some((key) => known.has(key))) continue;
      keys(asset).forEach((key) => known.add(key));
      additions.push({
        ...asset,
        id: asset.id || crypto.randomUUID(),
        alt: asset.alt || asset.altText || "",
        caption: asset.caption || "",
        is_vertical: asset.is_vertical ?? Boolean(asset.width && asset.height > asset.width),
      });
    }
    const next = photos.slice();
    next.splice(insertAt ?? photos.length, 0, ...additions);
    if (additions.length) edit(next, form.cover_image || additions[0].url);
    if (additions.length !== list.length) setNotice("Skipped photos already in this series.");
  }
  const requestReplacement = async (payload) => readMediaResponse(await authorizedFetch("/api/admin/media/replace", {
    method: "POST",
    body: JSON.stringify(payload),
  }));

  async function previewReplacement(original, next) {
    if (dirty || !form.id) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const request = { sourceUrl: original.url, targetId: next.id };
      const plan = await requestReplacement({ action: "preview", ...request });
      setReplacement({ ...plan, request });
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function commitReplacement() {
    const plan = replacement;
    setReplacement(null);
    setSaving(true);
    try {
      const result = await requestReplacement({ action: "commit", ...plan.request, revision: plan.revision });
      reset();
      markPhotoStoryCacheStale();
      await loadItems({ selectId: form.id });
      if (result.cacheWarning) setError(result.cacheWarning);
      else setNotice(`Replaced image in ${result.updated} content records.`);
    } catch (error) {
      await loadItems({ selectId: form.id });
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }
  function close() {
    if (busy || (dirty && !window.confirm("Discard unsaved changes?"))) return;
    reset();
    setDirty(false);
    setError("");
    setNotice("");
    show("list");
    updateUrl();
  }
  const field = (key, label, type = "text") => (
    <label>
      {label}
      <input
        type={type}
        value={Array.isArray(form[key]) ? form[key].join(", ") : (form[key] ?? "")}
        onChange={(e) => setField(key, e.target.value)}
      />
    </label>
  );
  const statusCounts = {
    All: items.length,
    Published: items.filter((item) => status(item) === "Published").length,
    Drafts: items.filter((item) => status(item) === "Drafts").length,
    Archived: items.filter((item) => status(item) === "Archived").length,
  };
  const statusBanner = (error || notice || loading || savingOrder || (dirty && view === "sheet")) && (
    <div
      className={`ph-banner${error ? " is-error" : notice ? " is-success" : ""}`}
      role={error ? "alert" : "status"}
    >
      <span>
        {error || notice || (loading ? "Loading series…" : savingOrder ? "Saving order…" : "Unsaved changes")}
      </span>
    </div>
  );
  const statusInline = (error || notice || dirty || loading || savingOrder) && (
    <small
      className={`ph-status-inline${error ? " is-error" : notice ? " is-success" : ""}`}
      role={error ? "alert" : "status"}
    >
      {error || notice || (loading ? "Loading…" : savingOrder ? "Saving order…" : "Unsaved changes")}
    </small>
  );
  const save = (
    <button type="button" className="ph-primary-btn" disabled={busy} onClick={() => saveProject()}>
      {saving ? "Saving…" : "Save changes"}
    </button>
  );
  const previewButton = (
    <button type="button" className="ph-secondary-btn" disabled={!photos.length || busy} onClick={() => previewAt(0)}>
      Preview <ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
    </button>
  );
  const alert = statusInline;
  const sortable = (rows, gridMode, onEnd, content) => (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
      <SortableContext
        items={rows.map((p) => p.id)}
        strategy={gridMode ? rectSortingStrategy : verticalListSortingStrategy}
      >
        {content}
      </SortableContext>
    </DndContext>
  );

  const categorySuggestions = CORE_PHOTO_CATEGORIES.map((value) => ({
    value,
    count: items.filter((item) => (item.category || []).some((cat) => cat.toLowerCase() === value.toLowerCase())).length,
  }));
  const tagSuggestions = collectTagSuggestions(items, "tags");

  const inspector = view !== "list" && (
    <aside className="ph-inspector" ref={inspectorRef} key={form.id || "new"}>
      <header className="ph-inspector-header">
        <div className="ph-inspector-title-row">
          <h2 tabIndex={-1}>Series details</h2>
        </div>
        <div className="ph-inspector-header-actions">
          <div className="ph-select-wrap">
            <select
              aria-label="Visibility"
              value={String(form.published)}
              onChange={(e) => setField("published", e.target.value === "true")}
            >
              <option value="true">Published</option>
              <option value="false">{form.published_at ? "Archived" : "Draft"}</option>
            </select>
            <ChevronDown size={15} strokeWidth={1.7} className="ph-select-chevron" aria-hidden="true" />
          </div>
          <button type="button" className="ph-icon-btn" aria-label="Close details" onClick={close}>
            <X size={18} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="ph-fields">
        <div className="ph-cover-block">
          <div className="hero">
            <Thumb asset={{ url: form.cover_image }} />
            <button type="button" className="ph-secondary-btn ph-hero-action" onClick={() => pick("cover")}>
              Change cover
            </button>
          </div>
        </div>
        <button type="button" className="ph-secondary-btn ph-manage-btn" onClick={() => show("sheet")}>
          <LayoutGrid size={16} strokeWidth={1.7} aria-hidden="true" />
          <span>Manage {photos.length} {photos.length === 1 ? "photo" : "photos"}</span>
          <span className="ph-manage-arrow" aria-hidden="true">→</span>
        </button>
        {field("title", "Series title")}
        <div className="ph-url">
          <label htmlFor="ph-series-slug">Public URL</label>
          <div className="ph-slug-row">
            <span className="ph-slug-prefix" aria-hidden="true">/photography/</span>
            <input
              id="ph-series-slug"
              value={form.slug}
              placeholder={slug}
              onChange={(e) => setField("slug", e.target.value)}
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              className="ph-icon-btn ph-icon-btn--bordered"
              aria-label="Copy public URL"
              title="Copy public URL"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.origin + "/photography/" + slug);
                  setNotice("URL copied.");
                } catch {
                  setError("Clipboard unavailable.");
                }
              }}
            >
              <Copy size={15} strokeWidth={1.7} aria-hidden="true" />
            </button>
            {savedSlug && items.find((item) => item.id === form.id)?.published && (
              <a
                className="ph-icon-btn ph-icon-btn--bordered"
                href={`/photography/${savedSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open public page"
                title="Open public page"
              >
                <ArrowUpRight size={16} strokeWidth={1.7} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
        <div className="pair">
          {field("location", "Location")}
          <YearPicker value={form.Year} onChange={(next) => setField("Year", next)} />
        </div>
        <section className="ph-inspector-section" aria-labelledby="ph-desc-tags-heading">
          <h3 id="ph-desc-tags-heading" className="ph-inspector-section-title">Description and tags</h3>
          <div className="ph-disclosure-inner">
            {field("intro", "Introduction")}
            <label>
              Description
              <textarea value={form.content} rows={4} onChange={(e) => setField("content", e.target.value)} />
            </label>
            <label>
              Core storyline
              <textarea
                value={form.core_storyline}
                rows={3}
                placeholder="Shared fallback story shown for photos without their own story"
                onChange={(e) => setField("core_storyline", e.target.value)}
              />
            </label>
            <div className="ph-disclosure-divider" role="separator" />
            {field("Collaborator", "Collaborator")}
            <TagChipInput
              label="Categories"
              values={form.category}
              suggestions={categorySuggestions}
              placeholder="Choose a category"
              onChange={(next) => setField("category", next)}
            />
            <TagChipInput
              label="Tags"
              values={form.tags}
              suggestions={tagSuggestions}
              placeholder="Type or choose a tag"
              onChange={(next) => setField("tags", next)}
            />
          </div>
        </section>
        <details className="ph-disclosure">
          <summary>Publishing</summary>
          <div className="ph-disclosure-inner ph-action-list">
            {form.cover_image && !isMovie({ url: form.cover_image }) && (
              <div className="ph-action-row">
                <div className="ph-action-copy">
                  <strong>Change cover image across the site</strong>
                  <small>
                    {dirty
                      ? "Save your changes first to replace this image site-wide."
                      : !form.id
                        ? "Save this new series first to replace its cover site-wide."
                        : "Updates every linked page after you review a preview. The original file stays in storage."}
                  </small>
                </div>
                <button
                  type="button"
                  className="ph-secondary-btn"
                  disabled={dirty || !form.id}
                  onClick={() => pick({ url: form.cover_image })}
                >
                  Replace…
                </button>
              </div>
            )}
            {form.id && (
              <div className="ph-action-row">
                <div className="ph-action-copy">
                  <strong>Delete series</strong>
                  <small>Permanently removes this series. Set visibility to Archived to hide it instead.</small>
                </div>
                <button type="button" className="ph-danger-btn" onClick={deleteProject}>
                  Delete series
                </button>
              </div>
            )}
          </div>
        </details>
      </div>
      {alert && <div className="ph-inspector-status-bar">{alert}</div>}
      <footer className="ph-inspector-footer">
        {previewButton}
        {save}
      </footer>
    </aside>
  );

  const library = (
    <section className={"ph-studio library " + (inspector ? "split" : "")}>
      <fieldset disabled={busy} className="browse">
        <header className="ph-list-header">
          <div className="ph-heading-group">
            <h1>Photography</h1>
            {!loading && <span className="ph-count">{items.length}</span>}
          </div>
          <div className="ph-header-actions">
            <a className="ph-text-link" href="/photography" target="_blank" rel="noreferrer">
              View photography
              <ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
            </a>
            <button type="button" className="ph-primary-btn" onClick={startNew}>
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              New series
            </button>
          </div>
        </header>
        <nav className="ph-underline-tabs" aria-label="Filter series by status">
          {["All", "Published", "Drafts", "Archived"].map((t) => (
            <button
              type="button"
              key={t}
              className={`ph-tab${tab === t ? " is-active" : ""}`}
              aria-pressed={tab === t}
              onClick={() => filter(t)}
            >
              <span>{t}</span>
              {t !== "All" && statusCounts[t] > 0 && (
                <span className="ph-tab-count">{statusCounts[t]}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="ph-toolbar">
          <label className="ph-search">
            <Search size={16} strokeWidth={1.7} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search series"
              aria-label="Search series"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="ph-search-clear"
                onClick={() => search("")}
                aria-label="Clear search"
              >
                <X size={14} strokeWidth={1.8} aria-hidden="true" />
              </button>
            )}
          </label>
          <div className="ph-toolbar-controls">
            <div className="ph-select-wrap">
              <select
                aria-label="Sort series"
                value={sort}
                onChange={(e) => sortBy(e.target.value)}
              >
                {["Manual order", "Title", "Newest"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <ChevronDown size={15} strokeWidth={1.7} className="ph-select-chevron" aria-hidden="true" />
            </div>
            <div className="ph-view-toggle" role="group" aria-label="View mode">
              <button
                type="button"
                className={!grid ? "is-active" : ""}
                aria-label="List"
                aria-pressed={!grid}
                onClick={() => toggleGrid(false)}
              >
                <LayoutList size={16} strokeWidth={1.7} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={grid ? "is-active" : ""}
                aria-label="Grid"
                aria-pressed={grid}
                onClick={() => toggleGrid(true)}
              >
                <LayoutGrid size={16} strokeWidth={1.7} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
        {!inspector && statusBanner}
        <div className="ph-results-scroll">
          {!grid && (
            <div className="columns headings">
              <span>Series</span>
              <span>Photos</span>
              <span>Location</span>
              <span>Status</span>
              <span>Date</span>
            </div>
          )}
          {!loading && !visibleItems.length && (
            <div className="ph-empty">
              <strong>No matching series</strong>
              <span>Try clearing your search or switching status tabs.</span>
            </div>
          )}
          {sortable(
            visibleItems,
            grid,
            handleSeriesDragEnd,
            <div className={grid ? "series-grid" : "series-list"}>
              {visibleItems.map((item) => {
                const itemStatus = status(item);
                const statusClass =
                  itemStatus === "Published"
                    ? "is-published"
                    : itemStatus === "Archived"
                      ? "is-archived"
                      : "is-draft";
                const statusLabel = itemStatus === "Drafts" ? "Draft" : itemStatus;
                const displayDate = item.updated_at || item.published_at || item.created_at;
                return (
                  <Sortable
                    key={item.id}
                    id={item.id}
                    disabled={!manual}
                    label={item.title}
                    className={"row " + (inspector && form.id === item.id ? "active" : "")}
                  >
                    {(grip) => (
                      <>
                        {grip}
                        <button
                          type="button"
                          className={grid ? "ph-grid-card-btn" : "columns"}
                          aria-current={inspector && form.id === item.id ? "page" : undefined}
                          onClick={() => selectProject(item)}
                        >
                          {grid ? (
                            <>
                              <span className="ph-thumb">
                                <Thumb
                                  asset={
                                    item.gallery_images.find((p) => p.url === item.cover_image) ||
                                    (item.cover_image ? { url: item.cover_image } : item.gallery_images[0])
                                  }
                                />
                              </span>
                              <span className="ph-grid-copy">
                                <strong className="ph-row-title">{item.title}</strong>
                                <span className="ph-grid-meta">
                                  <span className="ph-col-num">
                                    {item.gallery_images.length} {item.gallery_images.length === 1 ? "photo" : "photos"}
                                  </span>
                                  {itemStatus === "Published" ? (
                                    <span className="sr-only"> · Published</span>
                                  ) : (
                                    <span className={`ph-grid-status ${statusClass}`}>
                                      <span aria-hidden="true"> · </span>
                                      {statusLabel}
                                    </span>
                                  )}
                                </span>
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="series-name">
                                <span className="ph-thumb">
                                  <Thumb
                                    asset={
                                      item.gallery_images.find((p) => p.url === item.cover_image) ||
                                      (item.cover_image ? { url: item.cover_image } : item.gallery_images[0])
                                    }
                                  />
                                </span>
                                <strong className="ph-row-title">{item.title}</strong>
                              </span>
                              <span className="ph-col-secondary ph-col-num">
                                {item.gallery_images.length}
                              </span>
                              <span className="ph-col-secondary">{item.location || "—"}</span>
                              <span className={`ph-col-secondary ph-status ${statusClass}`}>
                                <span className="ph-dot" aria-hidden="true" />
                                {statusLabel}
                              </span>
                              <span className="ph-col-secondary ph-col-date">
                                {displayDate
                                  ? new Date(displayDate).toLocaleDateString("en-GB", {
                                      day: "numeric",
                                      month: "short",
                                      year: "numeric",
                                    })
                                  : "—"}
                              </span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </Sortable>
                );
              })}
            </div>,
          )}
        </div>
      </fieldset>
      {inspector && (
        <div
          className="ph-inspector-backdrop"
          aria-hidden="true"
          onClick={close}
        />
      )}
      <fieldset className="side" disabled={busy}>
        {inspector}
      </fieldset>
    </section>
  );

  useEffect(() => {
    if (view !== "sheet") return;
    const dialog = sheetRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, [view]);

  useEffect(() => {
    if (view === "inspect" && !loading) inspectorRef.current?.querySelector("h2")?.focus();
  }, [view, form.id, loading]);

  function closeWorkspace() {
    show("inspect");
    select([]);
    setDetailsId(null);
  }

  const picker = mediaPickerTarget && (
    <PortfolioMediaPicker
      open
      allowUncatalogued={typeof mediaPickerTarget === "string"}
      mediaTypes={mediaPickerTarget === "gallery" ? "visual" : "images"}
      multiple={mediaPickerTarget === "gallery"}
      pending={uploadingMedia}
      onSelect={choose}
      onClose={() => {
        if (!uploadingMedia) setMediaPickerTarget(null);
      }}
      renderTools={(tools) => (
        <UploadTools
          {...tools}
          defaultFolder={
            "photos/originals/" +
            (items.find((item) => item.id === form.id)?.slug || slug || form.id || "untitled-series")
          }
          multiple={mediaPickerTarget === "gallery"}
          imagesOnly={mediaPickerTarget !== "gallery"}
          busy={uploadingMedia}
          setBusy={setUploadingMedia}
          photos={photos}
          insertAt={insertAt}
          insert={insert}
        />
      )}
    />
  );
  const inspectedIndex = detailsId ? photos.findIndex((p) => p.id === detailsId) : -1;
  const inspectedPhoto = inspectedIndex >= 0 ? photos[inspectedIndex] : null;

  const sheet = view === "sheet" && (
    <dialog className="ph-studio ph-sheet" aria-labelledby="ph-workspace-title" ref={sheetRef} onClose={closeWorkspace}
      onCancel={(event) => {
        if (busy || mediaPickerTarget) {
          event.preventDefault();
          return;
        }
        if (inspectedPhoto) {
          event.preventDefault();
          setDetailsId(null);
        }
      }}>
      <fieldset disabled={busy} className="ph-sheet-frame">
        <header className="ph-sheet-header">
          <div className="ph-sheet-top">
            <button
              type="button"
              className="ph-text-link"
              autoFocus
              onClick={() => sheetRef.current.close()}
            >
              <ArrowLeft size={16} strokeWidth={1.7} aria-hidden="true" />
              Photography
            </button>
            <div className="ph-sheet-title-wrap">
              <h1 id="ph-workspace-title">{form.title || "Untitled series"}</h1>
              <span className="ph-count">{photos.length} {photos.length === 1 ? "photo" : "photos"}</span>
            </div>
            <div className="ph-sheet-actions">
              <button type="button" className="ph-icon-btn" aria-label="Undo" disabled={!past.length} onClick={() => travel(true)}>
                <Undo2 size={17} strokeWidth={1.7} aria-hidden="true" />
              </button>
              <button type="button" className="ph-icon-btn" aria-label="Redo" disabled={!future.length} onClick={() => travel(false)}>
                <Redo2 size={17} strokeWidth={1.7} aria-hidden="true" />
              </button>
              {previewButton}
              {save}
            </div>
          </div>
          {statusBanner}
          <div className="ph-sheet-toolbar">
            <input
              type="checkbox"
              aria-label="Select all"
              checked={!!photos.length && ids.length === photos.length}
              ref={(el) => {
                if (el) el.indeterminate = !!ids.length && ids.length !== photos.length;
              }}
              onChange={(e) => select(e.target.checked ? photos.map((p) => p.id) : [])}
            />
            {ids.length ? (
              <div className="ph-selection-bar">
                <button type="button" className="ph-link-btn" onClick={() => select([])}>
                  {ids.length} selected ×
                </button>
                {ids.length === 2 && (
                  <button type="button" className="ph-secondary-btn ph-btn-sm" onClick={swap}>
                    Swap positions
                  </button>
                )}
                {ids.length === 1 && (
                  <button
                    type="button"
                    className="ph-secondary-btn ph-btn-sm"
                    onClick={() => edit(photos, photos.find((p) => p.id === ids[0]).url)}
                  >
                    Set as cover
                  </button>
                )}
                <div className="ph-select-wrap">
                  <select
                    value=""
                    aria-label="Move to position"
                    onChange={(e) => move(ids, Number(e.target.value))}
                  >
                    <option disabled value="">
                      Move to…
                    </option>
                    {photos.slice(ids.length - 1).map((p, i) => (
                      <option key={p.id} value={i}>
                        Position {i + 1}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} strokeWidth={1.7} className="ph-select-chevron" aria-hidden="true" />
                </div>
                <button type="button" className="ph-danger-btn ph-btn-sm" onClick={() => remove(ids)}>
                  Remove from series
                </button>
              </div>
            ) : (
              <span className="ph-toolbar-hint">Drag handles to reorder</span>
            )}
            <div className="ph-sheet-right-tools">
              <input
                type="range"
                aria-label="Thumbnail size"
                min="140"
                max="400"
                value={size}
                onChange={(e) => resize(+e.target.value)}
              />
              <button type="button" className="ph-secondary-btn" onClick={() => pick("gallery")}>
                <Plus size={16} strokeWidth={2} aria-hidden="true" /> Add photos
              </button>
            </div>
          </div>
        </header>
        <div className={`ph-sheet-workspace${inspectedPhoto ? " has-drawer" : ""}`}>
          <div className="ph-sheet-body">
            {sortable(
              photos,
              true,
              drag,
              <div className="contact" style={{ "--size": size + "px" }}>
                {photos.map((p, i) => (
                  <Sortable
                    key={p.id}
                    id={p.id}
                    label={"photo " + (i + 1)}
                    disabled={busy}
                    className={`tile${detailsId === p.id ? " is-inspecting" : ""}`}
                  >
                    {(grip) => (
                      <>
                        <button
                          type="button"
                          className="image"
                          aria-label={"Select photo " + (i + 1)}
                          aria-pressed={ids.includes(p.id)}
                          onClick={() =>
                            select(ids.includes(p.id) ? ids.filter((id) => id !== p.id) : [...ids, p.id])
                          }
                        >
                          <Thumb asset={p} />
                          {p.url === form.cover_image && <span className="ph-cover-badge">★ Cover</span>}
                          {ids.includes(p.id) && <Check size={18} strokeWidth={2.5} aria-hidden="true" />}
                        </button>
                        <div className="ph-tile-meta">
                          {grip}
                          <span className="ph-tile-index">{String(i + 1).padStart(2, "0")}</span>
                          <details
                            className="push"
                            onBlur={(e) => {
                              if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
                            }}
                          >
                            <summary className="ph-icon-btn" aria-label={"Actions for photo " + (i + 1)}>
                              <MoreHorizontal size={17} strokeWidth={1.7} aria-hidden="true" />
                            </summary>
                            <div
                              className="menu"
                              onClick={(e) => {
                                e.currentTarget.parentElement.open = false;
                              }}
                            >
                              <button type="button" onClick={() => previewAt(i)}>Preview</button>
                              <button type="button" onClick={() => edit(photos, p.url)}>Set as cover</button>
                              <button type="button" onClick={() => setDetailsId(detailsId === p.id ? null : p.id)}>
                                Edit image details
                              </button>
                              {!isMovie(p) && (
                                <button type="button" disabled={dirty || !form.id} title="Save edits before replacing" onClick={() => pick(p)}>
                                  Replace everywhere…
                                </button>
                              )}
                              <hr className="ph-menu-sep" />
                              <button type="button" className="danger" onClick={() => remove([p.id])}>
                                Remove from series
                              </button>
                            </div>
                          </details>
                        </div>
                      </>
                    )}
                  </Sortable>
                ))}
              </div>,
            )}
            {!photos.length && (
              <div className="ph-empty">
                <strong>No photos in this series yet</strong>
                <span>Use Add photos to upload files or pick from your Media Library.</span>
              </div>
            )}
          </div>
          {inspectedPhoto && (
            <div
              className="ph-photo-drawer-backdrop"
              aria-hidden="true"
              onClick={() => setDetailsId(null)}
            />
          )}
          <aside
            className={`ph-photo-drawer${inspectedPhoto ? " is-open" : ""}`}
            aria-label="Image details"
            aria-hidden={!inspectedPhoto}
          >
            {inspectedPhoto && (
              <PhotoDetailsDrawer
                photo={inspectedPhoto}
                index={inspectedIndex}
                total={photos.length}
                coreStoryline={form.core_storyline}
                onChange={(patch) => changePhoto(inspectedPhoto.id, patch)}
                onNavigate={(nextIndex) => {
                  const nextPhoto = photos[nextIndex];
                  if (nextPhoto) setDetailsId(nextPhoto.id);
                }}
                onClose={() => setDetailsId(null)}
              />
            )}
          </aside>
        </div>
      </fieldset>
      {picker}
    </dialog>
  );
  return (
    <>
      {library}
      {sheet && createPortal(sheet, document.body)}
      {view !== "sheet" && picker && createPortal(picker, document.body)}
      {preview !== null && createPortal(<Preview photos={photos} index={preview} go={previewAt} />, document.body)}
      {replacement && createPortal(
        <ReplacementConfirmation plan={replacement} onCancel={() => setReplacement(null)} onConfirm={commitReplacement} />,
        document.body,
      )}
    </>
  );
}
