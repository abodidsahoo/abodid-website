import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FolderOpen,
  GripVertical,
  ImagePlus,
  LayoutGrid,
  LayoutList,
  Link2,
  LoaderCircle,
  Mail,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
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
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { supabase } from '../../lib/supabaseClient';
import {
  HUB_RESOURCES_CACHE_KEY,
  getCachedAdminData,
  setCachedAdminData,
} from '../../lib/admin/adminDataCache';
import {
  approveResource,
  createTag,
  deleteResource,
  getAllResourcesAdmin,
  getAllTags,
  getDeletedResources,
  permanentDeleteResource,
  rejectResource,
  restoreResource,
  updateResource,
} from '../../lib/resources/db';
import { invalidateResourcePageData } from '../../lib/resources/pageData';
import { uploadResourceThumbnail } from '../../lib/resources/storage';
import {
  buildNewsletterDraftPayload,
  buildNewsletterMarkdown,
  buildNewsletterSnippetHtml,
  defaultIssueIntro,
  defaultIssueSubject,
  getResourceDomain,
  normalizeHttpUrl,
} from '../../lib/resources/newsletterDraft';
import PortfolioMediaPicker from '../portfolio/admin/PortfolioMediaPicker';
import './resources-studio.css';

const SELECTION_STORAGE_KEY = 'hub_resources:newsletter_picks';

const AUDIENCES = [
  'General Audience',
  'Designer',
  'Artist',
  'Filmmaker',
  'Creative Technologist',
  'Researcher',
  'Other',
];

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'approved', label: 'Approved' },
  { id: 'pending', label: 'Pending' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'deleted', label: 'Trash' },
];

const SORT_OPTIONS = [
  { id: 'visual', label: 'Visual first (recommended)' },
  { id: 'newest', label: 'Newest first' },
  { id: 'title', label: 'Title (A–Z)' },
  { id: 'oldest', label: 'Oldest first' },
  { id: 'selected', label: 'Selected first' },
];

/**
 * Tier ordering for the visual-first admin landing layout:
 * 0 = Website-extracted thumbnails (external URLs or cached `extracted-*` OG images)
 * 1 = Manually uploaded / custom / captured covers (`hub_thumbnails` uploads, `cover-*`, Media Library)
 * 2 = No thumbnail or failed to load in browser
 */
const getThumbnailTier = (resource, brokenThumbUrls) => {
  const thumb = String(resource?.thumbnail_url || '').trim();
  if (!thumb || brokenThumbUrls?.has(thumb)) return 2;

  const lower = thumb.toLowerCase();
  if (lower.includes('/hub_thumbnails/resource-thumbnails/')) {
    if (/\/extracted-[^/]+$/i.test(lower)) return 0;
    return 1;
  }
  if (lower.includes('assets.abodid.com/') || lower.includes('/storage/v1/object/public/')) {
    return 1;
  }
  return 0;
};

const EMPTY_FORM = {
  title: '',
  url: '',
  description: '',
  audience: 'General Audience',
  thumbnail_url: '',
  credit_text: '',
  status: 'approved',
  selectedTags: [],
  curatorNote: '',
};

const formFromResource = (resource) => ({
  title: resource?.title || '',
  url: resource?.url || '',
  description: resource?.description || '',
  audience: resource?.audience || 'General Audience',
  thumbnail_url: resource?.thumbnail_url || '',
  credit_text: resource?.credit_text || '',
  status: resource?.status || 'approved',
  selectedTags: Array.isArray(resource?.tags) ? resource.tags.map((tag) => tag.id).filter(Boolean) : [],
  curatorNote: resource?.admin_notes || resource?.rejection_reason || '',
});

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

const statusLabel = (status) => {
  if (status === 'approved') return 'Approved';
  if (status === 'pending') return 'Pending';
  if (status === 'rejected') return 'Rejected';
  if (status === 'deleted') return 'Trash';
  return status || 'Draft';
};

const loadStoredSelection = () => {
  try {
    const raw = window.sessionStorage.getItem(SELECTION_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
};

const saveStoredSelection = (ids) => {
  try {
    window.sessionStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage limits.
  }
};

const shuffleArray = (items) => {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
};

function ResourceThumb({ src, alt = '', hero = false, onBroken }) {
  const [failedSrc, setFailedSrc] = useState('');

  useEffect(() => {
    setFailedSrc('');
  }, [src]);

  if (!src || failedSrc === src) {
    return hero ? (
      <span className="rs-hero-placeholder">
        <ImagePlus size={22} strokeWidth={1.6} aria-hidden="true" />
        <span>No cover image yet</span>
      </span>
    ) : (
      <span className="rs-thumb-fallback" aria-hidden="true">
        <Link2 size={16} strokeWidth={1.6} />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={hero ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => {
        setFailedSrc(src);
        onBroken?.(src);
      }}
    />
  );
}

function HubTagChipInput({ availableTags, selectedTagIds, onChange, onTagCreated, disabled = false }) {
  const inputId = useId();
  const listId = `${inputId}-listbox`;
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState(null);

  const selectedTags = useMemo(() => {
    const byId = new Map(availableTags.map((tag) => [tag.id, tag]));
    return selectedTagIds.map((id) => byId.get(id)).filter(Boolean);
  }, [availableTags, selectedTagIds]);

  const needle = draft.trim().toLowerCase();
  const suggestions = useMemo(
    () =>
      availableTags
        .filter((tag) => !selectedTagIds.includes(tag.id) && (!needle || tag.name.toLowerCase().includes(needle)))
        .slice(0, 12),
    [availableTags, selectedTagIds, needle],
  );
  const showDropdown = open && !disabled && (suggestions.length > 0 || Boolean(needle));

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
  }, [showDropdown, selectedTagIds.length, draft]);

  const addExistingTag = (tag) => {
    if (!tag?.id || selectedTagIds.includes(tag.id)) return;
    onChange([...selectedTagIds, tag.id]);
    setDraft('');
    setActiveIndex(-1);
  };

  const commitDraft = async (exactCreate = false) => {
    const clean = draft.trim().replace(/^#+/, '').replace(/\s+/g, ' ');
    if (!clean || disabled || creating) return;

    const exact = availableTags.find((tag) => tag.name.toLowerCase() === clean.toLowerCase());
    if (exact) {
      addExistingTag(exact);
      return;
    }
    if (!exactCreate && suggestions.length > 0 && activeIndex >= 0) {
      addExistingTag(suggestions[activeIndex]);
      return;
    }

    setCreating(true);
    try {
      const created = await createTag(clean);
      if (created?.id) {
        onTagCreated?.(created);
        onChange([...selectedTagIds, created.id]);
        setDraft('');
        setActiveIndex(-1);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="rs-tag-field" ref={rootRef}>
      <label htmlFor={inputId}>Tags</label>
      {selectedTags.length > 0 && (
        <div className="rs-tag-chips" aria-label="Selected tags">
          {selectedTags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              className="rs-chip"
              disabled={disabled}
              onClick={() => onChange(selectedTagIds.filter((id) => id !== tag.id))}
              aria-label={`Remove tag ${tag.name}`}
            >
              <span>#{tag.name}</span>
              <X size={12} strokeWidth={2} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <div className="rs-tag-input-row">
        <input
          id={inputId}
          ref={inputRef}
          type="text"
          autoComplete="off"
          disabled={disabled || creating}
          value={draft}
          placeholder={selectedTags.length >= 6 ? 'Up to 6 tags recommended' : 'Search or create a tag'}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={showDropdown ? listId : undefined}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setDraft(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent?.isComposing) return;
            if (event.key === 'ArrowDown' && suggestions.length > 0) {
              event.preventDefault();
              setActiveIndex((prev) => (prev + 1) % suggestions.length);
            } else if (event.key === 'ArrowUp' && suggestions.length > 0) {
              event.preventDefault();
              setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
            } else if (event.key === 'Escape' && open) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              void commitDraft(event.shiftKey);
            } else if (event.key === 'Backspace' && !draft && selectedTagIds.length > 0) {
              onChange(selectedTagIds.slice(0, -1));
            }
          }}
        />
        {draft.trim() && (
          <button
            type="button"
            className="rs-secondary-btn rs-btn-sm"
            disabled={disabled || creating}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void commitDraft(true)}
          >
            {creating ? <LoaderCircle size={14} className="rs-spin" aria-hidden="true" /> : 'Add'}
          </button>
        )}
      </div>
      {showDropdown && position && createPortal(
        <div
          id={listId}
          ref={dropdownRef}
          className="rs-tag-suggestions"
          role="listbox"
          aria-label="Tag suggestions"
          style={{
            top: position.top,
            bottom: position.bottom,
            left: position.left,
            inlineSize: position.width,
            maxBlockSize: position.maxHeight,
          }}
        >
          {suggestions.map((tag, idx) => (
            <button
              key={tag.id}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              className={`rs-tag-option${idx === activeIndex ? ' is-active' : ''}`}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => addExistingTag(tag)}
            >
              <span>#{tag.name}</span>
            </button>
          ))}
          {needle && !availableTags.some((tag) => tag.name.toLowerCase() === needle) && (
            <button
              type="button"
              className="rs-tag-option"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void commitDraft(true)}
            >
              <span>Create “{draft.trim()}”</span>
            </button>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}

function SortableSequenceItem({
  item,
  index,
  total,
  note,
  onNoteChange,
  onMove,
  onRemove,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  return (
    <div
      ref={setNodeRef}
      className="rs-seq-item"
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.55 : 1,
      }}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="rs-seq-grip"
        aria-label={`Reorder ${item.title}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={16} strokeWidth={1.7} aria-hidden="true" />
      </button>
      <span className="rs-seq-num" aria-hidden="true">{index + 1}</span>
      <div className="rs-seq-content">
        <div className="rs-seq-title-row">
          <div className="rs-seq-thumb">
            <ResourceThumb src={item.thumbnail_url} alt="" />
          </div>
          <span className="rs-seq-title">{item.title}</span>
          <span className="rs-seq-domain">{getResourceDomain(item.url)}</span>
        </div>
        <textarea
          rows={2}
          value={note}
          aria-label={`Newsletter note for ${item.title}`}
          placeholder="Add a short note for why you picked this…"
          onChange={(event) => onNoteChange(item.id, event.target.value)}
        />
      </div>
      <div className="rs-seq-controls">
        <button
          type="button"
          className="rs-icon-btn rs-icon-btn--sm"
          disabled={index === 0}
          aria-label={`Move ${item.title} up`}
          onClick={() => onMove(index, -1)}
        >
          <ArrowUp size={14} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="rs-icon-btn rs-icon-btn--sm"
          disabled={index === total - 1}
          aria-label={`Move ${item.title} down`}
          onClick={() => onMove(index, 1)}
        >
          <ArrowDown size={14} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="rs-icon-btn rs-icon-btn--sm"
          aria-label={`Remove ${item.title} from newsletter`}
          onClick={() => onRemove(item.id)}
        >
          <X size={14} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default function AdminResourceManager({
  role = 'admin',
  allowMediaLibrary = true,
  showNewsletter = true,
  onOpenNewsletterDraft = null,
}) {
  const isAdmin = role === 'admin';
  const cached = getCachedAdminData(HUB_RESOURCES_CACHE_KEY);

  const [resources, setResources] = useState(() => cached?.resources || []);
  const [deletedResources, setDeletedResources] = useState(() => cached?.deletedResources || []);
  const [allTags, setAllTags] = useState(() => cached?.allTags || []);
  const [loading, setLoading] = useState(() => !cached);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Library view controls
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [audienceFilter, setAudienceFilter] = useState('');
  const [sortBy, setSortBy] = useState('visual');
  const [gridView, setGridView] = useState(true);
  const [brokenThumbUrls, setBrokenThumbUrls] = useState(() => new Set());

  const markThumbBroken = useCallback((url) => {
    if (!url) return;
    setBrokenThumbUrls((current) => {
      if (current.has(url)) return current;
      const next = new Set(current);
      next.add(url);
      return next;
    });
  }, []);

  // Inspector state
  const [editor, setEditor] = useState(null); // { mode: 'new' | 'edit' | 'review' | 'trash', resource }
  const [form, setForm] = useState(EMPTY_FORM);
  const [actionPending, setActionPending] = useState('');
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const fileInputRef = useRef(null);

  // Ordered newsletter curation selection
  const [selectedIds, setSelectedIds] = useState(() => loadStoredSelection());
  const [composerOpen, setComposerOpen] = useState(false);
  const [issueSubject, setIssueSubject] = useState('');
  const [issueIntro, setIssueIntro] = useState('');
  const [issueLayout, setIssueLayout] = useState('editorial');
  const [issueNotes, setIssueNotes] = useState({});
  const [composerStatus, setComposerStatus] = useState('');
  const [creatingDraft, setCreatingDraft] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    saveStoredSelection(selectedIds);
  }, [selectedIds]);

  const loadResources = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const [all, deleted, tags] = await Promise.all([
        getAllResourcesAdmin(),
        isAdmin ? getDeletedResources() : Promise.resolve([]),
        getAllTags(),
      ]);
      const next = {
        resources: all || [],
        deletedResources: deleted || [],
        allTags: tags || [],
      };
      setResources(next.resources);
      setDeletedResources(next.deletedResources);
      setAllTags(next.allTags);
      setCachedAdminData(HUB_RESOURCES_CACHE_KEY, next);

      // Drop any stale IDs that no longer exist
      const validIds = new Set(next.resources.map((item) => item.id));
      setSelectedIds((current) => current.filter((id) => validIds.has(id)));
    } catch (loadError) {
      console.error('Resource library load failed:', loadError);
      setError(loadError?.message || 'Could not load curated resources.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  const fetchMetadataForUrl = useCallback(async (rawUrl, { silent = false, replaceImage = false } = {}) => {
    const safeUrl = normalizeHttpUrl(rawUrl);
    if (!safeUrl) return false;
    setFetchingMeta(true);
    if (!silent) setEditorError('');
    try {
      const response = await fetch(`/api/resources/extract-metadata?url=${encodeURIComponent(safeUrl)}`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (!silent) setEditorError(payload?.error || 'Could not fetch preview details from this URL.');
        return false;
      }
      setForm((current) => ({
        ...current,
        url: safeUrl,
        title: current.title.trim() ? current.title : (payload.title || ''),
        description: current.description.trim() ? current.description : (payload.description || ''),
        thumbnail_url: (replaceImage || !current.thumbnail_url.trim())
          ? (payload.image || current.thumbnail_url)
          : current.thumbnail_url,
      }));
      if (replaceImage && !payload.image) {
        setEditorError('No suitable image was found on that webpage. Try uploading one instead.');
      } else {
        setNotice(
          payload.image
            ? `Fetched preview image (${payload.strategy || 'detected'}).`
            : 'Fetched text details. No preview image found on that page.',
        );
      }
      return true;
    } catch {
      if (!silent) setEditorError('Could not reach that URL to fetch preview details.');
      return false;
    } finally {
      setFetchingMeta(false);
    }
  }, []);

  const openEditor = useCallback((resource = null, mode = 'edit') => {
    const resolvedMode = resource?.status === 'deleted' ? 'trash' : mode;
    setEditor({ mode: resolvedMode, resource });
    setForm(resource ? formFromResource(resource) : { ...EMPTY_FORM });
    setEditorError('');
    setNotice('');
  }, []);

  useEffect(() => {
    void loadResources({ quiet: Boolean(cached) });
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'new') {
      openEditor(null, 'new');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadResources]);

  // Quick onboarding: pasting a URL outside inputs opens New Resource & fetches preview.
  useEffect(() => {
    const handleGlobalPaste = (event) => {
      if (composerOpen || mediaPickerOpen) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      const pasted = event.clipboardData?.getData('text/plain')?.trim() || '';
      const safeUrl = normalizeHttpUrl(pasted);
      if (!safeUrl) return;
      event.preventDefault();
      setEditor({ mode: 'new', resource: null });
      setForm({ ...EMPTY_FORM, url: safeUrl });
      setEditorError('');
      void fetchMetadataForUrl(safeUrl, { silent: false });
    };
    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [composerOpen, fetchMetadataForUrl, mediaPickerOpen]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (composerOpen && !creatingDraft) {
        setComposerOpen(false);
      } else if (editor && !actionPending && !mediaPickerOpen) {
        setEditor(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [actionPending, composerOpen, creatingDraft, editor, mediaPickerOpen]);

  const closeEditor = () => {
    if (actionPending || uploadingCover) return;
    setEditor(null);
    setEditorError('');
    const url = new URL(window.location.href);
    if (url.searchParams.get('action') === 'new') {
      url.searchParams.delete('action');
      window.history.replaceState({}, '', url);
    }
  };

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleCoverUpload = async (file) => {
    if (!file) return;
    setUploadingCover(true);
    setEditorError('');
    try {
      const targetId = editor?.resource?.id || `draft-${Date.now()}`;
      const { publicUrl } = await uploadResourceThumbnail(targetId, file);
      updateForm('thumbnail_url', publicUrl);
      setNotice('Cover image uploaded.');
    } catch (uploadError) {
      setEditorError(uploadError?.message || 'Cover upload failed.');
    } finally {
      setUploadingCover(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const saveResource = async ({ keepOpen = false } = {}) => {
    const cleanUrl = normalizeHttpUrl(form.url);
    if (!form.title.trim() || !cleanUrl) {
      setEditorError('Add a title and a valid http(s) URL before saving.');
      return false;
    }

    setActionPending('save');
    setEditorError('');
    try {
      if (editor?.resource?.id) {
        const result = await updateResource(editor.resource.id, {
          title: form.title.trim(),
          url: cleanUrl,
          description: form.description.trim(),
          audience: form.audience,
          thumbnail_url: form.thumbnail_url.trim() || undefined,
          credit_text: form.credit_text.trim() || undefined,
          tag_ids: form.selectedTags,
        });
        if (!result.success) throw new Error(result.error || 'Could not update this resource.');

        if (form.status && form.status !== editor.resource.status && ['approved', 'pending', 'rejected'].includes(form.status)) {
          const { data: { user } } = await supabase.auth.getUser();
          const { error: statusError } = await supabase
            .from('hub_resources')
            .update({
              status: form.status,
              reviewed_at: new Date().toISOString(),
              reviewed_by: user?.id || null,
            })
            .eq('id', editor.resource.id);
          if (statusError) throw statusError;
          invalidateResourcePageData();
        }
      } else {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('Your session has expired. Please sign in again.');

        const insertStatus = ['approved', 'pending', 'rejected'].includes(form.status) ? form.status : 'approved';
        const { data: newResource, error: insertError } = await supabase
          .from('hub_resources')
          .insert([{
            title: form.title.trim(),
            url: cleanUrl,
            description: form.description.trim() || null,
            audience: form.audience,
            thumbnail_url: form.thumbnail_url.trim() || null,
            credit_text: form.credit_text.trim() || null,
            status: insertStatus,
            submitted_by: user.id,
            reviewed_by: user.id,
            reviewed_at: new Date().toISOString(),
          }])
          .select('*')
          .single();
        if (insertError) throw insertError;

        if (form.selectedTags.length > 0) {
          const { error: tagError } = await supabase
            .from('hub_resource_tags')
            .insert(form.selectedTags.map((tagId) => ({
              resource_id: newResource.id,
              tag_id: tagId,
            })));
          if (tagError) throw tagError;
        }
        invalidateResourcePageData();
      }

      await loadResources({ quiet: true });
      setNotice(editor?.resource?.id ? 'Resource saved.' : 'Resource added.');
      if (!keepOpen) closeEditor();
      return true;
    } catch (saveError) {
      console.error('Resource save failed:', saveError);
      setEditorError(saveError?.message || 'Could not save this resource.');
      return false;
    } finally {
      setActionPending('');
    }
  };

  const handleReviewDecision = async (decision) => {
    if (!editor?.resource?.id) return;
    setActionPending(decision);
    setEditorError('');
    try {
      if (decision === 'approve') {
        const cleanUrl = normalizeHttpUrl(form.url);
        if (!form.title.trim() || !cleanUrl) {
          setEditorError('Add a title and valid URL before approving.');
          setActionPending('');
          return;
        }
        const updateResult = await updateResource(editor.resource.id, {
          title: form.title.trim(),
          url: cleanUrl,
          description: form.description.trim(),
          audience: form.audience,
          thumbnail_url: form.thumbnail_url.trim() || undefined,
          credit_text: form.credit_text.trim() || undefined,
          tag_ids: form.selectedTags,
        });
        if (!updateResult.success) throw new Error(updateResult.error || 'Could not save review changes.');

        const result = await approveResource(editor.resource.id, {
          curator_note: form.curatorNote,
          thumbnail_url: form.thumbnail_url.trim() || null,
          tag_ids: form.selectedTags,
          audience: form.audience,
        });
        if (!result.success) throw new Error(result.error || 'Could not approve resource.');
        setNotice('Resource approved and published.');
      } else {
        const result = await rejectResource(editor.resource.id, form.curatorNote);
        if (!result.success) throw new Error(result.error || 'Could not reject resource.');
        setNotice('Resource marked as rejected.');
      }
      setEditor(null);
      await loadResources({ quiet: true });
    } catch (reviewError) {
      setEditorError(reviewError?.message || 'Review action failed.');
    } finally {
      setActionPending('');
    }
  };

  const handleMoveToTrash = async (resource) => {
    if (!isAdmin || !resource?.id) return;
    if (!window.confirm(`Move “${resource.title}” to trash?`)) return;
    setActionPending('delete');
    const result = await deleteResource(resource.id);
    setActionPending('');
    if (!result.success) {
      setEditorError(result.error || 'Could not move resource to trash.');
      return;
    }
    setSelectedIds((current) => current.filter((id) => id !== resource.id));
    if (editor?.resource?.id === resource.id) setEditor(null);
    setNotice('Resource moved to trash.');
    await loadResources({ quiet: true });
  };

  const handleRestore = async () => {
    if (!isAdmin || !editor?.resource?.id) return;
    setActionPending('restore');
    const result = await restoreResource(editor.resource.id);
    setActionPending('');
    if (!result.success) {
      setEditorError(result.error || 'Could not restore resource.');
      return;
    }
    setEditor(null);
    setNotice('Resource restored to pending review.');
    await loadResources({ quiet: true });
  };

  const handlePermanentDelete = async () => {
    if (!isAdmin || !editor?.resource?.id) return;
    if (!window.confirm('Delete this resource permanently? This cannot be undone.')) return;
    setActionPending('permanent-delete');
    const result = await permanentDeleteResource(editor.resource.id);
    setActionPending('');
    if (!result.success) {
      setEditorError(result.error || 'Could not delete resource.');
      return;
    }
    setEditor(null);
    setNotice('Resource permanently deleted.');
    await loadResources({ quiet: true });
  };

  // Ordered selection helpers
  const resourcesById = useMemo(
    () => new Map(resources.map((item) => [item.id, item])),
    [resources],
  );
  const selectedItems = useMemo(
    () => selectedIds.map((id) => resourcesById.get(id)).filter(Boolean),
    [selectedIds, resourcesById],
  );
  const selectedOrderMap = useMemo(() => {
    const map = new Map();
    selectedIds.forEach((id, index) => map.set(id, index + 1));
    return map;
  }, [selectedIds]);

  const toggleSelection = (id, event) => {
    event?.stopPropagation();
    setSelectedIds((current) => (
      current.includes(id)
        ? current.filter((entry) => entry !== id)
        : [...current, id]
    ));
  };

  const moveSelected = (index, delta) => {
    setSelectedIds((current) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      return arrayMove(current, index, nextIndex);
    });
  };

  const handleSequenceDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setSelectedIds((current) => {
      const oldIndex = current.indexOf(active.id);
      const newIndex = current.indexOf(over.id);
      if (oldIndex < 0 || newIndex < 0) return current;
      return arrayMove(current, oldIndex, newIndex);
    });
  };

  const openNewsletterComposer = () => {
    if (!selectedItems.length) return;
    setIssueSubject((current) => current.trim() ? current : defaultIssueSubject(selectedItems));
    setIssueIntro((current) => current.trim() ? current : defaultIssueIntro(selectedItems));
    setIssueNotes((current) => {
      const next = { ...current };
      selectedItems.forEach((item) => {
        if (next[item.id] === undefined) next[item.id] = item.description || '';
      });
      return next;
    });
    setComposerStatus('');
    setComposerOpen(true);
  };

  const composerPayloadItems = () =>
    selectedItems.map((item) => ({
      ...item,
      note: issueNotes[item.id] !== undefined ? issueNotes[item.id] : (item.description || ''),
    }));

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(buildNewsletterMarkdown({
        items: composerPayloadItems(),
        subject: issueSubject,
        intro: issueIntro,
      }));
      setComposerStatus('Copied Markdown to clipboard.');
    } catch {
      setComposerStatus('Clipboard permission denied.');
    }
  };

  const handleCopyHtml = async () => {
    try {
      await navigator.clipboard.writeText(buildNewsletterSnippetHtml({
        items: composerPayloadItems(),
        subject: issueSubject,
        intro: issueIntro,
      }));
      setComposerStatus('Copied email HTML to clipboard.');
    } catch {
      setComposerStatus('Clipboard permission denied.');
    }
  };

  const handleCreateNewsletterDraft = async () => {
    if (!selectedItems.length || creatingDraft) return;
    setCreatingDraft(true);
    setComposerStatus('');
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw new Error('Your session has expired. Please sign in again.');

      const payload = buildNewsletterDraftPayload({
        items: composerPayloadItems(),
        subject: issueSubject,
        intro: issueIntro,
        layout: issueLayout,
      });

      const { data, error: insertError } = await supabase
        .from('newsletters')
        .insert({ ...payload, created_by: user.id })
        .select('id')
        .single();
      if (insertError) throw insertError;

      setComposerOpen(false);
      setNotice(`Newsletter draft created with ${selectedItems.length} ${selectedItems.length === 1 ? 'pick' : 'picks'}.`);
      if (typeof onOpenNewsletterDraft === 'function') {
        onOpenNewsletterDraft(data.id);
      } else {
        window.location.assign(`/admin/dashboard?section=newsletter&draft=${encodeURIComponent(data.id)}`);
      }
    } catch (draftError) {
      console.error('Newsletter draft creation failed:', draftError);
      setComposerStatus(draftError?.message || 'Could not create newsletter draft. Copy HTML or Markdown instead.');
    } finally {
      setCreatingDraft(false);
    }
  };

  const counts = useMemo(() => ({
    all: resources.length,
    approved: resources.filter((item) => item.status === 'approved').length,
    pending: resources.filter((item) => item.status === 'pending').length,
    rejected: resources.filter((item) => item.status === 'rejected').length,
    deleted: deletedResources.length,
    selected: selectedItems.length,
  }), [deletedResources, resources, selectedItems.length]);

  const visibleTabs = useMemo(
    () => STATUS_TABS.filter((tab) => isAdmin || tab.id !== 'deleted'),
    [isAdmin],
  );

  const filteredResources = useMemo(() => {
    const source = statusFilter === 'deleted'
      ? deletedResources
      : statusFilter === 'selected'
        ? selectedItems
        : resources;
    const needle = query.trim().toLowerCase();

    const filtered = source.filter((item) => {
      if (statusFilter !== 'all' && statusFilter !== 'deleted' && statusFilter !== 'selected' && item.status !== statusFilter) {
        return false;
      }
      if (audienceFilter && item.audience !== audienceFilter) return false;
      if (!needle) return true;
      const haystack = [
        item.title,
        item.url,
        item.description,
        item.audience,
        ...(item.tags || []).map((tag) => tag.name),
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(needle);
    });

    if (statusFilter === 'selected') return filtered;

    return [...filtered].sort((left, right) => {
      if (sortBy === 'selected') {
        const lOrder = selectedOrderMap.get(left.id) ?? Number.MAX_SAFE_INTEGER;
        const rOrder = selectedOrderMap.get(right.id) ?? Number.MAX_SAFE_INTEGER;
        if (lOrder !== rOrder) return lOrder - rOrder;
      }
      if (sortBy === 'visual') {
        const tierDiff = getThumbnailTier(left, brokenThumbUrls) - getThumbnailTier(right, brokenThumbUrls);
        if (tierDiff !== 0) return tierDiff;
      }
      if (sortBy === 'title') return String(left.title || '').localeCompare(String(right.title || ''));
      if (sortBy === 'oldest') return new Date(left.created_at || 0).getTime() - new Date(right.created_at || 0).getTime();
      return new Date(right.created_at || 0).getTime() - new Date(left.created_at || 0).getTime();
    });
  }, [audienceFilter, brokenThumbUrls, deletedResources, query, resources, selectedItems, selectedOrderMap, sortBy, statusFilter]);

  const activeResourceId = editor?.resource?.id || null;
  const inspectorOpen = Boolean(editor);

  return (
    <section className={`rs-studio library${inspectorOpen ? ' split' : ''}`}>
      <fieldset disabled={Boolean(actionPending)} className="rs-browse">
        <header className="rs-list-header">
          <div className="rs-heading-group">
            <h1>Useful Links</h1>
            {!loading && <span className="rs-count">{resources.length}</span>}
          </div>
          <div className="rs-header-actions">
            <a className="rs-text-link" href="/resources" target="_blank" rel="noreferrer">
              View resources
              <ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
            </a>
            <button type="button" className="rs-primary-btn" onClick={() => openEditor(null, 'new')}>
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Add resource
            </button>
          </div>
        </header>

        <nav className="rs-underline-tabs" aria-label="Filter resources by status">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`rs-tab${statusFilter === tab.id ? ' is-active' : ''}`}
              aria-pressed={statusFilter === tab.id}
              onClick={() => setStatusFilter(tab.id)}
            >
              <span>{tab.label}</span>
              {tab.id !== 'all' && counts[tab.id] > 0 && (
                <span className="rs-tab-count">{counts[tab.id]}</span>
              )}
            </button>
          ))}
          {showNewsletter && counts.selected > 0 && (
            <button
              type="button"
              className={`rs-tab rs-tab--selected${statusFilter === 'selected' ? ' is-active' : ''}`}
              aria-pressed={statusFilter === 'selected'}
              onClick={() => setStatusFilter('selected')}
            >
              <Bookmark size={13} strokeWidth={2} aria-hidden="true" />
              <span>Picked</span>
              <span className="rs-tab-count">{counts.selected}</span>
            </button>
          )}
        </nav>

        <div className="rs-toolbar">
          <label className="rs-search">
            <Search size={16} strokeWidth={1.7} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search title, URL, or tag"
              aria-label="Search resources"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                type="button"
                className="rs-search-clear"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <X size={14} strokeWidth={1.8} aria-hidden="true" />
              </button>
            )}
          </label>

          <div className="rs-toolbar-controls">
            <div className="rs-select-wrap">
              <select
                aria-label="Filter by audience"
                value={audienceFilter}
                onChange={(event) => setAudienceFilter(event.target.value)}
              >
                <option value="">All audiences</option>
                {AUDIENCES.map((audience) => (
                  <option key={audience} value={audience}>{audience}</option>
                ))}
              </select>
              <ChevronDown size={15} strokeWidth={1.7} className="rs-select-chevron" aria-hidden="true" />
            </div>

            <div className="rs-select-wrap">
              <select
                aria-label="Sort resources"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
              <ChevronDown size={15} strokeWidth={1.7} className="rs-select-chevron" aria-hidden="true" />
            </div>

            <div className="rs-view-toggle" role="group" aria-label="View mode">
              <button
                type="button"
                className={!gridView ? 'is-active' : ''}
                aria-label="List view"
                aria-pressed={!gridView}
                onClick={() => setGridView(false)}
              >
                <LayoutList size={16} strokeWidth={1.7} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={gridView ? 'is-active' : ''}
                aria-label="Grid view"
                aria-pressed={gridView}
                onClick={() => setGridView(true)}
              >
                <LayoutGrid size={16} strokeWidth={1.7} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {(error || (notice && !inspectorOpen)) && (
          <div className={`rs-banner${error ? ' is-error' : ' is-success'}`} role={error ? 'alert' : 'status'}>
            <span>{error || notice}</span>
            <button
              type="button"
              className="rs-icon-btn rs-icon-btn--sm"
              aria-label="Dismiss message"
              onClick={() => { setError(''); setNotice(''); }}
            >
              <X size={14} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="rs-results-scroll">
          {!gridView && !loading && filteredResources.length > 0 && (
            <div className="rs-columns rs-headings" aria-hidden="true">
              <span>Resource</span>
              <span>Audience</span>
              <span>Status</span>
              <span>Added</span>
            </div>
          )}

          {loading ? (
            <div className="rs-empty">
              <LoaderCircle size={20} className="rs-spin" aria-hidden="true" />
              <span>Loading curated resources…</span>
            </div>
          ) : filteredResources.length === 0 ? (
            <div className="rs-empty">
              <strong>No matching resources</strong>
              <span>
                {query || audienceFilter
                  ? 'Try clearing your search or filters.'
                  : 'Paste any link anywhere on this page or click Add resource to bookmark your first discovery.'}
              </span>
            </div>
          ) : (
            <div className={gridView ? 'rs-grid' : 'rs-list'}>
              {filteredResources.map((item) => {
                const order = selectedOrderMap.get(item.id);
                const isSelected = Boolean(order);
                const isActive = activeResourceId === item.id;
                const domain = getResourceDomain(item.url);

                if (gridView) {
                  return (
                    <article
                      key={item.id}
                      className={`rs-row${isActive ? ' is-active' : ''}${isSelected ? ' is-picked' : ''}`}
                    >
                      {showNewsletter && item.status !== 'deleted' && (
                        <div className={`rs-grid-pick${isSelected ? ' is-checked' : ''}`}>
                          {isSelected ? (
                            <button
                              type="button"
                              className="rs-order-badge"
                              aria-label={`Remove ${item.title} (pick #${order}) from newsletter`}
                              title={`Pick #${order} — click to remove`}
                              onClick={(event) => toggleSelection(item.id, event)}
                            >
                              {order}
                            </button>
                          ) : (
                            <input
                              type="checkbox"
                              checked={false}
                              aria-label={`Select ${item.title} for newsletter`}
                              onChange={(event) => toggleSelection(item.id, event)}
                            />
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        className="rs-grid-card-btn"
                        onClick={() => openEditor(item, item.status === 'pending' ? 'review' : 'edit')}
                      >
                        <div className="rs-thumb">
                          <ResourceThumb src={item.thumbnail_url} alt="" onBroken={markThumbBroken} />
                        </div>
                        <div className="rs-grid-copy">
                          <span className="rs-grid-title">{item.title}</span>
                          <span className="rs-grid-meta">
                            {item.status !== 'approved' && (
                              <>
                                <span className={`rs-grid-meta-dot is-${item.status}`} aria-hidden="true" />
                                <span>{statusLabel(item.status)}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{domain}</span>
                          </span>
                        </div>
                      </button>
                    </article>
                  );
                }

                return (
                  <article
                    key={item.id}
                    className={`rs-row${isActive ? ' is-active' : ''}${isSelected ? ' is-picked' : ''}`}
                  >
                    {showNewsletter && item.status !== 'deleted' ? (
                      <div className="rs-pick-control">
                        {isSelected ? (
                          <button
                            type="button"
                            className="rs-order-badge"
                            aria-label={`Remove ${item.title} (pick #${order}) from newsletter`}
                            title={`Pick #${order} — click to remove`}
                            onClick={(event) => toggleSelection(item.id, event)}
                          >
                            {order}
                          </button>
                        ) : (
                          <input
                            type="checkbox"
                            checked={false}
                            aria-label={`Select ${item.title} for newsletter`}
                            onChange={(event) => toggleSelection(item.id, event)}
                          />
                        )}
                      </div>
                    ) : (
                      <span className="rs-pick-control" aria-hidden="true" />
                    )}
                    <button
                      type="button"
                      className="rs-columns"
                      onClick={() => openEditor(item, item.status === 'pending' ? 'review' : 'edit')}
                    >
                      <span className="rs-name-cell">
                        <span className="rs-thumb">
                          <ResourceThumb src={item.thumbnail_url} alt="" onBroken={markThumbBroken} />
                        </span>
                        <span className="rs-row-copy">
                          <span className="rs-row-title">{item.title}</span>
                          <span className="rs-row-sub">{domain}</span>
                        </span>
                      </span>
                      <span className="rs-col-secondary">{item.audience || 'General Audience'}</span>
                      <span className="rs-col-secondary">
                        <span className={`rs-status is-${item.status}`}>
                          <span className="rs-dot" aria-hidden="true" />
                          <span>{statusLabel(item.status)}</span>
                        </span>
                      </span>
                      <span className="rs-col-secondary rs-col-date">{formatShortDate(item.created_at)}</span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {showNewsletter && selectedItems.length > 0 && (
          <div className="rs-tray" role="region" aria-label="Newsletter curation queue">
            <div className="rs-tray-info">
              <span className="rs-tray-count">
                <Mail size={14} strokeWidth={1.9} aria-hidden="true" />
                {selectedItems.length} picked
              </span>
              <div className="rs-tray-preview">
                {selectedItems.map((item, idx) => (
                  <span key={item.id} className="rs-tray-chip" title={item.title}>
                    <strong>{idx + 1}</strong>
                    <span>{item.title}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${item.title}`}
                      onClick={() => setSelectedIds((current) => current.filter((id) => id !== item.id))}
                    >
                      <X size={12} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
            <div className="rs-tray-actions">
              {selectedItems.length > 1 && (
                <button
                  type="button"
                  className="rs-secondary-btn rs-btn-sm"
                  title="Shuffle pick order"
                  onClick={() => setSelectedIds((current) => shuffleArray(current))}
                >
                  <Shuffle size={14} strokeWidth={1.8} aria-hidden="true" />
                  Shuffle
                </button>
              )}
              <button
                type="button"
                className="rs-secondary-btn rs-btn-sm"
                onClick={() => {
                  setSelectedIds([]);
                  if (statusFilter === 'selected') setStatusFilter('all');
                }}
              >
                Clear
              </button>
              <button
                type="button"
                className="rs-primary-btn rs-btn-sm"
                onClick={openNewsletterComposer}
              >
                Compose newsletter
                <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </fieldset>

      {inspectorOpen && (
        <>
          <div className="rs-inspector-backdrop" onClick={closeEditor} aria-hidden="true" />
          <div className="rs-side">
            <aside className="rs-inspector" aria-label={editor.mode === 'new' ? 'Add resource' : 'Resource details'}>
              <header className="rs-inspector-header">
                <div className="rs-inspector-title-row">
                  <h2>
                    {editor.mode === 'new'
                      ? 'New resource'
                      : editor.mode === 'review'
                        ? 'Review submission'
                        : editor.mode === 'trash'
                          ? 'In trash'
                          : 'Resource details'}
                  </h2>
                </div>
                <div className="rs-inspector-header-actions">
                  {editor.mode !== 'trash' && (
                    <div className="rs-select-wrap">
                      <select
                        aria-label="Resource status"
                        value={form.status}
                        onChange={(event) => updateForm('status', event.target.value)}
                      >
                        <option value="approved">Approved</option>
                        <option value="pending">Pending</option>
                        <option value="rejected">Rejected</option>
                      </select>
                      <ChevronDown size={15} strokeWidth={1.7} className="rs-select-chevron" aria-hidden="true" />
                    </div>
                  )}
                  <button type="button" className="rs-icon-btn" aria-label="Close details" onClick={closeEditor}>
                    <X size={18} strokeWidth={1.7} aria-hidden="true" />
                  </button>
                </div>
              </header>

              <form
                id="rs-inspector-form"
                className="rs-fields"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (editor.mode === 'review') void handleReviewDecision('approve');
                  else if (editor.mode !== 'trash') void saveResource();
                }}
              >
                <div className="rs-field-group">
                  <label htmlFor="rs-url-input">Website URL</label>
                  <div className="rs-url-row">
                    <input
                      id="rs-url-input"
                      type="url"
                      required
                      disabled={editor.mode === 'trash'}
                      value={form.url}
                      placeholder="https://example.com/something-great"
                      onChange={(event) => updateForm('url', event.target.value)}
                      onPaste={(event) => {
                        const pasted = event.clipboardData?.getData('text/plain')?.trim();
                        if (pasted && !form.title.trim()) {
                          window.setTimeout(() => void fetchMetadataForUrl(pasted, { silent: true }), 0);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="rs-secondary-btn"
                      disabled={editor.mode === 'trash' || fetchingMeta || !normalizeHttpUrl(form.url)}
                      onClick={() => void fetchMetadataForUrl(form.url)}
                      title="Auto-fill title, description, and cover image from URL"
                    >
                      {fetchingMeta
                        ? <LoaderCircle size={15} className="rs-spin" aria-hidden="true" />
                        : <Sparkles size={15} strokeWidth={1.8} aria-hidden="true" />}
                      Fetch
                    </button>
                    {normalizeHttpUrl(form.url) && (
                      <a
                        className="rs-icon-btn rs-icon-btn--bordered"
                        href={normalizeHttpUrl(form.url)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open link in new tab"
                        title="Open link"
                      >
                        <ExternalLink size={15} strokeWidth={1.7} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <span className="rs-field-hint">
                    Paste a link to automatically pull its title, summary, and preview image.
                  </span>
                </div>

                <div className="rs-cover-block">
                  <div className="rs-hero">
                    <ResourceThumb src={form.thumbnail_url} alt="Resource cover preview" hero />
                    {editor.mode !== 'trash' && (
                      <div className="rs-hero-actions">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(event) => void handleCoverUpload(event.target.files?.[0])}
                        />
                        <button
                          type="button"
                          className="rs-secondary-btn rs-btn-sm"
                          disabled={fetchingMeta || !normalizeHttpUrl(form.url)}
                          onClick={() => void fetchMetadataForUrl(form.url, { replaceImage: true })}
                          title="Re-extract the best preview image from the webpage"
                        >
                          {fetchingMeta
                            ? <LoaderCircle size={14} className="rs-spin" aria-hidden="true" />
                            : <Sparkles size={14} strokeWidth={1.8} aria-hidden="true" />}
                          Auto-find
                        </button>
                        <button
                          type="button"
                          className="rs-secondary-btn rs-btn-sm"
                          disabled={uploadingCover}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          {uploadingCover
                            ? <LoaderCircle size={14} className="rs-spin" aria-hidden="true" />
                            : <Upload size={14} strokeWidth={1.8} aria-hidden="true" />}
                          Upload
                        </button>
                        {allowMediaLibrary && isAdmin && (
                          <button
                            type="button"
                            className="rs-secondary-btn rs-btn-sm"
                            onClick={() => setMediaPickerOpen(true)}
                          >
                            <FolderOpen size={14} strokeWidth={1.8} aria-hidden="true" />
                            Library
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <label>
                    Cover image URL
                    <input
                      type="url"
                      disabled={editor.mode === 'trash'}
                      value={form.thumbnail_url}
                      placeholder="https://example.com/preview.jpg"
                      onChange={(event) => updateForm('thumbnail_url', event.target.value)}
                    />
                  </label>
                </div>

                <label>
                  Title
                  <input
                    required
                    disabled={editor.mode === 'trash'}
                    value={form.title}
                    placeholder="What is this discovery called?"
                    onChange={(event) => updateForm('title', event.target.value)}
                  />
                </label>

                <div className="rs-pair">
                  <div className="rs-field-group">
                    <label htmlFor="rs-audience-select">Audience</label>
                    <div className="rs-select-wrap rs-select-wrap--full">
                      <select
                        id="rs-audience-select"
                        disabled={editor.mode === 'trash'}
                        value={form.audience}
                        onChange={(event) => updateForm('audience', event.target.value)}
                      >
                        {AUDIENCES.map((audience) => (
                          <option key={audience} value={audience}>{audience}</option>
                        ))}
                      </select>
                      <ChevronDown size={15} strokeWidth={1.7} className="rs-select-chevron" aria-hidden="true" />
                    </div>
                  </div>
                  <label>
                    Credit
                    <input
                      disabled={editor.mode === 'trash'}
                      value={form.credit_text}
                      placeholder="Optional author or source"
                      onChange={(event) => updateForm('credit_text', event.target.value)}
                    />
                  </label>
                </div>

                <section className="rs-inspector-section" aria-label="Notes and tags">
                  <h3 className="rs-inspector-section-title">Notes and tags</h3>
                  <label>
                    Why it is worth saving
                    <textarea
                      rows={4}
                      disabled={editor.mode === 'trash'}
                      value={form.description}
                      placeholder="A short note about why this caught your eye…"
                      onChange={(event) => updateForm('description', event.target.value)}
                    />
                  </label>
                  <HubTagChipInput
                    availableTags={allTags}
                    selectedTagIds={form.selectedTags}
                    disabled={editor.mode === 'trash'}
                    onChange={(selectedTags) => updateForm('selectedTags', selectedTags)}
                    onTagCreated={(tag) => setAllTags((current) => [...current, tag].sort((a, b) => a.name.localeCompare(b.name)))}
                  />
                </section>

                {editor.mode === 'review' && (
                  <section className="rs-inspector-section" aria-label="Review note">
                    <h3 className="rs-inspector-section-title">Review note</h3>
                    <label>
                      Message to submitter
                      <textarea
                        rows={3}
                        value={form.curatorNote}
                        placeholder="Optional context sent with your decision"
                        onChange={(event) => updateForm('curatorNote', event.target.value)}
                      />
                    </label>
                  </section>
                )}

                {editor.resource && (
                  <details className="rs-disclosure">
                    <summary>Actions</summary>
                    <div className="rs-disclosure-inner">
                      <div className="rs-action-row">
                        <div className="rs-action-copy">
                          <strong>Public resource page</strong>
                          <small>Open the curated entry page or copy its link.</small>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="rs-secondary-btn rs-btn-sm"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(`${window.location.origin}/resources/${editor.resource.id}`);
                                setNotice('Resource page URL copied.');
                              } catch {
                                setEditorError('Clipboard unavailable.');
                              }
                            }}
                          >
                            <Copy size={14} strokeWidth={1.7} aria-hidden="true" />
                            Copy URL
                          </button>
                          <a
                            className="rs-secondary-btn rs-btn-sm"
                            href={`/resources/${editor.resource.id}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open
                            <ArrowUpRight size={14} strokeWidth={1.7} aria-hidden="true" />
                          </a>
                        </div>
                      </div>

                      {showNewsletter && editor.mode !== 'trash' && (
                        <div className="rs-action-row">
                          <div className="rs-action-copy">
                            <strong>Newsletter queue</strong>
                            <small>
                              {selectedOrderMap.has(editor.resource.id)
                                ? `Currently pick #${selectedOrderMap.get(editor.resource.id)} in your next issue.`
                                : 'Add this resource to your newsletter curation picks.'}
                            </small>
                          </div>
                          <button
                            type="button"
                            className="rs-secondary-btn rs-btn-sm"
                            onClick={(event) => toggleSelection(editor.resource.id, event)}
                          >
                            {selectedOrderMap.has(editor.resource.id) ? 'Remove pick' : 'Pick for newsletter'}
                          </button>
                        </div>
                      )}

                      {isAdmin && editor.mode !== 'trash' && (
                        <div className="rs-action-row">
                          <div className="rs-action-copy">
                            <strong>Move to trash</strong>
                            <small>Hides this resource immediately. You can restore it from Trash later.</small>
                          </div>
                          <button
                            type="button"
                            className="rs-danger-btn"
                            onClick={() => void handleMoveToTrash(editor.resource)}
                          >
                            <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
                            Move to trash
                          </button>
                        </div>
                      )}
                    </div>
                  </details>
                )}
              </form>

              {(editorError || notice) && (
                <div className="rs-inspector-status-bar">
                  <span className={`rs-status-inline${editorError ? ' is-error' : ' is-success'}`}>
                    {editorError || notice}
                  </span>
                </div>
              )}

              <footer className="rs-inspector-footer">
                {editor.mode === 'trash' ? (
                  <>
                    <button type="button" className="rs-danger-btn" disabled={Boolean(actionPending)} onClick={() => void handlePermanentDelete()}>
                      <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
                      Delete forever
                    </button>
                    <span className="rs-footer-spacer" />
                    <button type="button" className="rs-primary-btn" disabled={Boolean(actionPending)} onClick={() => void handleRestore()}>
                      {actionPending === 'restore'
                        ? <LoaderCircle size={15} className="rs-spin" aria-hidden="true" />
                        : <RotateCcw size={15} strokeWidth={1.8} aria-hidden="true" />}
                      Restore
                    </button>
                  </>
                ) : editor.mode === 'review' ? (
                  <>
                    <button
                      type="button"
                      className="rs-secondary-btn"
                      disabled={Boolean(actionPending)}
                      onClick={() => void saveResource({ keepOpen: true })}
                    >
                      Save edits
                    </button>
                    <span className="rs-footer-spacer" />
                    <button
                      type="button"
                      className="rs-danger-btn"
                      disabled={Boolean(actionPending)}
                      onClick={() => void handleReviewDecision('reject')}
                    >
                      {actionPending === 'reject'
                        ? <LoaderCircle size={15} className="rs-spin" aria-hidden="true" />
                        : <XCircle size={15} strokeWidth={1.8} aria-hidden="true" />}
                      Reject
                    </button>
                    <button type="submit" form="rs-inspector-form" className="rs-primary-btn" disabled={Boolean(actionPending)}>
                      {actionPending === 'approve'
                        ? <LoaderCircle size={15} className="rs-spin" aria-hidden="true" />
                        : <Check size={15} strokeWidth={2} aria-hidden="true" />}
                      Approve
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="rs-secondary-btn" onClick={closeEditor}>Cancel</button>
                    <span className="rs-footer-spacer" />
                    <button type="submit" form="rs-inspector-form" className="rs-primary-btn" disabled={Boolean(actionPending)}>
                      {actionPending === 'save'
                        ? <LoaderCircle size={15} className="rs-spin" aria-hidden="true" />
                        : <Check size={15} strokeWidth={2} aria-hidden="true" />}
                      {editor.mode === 'new' ? 'Add resource' : 'Save changes'}
                    </button>
                  </>
                )}
              </footer>
            </aside>
          </div>
        </>
      )}

      {mediaPickerOpen && allowMediaLibrary && isAdmin && (
        <PortfolioMediaPicker
          open={mediaPickerOpen}
          multiple={false}
          mediaTypes="images"
          onClose={() => setMediaPickerOpen(false)}
          onSelect={(selected) => {
            const first = Array.isArray(selected) ? selected[0] : selected;
            const pickedUrl = first?.publicUrl || first?.originalUrl || first?.url || '';
            if (pickedUrl) {
              updateForm('thumbnail_url', pickedUrl);
              setNotice('Cover image selected from Media Library.');
            }
            setMediaPickerOpen(false);
          }}
        />
      )}

      {composerOpen && (
        <div
          className="rs-composer-layer"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !creatingDraft) setComposerOpen(false);
          }}
        >
          <div className="rs-composer" role="dialog" aria-modal="true" aria-labelledby="rs-composer-title">
            <header className="rs-composer-header">
              <div>
                <h2 id="rs-composer-title">Compose curated newsletter</h2>
                <p>Arrange your picks in the exact order they should appear in the email.</p>
              </div>
              <button
                type="button"
                className="rs-icon-btn"
                aria-label="Close composer"
                onClick={() => !creatingDraft && setComposerOpen(false)}
              >
                <X size={18} strokeWidth={1.7} aria-hidden="true" />
              </button>
            </header>

            <div className="rs-composer-body">
              <div className="rs-composer-meta">
                <label>
                  Subject line
                  <input
                    value={issueSubject}
                    onChange={(event) => setIssueSubject(event.target.value)}
                    placeholder="e.g. 5 things worth discovering this week"
                  />
                </label>
                <label>
                  Layout style
                  <div className="rs-select-wrap rs-select-wrap--full">
                    <select value={issueLayout} onChange={(event) => setIssueLayout(event.target.value)}>
                      <option value="editorial">Editorial cards (with images)</option>
                      <option value="compact">Compact digest (links + notes)</option>
                    </select>
                    <ChevronDown size={15} strokeWidth={1.7} className="rs-select-chevron" aria-hidden="true" />
                  </div>
                </label>
              </div>

              <label>
                Opening note
                <textarea
                  rows={2}
                  value={issueIntro}
                  onChange={(event) => setIssueIntro(event.target.value)}
                  placeholder="A quick hello introducing this batch of links…"
                />
              </label>

              <div>
                <div className="rs-seq-header">
                  <h3>Sequence ({selectedItems.length})</h3>
                  {selectedItems.length > 1 && (
                    <button
                      type="button"
                      className="rs-secondary-btn rs-btn-sm"
                      onClick={() => setSelectedIds((current) => shuffleArray(current))}
                    >
                      <Shuffle size={14} strokeWidth={1.8} aria-hidden="true" />
                      Shuffle order
                    </button>
                  )}
                </div>

                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleSequenceDragEnd}>
                  <SortableContext items={selectedItems.map((item) => item.id)} strategy={verticalListSortingStrategy}>
                    <div className="rs-seq-list">
                      {selectedItems.map((item, idx) => (
                        <SortableSequenceItem
                          key={item.id}
                          item={item}
                          index={idx}
                          total={selectedItems.length}
                          note={issueNotes[item.id] ?? item.description ?? ''}
                          onNoteChange={(id, value) => setIssueNotes((current) => ({ ...current, [id]: value }))}
                          onMove={moveSelected}
                          onRemove={(id) => {
                            setSelectedIds((current) => {
                              const next = current.filter((entry) => entry !== id);
                              if (!next.length) setComposerOpen(false);
                              return next;
                            });
                          }}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </div>
            </div>

            <footer className="rs-composer-footer">
              <div className="rs-composer-export-group">
                <button type="button" className="rs-secondary-btn rs-btn-sm" onClick={() => void handleCopyMarkdown()}>
                  <Copy size={14} strokeWidth={1.7} aria-hidden="true" />
                  Copy Markdown
                </button>
                <button type="button" className="rs-secondary-btn rs-btn-sm" onClick={() => void handleCopyHtml()}>
                  <Copy size={14} strokeWidth={1.7} aria-hidden="true" />
                  Copy HTML
                </button>
                {composerStatus && (
                  <span className="rs-status-inline">{composerStatus}</span>
                )}
              </div>

              <button
                type="button"
                className="rs-primary-btn"
                disabled={creatingDraft || !selectedItems.length}
                onClick={() => void handleCreateNewsletterDraft()}
              >
                {creatingDraft
                  ? <LoaderCircle size={15} className="rs-spin" aria-hidden="true" />
                  : <Mail size={15} strokeWidth={1.8} aria-hidden="true" />}
                Open in Newsletter Studio
              </button>
            </footer>
          </div>
        </div>
      )}
    </section>
  );
}
