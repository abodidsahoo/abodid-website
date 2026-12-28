import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Folder, FolderOpen, LoaderCircle } from 'lucide-react';

const ancestorsOf = (path) => path
    .split('/')
    .filter(Boolean)
    .map((_, index, parts) => parts.slice(0, index + 1).join('/'));

export default function MediaLibraryFolderTree({
    roots,
    treeNodes = null,
    currentFolder,
    currentListing,
    ready = true,
    busy,
    fetchFolders,
    navigateTo,
    folderDropProps,
    openFolderMenu,
    dropFolder,
    refreshSignal,
    folderMatchMap,
    clipboard,
    startFolderDrag,
    endFolderDrag,
}) {
    const [expanded, setExpanded] = useState(() => new Set());
    const [children, setChildren] = useState(() => new Map());
    const [loadingPaths, setLoadingPaths] = useState(() => new Set());
    const [manualExpanded, setManualExpanded] = useState(() => new Set());
    const [error, setError] = useState('');
    const springTimer = useRef(null);
    const expandedRef = useRef(expanded);
    expandedRef.current = expanded;

    // Instant in-memory lookup when the server tree manifest is loaded (0ms expand, no fake arrows).
    const treeByParent = React.useMemo(() => {
        if (!Array.isArray(treeNodes)) return null;
        const map = new Map();
        for (const node of treeNodes) {
            const parent = node.parent || '';
            if (!map.has(parent)) map.set(parent, []);
            map.get(parent).push(node);
        }
        return map;
    }, [treeNodes]);
    const treeByPath = React.useMemo(() => {
        if (!Array.isArray(treeNodes)) return null;
        return new Map(treeNodes.map((node) => [node.path, node]));
    }, [treeNodes]);

    const loadPath = useCallback(async (path, { expand = false, silent = false } = {}) => {
        if (!silent) {
            setLoadingPaths((state) => new Set(state).add(path));
        }
        try {
            const rows = await fetchFolders(path);
            const validRows = (rows || []).filter((row) => row?.path && (!path || row.path.startsWith(`${path}/`)));
            setChildren((state) => new Map(state).set(path, validRows));
            if (expand) setExpanded((state) => new Set(state).add(path));
            return true;
        } catch {
            return false;
        } finally {
            if (!silent) {
                setLoadingPaths((state) => {
                    const next = new Set(state);
                    next.delete(path);
                    return next;
                });
            }
        }
    }, [fetchFolders]);

    // Auto-expand ancestor branches when navigating into a nested folder
    // (via URL reload, breadcrumbs, search match, or rename/move).
    useEffect(() => {
        if (!ready || !currentFolder) return undefined;
        let active = true;
        const ancestors = ancestorsOf(currentFolder).slice(0, -1);
        if (!ancestors.length) return undefined;
        if (treeByPath) {
            setExpanded((state) => {
                const next = new Set(state);
                for (const path of ancestors) next.add(path);
                return next;
            });
            return undefined;
        }
        (async () => {
            for (const path of ancestors) {
                if (!active) return;
                if (!expandedRef.current.has(path)) {
                    await loadPath(path, { expand: true, silent: true });
                }
            }
        })();
        return () => { active = false; };
    }, [ready, currentFolder, loadPath, treeByPath]);

    // When the currently selected folder contains subfolders (e.g. photos/originals),
    // expand it immediately from the already-fetched listing so its child paths appear.
    useEffect(() => {
        const path = currentListing?.path;
        const rows = currentListing?.folders;
        if (!path || !Array.isArray(rows)) return;
        const validRows = rows.filter((row) => row?.path && row.path.startsWith(`${path}/`));
        if (!validRows.length) return;
        setChildren((state) => new Map(state).set(path, validRows));
        setExpanded((state) => {
            if (state.has(path)) return state;
            const next = new Set(state);
            next.add(path);
            return next;
        });
    }, [currentListing]);

    // Keep expanded folders open across creates, renames, moves, and refreshes.
    useEffect(() => {
        if (!refreshSignal?.id) return undefined;
        let active = true;
        const { movedFrom, movedTo } = refreshSignal;
        let nextExpanded = new Set(expandedRef.current);
        if (movedFrom) {
            const remapped = new Set();
            for (const path of nextExpanded) {
                if (path === movedFrom || path.startsWith(`${movedFrom}/`)) {
                    if (movedTo) remapped.add(`${movedTo}${path.slice(movedFrom.length)}`);
                } else {
                    remapped.add(path);
                }
            }
            nextExpanded = remapped;
            setExpanded(nextExpanded);
        }
        if (treeByPath) return undefined;
        const paths = [...nextExpanded];
        if (!paths.length) return undefined;
        Promise.all(paths.map(async (path) => ({ path, ok: await loadPath(path, { silent: true }) })))
            .then((results) => {
                if (!active) return;
                const missing = results.filter((item) => !item.ok).map((item) => item.path);
                if (missing.length) {
                    setExpanded((state) => {
                        const next = new Set(state);
                        missing.forEach((path) => next.delete(path));
                        return next;
                    });
                }
            });
        return () => { active = false; };
    }, [refreshSignal, loadPath, treeByPath]);

    useEffect(() => () => { window.clearTimeout(springTimer.current); }, []);

    const toggle = async (folder) => {
        if (expanded.has(folder.path)) {
            setExpanded((state) => {
                const next = new Set(state);
                next.delete(folder.path);
                return next;
            });
            setManualExpanded((state) => {
                const next = new Set(state);
                next.delete(folder.path);
                return next;
            });
            return;
        }
        setError('');
        if (treeByPath && !treeByPath.get(folder.path)?.lazyChildren) {
            setExpanded((state) => new Set(state).add(folder.path));
            return;
        }
        setManualExpanded((state) => new Set(state).add(folder.path));
        const ok = await loadPath(folder.path, { expand: true });
        if (!ok) setError('Could not load subfolders. Try expanding the folder again.');
    };

    const scheduleSpringExpand = (folder) => {
        if (expanded.has(folder.path) || loadingPaths.has(folder.path)) return;
        const meta = treeByPath?.get(folder.path);
        if (meta && !meta.lazyChildren && meta.childFolderCount === 0) return;
        window.clearTimeout(springTimer.current);
        springTimer.current = window.setTimeout(() => {
            if (treeByPath && !meta?.lazyChildren) setExpanded((state) => new Set(state).add(folder.path));
            else loadPath(folder.path, { expand: true, silent: false });
        }, 650);
    };

    const cancelSpringExpand = () => { window.clearTimeout(springTimer.current); };

    const render = (rows, depth = 0, seen = new Set()) => rows.map((folder) => {
        if (!folder?.path || seen.has(folder.path)) return null;
        const branchSeen = new Set(seen);
        branchSeen.add(folder.path);
        const meta = treeByPath?.get(folder.path);
        const hasKnownChildren = meta ? (meta.lazyChildren || meta.childFolderCount > 0) : true;
        const isExpanded = expanded.has(folder.path);
        const isLoading = loadingPaths.has(folder.path);
        const isActive = currentFolder === folder.path;
        const isDrop = dropFolder === folder.path;
        const isCut = clipboard?.mode === 'move' && clipboard.folders?.some((item) => item.path === folder.path);
        const matchCount = folderMatchMap?.get(folder.path) || 0;
        const countBadge = matchCount > 0
            ? matchCount
            : (meta && !meta.lazyChildren && meta.totalFileCount > 0 ? meta.totalFileCount : null);
        const dropProps = folderDropProps(folder.path);
        const rawChildren = treeByParent && !meta?.lazyChildren ? (treeByParent.get(folder.path) || []) : (children.get(folder.path) || []);
        const childRows = rawChildren.filter((child) => child?.path && !branchSeen.has(child.path));

        return (
            <React.Fragment key={folder.path}>
                <div
                    className={`folder-tree-row${isActive ? ' is-active' : ''}${isDrop ? ' is-drop-target' : ''}${isCut ? ' is-cut' : ''}`}
                    style={{ '--folder-depth': depth }}
                >
                    {hasKnownChildren ? (
                        <button
                            type="button"
                            className="folder-tree-expander"
                            aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${folder.name}`}
                            aria-expanded={isExpanded}
                            disabled={busy || isLoading}
                            onClick={() => toggle(folder)}
                        >
                            {isLoading ? <LoaderCircle size={13} className="is-spinning" /> : <ChevronRight size={13} className={isExpanded ? 'is-expanded' : ''} />}
                        </button>
                    ) : (
                        <span className="folder-tree-expander is-spacer" aria-hidden="true" />
                    )}
                    <button
                        type="button"
                        className="sidebar-location"
                        draggable={!busy}
                        onDragStart={(event) => startFolderDrag(event, folder)}
                        onDragEnd={() => { cancelSpringExpand(); endFolderDrag(); }}
                        {...dropProps}
                        onDragOver={(event) => {
                            dropProps.onDragOver(event);
                            if (event.defaultPrevented) scheduleSpringExpand(folder);
                        }}
                        onDragLeave={(event) => {
                            dropProps.onDragLeave(event);
                            if (!event.currentTarget.contains(event.relatedTarget)) cancelSpringExpand();
                        }}
                        onDrop={(event) => {
                            cancelSpringExpand();
                            dropProps.onDrop(event);
                        }}
                        disabled={busy}
                        data-folder-path={folder.path}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => navigateTo(folder.path)}
                        onContextMenu={(event) => openFolderMenu(event, folder)}
                    >
                        {isActive ? <FolderOpen size={16} /> : <Folder size={16} />}
                        <span>{folder.name}</span>
                    </button>
                    {countBadge !== null && <span className={`folder-tree-badge${matchCount > 0 ? ' is-match' : ''}`} aria-hidden="true">{countBadge}</span>}
                </div>
                {isExpanded && hasKnownChildren && render(childRows, depth + 1, branchSeen)}
                {!treeByPath && isExpanded && manualExpanded.has(folder.path) && !childRows.length && (
                    <small className="folder-tree-empty" style={{ paddingInlineStart: `${1.5 + depth * 0.8}rem` }}>No subfolders</small>
                )}
            </React.Fragment>
        );
    });

    const displayedRoots = treeByParent ? (treeByParent.get('') || []) : roots;
    return <>{render(displayedRoots)}{error && <p className="folder-tree-error" role="alert">{error}</p>}</>;
}
