import React, { createContext, useContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Archive,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  GripVertical,
  LayoutGrid,
  LayoutList,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { isVideoMediaUrl } from "../../../lib/portfolio/schema";
import { getCachedAdminData, setCachedAdminData } from "../../../lib/admin/adminDataCache";
import { portfolioStudio } from "./projectStudio";
import PortfolioProjectInspector from "./PortfolioProjectInspector";
import "../../../styles/portfolio-admin.css";
import "./portfolio-projects-studio.css";

const StudioContext = createContext(portfolioStudio);

const PUBLIC_ORDER_CHANNEL = "portfolio-public-order";

const STATUS_TABS = [
  { id: "all", label: "All" },
  { id: "published", label: "Published" },
  { id: "draft", label: "Drafts" },
  { id: "wip", label: "In progress" },
  { id: "archived", label: "Archived" },
];

const SORT_OPTIONS = [
  { id: "manual", label: "Manual order" },
  { id: "updated", label: "Recently updated" },
  { id: "title", label: "Title A–Z" },
  { id: "year", label: "Newest year" },
];

const formatShortDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date);
};

const statusInfo = (status) => {
  switch (status) {
    case "published": return { label: "Published", className: "is-published" };
    case "wip": return { label: "In progress", className: "is-wip" };
    case "archived": return { label: "Archived", className: "is-archived" };
    default: return { label: "Draft", className: "is-draft" };
  }
};

function announcePublicOrder(ids) {
  try {
    window.localStorage.setItem(PUBLIC_ORDER_CHANNEL, JSON.stringify({ ids, updatedAt: Date.now() }));
    if ("BroadcastChannel" in window) {
      const channel = new BroadcastChannel(PUBLIC_ORDER_CHANNEL);
      channel.postMessage({ ids });
      channel.close();
    }
  } catch {
    // Persistence succeeded already; cross-tab refresh is a progressive enhancement.
  }
}

function ProjectThumb({ coverUrl, className = "ps-thumb" }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const videoRef = useRef(null);
  const isVideo = isVideoMediaUrl(coverUrl);

  useEffect(() => {
    if (!isVideo || !videoRef.current) return;
    const video = videoRef.current;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      video.pause();
      return;
    }
    video.muted = true;
    video.play().catch(() => {});
  }, [isVideo, coverUrl]);

  if (!coverUrl) return <div className={className}>No cover</div>;
  if (failedSrc === coverUrl) {
    return <div className={className} title="Cover media failed to load" aria-label="Cover media failed to load">Missing</div>;
  }
  if (isVideo) {
    return (
      <div className={className}>
        <video
          key={coverUrl}
          ref={videoRef}
          src={coverUrl}
          muted
          loop
          playsInline
          preload="metadata"
          draggable={false}
          aria-hidden="true"
          onError={() => setFailedSrc(coverUrl)}
        />
      </div>
    );
  }
  return (
    <div className={className}>
      <img src={coverUrl} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailedSrc(coverUrl)} />
    </div>
  );
}

function RowMenu({ project, isOpen, onToggle, onClose, onInspect, onArchive, onRestore }) {
  const studio = useContext(StudioContext);
  const menuRef = useRef(null);
  const title = project.draft?.title || "Untitled project";
  const isLive = project.status === "published" || project.status === "wip";

  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) onClose();
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  return (
    <div className="ps-menu-anchor" ref={menuRef}>
      <button
        type="button"
        className="ps-icon-btn"
        aria-label={`More actions for ${title}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={(event) => {
          event.stopPropagation();
          onToggle(project.id);
        }}
      >
        <MoreHorizontal size={18} strokeWidth={1.7} aria-hidden="true" />
      </button>
      {isOpen && (
        <div className="ps-popover-menu" role="menu" aria-label={`Actions for ${title}`}>
          <button
            type="button"
            role="menuitem"
            className="ps-menu-item"
            onClick={() => { onClose(); onInspect(project); }}
          >
            <SlidersHorizontal size={15} strokeWidth={1.7} aria-hidden="true" />
            Quick edit details
          </button>
          <a
            role="menuitem"
            className="ps-menu-item"
            href={`${studio.editorBase}/${project.slug || project.id}`}
            onClick={onClose}
          >
            <Pencil size={15} strokeWidth={1.7} aria-hidden="true" />
            Open full editor
          </a>
          {isLive && project.slug && (
            <a
              role="menuitem"
              className="ps-menu-item"
              href={studio.publicItemPath ? studio.publicItemPath(project.slug) : `${studio.publicBase}/${project.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
            >
              <ExternalLink size={15} strokeWidth={1.7} aria-hidden="true" />
              View live page
            </a>
          )}
          {project.status === "archived" ? (
            <>
              <hr className="ps-menu-sep" />
              <button
                type="button"
                role="menuitem"
                className="ps-menu-item"
                onClick={() => { onClose(); onRestore(project); }}
              >
                <SlidersHorizontal size={15} strokeWidth={1.7} aria-hidden="true" />
                Restore to draft
              </button>
            </>
          ) : (
            <>
              <hr className="ps-menu-sep" />
              <button
                type="button"
                role="menuitem"
                className="ps-menu-item is-danger"
                onClick={() => { onClose(); onArchive(project); }}
              >
                <Archive size={15} strokeWidth={1.7} aria-hidden="true" />
                Archive project
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ProjectRow({ project, disabled, isSelected, menuOpen, onToggleMenu, onCloseMenu, onSelect, onArchive, onRestore }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: project.id, disabled });
  const title = project.draft?.title || "Untitled project";
  const typeLabel = project.draft?.project_type || "—";
  const status = statusInfo(project.status);
  const updated = formatShortDate(project.draft?.updated_at || project.updated_at);

  return (
    <article
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
      }}
      className={`ps-row${isSelected ? " is-selected" : ""}${isDragging ? " is-dragging" : ""}`}
      aria-current={isSelected ? "true" : undefined}
      data-project-id={project.id}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="ps-drag-handle"
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label={`Reorder ${title}`}
        title={disabled ? "Switch to All and Manual order to reorder" : `Drag to reorder ${title}`}
      >
        <GripVertical size={17} strokeWidth={1.7} aria-hidden="true" />
      </button>

      <button type="button" className="ps-row-main" onClick={() => onSelect(project)}>
        <ProjectThumb coverUrl={project.draft?.cover_url} />
        <span className="ps-row-title">{title}</span>
      </button>

      <span className="ps-col-secondary">{typeLabel}</span>

      <span className={`ps-col-secondary ps-status ${status.className}`}>
        <span className="ps-status-dot" aria-hidden="true" />
        {status.label}
      </span>

      <span className="ps-col-secondary ps-col-date">{updated}</span>

      <RowMenu
        project={project}
        isOpen={menuOpen}
        onToggle={onToggleMenu}
        onClose={onCloseMenu}
        onInspect={onSelect}
        onArchive={onArchive}
        onRestore={onRestore}
      />
    </article>
  );
}

function ProjectCard({ project, disabled, isSelected, menuOpen, onToggleMenu, onCloseMenu, onSelect, onArchive, onRestore }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: project.id, disabled });
  const title = project.draft?.title || "Untitled project";
  const typeLabel = project.draft?.project_type || "";
  const status = statusInfo(project.status);
  const yearLabel = project.draft?.year_start || "";

  return (
    <article
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
      }}
      className={`ps-grid-card${isSelected ? " is-selected" : ""}${isDragging ? " is-dragging" : ""}`}
      aria-current={isSelected ? "true" : undefined}
      data-project-id={project.id}
    >
      {!disabled && (
        <button
          ref={setActivatorNodeRef}
          type="button"
          className="ps-drag-handle ps-grid-drag-handle"
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${title}`}
          title={`Drag to reorder ${title}`}
        >
          <GripVertical size={15} strokeWidth={1.7} aria-hidden="true" />
        </button>
      )}
      <button type="button" className="ps-grid-card-hit" onClick={() => onSelect(project)}>
        <ProjectThumb coverUrl={project.draft?.cover_url} className="ps-grid-thumb" />
      </button>
      <div className="ps-grid-body">
        <div className="ps-grid-head">
          <button type="button" className="ps-grid-title-btn" onClick={() => onSelect(project)} title={title}>
            <strong>{title}</strong>
          </button>
          <RowMenu
            project={project}
            isOpen={menuOpen}
            onToggle={onToggleMenu}
            onClose={onCloseMenu}
            onInspect={onSelect}
            onArchive={onArchive}
            onRestore={onRestore}
          />
        </div>
        <p className="ps-grid-type" title={typeLabel || undefined}>
          {typeLabel || "\u00A0"}
        </p>
        <div className="ps-grid-footer">
          <span className={`ps-status ${status.className}`}>
            <span className="ps-status-dot" aria-hidden="true" />
            {status.label}
          </span>
          {yearLabel ? (
            <span className="ps-grid-year">{yearLabel}</span>
          ) : (
            <span className="ps-grid-year">{formatShortDate(project.draft?.updated_at || project.updated_at)}</span>
          )}
        </div>
      </div>
    </article>
  );
}

export default function PortfolioAdminList({ embedded = false, studio = portfolioStudio }) {
  const { archivePortfolioProject, createPortfolioProject, listAdminProjects, reorderPortfolioProjects, updatePortfolioProjectIdentity } = studio.services;
  const cacheKey = `studio:${studio.listHref || studio.title}`;
  const cachedProjects = getCachedAdminData(cacheKey);
  const [projects, setProjects] = useState(() => cachedProjects || []);
  const [loading, setLoading] = useState(() => !cachedProjects);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sortBy, setSortBy] = useState("manual");
  const [viewMode, setViewMode] = useState("list");
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [inspectorDirty, setInspectorDirty] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [activeDragId, setActiveDragId] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const commitProjects = useCallback((updater) => {
    setProjects((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      setCachedAdminData(cacheKey, next);
      return next;
    });
  }, [cacheKey]);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const data = await listAdminProjects();
      commitProjects(data);
    } catch (err) {
      if (err.message === "ADMIN_AUTH_REQUIRED") {
        const next = studio.listHref;
        window.location.href = `/admin/login?next=${encodeURIComponent(next)}`;
      } else {
        setError(err.message || "Could not load portfolio projects.");
      }
    } finally {
      setLoading(false);
    }
  }, [studio, listAdminProjects, commitProjects]);

  useEffect(() => {
    load({ silent: Boolean(getCachedAdminData(cacheKey)) });
  }, [load, cacheKey]);

  const statusCounts = useMemo(() => {
    const counts = { all: projects.length, published: 0, draft: 0, wip: 0, archived: 0 };
    for (const item of projects) {
      if (item.status === "published") counts.published += 1;
      else if (item.status === "draft") counts.draft += 1;
      else if (item.status === "wip") counts.wip += 1;
      else if (item.status === "archived") counts.archived += 1;
    }
    return counts;
  }, [projects]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = projects.filter((project) => {
      if (status !== "all" && project.status !== status) return false;
      if (!needle) return true;
      const haystack = [
        project.draft?.title,
        project.draft?.one_line_description,
        project.draft?.project_type,
        project.slug,
        project.searchText,
      ].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(needle);
    });
    if (sortBy === "updated") {
      return [...list].sort((a, b) => new Date(b.draft?.updated_at || b.updated_at || 0) - new Date(a.draft?.updated_at || a.updated_at || 0));
    }
    if (sortBy === "title") {
      return [...list].sort((a, b) => String(a.draft?.title || "").localeCompare(String(b.draft?.title || "")));
    }
    if (sortBy === "year") {
      return [...list].sort((a, b) => (Number(b.draft?.year_start) || 0) - (Number(a.draft?.year_start) || 0));
    }
    return list;
  }, [projects, search, status, sortBy]);

  const orderingDisabled = Boolean(search.trim()) || status !== "all" || sortBy !== "manual";
  const selectedProject = useMemo(() => projects.find((item) => item.id === selectedId) || null, [projects, selectedId]);

  const confirmDiscardInspector = useCallback(() => {
    if (!inspectorDirty) return true;
    return window.confirm("You have unsaved changes in Project details. Discard them?");
  }, [inspectorDirty]);

  const selectProject = useCallback((project) => {
    if (project.id === selectedId) return;
    if (!confirmDiscardInspector()) return;
    setSelectedId(project.id);
    setInspectorDirty(false);
    setOpenMenuId(null);
  }, [selectedId, confirmDiscardInspector]);

  const closeInspector = useCallback(() => {
    if (!confirmDiscardInspector()) return;
    setSelectedId(null);
    setInspectorDirty(false);
  }, [confirmDiscardInspector]);

  useEffect(() => {
    if (!selectedId) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !openMenuId) {
        closeInspector();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId, openMenuId, closeInspector]);

  const onCreate = async () => {
    setCreating(true);
    setError("");
    try {
      const projectId = await createPortfolioProject(studio.untitledLabel || "Untitled project");
      const refreshed = await listAdminProjects();
      commitProjects(refreshed);
      setStatus("all");
      setSearch("");
      setSelectedId(projectId);
      setNotice("New draft created.");
    } catch (err) {
      setError(err.message || "Could not create project.");
    } finally {
      setCreating(false);
    }
  };

  const activeDragProject = useMemo(
    () => (activeDragId ? projects.find((item) => item.id === activeDragId) || null : null),
    [activeDragId, projects],
  );

  const onDragStart = ({ active }) => {
    setOpenMenuId(null);
    setActiveDragId(active.id);
    setNotice("");
    setError("");
  };

  const onDragCancel = () => {
    setActiveDragId(null);
  };

  const onDragEnd = async ({ active, over }) => {
    setActiveDragId(null);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (!over || active.id === over.id || orderingDisabled) return;
    const oldIndex = projects.findIndex((item) => item.id === active.id);
    const newIndex = projects.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(projects, oldIndex, newIndex);
    commitProjects(next);
    try {
      const ids = next.map((item) => item.id);
      await reorderPortfolioProjects(ids);
      if (studio === portfolioStudio) announcePublicOrder(ids);
      else studio.announceOrder?.(ids);
    } catch (err) {
      setError(err.message || "Ordering failed.");
      await load();
    }
  };

  const handleArchive = async (project) => {
    const title = project.draft?.title || "this project";
    if (!window.confirm(`Archive “${title}”? Published revisions remain recoverable.`)) return;
    try {
      await archivePortfolioProject(project.id);
      commitProjects((items) => items.map((item) => (item.id === project.id ? { ...item, status: "archived" } : item)));
      setNotice(`Archived “${title}”.`);
    } catch (err) {
      setError(err.message || "Archive failed.");
    }
  };

  const handleRestore = async (project) => {
    const title = project.draft?.title || "this project";
    try {
      await updatePortfolioProjectIdentity(project.id, { status: "draft" });
      commitProjects((items) => items.map((item) => (item.id === project.id ? { ...item, status: "draft" } : item)));
      setNotice(`Restored “${title}” to drafts.`);
    } catch (err) {
      setError(err.message || "Restore failed.");
    }
  };

  const handleProjectUpdated = useCallback((patch) => {
    commitProjects((items) => items.map((item) => {
      if (item.id !== patch.id) return item;
      return {
        ...item,
        ...(patch.slug !== undefined ? { slug: patch.slug } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.published_at !== undefined ? { published_at: patch.published_at } : {}),
        ...(patch.updated_at !== undefined ? { updated_at: patch.updated_at } : {}),
        draft: {
          ...item.draft,
          ...(patch.draft || {}),
          ...(patch.updated_at !== undefined ? { updated_at: patch.updated_at } : {}),
        },
      };
    }));
  }, [commitProjects]);

  return (
    <StudioContext.Provider value={studio}>
    <div
      className={`projects-studio${selectedProject ? " has-inspector" : ""}`}
      aria-labelledby="portfolio-projects-title"
    >
      <section className="ps-list-pane">
        <header className="ps-list-header">
          <div className="ps-heading-group">
            <h1 id="portfolio-projects-title">{studio.title}</h1>
            {!loading && <span className="ps-count">{projects.length}</span>}
          </div>
          <div className="ps-header-actions">
            <a className="ps-text-link" href={studio.publicBase} target="_blank" rel="noopener noreferrer">
              View {studio.publicLabel}
              <ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
            </a>
            <button type="button" className="ps-primary-btn" onClick={onCreate} disabled={creating}>
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              {creating ? "Creating…" : studio.createLabel || "New project"}
            </button>
          </div>
        </header>

        <nav className="ps-underline-tabs" role="tablist" aria-label="Filter projects by status">
          {(studio.statusTabs || STATUS_TABS).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={status === tab.id}
              className={`ps-tab${status === tab.id ? " is-active" : ""}`}
              onClick={() => setStatus(tab.id)}
            >
              <span>{tab.label}</span>
              {tab.id !== "all" && statusCounts[tab.id] > 0 && (
                <span className="ps-tab-count">{statusCounts[tab.id]}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="ps-toolbar">
          <label className="ps-search">
            <Search size={16} strokeWidth={1.7} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search projects"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search projects"
            />
            {search && (
              <button
                type="button"
                className="ps-search-clear"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={14} strokeWidth={1.8} aria-hidden="true" />
              </button>
            )}
          </label>

          <div className="ps-toolbar-controls">
            <div className="ps-select-wrap">
              <select
                aria-label="Sort projects"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                {(studio.sortOptions || SORT_OPTIONS).map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
              <ChevronDown size={15} strokeWidth={1.7} className="ps-select-chevron" aria-hidden="true" />
            </div>

            <div className="ps-view-toggle" role="group" aria-label="View mode">
              <button
                type="button"
                className={viewMode === "list" ? "is-active" : ""}
                aria-pressed={viewMode === "list"}
                aria-label="List view"
                onClick={() => setViewMode("list")}
              >
                <LayoutList size={16} strokeWidth={1.7} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={viewMode === "grid" ? "is-active" : ""}
                aria-pressed={viewMode === "grid"}
                aria-label="Grid view"
                onClick={() => setViewMode("grid")}
              >
                <LayoutGrid size={16} strokeWidth={1.7} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {orderingDisabled && !loading && (
          <p className="ps-inline-note">Switch to All and Manual order to drag-reorder the public {studio.publicLabel} grid.</p>
        )}

        {error && (
          <div className="ps-banner is-error" role="alert">
            <span>{error}</span>
            <button type="button" className="ps-icon-btn" onClick={() => setError("")} aria-label="Dismiss error">
              <X size={14} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        )}

        {notice && (
          <div className="ps-banner is-success" role="status" aria-live="polite">
            <span>{notice}</span>
            <button type="button" className="ps-icon-btn" onClick={() => setNotice("")} aria-label="Dismiss notice">
              <X size={14} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="ps-results-scroll" aria-live="polite">
          {loading ? (
            <div className="ps-empty">
              <LoaderCircle size={20} strokeWidth={1.7} className="is-spinning" aria-hidden="true" />
              <span>Loading projects…</span>
            </div>
          ) : !filtered.length ? (
            <div className="ps-empty">
              <strong>No {studio.title.toLowerCase()} match this view</strong>
              <span>Try clearing your search or switching status tabs.</span>
            </div>
          ) : viewMode === "list" ? (
            <>
              <div className="ps-table-head" aria-hidden="true">
                <span className="ps-head-project">{studio.itemLabel || (studio.singularLabel ? `${studio.singularLabel.charAt(0).toUpperCase()}${studio.singularLabel.slice(1)}` : "Project")}</span>
                <span className="ps-col-secondary">{studio.typeLabel || "Type"}</span>
                <span className="ps-col-secondary">Status</span>
                <span className="ps-col-secondary">Updated</span>
              </div>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragStart={onDragStart}
                onDragCancel={onDragCancel}
                onDragEnd={onDragEnd}
              >
                <SortableContext items={filtered.map((item) => item.id)} strategy={verticalListSortingStrategy}>
                  <div className={`ps-rows${activeDragId ? " is-reordering" : ""}`}>
                    {filtered.map((project) => (
                      <ProjectRow
                        key={project.id}
                        project={project}
                        disabled={orderingDisabled}
                        isSelected={selectedId === project.id}
                        menuOpen={openMenuId === project.id}
                        onToggleMenu={(id) => setOpenMenuId((cur) => (cur === id ? null : id))}
                        onCloseMenu={() => setOpenMenuId(null)}
                        onSelect={selectProject}
                        onArchive={handleArchive}
                        onRestore={handleRestore}
                      />
                    ))}
                  </div>
                </SortableContext>
                <DragOverlay adjustScale={false}>
                  {activeDragProject ? (
                    <div className="ps-drag-overlay-row">
                      <span className="ps-drag-handle is-overlay" aria-hidden="true">
                        <GripVertical size={17} strokeWidth={1.7} />
                      </span>
                      <ProjectThumb coverUrl={activeDragProject.draft?.cover_url} />
                      <span className="ps-row-title">{activeDragProject.draft?.title || "Untitled project"}</span>
                    </div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            </>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={onDragStart}
              onDragCancel={onDragCancel}
              onDragEnd={onDragEnd}
            >
              <SortableContext items={filtered.map((item) => item.id)} strategy={rectSortingStrategy}>
                <div className={`ps-grid${activeDragId ? " is-reordering" : ""}`}>
                  {filtered.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      disabled={orderingDisabled}
                      isSelected={selectedId === project.id}
                      menuOpen={openMenuId === project.id}
                      onToggleMenu={(id) => setOpenMenuId((cur) => (cur === id ? null : id))}
                      onCloseMenu={() => setOpenMenuId(null)}
                      onSelect={selectProject}
                      onArchive={handleArchive}
                      onRestore={handleRestore}
                    />
                  ))}
                </div>
              </SortableContext>
              <DragOverlay adjustScale={false}>
                {activeDragProject ? (
                  <div className="ps-drag-overlay-card">
                    <ProjectThumb coverUrl={activeDragProject.draft?.cover_url} className="ps-grid-thumb" />
                    <div className="ps-grid-meta">
                      <strong>{activeDragProject.draft?.title || "Untitled project"}</strong>
                    </div>
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}
        </div>
      </section>

      {selectedProject && (
        <PortfolioProjectInspector
          studio={studio}
          summaryProject={selectedProject}
          onClose={closeInspector}
          onProjectUpdated={handleProjectUpdated}
          onArchiveProject={handleArchive}
          onDirtyChange={setInspectorDirty}
        />
      )}
    </div>
    </StudioContext.Provider>
  );
}
