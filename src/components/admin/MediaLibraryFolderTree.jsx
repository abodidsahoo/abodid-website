import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Folder, FolderOpen, LoaderCircle } from 'lucide-react';

const ancestorsOf = (path) => path
    .split('/')
    .filter(Boolean)
    .map((_, index, parts) => parts.slice(0, index + 1).join('/'));

export default function MediaLibraryFolderTree({
    roots,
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
        (async () => {
            for (const path of ancestors) {
                if (!active) return;
                if (!expandedRef.current.has(path)) {
                    await loadPath(path, { expand: true, silent: true });
                }
            }
        })();
        return () => { active = false; };
    }, [ready, currentFolder, loadPath]);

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
    }, [refreshSignal, loadPath]);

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
        setManualExpanded((state) => new Set(state).add(folder.path));
        const ok = await loadPath(folder.path, { expand: true });
        if (!ok) setError('Could not load subfolders. Try expanding the folder again.');
    };

    const scheduleSpringExpand = (folder) => {
        if (expanded.has(folder.path) || loadingPaths.has(folder.path)) return;
        window.clearTimeout(springTimer.current);
        springTimer.current = window.setTimeout(() => {
            loadPath(folder.path, { expand: true, silent: false });
        }, 650);
    };

    const cancelSpringExpand = () => { window.clearTimeout(springTimer.current); };

    const render = (rows, depth = 0, seen = new Set()) => rows.map((folder) => {
        if (!folder?.path || seen.has(folder.path)) return null;
        const branchSeen = new Set(seen);
        branchSeen.add(folder.path);
        const isExpanded = expanded.has(folder.path);
        const isLoading = loadingPaths.has(folder.path);
        const isActive = currentFolder === folder.path;
        const isDrop = dropFolder === folder.path;
        const isCut = clipboard?.mode === 'move' && clipboard.folders?.some((item) => item.path === folder.path);
        const matchCount = folderMatchMap?.get(folder.path) || 0;
        const dropProps = folderDropProps(folder.path);
        const childRows = (children.get(folder.path) || []).filter((child) => child?.path && !branchSeen.has(child.path));

        return (
            <React.Fragment key={folder.path}>
                <div
                    className={`folder-tree-row${isActive ? ' is-active' : ''}${isDrop ? ' is-drop-target' : ''}${isCut ? ' is-cut' : ''}`}
                    style={{ '--folder-depth': depth }}
                >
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
                        aria-current={isActive ? 'true' : undefined}
                        onClick={() => navigateTo(folder.path)}
                        onContextMenu={(event) => openFolderMenu(event, folder)}
                    >
                        {isActive ? <FolderOpen size={16} /> : <Folder size={16} />}
                        <span>{folder.name}</span>
                    </button>
                    {matchCount > 0 && <span className="folder-tree-badge" aria-hidden="true">{matchCount}</span>}
                </div>
                {isExpanded && render(childRows, depth + 1, branchSeen)}
                {isExpanded && manualExpanded.has(folder.path) && !childRows.length && (
                    <small className="folder-tree-empty" style={{ paddingInlineStart: `${1.5 + depth * 0.8}rem` }}>No subfolders</small>
                )}
            </React.Fragment>
        );
    });

    return <>{render(roots)}{error && <p className="folder-tree-error" role="alert">{error}</p>}</>;
}
