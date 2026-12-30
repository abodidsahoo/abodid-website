import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowLeft,
    CheckCircle2,
    ChevronRight,
    ChevronLeft,
    ChevronDown,
    Clock,
    Copy,
    Download,
    ClipboardPaste,
    Eye,
    Scissors,
    MoreHorizontal,
    ExternalLink,
    File,
    FileImage,
    Folder,
    FolderOpen,
    Grid2X2,
    Home,
    ImagePlus,
    Pencil,
    FolderInput,
    PanelLeft,
    Music,
    Film,
    Info,
    LayoutList,
    LoaderCircle,
    Plus,
    RefreshCw,
    RotateCcw,
    Search,
    Sparkles,
    Trash2,
    UploadCloud,
    X,
} from 'lucide-react';
import MediaLibraryMenu from './MediaLibraryMenu';
import MediaLibraryDialog from './MediaLibraryDialog';
import MediaLibraryFolderTree from './MediaLibraryFolderTree';
import MediaLibraryQuickLook from './MediaLibraryQuickLook';
import useMediaLibraryPanel from './useMediaLibraryPanel';
import PhotoDetailsFields from './PhotoDetailsFields';
import { photoDetails } from '../../lib/media/photoCaption';
import { clearPortfolioMediaCache } from '../../lib/portfolio/services';
import { buildSearchEntry, fileSearchHaystack, filterLibraryFiles, matchesMediaQuery, matchesSearchEntry, mediaType } from '../../lib/media/libraryView';
import { createLibraryCache } from '../../lib/media/libraryCache';
import '../../styles/media-library-tokens.css';
import './media-library.css';

import { maxUploadBytes } from '../../lib/media/uploadPolicy';
import { createLibraryArchive, saveLibraryBlob, uploadLibraryFile } from '../../lib/media/libraryTransfers';

const LIBRARY_DRAG_TYPE = 'application/x-abodid-media-library';
const TREE_CACHE_KEY = 'abodid-media-tree-v2';
const TREE_CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_INDEX_TTL_MS = 5 * 60 * 1000;
const PREFERENCES_KEY = 'admin-media-inspector-preferences';
const isVariantFolderPath = (path) => /^(?:photos\/)?variants(?:\/|$)/.test(path || '');

const readCachedTree = () => {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.sessionStorage.getItem(TREE_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed?.savedAt || Date.now() - parsed.savedAt > TREE_CACHE_TTL_MS || !Array.isArray(parsed.data?.nodes)) return null;
        return parsed.data;
    } catch {
        return null;
    }
};

const writeCachedTree = (data) => {
    if (typeof window === 'undefined' || !Array.isArray(data?.nodes)) return;
    try {
        window.sessionStorage.setItem(TREE_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
    } catch {
        // Ignore storage quota errors cleanly.
    }
};

const clearCachedTree = () => {
    if (typeof window === 'undefined') return;
    try { window.sessionStorage.removeItem(TREE_CACHE_KEY); } catch {}
};

const formatDuration = (seconds) => {
    const total = Math.floor(Number(seconds) || 0);
    if (total <= 0) return '';
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
};

const formatAspectRatio = (width, height) => {
    const w = Math.round(Number(width) || 0);
    const h = Math.round(Number(height) || 0);
    if (w <= 0 || h <= 0) return '';
    const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
    const divisor = gcd(w, h);
    const rw = w / divisor;
    const rh = h / divisor;
    if (rw <= 24 && rh <= 24) return `${rw}:${rh}`;
    return `${(w / h).toFixed(2)}:1`;
};

const formatFolderCount = (meta) => {
    if (!meta) return '';
    if (meta.lazyChildren) return 'Generated variants';
    const parts = [];
    if (meta.childFolderCount > 0) parts.push(`${meta.childFolderCount} ${meta.childFolderCount === 1 ? 'folder' : 'folders'}`);
    if (meta.totalFileCount > 0) parts.push(`${meta.totalFileCount} ${meta.totalFileCount === 1 ? 'file' : 'files'}`);
    return parts.length ? parts.join(' · ') : 'Empty';
};
const listingUrl = (folder, { type = 'all', sort = 'date-desc', page = 0, term = '', recursive = false, recent = false } = {}) => {
    // Root browse lists only root folders and root-level files instead of scanning
    // every subfolder for recent uploads. Cross-folder listing runs for Recent, root search,
    // root type filters, or when the user explicitly views all nested files in a folder.
    const searchAll = recent || (!folder && (Boolean(term) || type !== 'all')) || (Boolean(folder) && recursive);
    const params = new URLSearchParams(searchAll ? { view: 'all', type, sort, page: String(page) } : {});
    if (folder && !recent) params.set('folder', folder);
    else if (!searchAll) params.set('folder', '');
    if (term) params.set('q', term);
    return `/api/admin/media${term ? '/search' : ''}?${params}`;
};

const readFolderFromUrl = () => {
    if (typeof window === 'undefined') return '';
    return (new URLSearchParams(window.location.search).get('folder') || '').replace(/^\/+|\/+$/g, '');
};

const syncFolderToUrl = (folderPath, mode = 'push') => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const currentParam = url.searchParams.get('folder') || '';
    if (currentParam === folderPath) return;
    if (folderPath) url.searchParams.set('folder', folderPath);
    else url.searchParams.delete('folder');
    window.history[mode === 'replace' ? 'replaceState' : 'pushState']({}, '', url);
};

const isContainImage = (file) => {
    const mime = (file?.mimeType || '').toLowerCase();
    const key = (file?.objectKey || file?.name || '').toLowerCase();
    return /^image\/(png|svg\+xml|gif|x-icon|vnd\.microsoft\.icon)$/.test(mime)
        || /\.(png|svg|gif|ico)(?:[?#]|$)/.test(key);
};

function MediaImagePreview({ file, inspector = false, index = 0, viewMode = 'grid' }) {
    // Reuse the exact same cached thumbnail URL in both the browser list/grid and the
    // docked Inspector (320–380px wide, so 800px is >2x Retina sharp) for instant 0ms swaps.
    const primarySrc = file.variants?.['800']?.url || file.publicUrl;
    const [loadState, setLoadState] = useState({ src: primarySrc, stage: 0 });
    const stage = loadState.src === primarySrc ? loadState.stage : 0;
    const fallbackSrc = primarySrc !== file.publicUrl ? file.publicUrl : '';
    const activeSrc = stage === 0 ? primarySrc : stage === 1 ? fallbackSrc : '';
    const failed = !activeSrc;
    const contain = !failed && isContainImage(file);

    return (
        <span className={`file-visual is-image${contain ? ' is-contain' : ''}${failed ? ' is-broken' : ''}`}>
            {failed ? (
                <>
                    <FileImage size={inspector ? 40 : viewMode === 'list' ? 20 : 36} className="image-fallback" aria-hidden="true" />
                    {inspector && <span className="file-format">Preview unavailable</span>}
                </>
            ) : (
                <img
                    key={activeSrc}
                    src={activeSrc}
                    alt={inspector ? file.altText || '' : ''}
                    width={file.width || undefined}
                    height={file.height || undefined}
                    loading={inspector || index < 6 ? 'eager' : 'lazy'}
                    fetchpriority={inspector ? 'high' : undefined}
                    decoding={inspector ? 'sync' : 'async'}
                    draggable={false}
                    onError={() => {
                        const nextStage = stage === 0 && fallbackSrc ? 1 : 2;
                        setLoadState({ src: primarySrc, stage: nextStage });
                    }}
                />
            )}
        </span>
    );
}

const formatBytes = (value) => {
    const bytes = Number(value || 0);
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const amount = bytes / (1024 ** unitIndex);
    return `${amount >= 10 || unitIndex === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[unitIndex]}`;
};

const formatDate = (value) => {
    if (!value) return 'Unknown';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Unknown';
    return new Intl.DateTimeFormat('en', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date);
};

const fileKind = (file) => {
    const basename = (file.objectKey || file.name || '').split('/').pop();
    const extension = basename?.includes('.') ? basename.split('.').pop() : '';
    if (extension) return extension.toUpperCase();
    if (file.mimeType?.startsWith('image/')) return 'Image';
    if (file.mimeType?.startsWith('video/')) return 'Video';
    if (file.mimeType?.startsWith('audio/')) return 'Audio';
    return 'File';
};

const readImageDimensions = (file) => new Promise((resolve) => {
    if (!file.type?.startsWith('image/')) {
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

const readJsonResponse = async (response) => {
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(payload.error || `Request failed with status ${response.status}.`);
        error.code = payload.code;
        error.details = payload;
        throw error;
    }
    return payload;
};

const makeBreadcrumbs = (folderPath) => {
    const parts = folderPath.split('/').filter(Boolean);
    return parts.map((name, index) => ({
        name,
        path: parts.slice(0, index + 1).join('/'),
    }));
};

export default function MediaLibrary({ accessToken }) {
    const [files, setFiles] = useState([]);
    const [typeFilter, setTypeFilter] = useState('all');
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [mobileFoldersOpen, setMobileFoldersOpen] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [compactLayout, setCompactLayout] = useState(false);
    const [mobileLayout, setMobileLayout] = useState(false);
    const libraryRef = useRef(null);
    const sidebarRef = useRef(null);
    const inspectorRef = useRef(null);
    const sidebarToggleRef = useRef(null);
    const inspectorReturnRef = useRef(null);
    const browserScrollRef = useRef(null);
    const preferencesReady = useRef(false);
    const [measuredDimensions, setMeasuredDimensions] = useState(null);
    const dimensionCache = useMemo(() => new Map(), [accessToken]);
    const [totalCount, setTotalCount] = useState(null);
    const [hasMore, setHasMore] = useState(false);
    const [loadedPage, setLoadedPage] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    const requestRef = useRef(null);
    // Keep private listings only in this authenticated component's memory.
    const listingCache = useMemo(() => createLibraryCache(60_000), [accessToken]);
    const indexNeedsRefresh = useRef(false);
    const prefetchTimer = useRef(null);
    const prefetchBusy = useRef(false);
    const [renameItem, setRenameItem] = useState(null);
    const [renameValue, setRenameValue] = useState('');
    const [movePicker, setMovePicker] = useState(null);
    const [movePath, setMovePath] = useState('');
    const [moveFolders, setMoveFolders] = useState([]);
    const [moveLoading, setMoveLoading] = useState(false);
    const [altDraft, setAltDraft] = useState('');
    const altDrafts = useRef(new Map());
    const [photoDrafts, setPhotoDrafts] = useState(() => new Map());
    const [savingDetails, setSavingDetails] = useState(false);
    const [missingAltOnly, setMissingAltOnly] = useState(false);
    const [generatingAltKeys, setGeneratingAltKeys] = useState(() => new Set());
    const [bulkAltConfirm, setBulkAltConfirm] = useState(null);
    const [bulkAltBusy, setBulkAltBusy] = useState(false);
    const [altActionBusy, setAltActionBusy] = useState(false);
    const [mediaMeta, setMediaMeta] = useState(null);
    const [copiedLinkKey, setCopiedLinkKey] = useState('');
    const [bulkCopiedCount, setBulkCopiedCount] = useState(0);
    const [bulkCopiedFiles, setBulkCopiedFiles] = useState(0);
    const [usageState, setUsageState] = useState({ key: '', loading: false, data: null, error: '' });
    const [folders, setFolders] = useState([]);
    const [rootFolders, setRootFolders] = useState([]);
    const [treeData, setTreeData] = useState(() => readCachedTree());
    const [searchIndex, setSearchIndex] = useState(null);
    const [searchIndexLoading, setSearchIndexLoading] = useState(false);
    const [searchIndexFailed, setSearchIndexFailed] = useState(false);
    const [instantLimit, setInstantLimit] = useState(120);
    const searchIndexMetaRef = useRef({ loadedAt: 0, inFlight: null });
    const searchTextCacheRef = useRef(new WeakMap());
    const contentRowRef = useRef(null);
    const [trashView, setTrashView] = useState(false);
    const [recentView, setRecentView] = useState(false);
    const [recentSort, setRecentSort] = useState('date-desc');
    const [trashFiles, setTrashFiles] = useState([]);
    const [trashReady, setTrashReady] = useState(true);
    const [trashLoading, setTrashLoading] = useState(false);
    const [trashConfirm, setTrashConfirm] = useState(null);
    const [trashBusy, setTrashBusy] = useState(false);
    const [currentFolder, setCurrentFolder] = useState(() => readFolderFromUrl());
    const [includeSubfolders, setIncludeSubfolders] = useState(false);
    const [selectedKey, setSelectedKey] = useState('');
    const [selectedFolder, setSelectedFolder] = useState(null);
    const [quickLookKey, setQuickLookKey] = useState('');
    const [organizeProgress, setOrganizeProgress] = useState('');
    const draggedFolder = useRef(null);
    const rootLoadedRef = useRef(false);
    const [checkedFiles, setCheckedFiles] = useState(() => new Map());
    const [downloading, setDownloading] = useState(false);
    const [organizing, setOrganizing] = useState(false);
    const [clipboard, setClipboard] = useState(null);
    const [dropFolder, setDropFolder] = useState(null);
    const [contextMenu, setContextMenu] = useState(null);
    const [refreshSignal, setRefreshSignal] = useState({ id: 0, movedFrom: '', movedTo: '' });
    const organizeInFlight = useRef(false);
    const draggedFiles = useRef([]);
    const closeContextMenu = useCallback(() => setContextMenu(null), []);
    const [downloadProgress, setDownloadProgress] = useState(null);
    const [query, setQuery] = useState('');
    const [folderMatches, setFolderMatches] = useState([]);
    const [searching, setSearching] = useState(false);
    const [sortBy, setSortBy] = useState('date-desc');
    const effectiveSortBy = recentView ? recentSort : sortBy;
    const [viewMode, setViewMode] = useState('list');
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(null);
    const [dragging, setDragging] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [catalogueReady, setCatalogueReady] = useState(false);
    const [truncated, setTruncated] = useState(false);
    const [newFolderOpen, setNewFolderOpen] = useState(false);
    const [newFolderName, setNewFolderName] = useState('');
    const [creatingFolder, setCreatingFolder] = useState(false);
    const fileInputRef = useRef(null);
    const searchInputRef = useRef(null);
    const selectAllRef = useRef(null);
    const uploadInFlight = useRef(false);

    const authorizedFetch = useCallback(async (url, options = {}) => {
        const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
        try { return await fetch(url, {
            ...options,
            headers: {
                ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
                ...(options.headers || {}),
                Authorization: `Bearer ${accessToken}`,
            },
        }); } finally {
            // Even a failed batch may have completed some writes.
            if (options.method && options.method !== 'GET' && url.startsWith('/api/admin/media/')) {
                listingCache.clear();
                if (indexNeedsRefresh.current !== true) indexNeedsRefresh.current = url.endsWith('/metadata') ? 'catalogue' : true;
            }
        }
    }, [accessToken, listingCache]);

    const treeNodeMap = useMemo(() => {
        if (!Array.isArray(treeData?.nodes)) return null;
        return new Map(treeData.nodes.map((node) => [node.path, node]));
    }, [treeData]);

    const invalidateSearchIndex = useCallback(() => {
        searchIndexMetaRef.current = { loadedAt: 0, inFlight: null };
        searchTextCacheRef.current = new WeakMap();
        setSearchIndex(null);
        setSearchIndexFailed(false);
    }, []);

    const loadSearchIndex = useCallback(async ({ force = false } = {}) => {
        if (!accessToken) return null;
        if (!force) {
            const age = Date.now() - searchIndexMetaRef.current.loadedAt;
            if (searchIndexMetaRef.current.loadedAt && age < SEARCH_INDEX_TTL_MS && Array.isArray(searchIndex)) {
                return searchIndex;
            }
            if (searchIndexMetaRef.current.inFlight) return searchIndexMetaRef.current.inFlight;
        }
        setSearchIndexLoading(true);
        const promise = (async () => {
            try {
                const url = `/api/admin/media?view=search-index${force ? '&refresh=1' : ''}`;
                const payload = await readJsonResponse(await authorizedFetch(url));
                if (Array.isArray(payload?.files)) {
                    searchTextCacheRef.current = new WeakMap();
                    searchIndexMetaRef.current = { loadedAt: Date.now(), inFlight: null };
                    setSearchIndex(payload.files);
                    setSearchIndexFailed(false);
                    return payload.files;
                }
                setSearchIndexFailed(true);
                return null;
            } catch {
                setSearchIndexFailed(true);
                return null;
            } finally {
                searchIndexMetaRef.current.inFlight = null;
                setSearchIndexLoading(false);
            }
        })();
        searchIndexMetaRef.current.inFlight = promise;
        return promise;
    }, [accessToken, authorizedFetch, searchIndex]);

    const loadTree = useCallback(async ({ force = false } = {}) => {
        if (!accessToken) return;
        if (!force) {
            const cached = readCachedTree();
            if (cached) { setTreeData(cached); return; }
        } else {
            clearCachedTree();
            invalidateSearchIndex();
        }
        try {
            const url = `/api/admin/media?view=tree${force ? '&refresh=1' : ''}`;
            const payload = await readJsonResponse(await authorizedFetch(url));
            if (Array.isArray(payload?.nodes)) {
                setTreeData(payload);
                writeCachedTree(payload);
                if (typeof payload.trashReady === 'boolean') setTrashReady(payload.trashReady);
            }
        } catch {
            // Legacy per-folder browsing remains active if the tree endpoint is unavailable.
        }
    }, [accessToken, authorizedFetch, invalidateSearchIndex]);

    const loadTrash = useCallback(async () => {
        if (!accessToken) return;
        setTrashLoading(true);
        setError('');
        try {
            const payload = await readJsonResponse(await authorizedFetch(`/api/admin/media?view=trash&_t=${Date.now()}`, { cache: 'no-store' }));
            setTrashFiles(payload.files || []);
            setTrashReady(payload.trashReady !== false);
        } catch (trashError) {
            setError(trashError.message || 'Could not load Trash.');
        } finally {
            setTrashLoading(false);
        }
    }, [accessToken, authorizedFetch]);

    useEffect(() => {
        try {
            const saved = JSON.parse(window.localStorage.getItem(PREFERENCES_KEY) || '{}');
            if (saved.view === 'grid' || saved.view === 'list') setViewMode(saved.view);
            if (typeof saved.sidebar === 'boolean') setSidebarOpen(saved.sidebar);
            if (['date-desc', 'date-asc', 'name-asc', 'name-desc', 'size-desc', 'size-asc'].includes(saved.sort)) setSortBy(saved.sort);
        } catch { /* Browsing works when local storage is unavailable. */ }
        preferencesReady.current = true;
        const observer = new ResizeObserver(([entry]) => {
            setCompactLayout(entry.contentRect.width < 1100);
            setMobileLayout(entry.contentRect.width < 720);
        });
        observer.observe(libraryRef.current);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!preferencesReady.current) return;
        try { window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ view: viewMode, sidebar: sidebarOpen, sort: sortBy })); } catch {}
    }, [viewMode, sidebarOpen, sortBy]);

    const changeView = (mode) => setViewMode(mode);
    const closeFolderDrawer = useCallback(() => setMobileFoldersOpen(false), []);
    const sidebarShown = compactLayout ? mobileFoldersOpen : sidebarOpen;
    useMediaLibraryPanel(sidebarRef, compactLayout, sidebarShown, closeFolderDrawer, sidebarToggleRef);

    const loadFolder = useCallback(async (folderPath, { silent = false, page = 0, append = false, force = false, treeMove = null, recent = recentView } = {}) => {
        if (!accessToken) return;
        requestRef.current?.abort();
        const controller = new AbortController();
        requestRef.current = controller;
        const refresh = force || (!folderPath && indexNeedsRefresh.current);
        if (refresh) listingCache.clear();
        const term = query.trim();
        const isRecent = Boolean(recent) && !folderPath;
        const recursive = Boolean(folderPath) && includeSubfolders;
        const url = listingUrl(folderPath, { type: typeFilter, sort: isRecent ? recentSort : sortBy, page, term, recursive, recent: isRecent });
        const cached = listingCache.peek(url);
        if (append) setLoadingMore(true);
        else setLoading(!silent && !cached);
        setSearching(Boolean(term) && !cached);
        setError('');
        const apply = (payload) => {
            if (controller.signal.aborted) return;
            setFiles((current) => append ? [...new Map([...current, ...(payload.files || [])].map((file) => [file.objectKey, file])).values()] : payload.files || []);
            if (!recursive && (!term || !folderPath)) setFolders(payload.folders || []);
            setFolderMatches(payload.folderMatches || []);
            setTruncated(Boolean(payload.truncated));
            setHasMore(Boolean(payload.hasMore));
            setTotalCount(typeof payload.totalCount === 'number' ? payload.totalCount : null);
            setLoadedPage(page);
            setCatalogueReady(true);
            if (force) setRefreshSignal((prev) => ({ id: prev.id + 1, movedFrom: treeMove?.from || '', movedTo: treeMove?.to || '' }));
            if (!folderPath && (!term || payload.folders)) {
                rootLoadedRef.current = true;
                setRootFolders(payload.folders || []);
            }
            if (!append) setSelectedKey((current) => (payload.files || []).some((file) => file.objectKey === current) ? current : '');
        };
        try {
            if (cached) apply(cached.value);
            // Shared requests survive navigation so returning to a folder can
            // reuse an in-flight fetch. The controller guards UI updates only.
            const requestUrl = refresh ? `${url}${url.includes('?') ? '&' : '?'}refresh=${refresh === true ? '1' : 'catalogue'}` : url;
            const payload = await listingCache.read(url, async () => readJsonResponse(await authorizedFetch(requestUrl)));
            if (!folderPath && !controller.signal.aborted) indexNeedsRefresh.current = false;
            apply(payload);
        } catch (loadError) {
            if (!controller.signal.aborted && loadError.name !== 'AbortError') { setCatalogueReady(false); setError(loadError.message); }
        } finally {
            if (requestRef.current === controller) { setLoading(false); setSearching(false); setLoadingMore(false); }
        }
    }, [accessToken, authorizedFetch, includeSubfolders, listingCache, query, recentSort, recentView, typeFilter, sortBy]);

    const [debouncedQuery, setDebouncedQuery] = useState('');
    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedQuery(query), 180);
        return () => window.clearTimeout(timer);
    }, [query]);
    const deferredQuery = useDeferredValue(debouncedQuery);
    const isVariantFolder = isVariantFolderPath(currentFolder);
    const useInstantSearch = Boolean(query.trim()) && !isVariantFolder && Array.isArray(searchIndex) && !searchIndexFailed;
    const useFallbackServerSearch = Boolean(query.trim()) && (isVariantFolder || searchIndexFailed);

    useEffect(() => {
        if (query.trim() && !isVariantFolder && !Array.isArray(searchIndex) && !searchIndexFailed) {
            loadSearchIndex();
        }
    }, [isVariantFolder, loadSearchIndex, query, searchIndex, searchIndexFailed]);

    useEffect(() => {
        setInstantLimit(120);
    }, [currentFolder, query, recentSort, recentView, typeFilter, sortBy]);

    useEffect(() => {
        if (query.trim() && !useFallbackServerSearch) return undefined;
        const timer = window.setTimeout(() => {
            loadFolder(currentFolder);
        }, useFallbackServerSearch ? 150 : 0);
        return () => { window.clearTimeout(timer); requestRef.current?.abort(); };
    }, [currentFolder, loadFolder, query, useFallbackServerSearch]);

    useEffect(() => {
        if (!accessToken) return undefined;
        const timer = window.setTimeout(() => { loadTree(); }, 50);
        return () => window.clearTimeout(timer);
    }, [accessToken, loadTree]);

    useEffect(() => {
        const row = contentRowRef.current;
        if (!row || typeof ResizeObserver === 'undefined') return undefined;
        const update = () => {
            const rowW = row.clientWidth;
            if (rowW < 960) {
                row.style.removeProperty('--ml-card-w');
                row.style.removeProperty('--ml-inspector-width');
                return;
            }
            const gap = 16;
            const pad = 56;
            const inspW = Math.round(Math.max(320, Math.min(380, rowW * 0.28)));
            const openMain = rowW - inspW - pad;
            const openCols = Math.max(2, Math.floor((openMain + gap) / (206 + gap)));
            const cardW = Math.floor((openMain - (openCols - 1) * gap) / openCols);
            row.style.setProperty('--ml-card-w', `${cardW}px`);
            row.style.setProperty('--ml-inspector-width', `${inspW}px`);
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(row);
        return () => observer.disconnect();
    }, []);

    useEffect(() => () => { window.clearTimeout(prefetchTimer.current); }, [listingCache]);

    const fetchFolders = useCallback(async (folder) => {
        const url = `/api/admin/media?${new URLSearchParams({ folder, foldersOnly: '1' })}`;
        const payload = await listingCache.read(url, async () => readJsonResponse(await authorizedFetch(url)));
        return payload.folders || [];
    }, [authorizedFetch, listingCache]);

    // Populate the sidebar tree when loading directly into a deep ?folder= URL.
    useEffect(() => {
        if (!accessToken || !currentFolder || rootLoadedRef.current) return undefined;
        let active = true;
        fetchFolders('')
            .then((rows) => {
                if (!active) return;
                rootLoadedRef.current = true;
                setRootFolders(rows);
            })
            .catch(() => { /* Open-folder load surfaces connection errors. */ });
        return () => { active = false; };
    }, [accessToken, currentFolder, fetchFolders]);

    useEffect(() => {
        const onPopState = () => {
            const nextFolder = readFolderFromUrl();
            setTrashView(false);
            setRecentView(false);
            setSelectedKey('');
            setSelectedFolder(null);
            setDetailsOpen(false);
            setQuickLookKey('');
            setIncludeSubfolders(false);
            setFolders([]);
            setQuery('');
            setCurrentFolder(nextFolder);
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, []);

    useEffect(() => {
        if (!movePicker) return undefined;
        let active = true;
        setMoveLoading(true);
        fetchFolders(movePath).then((rows) => { if (active) setMoveFolders(rows); })
            .catch((moveError) => { if (active) setError(moveError.message); })
            .finally(() => { if (active) setMoveLoading(false); });
        return () => { active = false; };
    }, [movePicker, movePath, fetchFolders]);

    const navigateTo = (folderPath) => {
        if (uploadInFlight.current || organizeInFlight.current || trashBusy) return;
        const wasSpecialView = trashView || recentView;
        setTrashView(false);
        setRecentView(false);
        setSelectedKey('');
        setSelectedFolder(null);
        setDetailsOpen(false);
        setQuickLookKey('');
        setMobileFoldersOpen(false);
        setIncludeSubfolders(false);
        setCheckedFiles(new Map());
        if (currentFolder !== folderPath || wasSpecialView) { setFolders([]); setFiles([]); setTotalCount(null); }
        setQuery('');
        setNotice('');
        syncFolderToUrl(folderPath, 'push');
        if (currentFolder === folderPath && !wasSpecialView) loadFolder(folderPath, { recent: false });
        else setCurrentFolder(folderPath);
    };

    const openRecentView = () => {
        if (uploadInFlight.current || organizeInFlight.current || trashBusy) return;
        const alreadyRecent = recentView && !trashView;
        setTrashView(false);
        setRecentView(true);
        setRecentSort('date-desc');
        setSelectedKey('');
        setSelectedFolder(null);
        setDetailsOpen(false);
        setQuickLookKey('');
        setMobileFoldersOpen(false);
        setIncludeSubfolders(false);
        setCheckedFiles(new Map());
        setFolders([]);
        setQuery('');
        setNotice('');
        syncFolderToUrl('', 'push');
        if (!alreadyRecent) {
            setFiles([]);
            setTotalCount(null);
            if (currentFolder) setCurrentFolder('');
        } else {
            loadFolder('', { recent: true });
        }
    };

    const openTrashView = () => {
        if (uploadInFlight.current || organizeInFlight.current || trashBusy) return;
        setRecentView(false);
        setTrashView(true);
        setSelectedKey('');
        setSelectedFolder(null);
        setDetailsOpen(false);
        setQuickLookKey('');
        setMobileFoldersOpen(false);
        setCheckedFiles(new Map());
        setNotice('');
        loadTrash();
    };

    const instantSearchResult = useMemo(() => {
        if (!useInstantSearch) return null;
        const needle = deferredQuery.trim();
        const cache = searchTextCacheRef.current;
        const matches = [];
        const matchCounts = new Map();
        for (const file of searchIndex) {
            if (currentFolder && file.folderPath !== currentFolder && !file.folderPath.startsWith(`${currentFolder}/`)) continue;
            if (typeFilter !== 'all' && mediaType(file) !== typeFilter) continue;
            if (missingAltOnly && (mediaType(file) !== 'images' || String(file.altText || '').trim())) continue;
            let entry = cache.get(file);
            if (!entry) {
                entry = buildSearchEntry(fileSearchHaystack(file));
                cache.set(file, entry);
            }
            if (!matchesSearchEntry(entry, needle)) continue;
            matches.push(file);
            if (file.folderPath && file.folderPath !== currentFolder) {
                const relative = currentFolder ? file.folderPath.slice(currentFolder.length + 1) : file.folderPath;
                const first = relative.split('/')[0];
                if (first) {
                    const matchPath = currentFolder ? `${currentFolder}/${first}` : first;
                    matchCounts.set(matchPath, (matchCounts.get(matchPath) || 0) + 1);
                }
            }
        }
        const sorted = filterLibraryFiles(matches, { type: 'all', sort: effectiveSortBy });
        return {
            files: sorted,
            folderMatches: [...matchCounts].map(([path, count]) => ({ path, count })),
        };
    }, [currentFolder, deferredQuery, effectiveSortBy, missingAltOnly, searchIndex, typeFilter, useInstantSearch]);

    const browseFiles = useMemo(() => {
        const filtered = filterLibraryFiles(files, { type: typeFilter, sort: effectiveSortBy });
        if (!missingAltOnly) return filtered;
        return filtered.filter((file) => mediaType(file) === 'images' && !String(file.altText || '').trim());
    }, [effectiveSortBy, files, missingAltOnly, typeFilter]);
    const activeFiles = (instantSearchResult ? instantSearchResult.files : browseFiles).slice(0, instantLimit);
    const effectiveFolderMatches = instantSearchResult ? instantSearchResult.folderMatches : folderMatches;
    const effectiveTotalCount = instantSearchResult ? instantSearchResult.files.length : totalCount ?? browseFiles.length;
    const effectiveHasMore = instantSearchResult ? instantSearchResult.files.length > instantLimit : browseFiles.length > instantLimit || hasMore;
    const effectiveSearching = Boolean(query.trim()) && (isVariantFolder || searchIndexFailed ? searching : (!Array.isArray(searchIndex) && searchIndexLoading));
    const folderMatchMap = useMemo(
        () => new Map(effectiveFolderMatches.map((match) => [match.path, match.count])),
        [effectiveFolderMatches],
    );

    const selectedFile = useMemo(
        () => checkedFiles.size === 1 ? [...checkedFiles.values()][0] : activeFiles.find((file) => file.objectKey === selectedKey) || null,
        [activeFiles, selectedKey, checkedFiles],
    );

    const visibleFolders = useMemo(() => {
        const needle = deferredQuery.trim();
        if (typeFilter !== 'all' || recentView) return [];
        const candidates = new Map();
        const isWithinScope = (folderPath) => !currentFolder || folderPath.startsWith(`${currentFolder}/`);
        if (treeNodeMap) {
            for (const node of treeNodeMap.values()) {
                if (node.parent === currentFolder) candidates.set(node.path, node);
                else if (needle && !isVariantFolder && isWithinScope(node.path) && matchesMediaQuery(`${node.name} ${node.path}`, needle)) {
                    candidates.set(node.path, { ...node, matchedDeep: true });
                }
            }
        }
        for (const folder of folders) {
            if (!candidates.has(folder.path)) candidates.set(folder.path, folder);
        }
        return [...candidates.values()]
            .map((folder) => {
                const meta = treeNodeMap?.get(folder.path);
                return {
                    ...folder,
                    childFolderCount: folder.childFolderCount ?? meta?.childFolderCount ?? null,
                    totalFileCount: folder.totalFileCount ?? meta?.totalFileCount ?? null,
                    matchCount: folderMatchMap.get(folder.path) || 0,
                };
            })
            .filter((folder) => !needle || folder.matchCount > 0 || matchesMediaQuery(folder.matchedDeep ? `${folder.name} ${folder.path}` : folder.name, needle))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    }, [currentFolder, deferredQuery, folderMatchMap, folders, isVariantFolder, recentView, treeNodeMap, typeFilter]);

    const visibleFiles = activeFiles;
    const quickLookFile = useMemo(
        () => quickLookKey ? visibleFiles.find((file) => file.objectKey === quickLookKey) || null : null,
        [quickLookKey, visibleFiles],
    );

    const visibleCheckedCount = visibleFiles.filter((file) => checkedFiles.has(file.objectKey)).length;
    const allVisibleChecked = visibleFiles.length > 0 && visibleCheckedCount === visibleFiles.length;
    useEffect(() => {
        if (selectAllRef.current) selectAllRef.current.indeterminate = visibleCheckedCount > 0 && !allVisibleChecked;
    }, [visibleCheckedCount, allVisibleChecked]);

    const toggleFile = (file, checked) => {
        setSelectedFolder(null);
        if (!checked && selectedKey === file.objectKey) setSelectedKey('');
        setCheckedFiles((current) => {
            const next = new Map(current);
            if (checked) next.set(file.objectKey, file);
            else next.delete(file.objectKey);
            if (next.size === 0) setDetailsOpen(false);
            return next;
        });
    };

    const toggleVisibleFiles = (checked) => {
        setSelectedFolder(null);
        if (!checked) { setSelectedKey(''); setDetailsOpen(false); }
        setCheckedFiles((current) => {
            const next = new Map(current);
            visibleFiles.forEach((file) => {
                if (checked) next.set(file.objectKey, file);
                else next.delete(file.objectKey);
            });
            if (next.size === 0) setDetailsOpen(false);
            return next;
        });
    };

    const clearSelection = () => {
        setCheckedFiles(new Map());
        setSelectedKey('');
        setSelectedFolder(null);
        setDetailsOpen(false);
    };

    const downloadFiles = async (selection) => {
        if (!selection.length || downloading) return;
        setDownloading(true);
        setError('');
        setNotice('');
        setDownloadProgress({ current: 0, total: selection.length });
        try {
            const blob = await createLibraryArchive(selection, setDownloadProgress, (file) => authorizedFetch('/api/admin/media/download', {
                method: 'POST',
                body: JSON.stringify({ objectKey: file.objectKey }),
            }));
            saveLibraryBlob(blob, 'media-library.zip');
            setNotice(`Download started for ${selection.length} ${selection.length === 1 ? 'file' : 'files'} in media-library.zip.`);
        } catch (downloadError) {
            setError(downloadError.message || 'Could not download the selected files. Please try again.');
        } finally {
            setDownloading(false);
            setDownloadProgress(null);
        }
    };

    const uploadFiles = async (fileList, destinationFolder = currentFolder) => {
        const selected = Array.from(fileList || []);
        if (!selected.length || uploadInFlight.current || organizeInFlight.current || !catalogueReady) return;
        uploadInFlight.current = true;
        const targetFolder = destinationFolder;
        let uploaded = 0;
        let lastRoutedFolder = '';
        const failures = [];
        setUploading(true);
        setError('');
        setNotice('');
        setUploadProgress({ current: 0, total: selected.length, folder: targetFolder });

        try {
            for (let index = 0; index < selected.length; index += 1) {
                const file = selected[index];
                setUploadProgress({ current: index + 1, total: selected.length, filename: file.name, folder: targetFolder });
                try {
                    const maxSize = maxUploadBytes(file.type);
                    if (!file.size) throw new Error('The file is empty.');
                    if (file.size > maxSize) throw new Error(`File exceeds the ${maxSize / (1024 * 1024)} MB size limit.`);
                    const dimensions = await readImageDimensions(file);
                    const result = await uploadLibraryFile(file, targetFolder, dimensions, authorizedFetch);
                    if (result?.autoRouted && result?.folderPath) lastRoutedFolder = result.folderPath;
                    uploaded += 1;
                } catch (uploadError) {
                    failures.push(`${file.name}: ${uploadError.message}`);
                }
            }
            await loadFolder(currentFolder, { silent: true, force: true });
            loadTree({ force: true });
            if (uploaded) {
                const suffix = lastRoutedFolder ? ` (saved inside ${lastRoutedFolder})` : '';
                setNotice(`${uploaded} ${uploaded === 1 ? 'file' : 'files'} uploaded successfully${suffix}.`);
            }
            if (failures.length) setError(`${failures.length} ${failures.length === 1 ? 'file failed' : 'files failed'} to upload. ${failures.join(' ')}`);
        } finally {
            uploadInFlight.current = false;
            setUploading(false);
            setUploadProgress(null);
            setDragging(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const selection = selectedFolder ? [] : checkedFiles.size ? [...checkedFiles.values()] : selectedFile ? [selectedFile] : [];
    const busy = uploading || organizing || downloading || savingDetails;

    const clipboardCount = (clipboard?.files.length || 0) + (clipboard?.folders?.length || 0);
    const copyFiles = (items, mode = 'copy', folder = null) => {
        if ((!items.length && !folder) || busy) return;
        if (folder) {
            setClipboard({ files: [], folders: [folder], mode });
            setNotice(`Folder “${folder.name}” ${mode === 'copy' ? 'copied' : 'cut'}. Open a folder and choose Paste.`);
            return;
        }
        setClipboard({ files: items, folders: [], mode });
        setNotice(`${items.length} ${items.length === 1 ? 'file' : 'files'} ${mode === 'copy' ? 'copied' : 'cut'}. Open a folder and choose Paste.`);
    };

    const organizeFiles = async (items, destinationFolder, action = 'move') => {
        if (!items.length || busy || organizeInFlight.current) return;
        organizeInFlight.current = true;
        setOrganizing(true);
        setError('');
        setNotice('');
        const results = [];
        try {
            for (let offset = 0; offset < items.length; offset += 100) {
                const response = await authorizedFetch('/api/admin/media/organize', {
                    method: 'POST',
                    body: JSON.stringify({ action, destinationFolder, objectKeys: items.slice(offset, offset + 100).map((file) => file.objectKey) }),
                });
                const payload = await readJsonResponse(response);
                results.push(...payload.results);
            }
        } catch (operationError) {
            results.push({ error: operationError.message });
        } finally {
            const completed = results.filter((result) => !result.error);
            const keys = new Set(completed.map((result) => result.objectKey));
            if (action === 'move') {
                setSelectedKey('');
                setCheckedFiles((current) => new Map([...current].filter(([key]) => !keys.has(key))));
                setClipboard((current) => current?.mode === 'move' ? { ...current, files: current.files.filter((file) => !keys.has(file.objectKey)) } : current);
            }
            await loadFolder(currentFolder, { silent: true, force: true });
            loadTree({ force: true });
            const changed = completed.filter((result) => !result.unchanged).length;
            if (completed.length) setNotice(changed ? `${changed} ${changed === 1 ? 'file' : 'files'} ${action === 'copy' ? 'copied' : 'moved'} to ${destinationFolder || 'assets'}.` : 'The files are already in that folder.');
            const failures = results.filter((result) => result.error);
            if (failures.length) setError(failures.map((result) => `${items.find((file) => file.objectKey === result.objectKey)?.name || 'File operation'}: ${result.error}`).join(' '));
            organizeInFlight.current = false;
            setOrganizing(false);
        }
        return results.every((result) => !result.error);
    };

    const organizeFolder = async (folder, destinationFolder, action = 'move', destinationName = '') => {
        if (!folder || busy || organizeInFlight.current) return;
        organizeInFlight.current = true;
        setOrganizing(true);
        setError(''); setNotice('');
        setOrganizeProgress(`Preparing folder “${folder.name}”…`);
        let destination = destinationFolder;
        let success = false;
        let failure = '';
        let unchanged = false;
        try {
            const plan = await readJsonResponse(await authorizedFetch('/api/admin/media/folder-organize', {
                method: 'POST', body: JSON.stringify({ phase: 'plan', action, sourceFolder: folder.path, destinationFolder, ...(destinationName ? { destinationName } : {}) }),
            }));
            destination = plan.destinationFolder;
            unchanged = Boolean(plan.unchanged);
            if (!plan.unchanged) {
                let completed = 0;
                for (const group of plan.groups) {
                    for (let offset = 0; offset < group.files.length; offset += 100) {
                        setOrganizeProgress(`${action === 'copy' ? 'Copying' : 'Moving'} “${folder.name}”: ${completed}/${plan.fileCount} files…`);
                        const payload = await readJsonResponse(await authorizedFetch('/api/admin/media/organize', {
                            method: 'POST', body: JSON.stringify({ action, destinationFolder: group.destinationFolder, objectKeys: group.files.slice(offset, offset + 100).map((file) => file.objectKey) }),
                        }));
                        const failures = payload.results.filter((result) => result.error);
                        if (failures.length) throw new Error(`${failures[0].error} Some items may already be in the destination. The source folder stays visible; refresh before retrying.`);
                        completed += payload.results.length;
                    }
                }
                if (action === 'move') await readJsonResponse(await authorizedFetch('/api/admin/media/folder-organize', {
                    method: 'POST', body: JSON.stringify({ phase: 'finish', action, sourceFolder: folder.path, destinationFolder: destination }),
                }));
            }
            success = true;
            if (action === 'move') {
                setClipboard((current) => current?.mode === 'move' && current.folders?.some((item) => item.path === folder.path) ? null : current);
                setCheckedFiles(new Map());
                setSelectedFolder(null);
            }
        } catch (operationError) {
            failure = operationError.message;
        } finally {
            // If the open folder (or one of its ancestors) moved or was renamed, follow it.
            const moved = success && action === 'move' && !unchanged;
            const nextCurrentFolder = moved && (currentFolder === folder.path || currentFolder.startsWith(`${folder.path}/`))
                ? `${destination}${currentFolder.slice(folder.path.length)}`
                : currentFolder;
            if (nextCurrentFolder !== currentFolder) {
                setCurrentFolder(nextCurrentFolder);
                syncFolderToUrl(nextCurrentFolder, 'replace');
            }
            if (nextCurrentFolder) {
                try {
                    const root = await readJsonResponse(await authorizedFetch('/api/admin/media?folder='));
                    rootLoadedRef.current = true;
                    setRootFolders(root.folders || []);
                } catch { /* Open-folder refresh already reports connection errors. */ }
            }
            await loadFolder(nextCurrentFolder, {
                silent: true,
                force: true,
                treeMove: moved ? { from: folder.path, to: destination } : null,
            });
            loadTree({ force: true });
            if (failure) setError(failure);
            if (success) setNotice(unchanged && !destinationName ? 'This folder is already in that location.' : destinationName ? `Folder renamed to “${destination.split('/').pop()}”.` : `Folder “${folder.name}” ${action === 'copy' ? 'copied' : 'moved'} to ${destination || 'assets'}.`);
            organizeInFlight.current = false;
            setOrganizing(false);
            setOrganizeProgress('');
        }
        return success;
    };

    const pasteFiles = (folder = currentFolder) => {
        if (clipboard?.folders?.length) organizeFolder(clipboard.folders[0], folder, clipboard.mode);
        else if (clipboard?.files.length) organizeFiles(clipboard.files, folder, clipboard.mode);
    };

    const openContextMenu = (event, items = selection, folder = currentFolder, folderItem = null) => {
        if (event.target.closest('textarea, select, input:not([type="checkbox"]), [contenteditable="true"]')) return;
        event.preventDefault();
        event.stopPropagation();
        const source = event.target.closest('button, [tabindex]') || event.currentTarget;
        const rect = source.getBoundingClientRect();
        // A contextmenu event can precede pointerup. Opening an auto popover
        // before that release makes the browser immediately light-dismiss it.
        const ready = event.buttons ? new Promise((resolve) => window.addEventListener('pointerup', resolve, { once: true })) : Promise.resolve();
        setContextMenu({ x: event.clientX || rect.left, y: event.clientY || rect.bottom, files: items, folder, folderItem, source, ready });
    };

    const openFolderMenu = (event, folder) => {
        setSelectedFolder(folder);
        setSelectedKey('');
        setCheckedFiles(new Map());
        openContextMenu(event, [], folder.path, folder);
    };

    const startFolderDrag = (event, folder) => {
        if (busy) { event.preventDefault(); return; }
        event.stopPropagation();
        draggedFolder.current = folder;
        draggedFiles.current = [];
        event.dataTransfer.setData(LIBRARY_DRAG_TYPE, 'folder');
        event.dataTransfer.effectAllowed = 'move';
        setDragging(false);
    };

    const endFolderDrag = () => {
        draggedFolder.current = null;
        setDropFolder(null);
    };

    const isInvalidFolderDrop = (targetPath) => {
        const folder = draggedFolder.current;
        return Boolean(folder && (targetPath === folder.path || targetPath.startsWith(`${folder.path}/`)));
    };

    const startFileDrag = (event, file) => {
        draggedFolder.current = null;
        if (busy) { event.preventDefault(); return; }
        const items = checkedFiles.has(file.objectKey) ? [...checkedFiles.values()] : [file];
        draggedFiles.current = items;
        event.dataTransfer.setData(LIBRARY_DRAG_TYPE, 'files');
        event.dataTransfer.effectAllowed = 'move';
        setDragging(false);
    };

    const prefetchFolder = (path) => {
        window.clearTimeout(prefetchTimer.current);
        const connection = navigator.connection;
        if (!accessToken || busy || path === currentFolder || prefetchBusy.current || connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '')) return;
        prefetchTimer.current = window.setTimeout(async () => {
            const url = listingUrl(path, { type: typeFilter, sort: sortBy });
            if ((!path && indexNeedsRefresh.current) || listingCache.peek(url)?.fresh || prefetchBusy.current) return;
            prefetchBusy.current = true;
            try {
                await listingCache.read(url, async () => readJsonResponse(await authorizedFetch(url, { priority: 'low' })));
            } catch { /* Navigation retries speculative requests and reports real failures. */ }
            finally { prefetchBusy.current = false; }
        }, 180);
    };

    const folderDropProps = (path) => ({
        onPointerEnter: () => prefetchFolder(path),
        onPointerLeave: () => window.clearTimeout(prefetchTimer.current),
        onFocus: () => prefetchFolder(path),
        onKeyDown: (event) => {
            if (path && (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) openFolderMenu(event, { path, name: path.split('/').pop() });
        },
        onDragOver: (event) => {
            const internal = event.dataTransfer.types.includes(LIBRARY_DRAG_TYPE);
            const external = event.dataTransfer.types.includes('Files');
            if (busy || (!internal && !external)) return;
            if (internal && draggedFolder.current && isInvalidFolderDrop(path)) {
                event.dataTransfer.dropEffect = 'none';
                setDropFolder((current) => current === path ? null : current);
                return;
            }
            event.preventDefault(); event.stopPropagation();
            event.dataTransfer.dropEffect = internal ? 'move' : 'copy';
            setDropFolder(path); setDragging(false);
        },
        onDragLeave: (event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDropFolder((current) => current === path ? null : current); },
        onDrop: (event) => {
            event.preventDefault(); event.stopPropagation();
            setDropFolder(null); setDragging(false);
            if (busy) return;
            if (event.dataTransfer.types.includes(LIBRARY_DRAG_TYPE)) {
                if (draggedFolder.current) {
                    if (!isInvalidFolderDrop(path)) organizeFolder(draggedFolder.current, path, 'move');
                } else organizeFiles(draggedFiles.current, path, 'move');
                draggedFiles.current = []; draggedFolder.current = null;
            } else if (event.dataTransfer.files.length) uploadFiles(event.dataTransfer.files, path);
        },
    });

    const openRename = (file = null, folder = null) => {
        setError('');
        setRenameItem(folder ? { kind: 'folder', item: folder } : { kind: 'file', item: file });
        setRenameValue(folder?.name || file?.name || '');
    };
    const openMove = (items = selection, folder = selectedFolder) => {
        setError(''); setMovePath(currentFolder); setMoveFolders([]);
        setMovePicker({ files: items, folder });
    };
    const mergeUpdatedAltItem = useCallback((updated) => {
        if (!updated?.objectKey) return;
        const patch = (item) => item.objectKey === updated.objectKey ? {
            ...item,
            ...(updated.altText !== undefined ? { altText: updated.altText } : {}),
            ...(updated.altTextSource !== undefined ? { altTextSource: updated.altTextSource } : {}),
            ...(updated.altTextStatus !== undefined ? { altTextStatus: updated.altTextStatus } : {}),
            ...(updated.altTextModel !== undefined ? { altTextModel: updated.altTextModel } : {}),
            ...(updated.altTextGeneratedAt !== undefined ? { altTextGeneratedAt: updated.altTextGeneratedAt } : {}),
            ...(updated.altTextError !== undefined ? { altTextError: updated.altTextError } : {}),
            ...(updated.altTextSuggestion !== undefined ? { altTextSuggestion: updated.altTextSuggestion } : {}),
            ...(updated.altTextSuggestionModel !== undefined ? { altTextSuggestionModel: updated.altTextSuggestionModel } : {}),
            ...(updated.altTextSuggestionAt !== undefined ? { altTextSuggestionAt: updated.altTextSuggestionAt } : {}),
        } : item;
        setFiles((current) => current.map(patch));
        setSearchIndex((current) => Array.isArray(current) ? current.map(patch) : current);
        setCheckedFiles((current) => new Map([...current].map(([key, item]) => [key, patch(item)])));
    }, []);

    const saveFileMetadata = async (file, patch) => {
        const payload = await readJsonResponse(await authorizedFetch('/api/admin/media/metadata', { method: 'POST', body: JSON.stringify({ objectKey: file.objectKey, ...patch }) }));
        const update = (item) => item.objectKey === file.objectKey ? {
            ...item,
            name: payload.name,
            altText: payload.altText,
            ...photoDetails(payload),
            ...(payload.altTextSource !== undefined ? { altTextSource: payload.altTextSource } : {}),
            ...(payload.altTextStatus !== undefined ? { altTextStatus: payload.altTextStatus } : {}),
            ...(payload.altTextError !== undefined ? { altTextError: payload.altTextError } : {}),
            ...(payload.altTextSuggestion !== undefined ? { altTextSuggestion: payload.altTextSuggestion } : {}),
        } : item;
        setFiles((current) => current.map(update));
        setSearchIndex((current) => Array.isArray(current) ? current.map(update) : current);
        setCheckedFiles((current) => new Map([...current].map(([key, item]) => [key, update(item)])));
        if (patch.photoDetails) clearPortfolioMediaCache();
        if (!currentFolder && (sortBy.startsWith('name') || query.trim())) await loadFolder(currentFolder, { silent: true });
        return payload;
    };

    const generateAltForFiles = async (items, { regenerate = false } = {}) => {
        const images = items.filter((item) => mediaType(item) === 'images');
        if (!images.length) return;
        const keys = images.slice(0, 20).map((item) => item.objectKey);
        setError('');
        setGeneratingAltKeys((current) => {
            const next = new Set(current);
            keys.forEach((key) => next.add(key));
            return next;
        });
        keys.forEach((key) => mergeUpdatedAltItem({ objectKey: key, altTextStatus: 'generating', altTextError: null }));
        try {
            const payload = await readJsonResponse(await authorizedFetch('/api/admin/media/alt-text', {
                method: 'POST',
                body: JSON.stringify({ action: 'generate', objectKeys: keys, regenerate }),
            }));
            for (const result of payload.results || []) {
                mergeUpdatedAltItem(result);
                if (result.objectKey && !result.needsReview && !result.error && !result.skipped) {
                    altDrafts.current.delete(result.objectKey);
                }
            }
            const parts = [];
            if (payload.generatedCount) parts.push(`${payload.generatedCount} generated`);
            if (payload.reviewCount) parts.push(`${payload.reviewCount} ready to review`);
            if (payload.skippedCount) parts.push(`${payload.skippedCount} skipped`);
            if (payload.failedCount) parts.push(`${payload.failedCount} failed`);
            if (parts.length) setNotice(`Alt text: ${parts.join(' · ')}.`);
            if (payload.failedCount && keys.length === 1) {
                const failed = (payload.results || []).find((item) => item.error);
                if (failed?.error) setError(failed.error);
            }
        } catch (altError) {
            keys.forEach((key) => mergeUpdatedAltItem({ objectKey: key, altTextStatus: 'failed', altTextError: altError.message }));
            setError(altError.message || 'Could not generate alt text.');
        } finally {
            setGeneratingAltKeys((current) => {
                const next = new Set(current);
                keys.forEach((key) => next.delete(key));
                return next;
            });
        }
    };

    const resolveAltSuggestion = async (file, decision) => {
        if (!file || altActionBusy) return;
        setAltActionBusy(true);
        setError('');
        try {
            const payload = await readJsonResponse(await authorizedFetch('/api/admin/media/alt-text', {
                method: 'POST',
                body: JSON.stringify({ action: decision, objectKey: file.objectKey }),
            }));
            mergeUpdatedAltItem(payload);
            if (decision === 'accept') {
                altDrafts.current.delete(file.objectKey);
                setAltDraft(payload.altText || '');
                setNotice('AI description accepted.');
            } else {
                setNotice('AI suggestion discarded.');
            }
        } catch (suggestionError) {
            setError(suggestionError.message || 'Could not update the AI suggestion.');
        } finally {
            setAltActionBusy(false);
        }
    };

    const checkFileUsage = async (file) => {
        if (!file || usageState.loading) return;
        setUsageState({ key: file.objectKey, loading: true, data: null, error: '' });
        try {
            const payload = await readJsonResponse(await authorizedFetch('/api/admin/media/alt-text', {
                method: 'POST',
                body: JSON.stringify({ action: 'usage', objectKey: file.objectKey }),
            }));
            setUsageState({ key: file.objectKey, loading: false, data: payload, error: '' });
        } catch (usageError) {
            setUsageState({ key: file.objectKey, loading: false, data: null, error: usageError.message || 'Could not check usage.' });
        }
    };
    const submitRename = async (event) => {
        event.preventDefault();
        if (!renameValue.trim() || busy) return;
        if (renameItem.kind === 'folder') {
            const parent = renameItem.item.path.split('/').slice(0, -1).join('/');
            if (await organizeFolder(renameItem.item, parent, 'move', renameValue.trim())) setRenameItem(null);
            return;
        }
        setSavingDetails(true); setError('');
        try {
            await saveFileMetadata(renameItem.item, { name: renameValue.trim() });
            setRenameItem(null); setNotice('File renamed. Its public link is unchanged.');
        } catch (saveError) { setError(saveError.message); }
        finally { setSavingDetails(false); }
    };
    const submitMove = async (event) => {
        event.preventDefault();
        if (!movePicker || busy) return;
        const success = movePicker.folder ? await organizeFolder(movePicker.folder, movePath) : await organizeFiles(movePicker.files, movePath);
        if (success) setMovePicker(null);
    };
    const copySelectionLinks = async () => {
        if (!selection.length) return;
        try {
            await navigator.clipboard.writeText(selection.map((file) => file.publicUrl).join('\n'));
            setBulkCopiedCount(selection.length);
            window.setTimeout(() => setBulkCopiedCount(0), 2200);
        } catch {
            setError('Could not copy the links. Open the file and copy the address from the browser.');
        }
    };

    const runTrashAction = async ({ action, items = [], allowReferenced = false }) => {
        if (trashBusy) return;
        setTrashBusy(true);
        setError('');
        setNotice('');
        try {
            const payload = await readJsonResponse(await authorizedFetch('/api/admin/media/trash', {
                method: 'POST',
                body: JSON.stringify({
                    action,
                    allowReferenced,
                    ...(action === 'purge_expired' ? {} : { objectKeys: items.map((file) => file.objectKey) }),
                }),
            }));
            if (action === 'purge_expired') {
                setTrashConfirm(null);
                setNotice(payload.purged ? `Removed ${payload.purged} expired ${payload.purged === 1 ? 'item' : 'items'}.` : 'No expired items to remove.');
                await loadTrash();
                await loadTree({ force: true });
                return;
            }
            const results = payload.results || [];
            const referenced = results.filter((item) => item.reason === 'referenced');
            if (action === 'trash' && referenced.length && !allowReferenced) {
                const refCount = referenced.reduce((sum, item) => sum + Number(item.referenceCount || 0), 0);
                const areaCounts = new Map();
                const exampleSet = new Set();
                for (const item of referenced) {
                    for (const source of item.sources || []) {
                        areaCounts.set(source.area, (areaCounts.get(source.area) || 0) + Number(source.count || 0));
                        for (const ex of source.examples || []) if (ex && exampleSet.size < 4) exampleSet.add(ex);
                    }
                }
                const breakdown = [...areaCounts].map(([area, count]) => `${area} (${count})`).join(', ');
                const examples = exampleSet.size ? ` — e.g. ${[...exampleSet].join(', ')}` : '';
                setTrashConfirm({
                    action: 'trash',
                    items,
                    allowReferenced: true,
                    refWarning: `${referenced.length} selected ${referenced.length === 1 ? 'file is' : 'files are'} used in ${refCount} ${refCount === 1 ? 'place' : 'places'}${breakdown ? ` across ${breakdown}` : ''}${examples}. Moving to Trash keeps the link working for 30 days, but you should update those pages first.`,
                });
                return;
            }
            const failures = results.filter((item) => item.error);
            const failedKeys = new Set(failures.map((item) => item.objectKey));
            const succeededItems = items.filter((item) => !failedKeys.has(item.objectKey));
            const succeededKeys = new Set(succeededItems.map((item) => item.objectKey));
            const okCount = succeededItems.length;
            setTrashConfirm(null);
            if (okCount > 0) listingCache.clear();
            if (action === 'trash') {
                clearSelection();
                if (okCount > 0) {
                    setFiles((current) => current.filter((item) => !succeededKeys.has(item.objectKey)));
                    setSearchIndex((current) => Array.isArray(current) ? current.filter((item) => !succeededKeys.has(item.objectKey)) : current);
                    setTotalCount((current) => typeof current === 'number' ? Math.max(0, current - okCount) : current);
                    const nowIso = new Date().toISOString();
                    setTrashFiles((current) => [
                        ...succeededItems.map((item) => ({ ...item, deletedAt: nowIso, daysLeft: 30, expired: false })),
                        ...current.filter((item) => !succeededKeys.has(item.objectKey)),
                    ]);
                    setTreeData((current) => {
                        if (!current) return current;
                        const next = { ...current, trashCount: (Number(current.trashCount) || 0) + okCount };
                        writeCachedTree(next);
                        return next;
                    });
                    setNotice(`${okCount} ${okCount === 1 ? 'file' : 'files'} moved to Trash (recoverable for 30 days).`);
                }
                loadTree({ force: false });
            } else if (action === 'restore') {
                if (okCount > 0) {
                    setTrashFiles((current) => current.filter((item) => !succeededKeys.has(item.objectKey)));
                    setTreeData((current) => {
                        if (!current) return current;
                        const next = { ...current, trashCount: Math.max(0, (Number(current.trashCount) || 0) - okCount) };
                        writeCachedTree(next);
                        return next;
                    });
                    setNotice(`${okCount} ${okCount === 1 ? 'file' : 'files'} restored.`);
                }
                loadTrash();
                loadTree({ force: false });
            } else if (action === 'purge') {
                if (okCount > 0) {
                    setTrashFiles((current) => current.filter((item) => !succeededKeys.has(item.objectKey)));
                    setTreeData((current) => {
                        if (!current) return current;
                        const next = { ...current, trashCount: Math.max(0, (Number(current.trashCount) || 0) - okCount) };
                        writeCachedTree(next);
                        return next;
                    });
                    setNotice(`${okCount} ${okCount === 1 ? 'file' : 'files'} permanently deleted.`);
                }
                loadTrash();
                loadTree({ force: false });
            }
            if (failures.length) setError(failures.map((item) => item.error).join(' '));
        } catch (trashError) {
            setTrashConfirm(null);
            setError(trashError.message || 'Could not update Trash.');
        } finally {
            setTrashBusy(false);
        }
    };

    const menuFolder = contextMenu?.folderItem || null;
    const menuItems = contextMenu ? [
        ...(menuFolder ? [{ label: 'Open folder', icon: <FolderOpen size={15} />, disabled: busy, run: () => navigateTo(menuFolder.path) }] : []),
        ...(!menuFolder && contextMenu.files.length === 1 ? [{ label: 'Quick preview', icon: <Eye size={15} />, disabled: false, run: () => setQuickLookKey(contextMenu.files[0].objectKey) }] : []),
        { label: 'Details', icon: <Info size={15} />, disabled: !menuFolder && !contextMenu.files.length, run: () => { setMobileFoldersOpen(false); setDetailsOpen(true); } },
        { label: menuFolder ? 'Copy folder' : 'Copy files', icon: <Copy size={15} />, disabled: busy || (!menuFolder && !contextMenu.files.length), run: () => copyFiles(contextMenu.files, 'copy', menuFolder) },
        { label: menuFolder ? 'Cut folder' : 'Cut files', icon: <Scissors size={15} />, disabled: busy || (!menuFolder && !contextMenu.files.length), run: () => copyFiles(contextMenu.files, 'move', menuFolder) },
        { label: menuFolder ? 'Rename folder' : 'Rename file', icon: <Pencil size={15} />, disabled: busy || (!menuFolder && contextMenu.files.length !== 1), run: () => openRename(contextMenu.files[0], menuFolder) },
        { label: 'Move to folder…', icon: <FolderInput size={15} />, disabled: busy || (!menuFolder && !contextMenu.files.length), run: () => openMove(contextMenu.files, menuFolder) },
        { label: 'Paste into this folder', icon: <ClipboardPaste size={15} />, disabled: busy || !clipboardCount, run: () => pasteFiles(contextMenu.folder) },
        ...(!menuFolder ? [
            { label: 'Download files (ZIP)', icon: <Download size={15} />, disabled: busy || !contextMenu.files.length, run: () => downloadFiles(contextMenu.files) },
            { label: 'Move to Trash', icon: <Trash2 size={15} />, disabled: busy || trashBusy || !contextMenu.files.length, run: () => setTrashConfirm({ action: 'trash', items: contextMenu.files, allowReferenced: false, refWarning: '' }) },
        ] : []),
    ] : [];

    const createFolder = async (event) => {
        event.preventDefault();
        if (!newFolderName.trim() || creatingFolder) return;
        setCreatingFolder(true);
        setError('');
        try {
            const response = await authorizedFetch('/api/admin/media/folders', {
                method: 'POST',
                body: JSON.stringify({ parentPath: currentFolder, name: newFolderName }),
            });
            const payload = await readJsonResponse(response);
            setNewFolderName('');
            setNewFolderOpen(false);
            setNotice(
                payload.variantPaths?.length
                    ? `Folder “${payload.folder.name}” created with 800px and 1600px variants.`
                    : `Folder “${payload.folder.name}” created.`,
            );
            await loadFolder(currentFolder, { silent: true, force: true });
            loadTree({ force: true });
            if (!currentFolder) setRootFolders((current) => {
                const withoutDuplicate = current.filter((folder) => folder.path !== payload.folder.path);
                return [...withoutDuplicate, payload.folder].sort((a, b) => a.name.localeCompare(b.name));
            });
        } catch (folderError) {
            setError(folderError.message);
        } finally {
            setCreatingFolder(false);
        }
    };

    const copyPublicUrl = async () => {
        if (!selectedFile) return;
        try {
            await navigator.clipboard.writeText(selectedFile.publicUrl);
            setCopiedLinkKey(selectedFile.objectKey);
            window.setTimeout(() => setCopiedLinkKey((current) => current === selectedFile.objectKey ? '' : current), 1800);
        } catch {
            setError('Could not copy the link. Open the file and copy it from the browser.');
        }
    };
    const publicLinkDragRef = useRef(null);
    const handlePublicLinkPointerDown = (event) => {
        if (event.pointerType === 'touch' || event.button !== 0) return;
        const el = event.currentTarget;
        if (el.scrollWidth <= el.clientWidth) return;
        publicLinkDragRef.current = { startX: event.clientX, startScroll: el.scrollLeft, moved: false };
        el.setPointerCapture?.(event.pointerId);
    };
    const handlePublicLinkPointerMove = (event) => {
        const drag = publicLinkDragRef.current;
        if (!drag) return;
        const delta = event.clientX - drag.startX;
        if (Math.abs(delta) > 3) drag.moved = true;
        if (drag.moved) {
            event.currentTarget.scrollLeft = drag.startScroll - delta;
        }
    };
    const handlePublicLinkPointerEnd = (event) => {
        if (!publicLinkDragRef.current) return;
        publicLinkDragRef.current = null;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
    };

    const breadcrumbs = useMemo(() => makeBreadcrumbs(currentFolder), [currentFolder]);
    const canUpload = !busy && catalogueReady;
    const canCreateFolder = !busy;

    const showInspector = detailsOpen && Boolean(selectedFolder || selectedFile || checkedFiles.size > 1);
    const selectionCount = selectedFolder ? 1 : checkedFiles.size;
    useEffect(() => { setAltDraft(altDrafts.current.get(selectedFile?.objectKey) ?? selectedFile?.altText ?? ''); }, [selectedFile?.objectKey, selectedFile?.altText]);
    const saveAltText = async (event) => {
        event.preventDefault();
        if (!selectedFile || savingDetails) return;
        setSavingDetails(true); setError('');
        try { await saveFileMetadata(selectedFile, { altText: altDraft }); altDrafts.current.delete(selectedFile.objectKey); setNotice('Image description saved.'); }
        catch (saveError) { setError(saveError.message); }
        finally { setSavingDetails(false); }
    };
    const photoDraft = photoDrafts.get(selectedFile?.objectKey);
    const savePhotoDetails = async (event) => {
        event.preventDefault();
        if (!selectedFile || !photoDraft || savingDetails) return;
        const file = selectedFile;
        setSavingDetails(true);
        setError('');
        try {
            await saveFileMetadata(file, { photoDetails: photoDraft });
            setPhotoDrafts((current) => {
                const next = new Map(current);
                next.delete(file.objectKey);
                return next;
            });
            setNotice('Image details saved.');
        } catch (saveError) {
            setError(saveError.message);
        } finally {
            setSavingDetails(false);
        }
    };
    const closeDetails = useCallback(() => setDetailsOpen(false), []);
    useMediaLibraryPanel(inspectorRef, mobileLayout, showInspector, closeDetails, inspectorReturnRef);

    // Catalogue metadata is reused as-is. Only an inspected image with missing
    // dimensions needs a separate read; results stay in this session's memory.
    useEffect(() => {
        if (!showInspector || !selectedFile || checkedFiles.size > 1 || mediaType(selectedFile) !== 'images' || (selectedFile.width && selectedFile.height)) return undefined;
        const key = selectedFile.objectKey;
        if (dimensionCache.has(key)) { setMeasuredDimensions({ key, ...dimensionCache.get(key) }); return undefined; }
        let active = true;
        const image = new Image();
        const finish = (dimensions) => {
            window.clearTimeout(timer);
            image.onload = null;
            image.onerror = null;
            if (!active) return;
            dimensionCache.set(key, dimensions);
            if (dimensionCache.size > 200) dimensionCache.delete(dimensionCache.keys().next().value);
            setMeasuredDimensions({ key, ...dimensions });
        };
        const timer = window.setTimeout(() => finish({}), 10000);
        image.onload = () => finish({ width: image.naturalWidth, height: image.naturalHeight });
        image.onerror = () => finish({});
        image.src = selectedFile.publicUrl;
        return () => { active = false; window.clearTimeout(timer); image.onload = null; image.onerror = null; image.removeAttribute('src'); };
    }, [showInspector, selectedFile?.objectKey, selectedFile?.width, selectedFile?.height, selectedFile?.publicUrl, checkedFiles.size, dimensionCache]);
    const dimensions = selectedFile?.width && selectedFile?.height ? selectedFile : measuredDimensions?.key === selectedFile?.objectKey ? measuredDimensions : null;
    const copyObjectPath = async () => {
        if (!selectedFile) return;
        try { await navigator.clipboard.writeText(selectedFile.objectKey); setNotice('Object path copied.'); }
        catch { setError('Could not copy the path. Select the object path to copy it manually.'); }
    };

    const filePreview = (file, inspector = false, index = 0) => {
        const type = mediaType(file);
        if (type === 'images') return <MediaImagePreview file={file} inspector={inspector} index={index} viewMode={viewMode} />;
        if (inspector && type === 'videos') {
            return (
                <video
                    controls
                    playsInline
                    preload="metadata"
                    src={file.publicUrl}
                    aria-label={`Preview ${file.name}`}
                    onLoadedMetadata={(event) => {
                        const el = event.currentTarget;
                        setMediaMeta({ key: file.objectKey, duration: el.duration, width: el.videoWidth, height: el.videoHeight });
                    }}
                />
            );
        }
        if (inspector && type === 'audio') {
            return (
                <div className="audio-preview">
                    <Music size={40} />
                    <audio
                        controls
                        preload="metadata"
                        src={file.publicUrl}
                        aria-label={`Preview ${file.name}`}
                        onLoadedMetadata={(event) => {
                            const el = event.currentTarget;
                            setMediaMeta({ key: file.objectKey, duration: el.duration });
                        }}
                    />
                </div>
            );
        }
        const Icon = type === 'videos' ? Film : type === 'audio' ? Music : File;
        return <span className={`file-visual is-${type}`}><Icon size={inspector ? 44 : viewMode === 'list' ? 20 : 56} /><span className="file-format">{fileKind(file)}</span></span>;
    };
    const itemCountLabel = (() => {
        if (!recentView && !currentFolder && !query.trim() && typeFilter === 'all' && !missingAltOnly) {
            if (treeData?.totalFiles > 0) {
                return `${treeData.totalFiles.toLocaleString()} ${treeData.totalFiles === 1 ? 'file' : 'files'}`;
            }
            if (visibleFiles.length === 0 && visibleFolders.length > 0) {
                return `${visibleFolders.length} ${visibleFolders.length === 1 ? 'folder' : 'folders'}`;
            }
        }
        return effectiveTotalCount === null
            ? `${visibleFiles.length} ${visibleFiles.length === 1 ? 'file' : 'files'}`
            : `${effectiveTotalCount.toLocaleString()} ${effectiveTotalCount === 1 ? 'file' : 'files'}`;
    })();
    const showLocationSubline = recentView || !currentFolder || Boolean(query.trim()) || includeSubfolders;
    const currentFolderLabel = currentFolder.split('/').pop() || currentFolder;
    const currentListing = useMemo(
        () => currentFolder && !includeSubfolders && !query.trim() ? { path: currentFolder, folders } : null,
        [currentFolder, includeSubfolders, query, folders],
    );
    const moveIntoSelf = Boolean(movePicker?.folder && (movePath === movePicker.folder.path || movePath.startsWith(`${movePicker.folder.path}/`)));

    const selectRelativeFile = (offset) => {
        if (!visibleFiles.length) return;
        const activeKey = selectedFile?.objectKey || selectedKey;
        const currentIndex = activeKey ? visibleFiles.findIndex((file) => file.objectKey === activeKey) : -1;
        const nextIndex = currentIndex < 0 ? 0 : Math.max(0, Math.min(visibleFiles.length - 1, currentIndex + offset));
        const nextFile = visibleFiles[nextIndex];
        setSelectedFolder(null);
        setSelectedKey(nextFile.objectKey);
        setCheckedFiles(new Map());
        setDetailsOpen(true);
        requestAnimationFrame(() => {
            const button = [...(browserScrollRef.current?.querySelectorAll('.file-item') || [])][nextIndex];
            button?.scrollIntoView({ block: 'nearest' });
            inspectorReturnRef.current = button;
            if (!mobileLayout) button?.focus({ preventScroll: true });
        });
    };

    const inspectFile = (event, file) => {
        inspectorReturnRef.current = event.currentTarget;
        setDetailsOpen(true);
        setSelectedFolder(null);
        setSelectedKey(file.objectKey);
        if (event.shiftKey && selectedKey) {
            const anchor = visibleFiles.findIndex((item) => item.objectKey === selectedKey);
            const end = visibleFiles.findIndex((item) => item.objectKey === file.objectKey);
            const range = anchor < 0 ? [file] : visibleFiles.slice(Math.min(anchor, end), Math.max(anchor, end) + 1);
            setCheckedFiles((current) => new Map([...current, ...range.map((item) => [item.objectKey, item])]));
        } else if (event.ctrlKey || event.metaKey) toggleFile(file, !checkedFiles.has(file.objectKey));
        else setCheckedFiles(new Map());
    };

    return (
        <section ref={libraryRef} className="media-library" aria-labelledby="media-library-title" tabIndex={-1}
            onContextMenu={openContextMenu}
            onKeyDown={(event) => {
                if (event.target.closest('textarea, select, input:not([type="checkbox"]), [contenteditable="true"], dialog')) return;
                if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
                    event.preventDefault();
                    searchInputRef.current?.focus();
                    return;
                }
                if (event.key === 'Escape' && mobileFoldersOpen) { event.preventDefault(); closeFolderDrawer(); return; }
                if (event.key === 'Escape' && !contextMenu && !quickLookFile && !newFolderOpen && !renameItem && !movePicker && !trashConfirm) {
                    if (showInspector) { event.preventDefault(); closeDetails(); return; }
                    if (selectionCount > 0 || selectedKey) { event.preventDefault(); clearSelection(); return; }
                }
                if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) { openContextMenu(event, selection, currentFolder, selectedFolder); return; }
                if (event.key === ' ' && selectedFile && !event.target.closest('input, a, button:not(.file-item)')) {
                    event.preventDefault();
                    setQuickLookKey(selectedFile.objectKey);
                    return;
                }
                if (!event.target.closest('.finder-sidebar') && visibleFiles.length) {
                    if ((viewMode === 'list' && event.key === 'ArrowDown') || (viewMode === 'grid' && event.key === 'ArrowRight')) {
                        event.preventDefault(); selectRelativeFile(1); return;
                    }
                    if ((viewMode === 'list' && event.key === 'ArrowUp') || (viewMode === 'grid' && event.key === 'ArrowLeft')) {
                        event.preventDefault(); selectRelativeFile(-1); return;
                    }
                }
                if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
                const key = event.key.toLowerCase();
                if (key === 'a' && visibleFiles.length && !event.target.closest('.finder-sidebar')) { event.preventDefault(); toggleVisibleFiles(true); return; }
                if (['c', 'x'].includes(key) && (selection.length || selectedFolder)) { event.preventDefault(); copyFiles(selection, key === 'x' ? 'move' : 'copy', selectedFolder); }
                if (key === 'v' && clipboardCount) { event.preventDefault(); pasteFiles(); }
            }}>
            <div className="media-library-header">
                <div className="media-library-brand">
                    <button ref={sidebarToggleRef} type="button" className="icon-button" aria-label={sidebarShown ? 'Hide folders' : 'Show folders'} aria-expanded={sidebarShown} aria-controls="media-folder-navigation" onClick={() => compactLayout ? setMobileFoldersOpen((open) => !open) : setSidebarOpen((open) => !open)}><PanelLeft size={20} /></button>
                    <h1 id="media-library-title">Media Library</h1>
                </div>
                {!trashView && (
                    <div className="media-library-header-search">
                        <label className="search-field"><Search size={16} /><input ref={searchInputRef} type="search" aria-label="Search files and folders" placeholder={currentFolder ? `Search ${currentFolder.split('/').pop()} only…` : 'Search files and folders'} value={query} onFocus={() => { if (!isVariantFolder) loadSearchIndex(); }} onChange={(event) => setQuery(event.target.value)} />{query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')}><X size={14} /></button>}<kbd aria-hidden="true">/</kbd></label>
                    </div>
                )}
                <div className="header-actions">
                    <span className={`connection-pill ${catalogueReady ? 'is-ready' : ''}`}><span />{catalogueReady ? 'Library connected' : 'Checking connection'}</span>
                    <button type="button" className="secondary-button" disabled={loading || busy || trashLoading} onClick={() => { if (trashView) loadTrash(); else loadFolder(currentFolder, { force: true }); loadTree({ force: true }); }}><RefreshCw size={15} className={loading || trashLoading ? 'is-spinning' : ''} />Refresh</button>
                    <button type="button" className="primary-button" disabled={!canUpload || trashView} onClick={() => fileInputRef.current?.click()}><UploadCloud size={15} />Upload</button>
                    <input ref={fileInputRef} className="visually-hidden-file-input" type="file" multiple aria-label="Upload files" onChange={(event) => uploadFiles(event.target.files)} tabIndex={-1} />
                </div>
            </div>
            {error && !renameItem && !movePicker && !newFolderOpen && <div className="media-message is-error" role="alert"><Info size={18} /><div><strong>Media Library needs attention</strong><span>{error}</span></div><button type="button" aria-label="Dismiss error" onClick={() => setError('')}><X size={15} /></button></div>}
            {notice && <div className="media-message is-success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={15} /></button></div>}

            <div className={`finder-window ${showInspector ? 'has-inspector' : ''} ${sidebarShown ? 'folders-open' : 'folders-collapsed'}`}>
                <aside ref={sidebarRef} className="finder-sidebar" id="media-folder-navigation" aria-label="Media folders" hidden={!sidebarShown} popover={compactLayout ? 'manual' : undefined} role={compactLayout ? 'dialog' : undefined} aria-modal={compactLayout && sidebarShown ? 'true' : undefined}>
                    {compactLayout && <div className="sidebar-heading"><strong>Media Library</strong><button type="button" className="icon-button" aria-label="Close folders" onClick={closeFolderDrawer}><X size={18} /></button></div>}
                    <nav className="sidebar-primary-nav" aria-label="Library views">
                        <button type="button" className={`sidebar-location ${!trashView && !recentView && !currentFolder ? 'is-active' : ''} ${dropFolder === '' ? 'is-drop-target' : ''}`} onClick={() => navigateTo('')} aria-current={!trashView && !recentView && !currentFolder ? 'page' : undefined} disabled={busy} {...folderDropProps('')}><Home size={16} /><span>Overview</span></button>
                        <button type="button" className={`sidebar-location ${recentView && !trashView ? 'is-active' : ''}`} onClick={openRecentView} aria-current={recentView && !trashView ? 'page' : undefined} disabled={busy}><Clock size={16} /><span>Recent</span></button>
                        <button type="button" className={`sidebar-location${trashView ? ' is-active' : ''}`} onClick={openTrashView} aria-current={trashView ? 'page' : undefined} disabled={busy || trashBusy}><Trash2 size={16} /><span>Trash</span>{treeData?.trashCount > 0 && <span className="folder-tree-badge" aria-hidden="true">{treeData.trashCount}</span>}</button>
                    </nav>
                    <div className="sidebar-folder-label"><span>Folders</span><button type="button" className="icon-button" aria-label="Create folder in current location" disabled={!canCreateFolder || trashView} onClick={() => { setError(''); setNewFolderOpen(true); }}><Plus size={16} /></button></div>
                    <div className="sidebar-folders">
                        <MediaLibraryFolderTree
                            roots={rootFolders}
                            treeNodes={treeData?.nodes || null}
                            currentFolder={trashView || recentView ? '' : currentFolder}
                            currentListing={currentListing}
                            ready={Boolean(accessToken)}
                            busy={busy}
                            fetchFolders={fetchFolders}
                            navigateTo={navigateTo}
                            folderDropProps={folderDropProps}
                            openFolderMenu={openFolderMenu}
                            dropFolder={dropFolder}
                            refreshSignal={refreshSignal}
                            folderMatchMap={folderMatchMap}
                            clipboard={clipboard}
                            startFolderDrag={startFolderDrag}
                            endFolderDrag={endFolderDrag}
                        />
                        {!rootFolders.length && !treeData?.nodes?.length && !loading && <p className="sidebar-empty">Create a folder to get organized.</p>}
                    </div>
                </aside>

                <div className={`finder-workspace ${dragging ? 'is-dragging' : ''}`}
                    onDragEnter={(event) => { if (canUpload && event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
                    onDragOver={(event) => { if (canUpload && event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
                    onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
                    onDrop={(event) => { event.preventDefault(); setDragging(false); setDropFolder(null); if (event.dataTransfer.types.includes('Files')) uploadFiles(event.dataTransfer.files); }}>
                    <div className="finder-top">
                    <div className="finder-titlebar">
                        <div className="folder-heading">
                        {!trashView && !recentView && currentFolder && (
                        <div className="folder-heading-top">
                            <button type="button" className="icon-button" aria-label="Go to parent folder" disabled={loading || busy} onClick={() => navigateTo(currentFolder.split('/').slice(0, -1).join('/'))}><ArrowLeft size={16} /></button>
                            <nav className="breadcrumbs" aria-label="Current folder"><button type="button" {...folderDropProps('')} className={dropFolder === '' ? 'is-drop-target' : ''} onClick={() => navigateTo('')}>Studio Drive</button>{breadcrumbs.map((crumb) => <React.Fragment key={crumb.path}><ChevronRight size={13} /><button type="button" {...folderDropProps(crumb.path)} className={dropFolder === crumb.path ? 'is-drop-target' : ''} onClick={() => navigateTo(crumb.path)} onContextMenu={(event) => openFolderMenu(event, crumb)}>{crumb.name}</button></React.Fragment>)}</nav>
                        </div>
                        )}
                        <div className="folder-title-line"><h2>{trashView ? 'Trash' : recentView ? 'Recent' : currentFolderLabel || 'Studio Drive'}</h2><span role="status">{trashView ? `${trashFiles.length} ${trashFiles.length === 1 ? 'item' : 'items'}` : itemCountLabel}</span></div>
                        </div>
                        <div className="creation-actions">
                            {trashView ? (
                                trashReady && trashFiles.length > 0 && (
                                    <button type="button" className="secondary-button is-danger-outline" disabled={trashBusy} onClick={() => setTrashConfirm({ action: 'purge', items: trashFiles, refWarning: `Permanently delete all ${trashFiles.length} ${trashFiles.length === 1 ? 'item' : 'items'} from Cloudflare R2 and Supabase? This cannot be undone.` })}><Trash2 size={14} />Empty Trash</button>
                                )
                            ) : (
                                <>
                                    {includeSubfolders && currentFolder && <button type="button" className="text-button" onClick={() => setIncludeSubfolders(false)} disabled={busy}>Direct files only</button>}
                                    {clipboardCount > 0 && !recentView && <button type="button" className="secondary-button" disabled={busy} onClick={() => pasteFiles()} aria-label={`Paste here (${clipboardCount})`}><ClipboardPaste size={15} />Paste ({clipboardCount})</button>}
                                    {!recentView && <button type="button" className="secondary-button" disabled={!canCreateFolder} onClick={() => { setError(''); setNewFolderOpen(true); }}><Plus size={15} />New folder</button>}
                                </>
                            )}
                        </div>
                    </div>
                    {!trashView && (
                        <div className="finder-toolbar">
                            <div className="media-type-filters" role="group" aria-label="Filter files by type">{[['all', 'All files'], ['images', 'Images'], ['videos', 'Videos'], ['documents', 'Documents'], ['audio', 'Audio'], ['other', 'Other']].map(([type, label]) => <button key={type} type="button" className={typeFilter === type ? 'is-active' : ''} aria-pressed={typeFilter === type} onClick={() => setTypeFilter(type)}>{label}</button>)}<button type="button" className={missingAltOnly ? 'is-active is-alt-filter' : 'is-alt-filter'} aria-pressed={missingAltOnly} title="Show images missing alt text" onClick={() => { setMissingAltOnly((value) => !value); if (typeFilter !== 'all' && typeFilter !== 'images') setTypeFilter('images'); }}>Missing alt</button></div>
                            {visibleFiles.length > 0 && <label className="toolbar-select-all" title="Select all shown"><input ref={selectAllRef} type="checkbox" aria-label="Select all shown" checked={allVisibleChecked} disabled={!visibleFiles.length || loading || effectiveSearching || busy} onChange={(event) => toggleVisibleFiles(event.target.checked)} /><span>All</span></label>}
                            <label className="filter-control type-control"><span className="visually-hidden">File type</span><select name="mediaType" aria-label="File type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">Type: All</option><option value="images">Images</option><option value="videos">Videos</option><option value="documents">Documents</option><option value="audio">Audio</option><option value="other">Other files</option></select><ChevronDown className="filter-chevron" size={15} aria-hidden="true" /></label>
                            <label className="filter-control sort-control"><span className="visually-hidden">Sort media</span><select name="mediaSort" aria-label="Sort media" value={effectiveSortBy} onChange={(event) => recentView ? setRecentSort(event.target.value) : setSortBy(event.target.value)}><option value="date-desc">Newest</option><option value="date-asc">Oldest</option><option value="name-asc">Name A–Z</option><option value="name-desc">Name Z–A</option><option value="size-desc">Largest</option><option value="size-asc">Smallest</option></select><ChevronDown className="filter-chevron" size={15} aria-hidden="true" /></label>
                            <div className="view-switcher" role="group" aria-label="View options"><button type="button" aria-label="Grid view" aria-pressed={viewMode === 'grid'} className={viewMode === 'grid' ? 'is-active' : ''} onClick={() => changeView('grid')}><Grid2X2 size={16} /></button><button type="button" aria-label="List view" aria-pressed={viewMode === 'list'} className={viewMode === 'list' ? 'is-active' : ''} onClick={() => changeView('list')}><LayoutList size={17} /><span className="visually-hidden">Inspector</span></button></div>
                        </div>
                    )}
                    {uploading && <div className="upload-strip" role="status"><LoaderCircle size={15} className="is-spinning" /><span>Uploading {uploadProgress?.filename} to {uploadProgress?.folder || 'uploads/YYYY/MM'}…</span><strong>{uploadProgress?.current}/{uploadProgress?.total}</strong></div>}
                    {organizing && <div className="upload-strip" role="status"><LoaderCircle size={15} className="is-spinning" />{organizeProgress || 'Organizing files…'}</div>}
                    {truncated && !trashView && <div className="limit-note">This view reached its browsing limit. Open a more specific folder to see the remaining files.</div>}
                    </div>
                    <div ref={contentRowRef} className="finder-content-row">
                    <div role="region" aria-label="File browser" className="finder-main">

                    {trashView ? (
                        <div className="browser-scroll" aria-busy={trashLoading}>
                            <div className="trash-banner">
                                <Trash2 size={16} />
                                <span>
                                    {trashReady
                                        ? 'Items stay in Trash for 30 days before permanent removal. Restoring brings them back instantly with the same link.'
                                        : 'Run supabase/migrations/20261227162000_media_library_trash.sql in Supabase to enable 30-day Trash.'}
                                </span>
                            </div>
                            {trashLoading ? (
                                <div className="browser-state"><LoaderCircle size={23} className="is-spinning" /><span>Loading Trash…</span></div>
                            ) : !trashReady ? (
                                <div className="browser-state is-empty"><Trash2 size={32} /><strong>Trash not yet enabled</strong><span>Apply the Trash migration in Supabase, then refresh this view.</span></div>
                            ) : trashFiles.length === 0 ? (
                                <div className="browser-state is-empty"><Trash2 size={32} /><strong>Trash is empty</strong><span>Files you move to Trash stay recoverable here for 30 days.</span></div>
                            ) : (
                                <div className="trash-list">
                                    {trashFiles.map((file) => (
                                        <div key={file.objectKey} className="trash-row">
                                            <div className="trash-thumb">{filePreview(file, false, 0)}</div>
                                            <div className="trash-meta">
                                                <strong>{file.name}</strong>
                                                <span>{file.folderPath || 'Studio Drive'} · {formatBytes(file.fileSize)} · {file.expired ? 'Ready to remove permanently' : `${file.daysLeft} ${file.daysLeft === 1 ? 'day' : 'days'} left`}</span>
                                            </div>
                                            <div className="trash-actions">
                                                <button type="button" className="secondary-button" disabled={trashBusy} onClick={() => runTrashAction({ action: 'restore', items: [file] })}><RotateCcw size={14} />Restore</button>
                                                <button type="button" className="secondary-button is-danger-outline" disabled={trashBusy} onClick={() => setTrashConfirm({ action: 'purge', items: [file], refWarning: `Permanently delete “${file.name}” from Cloudflare R2 and Supabase? This cannot be undone.` })}><Trash2 size={14} />Delete forever</button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                    <div ref={browserScrollRef} className={`browser-scroll${viewMode === 'list' ? ' is-list-scroll' : ''}`} aria-busy={loading || effectiveSearching}>
                        {loading || effectiveSearching ? <div className="browser-state"><LoaderCircle size={23} className="is-spinning" /><span>{effectiveSearching ? 'Searching files…' : 'Loading files…'}</span></div> : (visibleFolders.length > 0 || visibleFiles.length > 0) ? <>
                            {visibleFolders.length > 0 && !includeSubfolders && (
                                <section className="drive-folders-section" aria-label="Folders">
                                    <div className="drive-section-heading">
                                        <span>Folders ({visibleFolders.length})</span>
                                        {currentFolder && <button type="button" className="text-button" onClick={() => setIncludeSubfolders(true)} disabled={busy}>Show all files inside</button>}
                                    </div>
                                    <div className={`drive-folder-grid is-${viewMode}`}>
                                        {visibleFolders.map((folder) => {
                                            const dropProps = folderDropProps(folder.path);
                                            const isDrop = dropFolder === folder.path;
                                            const folderMeta = formatFolderCount(treeNodeMap?.get(folder.path) || (folder.totalFileCount != null || folder.childFolderCount != null ? folder : null));
                                            const parentHint = folder.matchedDeep ? folder.path.split('/').slice(0, -1).join('/') : '';
                                            const subtitle = [parentHint, folderMeta].filter(Boolean).join(' · ');
                                            return (
                                                <button
                                                    key={folder.path}
                                                    type="button"
                                                    className={`drive-folder-card${isDrop ? ' is-drop-target' : ''}`}
                                                    draggable={!busy}
                                                    onDragStart={(event) => startFolderDrag(event, folder)}
                                                    onDragEnd={endFolderDrag}
                                                    {...dropProps}
                                                    onClick={() => navigateTo(folder.path)}
                                                    onContextMenu={(event) => openFolderMenu(event, folder)}
                                                >
                                                    <span className="drive-folder-icon" aria-hidden="true"><Folder size={19} /></span>
                                                    <span className="drive-folder-copy">
                                                        <strong>{folder.name}</strong>
                                                        {subtitle && <small>{subtitle}</small>}
                                                    </span>
                                                    {folder.matchCount > 0 && <span className="folder-tree-badge is-match" aria-hidden="true">{folder.matchCount}</span>}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </section>
                            )}
                            {visibleFiles.length > 0 && (
                                <section className="drive-files-section" aria-label="Files">
                                    {visibleFolders.length > 0 && !includeSubfolders && <div className="drive-section-heading"><span>Files ({visibleFiles.length})</span></div>}
                                    {viewMode === 'list' && <div className="list-heading" aria-hidden="true"><span>Name</span><span>Size</span><span>Type</span><span>Modified</span></div>}
                                    <div className={`finder-items is-${viewMode}`}>
                                        <div className="finder-file-items">{visibleFiles.map((file, index) => <div className={`file-entry ${index >= 24 ? 'is-deferred' : ''} ${checkedFiles.has(file.objectKey) ? 'is-checked' : ''} ${selectedKey === file.objectKey && showInspector ? 'is-inspected' : ''} ${clipboard?.mode === 'move' && clipboard.files.some((item) => item.objectKey === file.objectKey) ? 'is-cut' : ''}`} key={file.objectKey}
                                            onContextMenu={(event) => { const items = checkedFiles.has(file.objectKey) ? [...checkedFiles.values()] : [file]; if (!checkedFiles.has(file.objectKey)) setCheckedFiles(new Map([[file.objectKey, file]])); setSelectedFolder(null); setSelectedKey(file.objectKey); openContextMenu(event, items); }}>
                                            <label className="file-selection" title={`Select ${file.name}`}><input type="checkbox" checked={checkedFiles.has(file.objectKey)} disabled={busy} onChange={(event) => toggleFile(file, event.target.checked)} /><span className="visually-hidden">Select {file.name}</span></label>
                                            <button type="button" className={`file-item ${selectedKey === file.objectKey ? 'is-selected' : ''}`} draggable={!busy} onDragStart={(event) => startFileDrag(event, file)} onDragEnd={() => { draggedFiles.current = []; setDropFolder(null); }}
                                                aria-pressed={selectedKey === file.objectKey && showInspector} onClick={(event) => inspectFile(event, file)} onDoubleClick={() => setQuickLookKey(file.objectKey)}>
                                                {filePreview(file, false, index)}<span className="item-copy"><span className="item-name" title={file.name}>{file.name}</span><small>{fileKind(file)}{file.width && file.height ? ` · ${file.width} × ${file.height}` : ''} · {formatBytes(file.fileSize)}</small>{showLocationSubline && <small className="item-location" title={file.folderPath}>{file.folderPath || 'Studio Drive'}</small>}</span>
                                                {viewMode === 'list' && <><span className="file-cell-size">{formatBytes(file.fileSize)}</span><span className="file-cell-type">{fileKind(file)}</span><span className="file-cell-date">{formatDate(file.updatedAt || file.createdAt)}</span></>}
                                            </button>
                                            <button type="button" className="icon-button file-more" aria-label={`Actions for ${file.name}`} aria-haspopup="menu" onClick={(event) => { setSelectedKey(file.objectKey); setSelectedFolder(null); if (!checkedFiles.has(file.objectKey)) setCheckedFiles(new Map([[file.objectKey, file]])); openContextMenu(event, checkedFiles.has(file.objectKey) ? [...checkedFiles.values()] : [file]); }}><MoreHorizontal size={18} /></button>
                                        </div>)}</div>
                                    </div>
                                </section>
                            )}
                        </> : query || typeFilter !== 'all' ? <div className="browser-state is-empty"><ImagePlus size={32} /><strong>No matching files</strong><span>Try a different search or file type.</span><button type="button" className="secondary-button" onClick={() => { setQuery(''); setTypeFilter('all'); }}>Clear filters</button></div> : includeSubfolders ? <div className="browser-state is-empty"><FolderOpen size={32} /><strong>No files inside “{currentFolderLabel}”</strong><span>Subfolders under this path don’t contain any files yet.</span><button type="button" className="secondary-button" onClick={() => setIncludeSubfolders(false)}>Direct files only</button></div> : recentView ? <div className="browser-state is-empty"><Clock size={32} /><strong>No recent files</strong><span>Upload files to see them listed here.</span></div> : <div className="browser-state is-empty"><ImagePlus size={32} /><strong>This folder is empty</strong><span>Drop files here or use Upload to add them.</span></div>}
                        {effectiveHasMore && !loading && !effectiveSearching && <div className="load-more"><button type="button" className="secondary-button" disabled={loadingMore} onClick={() => instantSearchResult || browseFiles.length > instantLimit ? setInstantLimit((limit) => limit + 120) : loadFolder(currentFolder, { page: loadedPage + 1, append: true }).then(() => setInstantLimit((limit) => limit + 120))}>{loadingMore ? <LoaderCircle size={15} className="is-spinning" /> : <Plus size={15} />}Load more files</button><small>{activeFiles.length.toLocaleString()} of {effectiveTotalCount?.toLocaleString()} shown</small></div>}
                    </div>
                    )}
                    {!trashView && selectionCount > 0 ? (
                        <div className="selection-toolbar-dock">
                            <div className="selection-toolbar" role="group" aria-label="Selected item actions">
                                <button type="button" className="icon-button" aria-label="Clear selection" disabled={busy} onClick={clearSelection}><X size={16} /></button>
                                <span className="selection-count">{selectedFolder ? `Folder: ${selectedFolder.name}` : `${selectionCount} selected`}</span>
                                <div className="selection-actions">
                                    {!selectedFolder && <button type="button" className="selection-action" disabled={busy || allVisibleChecked} onClick={() => toggleVisibleFiles(true)}>Select all</button>}
                                    {!selectedFolder && selection.some((item) => mediaType(item) === 'images' && !String(item.altText || '').trim()) && (
                                        <button
                                            type="button"
                                            className="selection-action"
                                            disabled={busy || bulkAltBusy}
                                            onClick={() => {
                                                const missing = selection.filter((item) => mediaType(item) === 'images' && !String(item.altText || '').trim());
                                                setBulkAltConfirm({ items: missing.slice(0, 20), totalSelected: missing.length });
                                            }}
                                        >
                                            <Sparkles size={15} />Generate alt
                                        </button>
                                    )}
                                    {!selectedFolder && <button type="button" className="selection-action" disabled={busy || trashBusy} onClick={() => setTrashConfirm({ action: 'trash', items: selection, allowReferenced: false, refWarning: '' })}><Trash2 size={15} />Move to Trash</button>}
                                    <button type="button" className="selection-action" aria-label="More file actions" aria-haspopup="menu" aria-expanded={Boolean(contextMenu)} disabled={busy} onClick={(event) => openContextMenu(event, selection, currentFolder, selectedFolder)}><MoreHorizontal size={18} /><span>More</span></button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="browser-footer"><span>{includeSubfolders && currentFolder ? `Showing all files inside ${currentFolder} and its subfolders.` : ''}</span>{visibleFiles.length > 0 && <span>{itemCountLabel}</span>}</div>
                    )}
                </div>

                {showInspector && <aside ref={inspectorRef} className="finder-inspector" aria-label="Selected file details" popover={mobileLayout ? 'manual' : undefined} role={mobileLayout ? 'dialog' : undefined} aria-modal={mobileLayout ? 'true' : undefined}>
                    <div className="inspector-title"><strong>{selectedFolder ? 'Folder details' : checkedFiles.size > 1 ? 'Selection details' : 'File details'}</strong><div className="inspector-navigation">{selectedFile && checkedFiles.size <= 1 && <><button type="button" className="icon-button" aria-label="Previous file" disabled={visibleFiles[0]?.objectKey === selectedFile.objectKey} onClick={() => selectRelativeFile(-1)}><ChevronLeft size={17} /></button><button type="button" className="icon-button" aria-label="Next file" disabled={visibleFiles.at(-1)?.objectKey === selectedFile.objectKey} onClick={() => selectRelativeFile(1)}><ChevronRight size={17} /></button></>}<button type="button" className="icon-button" aria-label="Close details" onClick={closeDetails}><X size={17} /></button></div></div>
                    {selectedFolder ? <><div className="inspector-preview is-folder"><FolderOpen size={54} /></div><h3 className="inspector-name">{selectedFolder.name}</h3><p className="inspector-note">Copy or move this folder with its files and subfolders.</p><div className="bulk-inspector-actions"><button type="button" className="secondary-button" disabled={busy} onClick={() => copyFiles([], 'copy', selectedFolder)}><Copy size={15} />Copy folder</button><button type="button" className="secondary-button" disabled={busy} onClick={() => openRename(null, selectedFolder)}><Pencil size={15} />Rename folder</button></div></> : checkedFiles.size > 1 ? <><div className="selection-preview"><File size={40} /><strong>{checkedFiles.size} files selected</strong><span>{formatBytes([...checkedFiles.values()].reduce((sum, file) => sum + Number(file.fileSize || 0), 0))} total</span></div><ul className="selected-file-names">{[...checkedFiles.values()].map((file) => <li key={file.objectKey} title={file.name}><File size={14} /><span>{file.name}</span></li>)}</ul><div className="bulk-inspector-actions"><button type="button" className={`secondary-button${bulkCopiedFiles ? ' is-copied-button' : ''}`} disabled={busy} onClick={() => { copyFiles([...checkedFiles.values()]); setBulkCopiedFiles(checkedFiles.size); window.setTimeout(() => setBulkCopiedFiles(0), 2200); }}>{bulkCopiedFiles ? <CheckCircle2 size={15} /> : <Copy size={15} />}{bulkCopiedFiles ? `${bulkCopiedFiles} ${bulkCopiedFiles === 1 ? 'file' : 'files'} copied` : 'Copy files'}</button><button type="button" className={`secondary-button${bulkCopiedCount ? ' is-copied-button' : ''}`} disabled={busy} onClick={copySelectionLinks}>{bulkCopiedCount ? <CheckCircle2 size={15} /> : <ExternalLink size={15} />}{bulkCopiedCount ? `${bulkCopiedCount} ${bulkCopiedCount === 1 ? 'link' : 'links'} copied` : 'Copy public links'}</button></div></> : selectedFile && <>
                        <div className="inspector-preview">{filePreview(selectedFile, true)}{mediaType(selectedFile) === 'images' && <button type="button" className="preview-enlarge" aria-label="Enlarge preview" onClick={() => setQuickLookKey(selectedFile.objectKey)}><Eye size={16} /></button>}</div>
                        <h3 className="inspector-name">{selectedFile.name}</h3>
                        {(() => {
                            const kind = mediaType(selectedFile);
                            const liveMeta = mediaMeta?.key === selectedFile.objectKey ? mediaMeta : null;
                            let contextLine = '';
                            if (kind === 'images') {
                                if (dimensions?.width && dimensions?.height) {
                                    const ratio = formatAspectRatio(dimensions.width, dimensions.height);
                                    contextLine = `${dimensions.width} × ${dimensions.height} px${ratio ? ` · ${ratio}` : ''}`;
                                } else {
                                    contextLine = dimensions ? '' : 'Reading dimensions…';
                                }
                            } else if (kind === 'videos') {
                                const parts = [];
                                if (liveMeta?.duration) parts.push(formatDuration(liveMeta.duration));
                                if (liveMeta?.width && liveMeta?.height) parts.push(`${liveMeta.width} × ${liveMeta.height}`);
                                contextLine = parts.join(' · ');
                            } else if (kind === 'audio') {
                                contextLine = liveMeta?.duration ? formatDuration(liveMeta.duration) : '';
                            }
                            return contextLine ? <p className="inspector-context-line">{contextLine}</p> : null;
                        })()}
                        {mediaType(selectedFile) === 'images' && (() => {
                            const isGenerating = generatingAltKeys.has(selectedFile.objectKey) || selectedFile.altTextStatus === 'generating';
                            const isFailed = selectedFile.altTextStatus === 'failed' && !isGenerating;
                            const hasAlt = Boolean(String(selectedFile.altText || '').trim());
                            const source = selectedFile.altTextSource || (hasAlt ? 'manual' : 'empty');
                            const badgeLabel = isGenerating ? 'Generating…' : isFailed ? 'Failed' : !hasAlt ? 'Missing' : source === 'ai' ? 'AI' : 'Manual';
                            const badgeClass = isGenerating ? 'is-generating' : isFailed ? 'is-failed' : !hasAlt ? 'is-missing' : source === 'ai' ? 'is-ai' : 'is-manual';
                            const hasSuggestion = Boolean(String(selectedFile.altTextSuggestion || '').trim());
                            return (
                                <form className="alt-text-form" onSubmit={saveAltText}>
                                    <div className="alt-text-header">
                                        <label htmlFor="media-alt-text">Image description</label>
                                        <span className={`alt-provenance-badge ${badgeClass}`}>{badgeLabel}</span>
                                    </div>
                                    <textarea
                                        id="media-alt-text"
                                        name="altText"
                                        rows={3}
                                        maxLength={2000}
                                        value={altDraft}
                                        onChange={(event) => { setAltDraft(event.target.value); altDrafts.current.set(selectedFile.objectKey, event.target.value); }}
                                        placeholder="Describe the image for accessibility"
                                    />
                                    {isFailed && selectedFile.altTextError && <p className="alt-error-text" role="alert">{selectedFile.altTextError}</p>}
                                    <div className="alt-text-actions">
                                        <button type="submit" className="secondary-button" disabled={busy || altDraft === (selectedFile.altText || '')}>{savingDetails ? 'Saving…' : 'Save description'}</button>
                                        <button
                                            type="button"
                                            className="secondary-button is-ai-button"
                                            disabled={busy || isGenerating}
                                            onClick={() => generateAltForFiles([selectedFile], { regenerate: hasAlt })}
                                        >
                                            {isGenerating ? <LoaderCircle size={14} className="is-spinning" /> : <Sparkles size={14} />}
                                            {isGenerating ? 'Generating…' : isFailed ? 'Retry' : hasAlt ? 'Regenerate' : 'Generate alt text'}
                                        </button>
                                    </div>
                                    {(altDraft !== (selectedFile.altText || '') || hasAlt) && (
                                        <span className="alt-text-status" role="status">
                                            {altDraft !== (selectedFile.altText || '')
                                                ? 'Unsaved changes'
                                                : (source === 'ai' && selectedFile.altTextModel ? `AI draft · ${selectedFile.altTextModel}` : 'Saved description')}
                                        </span>
                                    )}
                                    {hasSuggestion && (
                                        <div className="alt-suggestion-card" role="region" aria-label="AI suggestion ready to review">
                                            <div className="alt-suggestion-head">
                                                <strong>AI suggestion</strong>
                                                <span>Review before replacing</span>
                                            </div>
                                            <p>{selectedFile.altTextSuggestion}</p>
                                            <div className="alt-suggestion-actions">
                                                <button type="button" className="secondary-button is-ai-button" disabled={altActionBusy} onClick={() => resolveAltSuggestion(selectedFile, 'accept')}>Accept suggestion</button>
                                                <button type="button" className="secondary-button" disabled={altActionBusy} onClick={() => resolveAltSuggestion(selectedFile, 'discard')}>Discard</button>
                                            </div>
                                        </div>
                                    )}
                                </form>
                            );
                        })()}
                        {mediaType(selectedFile) === 'images' && (
                            <form className="alt-text-form" onSubmit={savePhotoDetails}>
                                <PhotoDetailsFields
                                    value={photoDraft || selectedFile}
                                    disabled={savingDetails}
                                    onChange={(patch) => setPhotoDrafts((current) => new Map(current).set(selectedFile.objectKey, {
                                        ...(current.get(selectedFile.objectKey) || photoDetails(selectedFile)),
                                        ...patch,
                                    }))}
                                />
                                <button type="submit" className="secondary-button" disabled={busy || savingDetails || !photoDraft}>
                                    Save image details
                                </button>
                            </form>
                        )}
                        <div className="bulk-inspector-actions">
                            {mediaType(selectedFile) !== 'images' && <button type="button" className="secondary-button" onClick={() => setQuickLookKey(selectedFile.objectKey)}><Eye size={15} />Preview</button>}
                            <a className="secondary-button" href={selectedFile.publicUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} />Open file</a>
                            <button type="button" className="secondary-button" disabled={busy} onClick={() => openRename(selectedFile)}><Pencil size={15} />Rename</button>
                            <button type="button" className="secondary-button is-danger-outline" disabled={busy || trashBusy} onClick={() => setTrashConfirm({ action: 'trash', items: [selectedFile], allowReferenced: false, refWarning: '' })}><Trash2 size={15} />Move to Trash</button>
                        </div>
                        <div className="public-link-field">
                            <div className="public-link-head">
                                <span>Public link</span>
                                {copiedLinkKey === selectedFile.objectKey && <span className="public-link-copied" role="status">Copied</span>}
                            </div>
                            <div className={`public-link-shell${copiedLinkKey === selectedFile.objectKey ? ' is-copied' : ''}`}>
                                <div
                                    className="public-link-scroll"
                                    tabIndex={0}
                                    role="region"
                                    aria-label="Public link"
                                    title="Swipe or drag horizontally to read the full link"
                                    onPointerDown={handlePublicLinkPointerDown}
                                    onPointerMove={handlePublicLinkPointerMove}
                                    onPointerUp={handlePublicLinkPointerEnd}
                                    onPointerCancel={handlePublicLinkPointerEnd}
                                >
                                    <span className="public-link-text">{selectedFile.publicUrl}</span>
                                </div>
                                <button
                                    type="button"
                                    className={`icon-button public-link-copy${copiedLinkKey === selectedFile.objectKey ? ' is-copied' : ''}`}
                                    aria-label={copiedLinkKey === selectedFile.objectKey ? 'Link copied' : 'Copy public link'}
                                    onClick={copyPublicUrl}
                                >
                                    {copiedLinkKey === selectedFile.objectKey ? <CheckCircle2 size={15} /> : <Copy size={15} />}
                                </button>
                            </div>
                        </div>
                        <div className="inspector-usage-block">
                            <div className="inspector-usage-head">
                                <span>Where it’s used</span>
                                <button type="button" className="text-button" disabled={usageState.loading && usageState.key === selectedFile.objectKey} onClick={() => checkFileUsage(selectedFile)}>
                                    {usageState.loading && usageState.key === selectedFile.objectKey ? 'Checking…' : 'Check usage'}
                                </button>
                            </div>
                            {usageState.key === selectedFile.objectKey && usageState.error && <p className="alt-error-text">{usageState.error}</p>}
                            {usageState.key === selectedFile.objectKey && usageState.data && (
                                usageState.data.total === 0 ? (
                                    <p className="inspector-usage-empty">Not referenced in any scanned page.</p>
                                ) : (
                                    <ul className="inspector-usage-list">
                                        {usageState.data.sources.map((source) => (
                                            <li key={source.area}>
                                                <strong>{source.area}</strong> ({source.count})
                                                {Array.isArray(source.links) && source.links.length > 0 ? (
                                                    <div className="inspector-usage-links">
                                                        {source.links.map((link, idx) => (
                                                            <a key={`${source.area}-${idx}`} href={link.url} target="_blank" rel="noreferrer">
                                                                <span>{link.label}</span>
                                                                <ExternalLink size={12} aria-hidden="true" />
                                                            </a>
                                                        ))}
                                                    </div>
                                                ) : source.examples?.length ? ` · ${source.examples.slice(0, 2).join(', ')}` : null}
                                            </li>
                                        ))}
                                    </ul>
                                )
                            )}
                        </div>
                    </>}
                </aside>}
                    </div>
                    {dragging && <div className="drop-overlay"><UploadCloud size={36} /><strong>Drop files into {currentFolder.split('/').pop() || 'the library'}</strong><span>Multiple files · Images ≤20 MB · Other files ≤100 MB</span></div>}
                </div>
            </div>
            <MediaLibraryMenu request={contextMenu} items={menuItems} onClose={closeContextMenu} />
            {quickLookFile && (
                <MediaLibraryQuickLook
                    files={visibleFiles}
                    file={quickLookFile}
                    busy={busy}
                    isContainImage={isContainImage}
                    fileKind={fileKind}
                    formatBytes={formatBytes}
                    onSelect={(next) => {
                        setQuickLookKey(next.objectKey);
                        setSelectedKey(next.objectKey);
                        setSelectedFolder(null);
                        setCheckedFiles(new Map());
                    }}
                    onClose={() => setQuickLookKey('')}
                    onCopyLink={async () => {
                        try {
                            await navigator.clipboard.writeText(quickLookFile.publicUrl);
                            setNotice('Public link copied.');
                        } catch {
                            setError('Could not copy the link. Open the file and copy it from the browser.');
                        }
                    }}
                    onDownload={() => downloadFiles([quickLookFile])}
                />
            )}

            {newFolderOpen && <MediaLibraryDialog title="New folder" description={`Create inside ${currentFolder || 'the library root'}.`} busy={creatingFolder} onClose={() => { setError(''); setNewFolderOpen(false); }} onSubmit={createFolder}><label htmlFor="new-media-folder">Folder name</label><input id="new-media-folder" name="folderName" autoFocus required maxLength={100} value={newFolderName} onChange={(event) => setNewFolderName(event.target.value)} disabled={creatingFolder} placeholder="e.g. presentations" />{error && <p className="dialog-error" role="alert">{error}</p>}<div className="dialog-actions"><button type="button" className="secondary-button" disabled={creatingFolder} onClick={() => { setError(''); setNewFolderOpen(false); }}>Cancel</button><button type="submit" className="primary-button" disabled={creatingFolder || !newFolderName.trim()}>{creatingFolder ? 'Creating…' : 'Create folder'}</button></div></MediaLibraryDialog>}
            {renameItem && <MediaLibraryDialog title={renameItem.kind === 'folder' ? 'Rename folder' : 'Rename file'} description="Existing public links will continue to work." busy={busy} onClose={() => { setError(''); setRenameItem(null); }} onSubmit={submitRename}><label htmlFor="media-rename">{renameItem.kind === 'folder' ? 'Folder name' : 'File name'}</label><input id="media-rename" name="name" autoFocus required maxLength={renameItem.kind === 'folder' ? 100 : 255} value={renameValue} onChange={(event) => setRenameValue(event.target.value)} disabled={busy} />{error && <p className="dialog-error" role="alert">{error}</p>}<div className="dialog-actions"><button type="button" className="secondary-button" disabled={busy} onClick={() => { setError(''); setRenameItem(null); }}>Cancel</button><button type="submit" className="primary-button" disabled={busy || !renameValue.trim()}>{busy ? 'Renaming…' : 'Rename'}</button></div></MediaLibraryDialog>}
            {movePicker && <MediaLibraryDialog title="Move to folder" description={`Choose a destination for ${movePicker.folder ? `“${movePicker.folder.name}”` : `${movePicker.files.length} selected files`}.`} busy={busy} onClose={() => { setError(''); setMovePicker(null); }} onSubmit={submitMove}>
                <nav className="move-breadcrumbs" aria-label="Destination folder"><button type="button" disabled={busy} onClick={() => setMovePath('')}>Studio Drive</button>{makeBreadcrumbs(movePath).map((crumb) => <React.Fragment key={crumb.path}><ChevronRight size={13} /><button type="button" disabled={busy} onClick={() => setMovePath(crumb.path)}>{crumb.name}</button></React.Fragment>)}</nav>
                <div className="move-folder-list">{moveLoading ? <span><LoaderCircle size={17} className="is-spinning" />Loading folders…</span> : moveFolders.length ? moveFolders.map((folder) => <button type="button" key={folder.path} disabled={busy || (movePicker.folder && (folder.path === movePicker.folder.path || folder.path.startsWith(`${movePicker.folder.path}/`)))} onClick={() => setMovePath(folder.path)}><Folder size={19} /><span>{folder.name}</span><ChevronRight size={15} /></button>) : <p>No subfolders. You can move files into this folder.</p>}</div>
                {moveIntoSelf && <p className="dialog-error">Choose a destination outside the selected folder.</p>}{error && <p className="dialog-error" role="alert">{error}</p>}
                <div className="dialog-actions"><button type="button" className="secondary-button" disabled={busy} onClick={() => { setError(''); setMovePicker(null); }}>Cancel</button><button type="submit" className="primary-button" disabled={busy || moveLoading || moveIntoSelf}>{busy ? 'Moving…' : 'Move here'}</button></div>
            </MediaLibraryDialog>}
            {bulkAltConfirm && <MediaLibraryDialog
                title={`Generate alt text for ${bulkAltConfirm.items.length} ${bulkAltConfirm.items.length === 1 ? 'image' : 'images'}?`}
                description={bulkAltConfirm.totalSelected > 20
                    ? `Only the first 20 images with missing alt text will run in this batch (${bulkAltConfirm.totalSelected} selected). Uses your OpenRouter API key once per image.`
                    : 'Only selected images without alt text will be sent to OpenRouter. Existing manual descriptions are never overwritten.'}
                busy={bulkAltBusy}
                onClose={() => setBulkAltConfirm(null)}
                onSubmit={async (event) => {
                    event.preventDefault();
                    setBulkAltBusy(true);
                    const items = bulkAltConfirm.items;
                    setBulkAltConfirm(null);
                    try { await generateAltForFiles(items, { regenerate: false }); }
                    finally { setBulkAltBusy(false); }
                }}
            >
                <div className="dialog-actions">
                    <button type="button" className="secondary-button" disabled={bulkAltBusy} onClick={() => setBulkAltConfirm(null)}>Cancel</button>
                    <button type="submit" className="primary-button" disabled={bulkAltBusy}><Sparkles size={14} />Generate now</button>
                </div>
            </MediaLibraryDialog>}
            {trashConfirm && <MediaLibraryDialog
                title={trashConfirm.action === 'purge' ? 'Delete permanently?' : `Move ${trashConfirm.items.length === 1 ? 'file' : `${trashConfirm.items.length} files`} to Trash?`}
                description={trashConfirm.refWarning || (trashConfirm.action === 'purge' ? 'This removes the file and its optimized variants from Cloudflare R2 and Supabase.' : 'Files stay recoverable in Trash for 30 days. Published URLs continue to work during that window.')}
                busy={trashBusy}
                onClose={() => setTrashConfirm(null)}
                onSubmit={(event) => { event.preventDefault(); runTrashAction(trashConfirm); }}
            >
                <div className="dialog-actions">
                    <button type="button" className="secondary-button" disabled={trashBusy} onClick={() => setTrashConfirm(null)}>Cancel</button>
                    <button type="submit" className={`primary-button${trashConfirm.action === 'purge' ? ' is-danger-fill' : ''}`} disabled={trashBusy}>
                        {trashBusy ? 'Working…' : trashConfirm.action === 'purge' ? 'Delete forever' : (trashConfirm.allowReferenced ? 'Move to Trash anyway' : 'Move to Trash')}
                    </button>
                </div>
            </MediaLibraryDialog>}
        </section>
    );
}
