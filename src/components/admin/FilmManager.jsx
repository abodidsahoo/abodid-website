import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  ChevronDown,
  Clapperboard,
  Copy,
  ExternalLink,
  GripVertical,
  ImagePlus,
  LayoutGrid,
  LayoutList,
  Play,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { supabase } from '../../lib/supabaseClient';
import {
  FILMS_CACHE_KEY,
  getCachedAdminData,
  prefetchAdminData,
  setCachedAdminData,
} from '../../lib/admin/adminDataCache';
import { readMediaResponse, uploadLibraryFile } from '../../lib/media/libraryTransfers';
import { maxUploadBytes } from '../../lib/media/uploadPolicy';
import PortfolioMediaPicker from '../portfolio/admin/PortfolioMediaPicker';
import './films-studio.css';

const EMPTY_FILM = {
  id: null,
  slug: '',
  title: '',
  roles: [],
  categories: [],
  shade: '',
  video_url: '',
  thumbnail_url: '',
  year: null,
  description: '',
  published: false,
  sort_order: 0,
  video_published_at: '',
};

const SHADE_OPTIONS = ['pink', 'yellow', 'lime', 'cream', 'blue'];
const STATUS_TABS = ['All', 'Published', 'Unpublished'];
const SORT_OPTIONS = ['Manual order', 'Title', 'Year', 'Recently updated'];
const YEAR_ITEM_HEIGHT = 36;

const slugify = (value) =>
  String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);

const normalizeTags = (value) => {
  const raw = Array.isArray(value) ? value : String(value || '').split(',');
  const seen = new Set();
  return raw
    .map((item) =>
      String(item || '')
        .replace(/^#+/, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((item) => {
      const key = item.toLowerCase();
      if (!item || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

const normalizeFilm = (row) => ({
  ...EMPTY_FILM,
  ...row,
  slug: String(row?.slug || ''),
  title: String(row?.title || ''),
  roles: normalizeTags(row?.roles?.length ? row.roles : row?.role),
  categories: normalizeTags(row?.categories?.length ? row.categories : row?.genre),
  shade: String(row?.shade || row?.color || ''),
  video_url: String(row?.video_url || ''),
  thumbnail_url: String(row?.thumbnail_url || ''),
  year: row?.year ? Number(row.year) || null : null,
  description: String(row?.description || ''),
  published: Boolean(row?.published),
  video_published_at: row?.video_published_at ? String(row.video_published_at) : '',
});

const statusOf = (item) => (item.published ? 'Published' : 'Unpublished');

const toDateInputValue = (iso) => {
  if (!iso) return '';
  const str = String(iso);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
};

const mergeDateIntoTimestamp = (dateInput, previousIso) => {
  const clean = String(dateInput || '').trim();
  if (!clean) return null;
  if (previousIso && toDateInputValue(previousIso) === clean) return previousIso;
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return `${clean}T00:00:00.000Z`;
  const parsed = new Date(clean);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
};

const formatShortDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const getYouTubeId = (url) => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') return parsed.pathname.split('/').filter(Boolean)[0] || null;
    if (['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      if (parsed.searchParams.get('v')) return parsed.searchParams.get('v');
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (['embed', 'shorts', 'live'].includes(parts[0])) return parts[1] || null;
    }
  } catch {
    const match = String(url).match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{6,})/);
    return match?.[1] || null;
  }
  return null;
};

const getVimeoId = (url) => {
  if (!url) return null;
  const match = String(url).match(/vimeo\.com\/(?:video\/)?([0-9]+)/i);
  return match?.[1] || null;
};

const getYouTubeThumbnail = (url) => {
  const id = getYouTubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/maxresdefault.jpg` : '';
};

const getEmbedUrl = (url) => {
  if (!url) return null;
  const vimeoId = getVimeoId(url);
  if (vimeoId) return `https://player.vimeo.com/video/${vimeoId}?dnt=1&title=0&byline=0&portrait=0`;
  const youtubeId = getYouTubeId(url);
  if (youtubeId) return `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&modestbranding=1`;
  return null;
};

const getVideoProviderLabel = (url) => {
  if (getYouTubeId(url)) return 'YouTube';
  if (getVimeoId(url)) return 'Vimeo';
  return url ? 'External video' : '';
};

const collectTagSuggestions = (items, field) => {
  const counts = new Map();
  for (const item of items) {
    for (const raw of normalizeTags(item[field] || [])) {
      if (raw.length > 48) continue;
      const key = raw.toLowerCase();
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { value: raw, count: 1 });
    }
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.value.localeCompare(b.value),
  );
};

const readImageDimensions = (file) =>
  new Promise((resolve) => {
    if (!file.type?.startsWith('image/')) {
      resolve({ width: null, height: null });
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    const finish = (dimensions) => {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(objectUrl);
      resolve(dimensions);
    };
    const timer = window.setTimeout(() => finish({ width: null, height: null }), 5000);
    image.onload = () => finish({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => finish({ width: null, height: null });
    image.src = objectUrl;
  });

async function authorizedFetch(url, options) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in again.');
  return fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
  });
}

function FilmThumb({ src, alt = '', hero = false }) {
  const [failedSrc, setFailedSrc] = useState('');
  const [fallbackSrc, setFallbackSrc] = useState('');

  useEffect(() => {
    setFailedSrc('');
    setFallbackSrc('');
  }, [src]);

  const activeSrc = fallbackSrc || src;

  if (!activeSrc || failedSrc === activeSrc) {
    return hero ? (
      <span className="fm-hero-placeholder">
        <ImagePlus size={22} strokeWidth={1.6} aria-hidden="true" />
        <span>No thumbnail</span>
      </span>
    ) : (
      <Clapperboard size={16} strokeWidth={1.6} aria-hidden="true" />
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={hero ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => {
        if (!fallbackSrc && /img\.youtube\.com\/vi\/[^/]+\/maxresdefault\.jpg/i.test(activeSrc)) {
          setFallbackSrc(activeSrc.replace(/maxresdefault\.jpg/i, 'hqdefault.jpg'));
          return;
        }
        setFailedSrc(activeSrc);
      }}
    />
  );
}

function SortableFilm({ id, label, disabled, className, children }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });

  return (
    <article
      ref={setNodeRef}
      className={className}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.45 : 1,
        zIndex: isDragging ? 20 : undefined,
      }}
    >
      {children(
        <button
          ref={setActivatorNodeRef}
          type="button"
          className="fm-grip"
          disabled={disabled}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${label}`}
          title={disabled ? 'Switch to All and Manual order to reorder' : `Drag to reorder ${label}`}
        >
          <GripVertical size={17} strokeWidth={1.7} aria-hidden="true" />
        </button>,
      )}
    </article>
  );
}

function TagChipInput({ label, values = [], suggestions = [], placeholder, onChange }) {
  const inputId = useId();
  const listId = `${inputId}-listbox`;
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState(null);

  const addDraft = (raw = draft) => {
    const incoming = normalizeTags(raw);
    if (!incoming.length) return;
    const merged = normalizeTags([...values, ...incoming]);
    if (merged.length !== values.length) onChange(merged);
    setDraft('');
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
      if (!rootRef.current?.contains(event.target) && !dropdownRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const onScroll = (event) => {
      if (dropdownRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [showDropdown, values.length, draft]);

  return (
    <div className="fm-tag-field" ref={rootRef}>
      <label htmlFor={inputId}>{label}</label>
      {values.length > 0 && (
        <div className="fm-tag-chips" aria-label={`${label} list`}>
          {values.map((tag) => (
            <button
              key={tag}
              type="button"
              className="fm-chip"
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
      <div className="fm-tag-control">
        <div className="fm-tag-input-row">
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
            onChange={(event) => {
              setDraft(event.target.value);
              setOpen(true);
              setActiveIndex(-1);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent?.isComposing) return;
              if (event.key === 'ArrowDown' && showDropdown) {
                event.preventDefault();
                setActiveIndex((prev) => (prev + 1) % filteredSuggestions.length);
              } else if (event.key === 'ArrowUp' && showDropdown) {
                event.preventDefault();
                setActiveIndex((prev) => (prev <= 0 ? filteredSuggestions.length - 1 : prev - 1));
              } else if (event.key === 'Escape' && open) {
                event.preventDefault();
                event.stopPropagation();
                setOpen(false);
                setActiveIndex(-1);
              } else if (event.key === 'Enter' || event.key === ',') {
                event.preventDefault();
                if (event.key === 'Enter' && showDropdown && activeIndex >= 0) {
                  addDraft([filteredSuggestions[activeIndex].value]);
                } else {
                  addDraft();
                }
              } else if (event.key === 'Backspace' && !draft && values.length > 0) {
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
              className="fm-secondary-btn fm-btn-sm"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => addDraft()}
            >
              Add
            </button>
          )}
        </div>
        {showDropdown && position && createPortal(
          <div
            className="fm-tag-suggestions"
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
                className={`fm-tag-option${idx === activeIndex ? ' is-active' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => addDraft([item.value])}
              >
                <span>{item.value}</span>
                {item.count > 1 && <span className="fm-tag-option-count">{item.count}</span>}
              </button>
            ))}
          </div>,
          document.body,
        )}
      </div>
    </div>
  );
}

function YearPicker({ label = 'Year', value, onChange }) {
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
      if (!rootRef.current?.contains(event.target) && !popoverRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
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
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    };
  }, [open]);

  const scrollToYear = (year, behavior = 'smooth') => {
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
    <div className="fm-year-field" ref={rootRef}>
      <label htmlFor={triggerId}>{label}</label>
      <button
        id={triggerId}
        ref={triggerRef}
        type="button"
        className={`fm-year-trigger${numericValue ? '' : ' is-placeholder'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{numericValue || 'Select year'}</span>
        <ChevronDown size={15} strokeWidth={1.7} aria-hidden="true" />
      </button>
      {open && position && createPortal(
        <div
          className="fm-year-popover"
          ref={popoverRef}
          style={{
            top: position.top,
            bottom: position.bottom,
            left: position.left,
            inlineSize: position.width,
          }}
        >
          <div className="fm-year-wheel-wrap">
            <div className="fm-year-band" aria-hidden="true" />
            <div
              className="fm-year-wheel"
              ref={wheelRef}
              role="listbox"
              aria-label="Choose year"
              tabIndex={0}
              onScroll={handleScroll}
              onKeyDown={(event) => {
                const idx = years.indexOf(activeYear);
                if (event.key === 'ArrowDown' && idx < years.length - 1) {
                  event.preventDefault();
                  scrollToYear(years[idx + 1]);
                } else if (event.key === 'ArrowUp' && idx > 0) {
                  event.preventDefault();
                  scrollToYear(years[idx - 1]);
                } else if (event.key === 'Enter') {
                  event.preventDefault();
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
                    className={`fm-year-option${distance === 0 ? ' is-active' : distance === 1 ? ' is-near' : ''}`}
                    onClick={() => {
                      if (year !== activeYear) scrollToYear(year);
                      commit(year);
                    }}
                  >
                    {year}
                  </button>
                );
              })}
            </div>
          </div>
          {numericValue && (
            <div className="fm-year-footer">
              <button type="button" className="fm-link-btn fm-year-clear" onClick={() => commit(null)}>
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

function UploadTools({ folder, openFolder, setSelected, refresh, defaultFolder, busy, setBusy }) {
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState([]);
  const inputRef = useRef(null);
  const dest = folder || defaultFolder;

  async function createFolder() {
    const name = window.prompt(`New folder in ${folder || 'photos/originals'}`);
    if (!name?.trim() || busy) return;
    setBusy(true);
    try {
      const data = await readMediaResponse(
        await authorizedFetch('/api/admin/media/folders', {
          method: 'POST',
          body: JSON.stringify({ parentPath: folder || 'photos/originals', name: name.trim() }),
        }),
      );
      refresh();
      openFolder(data.folder.path);
      setMessage('');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(files, target = dest) {
    if (busy || !files.length) return;
    if (files.length > 1) {
      setMessage('Choose one image for the film thumbnail.');
      return;
    }
    const errors = [];
    setBusy(true);
    try {
      const [file] = files;
      setMessage(`Uploading to ${target}…`);
      try {
        if (!/^image\//.test(file.type) || !file.size || file.size > maxUploadBytes(file.type)) {
          throw new Error('Check the image file type and size.');
        }
        const { asset } = await uploadLibraryFile(
          file,
          target,
          await readImageDimensions(file),
          authorizedFetch,
        );
        if (!asset?.publicUrl) throw new Error('No public URL returned.');
        setSelected([{
          ...asset,
          url: asset.publicUrl,
          storagePath: asset.objectKey,
          alt: asset.altText || '',
          mimeType: file.type,
        }]);
      } catch (err) {
        errors.push({ file, target, message: `${file.name} — ${err.message}` });
      }
      refresh();
      setFailed(errors);
      setMessage(errors.length ? errors[0].message : 'Upload selected. Confirm below to use it.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fm-upload"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        upload([...event.dataTransfer.files]);
      }}
    >
      <div className="bar">
        <button type="button" className="fm-secondary-btn fm-btn-sm" disabled={busy} onClick={createFolder}>
          + New folder
        </button>
        <input
          hidden
          type="file"
          ref={inputRef}
          accept="image/*"
          onChange={(event) => {
            upload([...event.target.files]);
            event.target.value = '';
          }}
        />
        <button type="button" className="fm-secondary-btn fm-btn-sm" disabled={busy} onClick={() => inputRef.current?.click()}>
          Upload from computer
        </button>
        {failed.length > 0 && (
          <button
            type="button"
            className="fm-secondary-btn fm-btn-sm"
            disabled={busy}
            onClick={() => upload(failed.map((item) => item.file), failed[0].target)}
          >
            Retry
          </button>
        )}
      </div>
      <small role="status">{message || `Drop thumbnail here · ${dest}`}</small>
    </div>
  );
}

function FilmPreviewDialog({ film, onClose }) {
  const ref = useRef(null);
  const embedUrl = getEmbedUrl(film.video_url);
  const provider = getVideoProviderLabel(film.video_url);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      className="fm-preview"
      ref={ref}
      aria-label={`Preview ${film.title || 'film'}`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) ref.current.close();
      }}
    >
      <div className="fm-preview-card">
        <header className="fm-preview-header">
          <strong>{film.title || 'Untitled film'}</strong>
          <button type="button" className="fm-icon-btn" autoFocus aria-label="Close preview" onClick={() => ref.current.close()}>
            <X size={18} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </header>
        <div className="fm-preview-media">
          {embedUrl ? (
            <iframe
              src={embedUrl}
              title={`Preview ${film.title || 'film'}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <FilmThumb src={film.thumbnail_url} alt={film.title || 'Film thumbnail'} hero />
          )}
        </div>
        <footer className="fm-preview-footer">
          <span>
            {[provider || 'Thumbnail preview', film.year, film.roles[0]].filter(Boolean).join(' · ')}
          </span>
          {film.video_url && (
            <a className="fm-secondary-btn fm-btn-sm" href={film.video_url} target="_blank" rel="noopener noreferrer">
              Open original <ExternalLink size={13} strokeWidth={1.7} aria-hidden="true" />
            </a>
          )}
        </footer>
      </div>
    </dialog>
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
    <dialog className="fm-confirm" aria-labelledby="fm-replace-title" ref={ref} onClose={onCancel}>
      <h1 id="fm-replace-title">Replace thumbnail everywhere?</h1>
      <p>
        Replace {plan.original} with {plan.replacement} in {plan.uses.length} content records.
        Published uses update immediately. The original file is retained.
      </p>
      <ul>
        {plan.uses.map(({ key, area, label, fields }) => (
          <li key={key}>
            <strong>{area} · {label}</strong>
            <br />
            {fields.join(', ')}
          </li>
        ))}
      </ul>
      <div className="fm-dialog-actions">
        <button type="button" className="fm-secondary-btn" autoFocus onClick={() => ref.current.close()}>
          Cancel
        </button>
        <button type="button" className="fm-primary-btn" onClick={onConfirm}>
          Replace image
        </button>
      </div>
    </dialog>
  );
}

export const prefetchFilmsList = () =>
  prefetchAdminData(FILMS_CACHE_KEY, async () => {
    const { data, error } = await supabase
      .from('films')
      .select('*')
      .order('sort_order', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(normalizeFilm);
  });

export default function FilmManager() {
  const cachedItems = getCachedAdminData(FILMS_CACHE_KEY);
  const [items, setItems] = useState(() => cachedItems || []);
  const [form, setForm] = useState(() => {
    if (!cachedItems?.length || typeof window === 'undefined') return EMPTY_FILM;
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'new') return { ...EMPTY_FILM, sort_order: cachedItems.length };
    const selectedId = params.get('film');
    return cachedItems.find((item) => item.id === selectedId) || EMPTY_FILM;
  });
  const [view, setView] = useState(() => {
    if (typeof window === 'undefined') return 'list';
    const params = new URLSearchParams(window.location.search);
    return params.has('film') || params.get('action') === 'new' ? 'inspect' : 'list';
  });
  const [loading, setLoading] = useState(() => !cachedItems);
  const [saving, setSaving] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState(null);
  const [replacement, setReplacement] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('All');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('Manual order');
  const [grid, setGrid] = useState(false);

  const inspectorRef = useRef(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const busy = loading || saving || savingOrder || uploadingMedia;

  const statusCounts = useMemo(() => ({
    All: items.length,
    Published: items.filter((item) => item.published).length,
    Unpublished: items.filter((item) => !item.published).length,
  }), [items]);

  const roleSuggestions = useMemo(() => collectTagSuggestions(items, 'roles'), [items]);
  const categorySuggestions = useMemo(() => collectTagSuggestions(items, 'categories'), [items]);

  const visibleItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (tab !== 'All' && statusOf(item) !== tab) return false;
      if (!needle) return true;
      return [
        item.title,
        item.slug,
        item.description,
        item.year,
        ...item.roles,
        ...item.categories,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
    if (sortBy === 'Title') return [...list].sort((a, b) => a.title.localeCompare(b.title));
    if (sortBy === 'Year') return [...list].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    if (sortBy === 'Recently updated') {
      return [...list].sort((a, b) => String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || '')));
    }
    return list;
  }, [items, tab, query, sortBy]);

  const manualOrderEnabled = !busy && !dirty && tab === 'All' && !query.trim() && sortBy === 'Manual order';

  const updateUrl = ({ id = null, isNew = false } = {}) => {
    const url = new URL(window.location.href);
    url.searchParams.set('section', 'films');
    url.searchParams.delete('film');
    url.searchParams.delete('action');
    if (id) url.searchParams.set('film', id);
    if (isNew) url.searchParams.set('action', 'new');
    window.history.replaceState({}, '', url);
  };

  const loadItems = useCallback(async ({ selectId, startWithNew = false, silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');

    const { data, error: loadError } = await supabase
      .from('films')
      .select('*')
      .order('sort_order', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (loadError) {
      setError(loadError.message);
      if (!silent) setView('list');
      setLoading(false);
      return;
    }

    const normalized = (data || []).map(normalizeFilm);
    setCachedAdminData(FILMS_CACHE_KEY, normalized);
    setItems(normalized);

    if (selectId && !normalized.some((row) => row.id === selectId)) {
      setView('list');
    }

    if (startWithNew) {
      if (!silent) {
        setForm({ ...EMPTY_FILM, sort_order: normalized.length });
        setDirty(false);
      }
      setLoading(false);
      return;
    }

    if (!silent && selectId) {
      const next = normalized.find((item) => item.id === selectId);
      if (next) {
        setForm(next);
        setDirty(false);
      }
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    loadItems({
      selectId: params.get('film'),
      startWithNew: params.get('action') === 'new',
      silent: Boolean(cachedItems),
    });
  }, []);

  useEffect(() => {
    if (!notice || error) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timer);
  }, [notice, error]);

  useEffect(() => {
    if (!dirty && !uploadingMedia && !saving) return undefined;
    const guard = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty, uploadingMedia, saving]);

  useEffect(() => {
    if (view === 'inspect' && !loading) {
      inspectorRef.current?.querySelector('h2')?.focus();
    }
  }, [view, form.id, loading]);

  const closeInspector = useCallback(() => {
    if (busy) return;
    if (dirty && !window.confirm('Discard unsaved changes to this film?')) return;
    setDirty(false);
    setError('');
    setNotice('');
    setPreviewOpen(false);
    setView('list');
    updateUrl();
  }, [busy, dirty]);

  useEffect(() => {
    if (view !== 'inspect' || previewOpen || mediaPickerTarget || replacement) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeInspector();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, previewOpen, mediaPickerTarget, replacement, closeInspector]);

  const setField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true);
    setError('');
    setNotice('');
  };

  const handleVideoUrlChange = (value) => {
    const generatedThumbnail = getYouTubeThumbnail(value);
    setForm((current) => {
      const canReplaceThumbnail = !current.thumbnail_url || current.thumbnail_url.includes('img.youtube.com/vi/');
      return {
        ...current,
        video_url: value,
        ...(generatedThumbnail && canReplaceThumbnail ? { thumbnail_url: generatedThumbnail } : {}),
      };
    });
    setDirty(true);
    setError('');
    setNotice('');
  };

  const selectFilm = (item) => {
    if (item.id === form.id && view === 'inspect') return;
    if (dirty && !window.confirm('Discard unsaved changes to this film?')) return;
    setForm(normalizeFilm(item));
    setDirty(false);
    setError('');
    setNotice('');
    setView('inspect');
    updateUrl({ id: item.id });
  };

  const startNew = () => {
    if (dirty && !window.confirm('Discard unsaved changes to this film?')) return;
    setForm({ ...EMPTY_FILM, sort_order: items.length });
    setDirty(false);
    setError('');
    setNotice('');
    setView('inspect');
    updateUrl({ isNew: true });
  };

  const savedRecord = items.find((item) => item.id === form.id);
  const savedSlug = savedRecord?.slug || '';
  const resolvedSlug = savedSlug && form.slug === savedSlug ? savedSlug : slugify(form.slug || form.title);
  const youtubeThumb = getYouTubeThumbnail(form.video_url);
  const providerLabel = getVideoProviderLabel(form.video_url);

  const buildPayload = (published = form.published) => ({
    title: form.title.trim(),
    slug: resolvedSlug || null,
    roles: normalizeTags(form.roles),
    categories: normalizeTags(form.categories),
    shade: form.shade.trim() || null,
    video_url: form.video_url.trim() || null,
    thumbnail_url: form.thumbnail_url.trim() || null,
    year: form.year ? Number(form.year) : null,
    description: form.description || null,
    published,
    sort_order: Number.isFinite(Number(form.sort_order)) ? Number(form.sort_order) : items.length,
    video_published_at: form.video_published_at || null,
  });

  const saveFilm = async ({ publish = form.published } = {}) => {
    const payload = buildPayload(publish);

    if (!payload.title) {
      setError('Add a title before saving this film.');
      return;
    }
    if (publish && !payload.video_url) {
      setError('Add a video URL before publishing this film.');
      return;
    }
    if (payload.slug && items.some((item) => item.id !== form.id && item.slug?.toLowerCase() === payload.slug.toLowerCase())) {
      setError('That film URL is already in use.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');

    const query = form.id
      ? supabase.from('films').update(payload).eq('id', form.id).select('*').single()
      : supabase.from('films').insert(payload).select('*').single();
    const { data, error: saveError } = await query;

    if (saveError) {
      setError(saveError.message);
      setSaving(false);
      return;
    }

    const saved = normalizeFilm(data);
    setForm(saved);
    setDirty(false);
    updateUrl({ id: saved.id });
    await loadItems({ selectId: saved.id });
    setNotice(form.id ? 'Film saved.' : 'Film created.');
    setSaving(false);
  };

  const deleteFilm = async () => {
    if (
      !form.id ||
      !window.confirm(`Permanently delete “${form.title || 'this film'}”? Set visibility to Draft / Archived to hide it instead.`)
    ) {
      return;
    }

    setSaving(true);
    setError('');
    const { error: deleteError } = await supabase.from('films').delete().eq('id', form.id);

    if (deleteError) {
      setError(deleteError.message);
      setSaving(false);
      return;
    }

    setForm(EMPTY_FILM);
    setDirty(false);
    setView('list');
    updateUrl();
    await loadItems();
    setNotice('Film permanently deleted.');
    setSaving(false);
  };

  const handleDragEnd = async ({ active, over }) => {
    if (!manualOrderEnabled || !over || active.id === over.id) return;
    const oldIndex = visibleItems.findIndex((item) => item.id === active.id);
    const newIndex = visibleItems.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(visibleItems, oldIndex, newIndex);
    const orderById = new Map(reordered.map((item, index) => [item.id, index]));
    setItems((current) => {
      const updated = current
        .map((item) => (orderById.has(item.id) ? { ...item, sort_order: orderById.get(item.id) } : item))
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
      setCachedAdminData(FILMS_CACHE_KEY, updated);
      return updated;
    });
    if (form.id && orderById.has(form.id)) {
      setForm((current) => ({ ...current, sort_order: orderById.get(form.id) }));
    }

    setSavingOrder(true);
    setError('');
    setNotice('');
    try {
      const results = await Promise.all(
        reordered.map((item, index) => (
          supabase.from('films').update({ sort_order: index }).eq('id', item.id)
        )),
      );
      const failed = results.find((result) => result.error);
      if (failed?.error) {
        await loadItems({ selectId: form.id });
        setError(`Could not save the film order: ${failed.error.message}`);
      } else {
        setNotice('Film order saved.');
      }
    } catch {
      await loadItems({ selectId: form.id });
      setError('Could not save the film order. Please try again.');
    } finally {
      setSavingOrder(false);
    }
  };

  const requestReplacement = async (payload) =>
    readMediaResponse(
      await authorizedFetch('/api/admin/media/replace', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    );

  async function previewReplacement(originalUrl, nextAsset) {
    if (dirty || !form.id) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const request = { sourceUrl: originalUrl, targetId: nextAsset.id };
      const plan = await requestReplacement({ action: 'preview', ...request });
      setReplacement({ ...plan, request });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function commitReplacement() {
    const plan = replacement;
    setReplacement(null);
    setSaving(true);
    try {
      const result = await requestReplacement({ action: 'commit', ...plan.request, revision: plan.revision });
      await loadItems({ selectId: form.id });
      if (result.cacheWarning) setError(result.cacheWarning);
      else setNotice(`Replaced thumbnail in ${result.updated} content records.`);
    } catch (err) {
      await loadItems({ selectId: form.id });
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const handleChooseMedia = (selection) => {
    const [asset] = [selection].flat().filter(Boolean);
    const url = asset?.url || asset?.publicUrl || asset?.originalUrl;
    if (!url) return;
    if (mediaPickerTarget === 'replace' && form.thumbnail_url) {
      previewReplacement(form.thumbnail_url, asset);
      return;
    }
    setField('thumbnail_url', url);
  };

  const statusBanner = (error || notice || loading || savingOrder) && (
    <div
      className={`fm-banner${error ? ' is-error' : notice ? ' is-success' : ''}`}
      role={error ? 'alert' : 'status'}
    >
      <span>{error || notice || (loading ? 'Loading films…' : 'Saving order…')}</span>
    </div>
  );

  const statusInline = (error || notice || dirty || loading || savingOrder) && (
    <small
      className={`fm-status-inline${error ? ' is-error' : notice ? ' is-success' : ''}`}
      role={error ? 'alert' : 'status'}
    >
      {error || notice || (loading ? 'Loading…' : savingOrder ? 'Saving order…' : 'Unsaved changes')}
    </small>
  );

  const shadeChoices = SHADE_OPTIONS.includes(form.shade.toLowerCase()) || !form.shade
    ? SHADE_OPTIONS
    : [...SHADE_OPTIONS, form.shade];

  const inspector = view === 'inspect' && (
    <aside className="fm-inspector" ref={inspectorRef} key={form.id || 'new'}>
      <header className="fm-inspector-header">
        <div className="fm-inspector-title-row">
          <h2 tabIndex={-1}>{form.id ? 'Film details' : 'New film'}</h2>
        </div>
        <div className="fm-inspector-header-actions">
          <div className="fm-select-wrap">
            <select
              aria-label="Visibility"
              value={String(form.published)}
              onChange={(event) => setField('published', event.target.value === 'true')}
            >
              <option value="true">Published</option>
              <option value="false">{form.id ? 'Draft / Archived' : 'Draft'}</option>
            </select>
            <ChevronDown size={15} strokeWidth={1.7} className="fm-select-chevron" aria-hidden="true" />
          </div>
          <button type="button" className="fm-icon-btn" aria-label="Close details" onClick={closeInspector}>
            <X size={18} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="fm-fields">
        <div className="fm-cover-block">
          <div className="fm-hero">
            <FilmThumb src={form.thumbnail_url} alt={form.title || 'Film thumbnail'} hero />
            {form.video_url && (
              <button
                type="button"
                className="fm-hero-play"
                onClick={() => setPreviewOpen(true)}
                aria-label="Preview video"
              >
                <Play size={13} fill="currentColor" aria-hidden="true" />
                <span>Watch</span>
              </button>
            )}
            <div className="fm-hero-actions">
              <button
                type="button"
                className="fm-secondary-btn"
                onClick={() => setMediaPickerTarget('thumbnail')}
              >
                {form.thumbnail_url ? 'Change thumbnail' : 'Choose thumbnail'}
              </button>
            </div>
          </div>
          {(youtubeThumb && form.thumbnail_url !== youtubeThumb) || form.thumbnail_url ? (
            <div className="fm-cover-meta-actions">
              {youtubeThumb && form.thumbnail_url !== youtubeThumb && (
                <button
                  type="button"
                  className="fm-link-btn"
                  onClick={() => setField('thumbnail_url', youtubeThumb)}
                >
                  Use YouTube thumbnail
                </button>
              )}
              {form.thumbnail_url && (
                <button
                  type="button"
                  className="fm-link-btn"
                  onClick={() => setField('thumbnail_url', '')}
                >
                  Remove thumbnail
                </button>
              )}
            </div>
          ) : null}
        </div>

        <label>
          Film title
          <input
            type="text"
            value={form.title}
            placeholder="Untitled film"
            onChange={(event) => setField('title', event.target.value)}
          />
        </label>

        <div className="fm-url">
          <label htmlFor="fm-video-url">Video URL</label>
          <div className="fm-video-row">
            <input
              id="fm-video-url"
              type="url"
              value={form.video_url}
              placeholder="https://youtube.com/watch?v=… or https://vimeo.com/…"
              onChange={(event) => handleVideoUrlChange(event.target.value)}
            />
            {form.video_url && (
              <a
                className="fm-icon-btn fm-icon-btn--bordered"
                href={form.video_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open original video URL"
                title={`Open on ${providerLabel || 'original site'}`}
              >
                <ExternalLink size={15} strokeWidth={1.7} aria-hidden="true" />
              </a>
            )}
          </div>
          {providerLabel && (
            <span className="fm-field-hint">Detected source: {providerLabel}</span>
          )}
        </div>

        <div className="fm-url">
          <label htmlFor="fm-film-slug">Public URL</label>
          <div className="fm-slug-row">
            <span className="fm-slug-prefix" aria-hidden="true">/films/</span>
            <input
              id="fm-film-slug"
              type="text"
              value={form.slug}
              placeholder={resolvedSlug || 'film-slug'}
              onChange={(event) => setField('slug', event.target.value)}
              onFocus={(event) => event.target.select()}
            />
            <button
              type="button"
              className="fm-icon-btn fm-icon-btn--bordered"
              aria-label="Copy public URL"
              title="Copy public URL"
              disabled={!resolvedSlug}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`${window.location.origin}/films/${resolvedSlug}`);
                  setNotice('URL copied.');
                } catch {
                  setError('Clipboard unavailable.');
                }
              }}
            >
              <Copy size={15} strokeWidth={1.7} aria-hidden="true" />
            </button>
            {savedSlug && savedRecord?.published && (
              <a
                className="fm-icon-btn fm-icon-btn--bordered"
                href={`/films/${savedSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open public film page"
                title="Open public film page"
              >
                <ArrowUpRight size={16} strokeWidth={1.7} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        <div className="fm-pair">
          <YearPicker value={form.year} onChange={(next) => setField('year', next)} />
          <label>
            Release date
            <input
              type="date"
              value={toDateInputValue(form.video_published_at)}
              onChange={(event) =>
                setField('video_published_at', mergeDateIntoTimestamp(event.target.value, form.video_published_at))
              }
            />
          </label>
        </div>

        <section className="fm-inspector-section" aria-labelledby="fm-credits-heading">
          <h3 id="fm-credits-heading" className="fm-inspector-section-title">Description and credits</h3>
          <div className="fm-disclosure-inner">
            <label>
              About the film
              <textarea
                rows={4}
                value={form.description}
                placeholder="Context, synopsis, or production notes shown on the film page and in search metadata"
                onChange={(event) => setField('description', event.target.value)}
              />
            </label>
            <div className="fm-disclosure-divider" role="separator" />
            <TagChipInput
              label="Roles"
              values={form.roles}
              suggestions={roleSuggestions}
              placeholder="e.g. Director, Editor, Cinematographer"
              onChange={(next) => setField('roles', next)}
            />
            <TagChipInput
              label="Categories & tags"
              values={form.categories}
              suggestions={categorySuggestions}
              placeholder="e.g. Documentary, Brand Film, Music Video"
              onChange={(next) => setField('categories', next)}
            />
          </div>
        </section>

        <details className="fm-disclosure">
          <summary>Publishing and advanced</summary>
          <div className="fm-disclosure-inner">
            <label>
              Thumbnail URL
              <input
                type="url"
                value={form.thumbnail_url}
                placeholder="https://…"
                onChange={(event) => setField('thumbnail_url', event.target.value)}
              />
              <span className="fm-field-hint">
                Paste any image URL directly, pick from the Media Library above, or use the YouTube thumbnail.
              </span>
            </label>

            <div className="fm-tag-field">
              <label>Card shade</label>
              <div className="fm-shade-row" role="group" aria-label="Optional accent shade">
                <button
                  type="button"
                  className={`fm-shade-pill${!form.shade ? ' is-active' : ''}`}
                  aria-pressed={!form.shade}
                  onClick={() => setField('shade', '')}
                >
                  Default
                </button>
                {shadeChoices.map((choice) => {
                  const active = form.shade.toLowerCase() === choice.toLowerCase();
                  return (
                    <button
                      key={choice}
                      type="button"
                      className={`fm-shade-pill${active ? ' is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => setField('shade', active ? '' : choice)}
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="fm-action-list">
              {form.thumbnail_url && !form.thumbnail_url.includes('img.youtube.com/vi/') && (
                <div className="fm-action-row">
                  <div className="fm-action-copy">
                    <strong>Replace thumbnail across the site</strong>
                    <small>
                      {dirty
                        ? 'Save your changes first to replace this image site-wide.'
                        : !form.id
                          ? 'Save this new film first to replace its thumbnail site-wide.'
                          : 'Updates every linked page after you review a preview. The original file stays in storage.'}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="fm-secondary-btn"
                    disabled={dirty || !form.id}
                    onClick={() => setMediaPickerTarget('replace')}
                  >
                    Replace…
                  </button>
                </div>
              )}

              {form.id && (
                <div className="fm-action-row">
                  <div className="fm-action-copy">
                    <strong>Delete film</strong>
                    <small>Permanently removes this film. Set visibility to Draft / Archived to hide it instead.</small>
                  </div>
                  <button type="button" className="fm-danger-btn" onClick={deleteFilm}>
                    Delete film
                  </button>
                </div>
              )}
            </div>
          </div>
        </details>
      </div>

      {statusInline && <div className="fm-inspector-status-bar">{statusInline}</div>}

      <footer className="fm-inspector-footer">
        <button
          type="button"
          className="fm-secondary-btn"
          disabled={(!form.video_url && !form.thumbnail_url) || busy}
          onClick={() => setPreviewOpen(true)}
        >
          Preview <ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="fm-primary-btn"
          disabled={busy}
          onClick={() => saveFilm()}
        >
          {saving ? 'Saving…' : form.id ? 'Save changes' : form.published ? 'Publish film' : 'Save draft'}
        </button>
      </footer>
    </aside>
  );

  const picker = mediaPickerTarget && (
    <PortfolioMediaPicker
      open
      allowUncatalogued={mediaPickerTarget === 'replace'}
      mediaTypes="images"
      multiple={false}
      pending={uploadingMedia}
      onSelect={handleChooseMedia}
      onClose={() => {
        if (!uploadingMedia) setMediaPickerTarget(null);
      }}
      renderTools={mediaPickerTarget === 'thumbnail' ? (tools) => (
        <UploadTools
          {...tools}
          defaultFolder={`photos/originals/films/${savedSlug || resolvedSlug || 'thumbnails'}`}
          busy={uploadingMedia}
          setBusy={setUploadingMedia}
        />
      ) : undefined}
    />
  );

  return (
    <>
      <section className={`fm-studio library${inspector ? ' split' : ''}`} aria-labelledby="films-studio-title">
        <fieldset disabled={busy} className="browse">
          <header className="fm-list-header">
            <div className="fm-heading-group">
              <h1 id="films-studio-title">Films</h1>
              {!loading && <span className="fm-count">{items.length}</span>}
            </div>
            <div className="fm-header-actions">
              <a className="fm-text-link" href="/films" target="_blank" rel="noreferrer">
                View films
                <ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
              </a>
              <button type="button" className="fm-primary-btn" onClick={startNew}>
                <Plus size={16} strokeWidth={2} aria-hidden="true" />
                New film
              </button>
            </div>
          </header>

          <nav className="fm-underline-tabs" aria-label="Filter films by status">
            {STATUS_TABS.map((t) => (
              <button
                type="button"
                key={t}
                className={`fm-tab${tab === t ? ' is-active' : ''}`}
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
              >
                <span>{t}</span>
                {t !== 'All' && statusCounts[t] > 0 && (
                  <span className="fm-tab-count">{statusCounts[t]}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="fm-toolbar">
            <label className="fm-search">
              <Search size={16} strokeWidth={1.7} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search films"
                aria-label="Search films"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="fm-search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                >
                  <X size={14} strokeWidth={1.8} aria-hidden="true" />
                </button>
              )}
            </label>

            <div className="fm-toolbar-controls">
              <div className="fm-select-wrap">
                <select
                  aria-label="Sort films"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
                <ChevronDown size={15} strokeWidth={1.7} className="fm-select-chevron" aria-hidden="true" />
              </div>

              <div className="fm-view-toggle" role="group" aria-label="View mode">
                <button
                  type="button"
                  className={!grid ? 'is-active' : ''}
                  aria-label="List"
                  aria-pressed={!grid}
                  onClick={() => setGrid(false)}
                >
                  <LayoutList size={16} strokeWidth={1.7} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={grid ? 'is-active' : ''}
                  aria-label="Grid"
                  aria-pressed={grid}
                  onClick={() => setGrid(true)}
                >
                  <LayoutGrid size={16} strokeWidth={1.7} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {!manualOrderEnabled && !loading && (
            <p className="fm-inline-note">Switch to All and Manual order to drag-reorder the public films list.</p>
          )}

          {!inspector && statusBanner}

          <div className="fm-results-scroll">
            {!grid && (
              <div className="columns headings" aria-hidden="true">
                <span>Film</span>
                <span>Category</span>
                <span>Year</span>
                <span>Status</span>
                <span>Updated</span>
              </div>
            )}

            {!loading && !visibleItems.length && (
              <div className="fm-empty">
                <strong>No matching films</strong>
                <span>Try clearing your search or switching status tabs.</span>
              </div>
            )}

            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext
                items={visibleItems.map((item) => item.id)}
                strategy={grid ? rectSortingStrategy : verticalListSortingStrategy}
              >
                <div className={grid ? 'films-grid' : 'films-list'}>
                  {visibleItems.map((item) => {
                    const isSelected = Boolean(inspector && form.id === item.id);
                    const primaryCategory = item.categories[0] || '—';
                    const displayDate = item.updated_at || item.video_published_at || item.created_at;
                    return (
                      <SortableFilm
                        key={item.id}
                        id={item.id}
                        disabled={!manualOrderEnabled}
                        label={item.title || 'untitled film'}
                        className={`row${isSelected ? ' active' : ''}`}
                      >
                        {(grip) => (
                          <>
                            {grip}
                            <button
                              type="button"
                              className={grid ? 'fm-grid-card-btn' : 'columns'}
                              aria-current={isSelected ? 'page' : undefined}
                              onClick={() => selectFilm(item)}
                            >
                              {grid ? (
                                <>
                                  <span className="fm-thumb">
                                    <FilmThumb src={item.thumbnail_url} />
                                  </span>
                                  <span className="fm-grid-copy">
                                    <strong className="fm-row-title">{item.title || 'Untitled film'}</strong>
                                    <span className="fm-grid-meta">
                                      <span>{item.year || primaryCategory}</span>
                                      {item.published ? (
                                        <span className="sr-only"> · Published</span>
                                      ) : (
                                        <span className="fm-grid-status is-unpublished">
                                          <span aria-hidden="true"> · </span>
                                          Draft / Archived
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="fm-row-name">
                                    <span className="fm-thumb">
                                      <FilmThumb src={item.thumbnail_url} />
                                    </span>
                                    <strong className="fm-row-title">{item.title || 'Untitled film'}</strong>
                                  </span>
                                  <span className="fm-col-secondary">{primaryCategory}</span>
                                  <span className="fm-col-secondary fm-col-num">{item.year || '—'}</span>
                                  <span className={`fm-col-secondary fm-status ${item.published ? 'is-published' : 'is-unpublished'}`}>
                                    <span className="fm-dot" aria-hidden="true" />
                                    {item.published ? 'Published' : 'Unpublished'}
                                  </span>
                                  <span className="fm-col-secondary fm-col-date">{formatShortDate(displayDate)}</span>
                                </>
                              )}
                            </button>
                          </>
                        )}
                      </SortableFilm>
                    );
                  })}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        </fieldset>

        {inspector && (
          <div
            className="fm-inspector-backdrop"
            aria-hidden="true"
            onClick={closeInspector}
          />
        )}
        <fieldset className="side" disabled={busy}>
          {inspector}
        </fieldset>
      </section>

      {picker && createPortal(picker, document.body)}
      {previewOpen && createPortal(
        <FilmPreviewDialog film={form} onClose={() => setPreviewOpen(false)} />,
        document.body,
      )}
      {replacement && createPortal(
        <ReplacementConfirmation
          plan={replacement}
          onCancel={() => setReplacement(null)}
          onConfirm={commitReplacement}
        />,
        document.body,
      )}
    </>
  );
}
