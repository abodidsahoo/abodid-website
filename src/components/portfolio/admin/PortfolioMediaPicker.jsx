import { mediaKind } from "../../../lib/media/uploadPolicy";
import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Clock,
  Folder,
  FolderOpen,
  Grid2X2,
  Home,
  Image as ImageIcon,
  LayoutList,
  LoaderCircle,
  PanelLeft,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  browsePortfolioMediaFolder,
  clearPortfolioMediaCache,
  fetchMediaLibrarySearchIndex,
  fetchMediaLibraryTree,
} from "../../../lib/portfolio/services";
import { buildSearchEntry, matchesSearchEntry } from "../../../lib/media/libraryView";
import "./portfolio-media-picker.css";

const ROOT_FOLDER = "";
const PAGE_SIZE = 120;
const isVariantFolderPath = (path) => /^(?:photos\/)?variants(?:\/|$)/i.test(path || "");

const breadcrumbsFor = (folderPath) => {
  const parts = folderPath.split("/").filter(Boolean);
  return parts.map((name, index) => ({
    name,
    path: parts.slice(0, index + 1).join("/"),
  }));
};

const ancestorsOf = (path) => path
  .split("/")
  .filter(Boolean)
  .map((_, index, parts) => parts.slice(0, index + 1).join("/"));

const isContainImageAsset = (asset) => {
  const mime = (asset?.mimeType || "").toLowerCase();
  const key = (asset?.objectKey || asset?.originalFilename || "").toLowerCase();
  return /^image\/(png|svg\+xml|gif|x-icon|vnd\.microsoft\.icon)$/.test(mime)
    || /\.(png|svg|gif|ico)(?:[?#]|$)/.test(key);
};

const isVideoAsset = (asset) =>
  asset?.mimeType?.startsWith("video/")
  || /\.(mp4|webm|mov)(?:[?#]|$)/i.test(asset?.originalFilename || asset?.objectKey || asset?.publicUrl || "");

const formatBytes = (value) => {
  const bytes = Number(value || 0);
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
};

const assetBadge = (asset, allowUncatalogued) => {
  if (isVideoAsset(asset)) return { label: "Video", tone: "neutral" };
  if (asset.mimeType === "image/gif" || /\.gif(?:[?#]|$)/i.test(asset.originalFilename || "")) return { label: "GIF", tone: "neutral" };
  if (asset.processingStatus === "failed") return { label: "Failed", tone: "danger" };
  if (asset.catalogued && ["uploaded", "processing"].includes(asset.processingStatus)) return { label: "Processing", tone: "warning" };
  if (!asset.catalogued && allowUncatalogued) return { label: "Uncatalogued", tone: "warning" };
  return null;
};

function PickerThumbnail({ asset, eager = false, children }) {
  const preview = asset.variants?.["800"]?.url || asset.originalUrl || asset.publicUrl;
  const fallbackUrl = asset.originalUrl && asset.originalUrl !== preview ? asset.originalUrl : "";
  const isVideo = isVideoAsset(asset);
  const [loadState, setLoadState] = useState({ src: preview, stage: 0 });
  const stage = loadState.src === preview ? loadState.stage : 0;
  const activeSrc = stage === 0 ? preview : stage === 1 ? fallbackUrl : "";
  const failed = !isVideo && !activeSrc;
  const contain = !isVideo && !failed && isContainImageAsset(asset);

  return (
    <span className={`pmp-thumb${contain ? " is-contain" : ""}`}>
      {["audio", "document"].includes(mediaKind(asset)) ? (
        <span>{mediaKind(asset) === "audio" ? "Audio" : "File"}</span>
      ) : isVideo ? (
        <video src={preview} muted playsInline preload="metadata" />
      ) : failed ? (
        <ImageIcon size={22} strokeWidth={1.7} aria-hidden="true" />
      ) : (
        <img
          src={activeSrc}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onError={() => {
            const nextStage = stage === 0 && fallbackUrl ? 1 : 2;
            setLoadState({ src: preview, stage: nextStage });
          }}
        />
      )}
      {children}
    </span>
  );
}

export default function PortfolioMediaPicker({
  open,
  multiple = false,
  renderTools,
  pending = false,
  gifOnly = false,
  mediaTypes = "visual",
  allowUncatalogued = false,
  onClose,
  onSelect,
}) {
  const [treeNodes, setTreeNodes] = useState([]);
  const [expandedPaths, setExpandedPaths] = useState(() => new Set(["photos", "photos/originals"]));
  const [currentFolder, setCurrentFolder] = useState(ROOT_FOLDER);
  const [recentView, setRecentView] = useState(false);
  const [mobileFoldersOpen, setMobileFoldersOpen] = useState(false);

  const [folderFiles, setFolderFiles] = useState([]);
  const [subfolders, setSubfolders] = useState([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [searchIndex, setSearchIndex] = useState(null);
  const [indexLoading, setIndexLoading] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [sortBy, setSortBy] = useState("date-desc");
  const [viewMode, setViewMode] = useState("grid");
  const [showUncatalogued, setShowUncatalogued] = useState(allowUncatalogued);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [selectedAssets, setSelectedAssets] = useState([]);
  const [refreshTick, setRefreshTick] = useState(0);

  const wasOpen = useRef(false);
  const triggerRef = useRef(null);
  const searchInputRef = useRef(null);
  const scrollRef = useRef(null);
  const searchEntryCache = useRef(new WeakMap());

  // Reset & capture opener focus whenever the dialog opens.
  useEffect(() => {
    if (open && !wasOpen.current) {
      triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setCurrentFolder(ROOT_FOLDER);
      setRecentView(false);
      setQuery("");
      setSelectedAssets([]);
      setShowUncatalogued(allowUncatalogued);
      setVisibleLimit(PAGE_SIZE);
      setMobileFoldersOpen(false);
      requestAnimationFrame(() => searchInputRef.current?.focus());
    } else if (!open && wasOpen.current) {
      triggerRef.current?.focus?.();
    }
    wasOpen.current = open;
  }, [open, allowUncatalogued]);

  // Load cached folder tree immediately when opened.
  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    const controller = new AbortController();
    fetchMediaLibraryTree({ refresh: refreshTick > 0, signal: controller.signal })
      .then((data) => {
        if (!active) return;
        const nodes = (data?.nodes || []).filter((node) => !isVariantFolderPath(node.path));
        setTreeNodes(nodes);
      })
      .catch(() => {
        // Tree is progressive enhancement; main folder listing still works.
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, refreshTick]);

  // Lazy-load global search/recent index once (0ms subsequent searches).
  useEffect(() => {
    if (!open) return undefined;
    if (searchIndex && refreshTick === 0) return undefined;
    let active = true;
    const controller = new AbortController();
    setIndexLoading(true);
    fetchMediaLibrarySearchIndex({ refresh: refreshTick > 0, signal: controller.signal })
      .then((data) => {
        if (!active) return;
        setSearchIndex(data.files || []);
      })
      .catch(() => {
        // Folder browse remains fully usable if search index fails.
      })
      .finally(() => {
        if (active) setIndexLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, refreshTick]);

  // Browse current folder using the fast cached catalogued endpoint.
  useEffect(() => {
    if (!open || recentView) return undefined;
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    browsePortfolioMediaFolder(currentFolder, { refresh: refreshTick > 0, signal: controller.signal, imagesOnly: mediaTypes !== "all" })
      .then((result) => {
        if (!active) return;
        setFolderFiles(result.files || []);
        setSubfolders((result.folders || []).filter((folder) => !isVariantFolderPath(folder.path)));
        setTruncated(Boolean(result.truncated));
      })
      .catch((loadError) => {
        if (!active || loadError.name === "AbortError") return;
        setError(loadError.message || "Could not load the Media Library.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, currentFolder, recentView, refreshTick, mediaTypes]);

  // Keyboard shortcuts: Escape closes, / focuses search.
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "/" && document.activeElement !== searchInputRef.current) {
        const tag = document.activeElement?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
          event.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const treeByParent = useMemo(() => {
    const map = new Map();
    for (const node of treeNodes) {
      const parent = node.parent || "";
      if (!map.has(parent)) map.set(parent, []);
      map.get(parent).push(node);
    }
    return map;
  }, [treeNodes]);

  const treeByPath = useMemo(() => new Map(treeNodes.map((node) => [node.path, node])), [treeNodes]);

  const navigateTo = useCallback((folderPath, { recent = false } = {}) => {
    setRecentView(recent);
    setCurrentFolder(recent ? ROOT_FOLDER : folderPath);
    setVisibleLimit(PAGE_SIZE);
    setMobileFoldersOpen(false);
    if (!recent && folderPath) {
      setExpandedPaths((prev) => {
        const next = new Set(prev);
        for (const ancestor of ancestorsOf(folderPath)) next.add(ancestor);
        return next;
      });
    }
    scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const toggleExpand = useCallback((path) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const normalizedQuery = deferredQuery.trim();
  const isGlobalSearch = Boolean(normalizedQuery && searchIndex);

  const sourcePool = useMemo(() => {
    if (isGlobalSearch) {
      return searchIndex.filter((asset) => !isVariantFolderPath(asset.folderPath));
    }
    if (recentView) {
      return (searchIndex || []).filter((asset) => !isVariantFolderPath(asset.folderPath));
    }
    return folderFiles.filter((asset) => !isVariantFolderPath(asset.folderPath));
  }, [isGlobalSearch, recentView, searchIndex, folderFiles]);

  const uncataloguedCountInView = useMemo(
    () => sourcePool.filter((asset) => !asset.catalogued).length,
    [sourcePool],
  );

  const visibleFolders = useMemo(() => {
    if (recentView || isGlobalSearch) return [];
    const needle = normalizedQuery.toLowerCase();
    return subfolders
      .filter((folder) => !needle || folder.name.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }, [subfolders, recentView, isGlobalSearch, normalizedQuery]);

  const visibleAssets = useMemo(() => {
    const filtered = sourcePool.filter((asset) => {
      if (mediaTypes === "images" && mediaKind(asset) !== "image") return false;
      if (mediaTypes === "visual" && !["image", "video"].includes(mediaKind(asset))) return false;
      if (gifOnly && !(asset.mimeType === "image/gif" || /\.gif(?:[?#]|$)/i.test(asset.publicUrl || asset.originalFilename || ""))) return false;
      if (!asset.catalogued && !allowUncatalogued && !showUncatalogued) return false;
      if (!normalizedQuery) return true;
      let entry = searchEntryCache.current.get(asset);
      if (!entry) {
        entry = buildSearchEntry(`${asset.originalFilename || ""} ${asset.folderPath || ""} ${asset.altText || ""} ${asset.objectKey || ""}`);
        searchEntryCache.current.set(asset, entry);
      }
      return matchesSearchEntry(entry, normalizedQuery);
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy.startsWith("name")) {
        const cmp = (a.originalFilename || a.objectKey || "").localeCompare(b.originalFilename || b.objectKey || "", undefined, { numeric: true });
        return sortBy.endsWith("desc") ? -cmp : cmp;
      }
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime() || 0;
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime() || 0;
      if (timeA !== timeB) return sortBy === "date-asc" ? timeA - timeB : timeB - timeA;
      return (a.originalFilename || "").localeCompare(b.originalFilename || "", undefined, { numeric: true });
    });
    return sorted;
  }, [mediaTypes, sourcePool, gifOnly, allowUncatalogued, showUncatalogued, normalizedQuery, sortBy]);

  if (!open) return null;

  const itemNoun = mediaTypes === "all" ? "file" : "image";
  const slicedAssets = visibleAssets.slice(0, visibleLimit);
  const breadcrumbs = breadcrumbsFor(currentFolder);
  const heading = isGlobalSearch
    ? `Results for “${normalizedQuery}”`
    : recentView
      ? "Recent uploads"
      : breadcrumbs.length
        ? breadcrumbs[breadcrumbs.length - 1].name
        : "All media";

  const selectionIndex = (asset) => selectedAssets.findIndex((item) => item.objectKey === asset.objectKey);
  const canSelect = (asset) => !pending && Boolean(asset.catalogued || allowUncatalogued);

  const toggleAsset = (asset) => {
    if (!canSelect(asset)) return;
    if (!multiple) {
      setSelectedAssets([asset]);
      return;
    }
    setSelectedAssets((current) => {
      const exists = current.some((item) => item.objectKey === asset.objectKey);
      return exists ? current.filter((item) => item.objectKey !== asset.objectKey) : [...current, asset];
    });
  };

  const confirmSelection = () => {
    if (pending || !selectedAssets.length) return;
    onSelect(multiple ? selectedAssets : selectedAssets[0]);
    onClose();
  };

  const handleRefresh = () => {
    clearPortfolioMediaCache();
    setRefreshTick((n) => n + 1);
  };

  const renderTreeNodes = (nodes, depth = 0) => nodes.map((node) => {
    const children = (treeByParent.get(node.path) || []).filter((child) => !isVariantFolderPath(child.path));
    const hasChildren = children.length > 0;
    const isExpanded = expandedPaths.has(node.path);
    const isActive = !recentView && currentFolder === node.path;
    return (
      <Fragment key={node.path}>
        <div className={`pmp-tree-row${isActive ? " is-active" : ""}`} style={{ "--pmp-depth": depth }}>
          {hasChildren ? (
            <button
              type="button"
              className="pmp-tree-expander"
              aria-label={`${isExpanded ? "Collapse" : "Expand"} ${node.name}`}
              aria-expanded={isExpanded}
              onClick={() => toggleExpand(node.path)}
            >
              <ChevronRight size={13} strokeWidth={1.7} className={isExpanded ? "is-expanded" : ""} aria-hidden="true" />
            </button>
          ) : (
            <span className="pmp-tree-expander is-spacer" aria-hidden="true" />
          )}
          <button
            type="button"
            className="pmp-nav-btn"
            aria-current={isActive ? "page" : undefined}
            onClick={() => navigateTo(node.path)}
          >
            {isActive ? <FolderOpen size={15} strokeWidth={1.7} aria-hidden="true" /> : <Folder size={15} strokeWidth={1.7} aria-hidden="true" />}
            <span>{node.name}</span>
            {node.totalFileCount > 0 && <span className="pmp-nav-count">{node.totalFileCount}</span>}
          </button>
        </div>
        {hasChildren && isExpanded && renderTreeNodes(children, depth + 1)}
      </Fragment>
    );
  });

  const busyLoading = (recentView && indexLoading && !searchIndex) || (!recentView && loading && !folderFiles.length && !subfolders.length);

  return (
    <div className="pmp-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="pmp-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pmp-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="pmp-header">
          <button
            type="button"
            className="pmp-icon-btn pmp-mobile-folders-btn"
            aria-label="Toggle folders"
            aria-expanded={mobileFoldersOpen}
            onClick={() => setMobileFoldersOpen((v) => !v)}
          >
            <PanelLeft size={18} strokeWidth={1.7} aria-hidden="true" />
          </button>
          <div className="pmp-header-title">
            <h2 id="pmp-dialog-title">{mediaTypes === "all" ? "Choose media" : multiple ? "Choose images" : "Choose from Media Library"}</h2>
            <p>{multiple ? "Selection order sets display order" : mediaTypes === "all" ? "Select a file to insert" : "Select an image to insert"}</p>
          </div>
          <label className="pmp-search">
            <Search size={16} strokeWidth={1.7} aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setVisibleLimit(PAGE_SIZE);
              }}
              placeholder={searchIndex ? "Search all folders…" : "Search this folder…"}
              aria-label="Search Media Library"
            />
            {query ? (
              <button type="button" className="pmp-icon-btn" onClick={() => setQuery("")} aria-label="Clear search">
                <X size={14} strokeWidth={1.7} aria-hidden="true" />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </label>
          <button type="button" className="pmp-icon-btn" onClick={handleRefresh} aria-label="Refresh Media Library" title="Refresh">
            <RefreshCw size={16} strokeWidth={1.7} className={loading || indexLoading ? "is-spinning" : ""} aria-hidden="true" />
          </button>
          <button type="button" className="pmp-icon-btn" onClick={onClose} aria-label="Close Media Library">
            <X size={18} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </header>

        <div className="pmp-body">
          <aside className={`pmp-sidebar${mobileFoldersOpen ? " is-open-mobile" : ""}`} aria-label="Media folders">
            <button
              type="button"
              className={`pmp-nav-btn${!recentView && !currentFolder ? " is-active" : ""}`}
              aria-current={!recentView && !currentFolder ? "page" : undefined}
              onClick={() => navigateTo(ROOT_FOLDER)}
            >
              <Home size={15} strokeWidth={1.7} aria-hidden="true" />
              <span>All media</span>
              {searchIndex && <span className="pmp-nav-count">{searchIndex.length}</span>}
            </button>
            <button
              type="button"
              className={`pmp-nav-btn${recentView ? " is-active" : ""}`}
              aria-current={recentView ? "page" : undefined}
              onClick={() => navigateTo(ROOT_FOLDER, { recent: true })}
            >
              <Clock size={15} strokeWidth={1.7} aria-hidden="true" />
              <span>Recent</span>
            </button>
            <div className="pmp-sidebar-divider">Folders</div>
            <div className="pmp-tree-scroll">
              {renderTreeNodes(treeByParent.get("") || [])}
            </div>
          </aside>

          <div className="pmp-main">
            <div className="pmp-toolbar">
              <div className="pmp-heading-stack">
                {!recentView && !isGlobalSearch && (
                  <nav className="pmp-breadcrumbs" aria-label="Folder breadcrumbs">
                    <button type="button" onClick={() => navigateTo(ROOT_FOLDER)} disabled={!currentFolder}>All media</button>
                    {breadcrumbs.map((crumb) => (
                      <Fragment key={crumb.path}>
                        <ChevronRight size={12} strokeWidth={1.7} aria-hidden="true" />
                        <button type="button" onClick={() => navigateTo(crumb.path)} disabled={crumb.path === currentFolder}>
                          {crumb.name}
                        </button>
                      </Fragment>
                    ))}
                  </nav>
                )}
                <div className="pmp-title-line">
                  <h3>{heading}</h3>
                  <span>
                    {visibleAssets.length} {visibleAssets.length === 1 ? "item" : "items"}
                    {truncated ? " · truncated" : ""}
                  </span>
                </div>
              </div>

              <div className="pmp-controls">
                {!allowUncatalogued && uncataloguedCountInView > 0 && (
                  <span className="pmp-chip-toggle" title="Generated variants and uncatalogued raw files are hidden to keep your library clean">
                    {uncataloguedCountInView} uncatalogued hidden
                  </span>
                )}
                <select
                  className="pmp-sort-select"
                  aria-label="Sort media"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                >
                  <option value="date-desc">Newest</option>
                  <option value="date-asc">Oldest</option>
                  <option value="name-asc">Name A–Z</option>
                  <option value="name-desc">Name Z–A</option>
                </select>
                <div className="pmp-view-toggle" role="group" aria-label="View mode">
                  <button
                    type="button"
                    className={viewMode === "grid" ? "is-active" : ""}
                    aria-pressed={viewMode === "grid"}
                    aria-label="Grid view"
                    onClick={() => setViewMode("grid")}
                  >
                    <Grid2X2 size={15} strokeWidth={1.7} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={viewMode === "list" ? "is-active" : ""}
                    aria-pressed={viewMode === "list"}
                    aria-label="List view"
                    onClick={() => setViewMode("list")}
                  >
                    <LayoutList size={15} strokeWidth={1.7} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {renderTools?.({
              folder: recentView || isGlobalSearch ? "" : currentFolder,
              openFolder: (path) => { setQuery(""); navigateTo(path); },
              selected: selectedAssets,
              setSelected: setSelectedAssets,
              refresh: handleRefresh,
            })}
            {error && <div className="pmp-error" role="alert">{error}</div>}

            <div className="pmp-scroll" ref={scrollRef}>
              {busyLoading ? (
                <div className="pmp-state">
                  <LoaderCircle size={22} strokeWidth={1.7} className="is-spinning" aria-hidden="true" />
                  <span>Loading {recentView ? "recent uploads" : heading}…</span>
                </div>
              ) : (
                <>
                  {visibleFolders.length > 0 && (
                    <section className="pmp-folders-section" aria-label="Subfolders">
                      <p className="pmp-section-label">Folders</p>
                      <div className="pmp-folder-grid">
                        {visibleFolders.map((folder) => {
                          const meta = treeByPath.get(folder.path);
                          const countText = meta?.totalFileCount > 0
                            ? `${meta.totalFileCount} ${meta.totalFileCount === 1 ? "file" : "files"}`
                            : "Folder";
                          return (
                            <button
                              key={folder.path}
                              type="button"
                              className="pmp-folder-card"
                              onClick={() => {
                                setQuery("");
                                navigateTo(folder.path);
                              }}
                            >
                              <Folder size={18} strokeWidth={1.7} aria-hidden="true" />
                              <span className="pmp-folder-copy">
                                <strong title={folder.name}>{folder.name}</strong>
                                <small>{countText}</small>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {slicedAssets.length > 0 && (
                    <section aria-label="Media files">
                      {visibleFolders.length > 0 && <p className="pmp-section-label">{mediaTypes === "all" ? "Files" : "Images"}</p>}
                      {viewMode === "grid" ? (
                        <div className="pmp-asset-grid">
                          {slicedAssets.map((asset, index) => {
                            const selectedIdx = selectionIndex(asset);
                            const badge = assetBadge(asset, allowUncatalogued || showUncatalogued);
                            const dims = asset.width && asset.height ? `${asset.width}×${asset.height}` : formatBytes(asset.fileSize);
                            return (
                              <button
                                key={asset.objectKey}
                                type="button"
                                className={`pmp-asset-card${selectedIdx >= 0 ? " is-selected" : ""}${index >= 12 ? " is-deferred" : ""}`}
                                disabled={!canSelect(asset)}
                                aria-pressed={selectedIdx >= 0}
                                onClick={() => toggleAsset(asset)}
                                onDoubleClick={() => {
                                  if (!multiple && canSelect(asset)) {
                                    onSelect(asset);
                                    onClose();
                                  }
                                }}
                              >
                                <PickerThumbnail asset={asset} eager={index < 8}>
                                  {selectedIdx >= 0 && (
                                    <span className="pmp-check-badge">
                                      {multiple ? selectedIdx + 1 : <Check size={14} strokeWidth={2.2} aria-hidden="true" />}
                                    </span>
                                  )}
                                </PickerThumbnail>
                                <span className="pmp-card-meta">
                                  <strong title={asset.originalFilename}>{asset.originalFilename}</strong>
                                  <span className="pmp-card-sub">
                                    <small title={asset.folderPath}>{isGlobalSearch || recentView ? (asset.folderPath || "Root") : dims || (mediaTypes === "all" ? "File" : "Image")}</small>
                                    {badge && <em className={`pmp-pill${badge.tone === "warning" ? " is-warning" : badge.tone === "danger" ? " is-danger" : ""}`}>{badge.label}</em>}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="pmp-asset-list">
                          {slicedAssets.map((asset) => {
                            const selectedIdx = selectionIndex(asset);
                            const dims = asset.width && asset.height ? `${asset.width}×${asset.height}` : "—";
                            return (
                              <button
                                key={asset.objectKey}
                                type="button"
                                className={`pmp-list-row${selectedIdx >= 0 ? " is-selected" : ""}`}
                                disabled={!canSelect(asset)}
                                aria-pressed={selectedIdx >= 0}
                                onClick={() => toggleAsset(asset)}
                                onDoubleClick={() => {
                                  if (!multiple && canSelect(asset)) {
                                    onSelect(asset);
                                    onClose();
                                  }
                                }}
                              >
                                <PickerThumbnail asset={asset} />
                                <span className="pmp-list-name">
                                  <strong>{asset.originalFilename}</strong>
                                  <small>{asset.folderPath || "All media"}</small>
                                </span>
                                <span className="pmp-list-cell">{dims}</span>
                                <span className="pmp-list-cell">{formatBytes(asset.fileSize) || "—"}</span>
                                <span className="pmp-list-cell">
                                  {selectedIdx >= 0 && (
                                    <span className="pmp-list-check">
                                      {multiple ? selectedIdx + 1 : <Check size={12} strokeWidth={2.4} aria-hidden="true" />}
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {visibleAssets.length > visibleLimit && (
                        <div className="pmp-load-more">
                          <button
                            type="button"
                            className="pmp-secondary-btn"
                            onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                          >
                            Show more ({visibleAssets.length - visibleLimit} remaining)
                          </button>
                        </div>
                      )}
                    </section>
                  )}

                  {!visibleFolders.length && !slicedAssets.length && (
                    <div className="pmp-state">
                      <ImageIcon size={28} strokeWidth={1.5} aria-hidden="true" />
                      <span>{normalizedQuery ? `No media matching “${normalizedQuery}”.` : "No catalogued media in this folder."}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <footer className="pmp-footer">
          <span className="pmp-footer-summary">
            {selectedAssets.length > 0
              ? `${selectedAssets.length} ${itemNoun}${selectedAssets.length === 1 ? "" : "s"} selected${multiple ? " · ordered as picked" : ""}`
              : `${visibleFolders.length} ${visibleFolders.length === 1 ? "folder" : "folders"} · ${visibleAssets.length} ${visibleAssets.length === 1 ? "item" : "items"}`}
          </span>
          <div className="pmp-footer-actions">
            <button type="button" className="pmp-secondary-btn" onClick={onClose}>Cancel</button>
            <button type="button" className="pmp-primary-btn" disabled={pending || !selectedAssets.length} onClick={confirmSelection}>
              {multiple
                ? `Use ${selectedAssets.length || "selected"} ${itemNoun}${selectedAssets.length === 1 ? "" : "s"}`
                : mediaTypes === "all" ? "Use selected file" : "Use selected image"}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
