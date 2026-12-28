import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowDown,
    ArrowUp,
    ChevronRight,
    ExternalLink,
    Globe,
    GripVertical,
    LogOut,
    PanelLeftClose,
    PanelLeftOpen,
    Pencil,
    Pin,
    PinOff,
    Settings,
    SlidersHorizontal,
    X,
} from 'lucide-react';
import './creator-studio-sidebar.css';

export const DEFAULT_PINNED_IDS = ['moodboard_items', 'personal_opportunities', 'hub_resources'];
const STORAGE_PREFIX = 'creator-studio-sidebar-prefs-v1:';

const storageKeyForUser = (userId) => `${STORAGE_PREFIX}${userId || 'default'}`;

const readPrefs = (userId) => {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(storageKeyForUser(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        return {
            pinnedIds: Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds : DEFAULT_PINNED_IDS,
            expandedGroupIds: Array.isArray(parsed.expandedGroupIds) ? parsed.expandedGroupIds : [],
            collapsed: Boolean(parsed.collapsed),
            defaultCollapsed: Boolean(parsed.defaultCollapsed),
        };
    } catch {
        return null;
    }
};

const writePrefs = (userId, prefs) => {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(storageKeyForUser(userId), JSON.stringify(prefs));
    } catch {
        // Ignore storage quota / private-browsing errors cleanly.
    }
};

function SidebarIcon({ icon: Icon, size = 19 }) {
    return <Icon size={size} strokeWidth={1.7} aria-hidden="true" />;
}

/**
 * Minimal Material 3-inspired sidebar for Creator Studio.
 * Preserves all existing section IDs, URLs, permissions, and browser history.
 */
export default function CreatorStudioSidebar({
    userId = 'default',
    activeSection,
    alwaysVisibleItems = [],
    workspaceGroups = [],
    insightsItem = null,
    settingsItems = [],
    pinnableItems = [],
    mobileOpen = false,
    onMobileClose,
    onNavigate,
    onPrefetch,
    onLogout,
    onCollapsedChange,
}) {
    const itemById = useMemo(() => {
        const map = new Map();
        for (const item of [...alwaysVisibleItems, ...pinnableItems, ...settingsItems, ...(insightsItem ? [insightsItem] : [])]) {
            if (item?.id) map.set(item.id, item);
        }
        return map;
    }, [alwaysVisibleItems, pinnableItems, settingsItems, insightsItem]);

    const [prefs, setPrefs] = useState(() => {
        const saved = readPrefs(userId);
        return saved || {
            pinnedIds: [...DEFAULT_PINNED_IDS],
            expandedGroupIds: [],
            collapsed: false,
            defaultCollapsed: false,
        };
    });

    // Reload per-user preferences if the authenticated user changes.
    useEffect(() => {
        const saved = readPrefs(userId);
        const next = saved || {
            pinnedIds: [...DEFAULT_PINNED_IDS],
            expandedGroupIds: [],
            collapsed: false,
            defaultCollapsed: false,
        };
        setPrefs(next);
    }, [userId]);

    useEffect(() => {
        writePrefs(userId, prefs);
    }, [userId, prefs]);

    useEffect(() => {
        onCollapsedChange?.(prefs.collapsed);
    }, [prefs.collapsed, onCollapsedChange]);

    const [editingPins, setEditingPins] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [prefsOpen, setPrefsOpen] = useState(false);
    const [dragId, setDragId] = useState('');
    const [dropTarget, setDropTarget] = useState(null); // { id, position: 'before' | 'after' }
    const settingsRef = useRef(null);
    const sidebarRef = useRef(null);

    // Automatically disclose the workspace group containing the active section.
    useEffect(() => {
        const ownerGroup = workspaceGroups.find((group) => group.items.some((item) => item.id === activeSection));
        if (!ownerGroup) return;
        setPrefs((current) => (
            current.expandedGroupIds.includes(ownerGroup.id)
                ? current
                : { ...current, expandedGroupIds: [...current.expandedGroupIds, ownerGroup.id] }
        ));
    }, [activeSection, workspaceGroups]);

    // Close settings menu on outside click or Escape.
    useEffect(() => {
        if (!settingsOpen && !prefsOpen) return undefined;
        const onPointerDown = (event) => {
            if (settingsOpen && settingsRef.current && !settingsRef.current.contains(event.target)) {
                setSettingsOpen(false);
            }
        };
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                if (prefsOpen) setPrefsOpen(false);
                else if (settingsOpen) setSettingsOpen(false);
            }
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [settingsOpen, prefsOpen]);

    const pinnedSet = useMemo(() => new Set(prefs.pinnedIds), [prefs.pinnedIds]);
    const pinnedItems = useMemo(
        () => prefs.pinnedIds.map((id) => itemById.get(id)).filter(Boolean),
        [prefs.pinnedIds, itemById],
    );

    const toggleGroup = useCallback((groupId) => {
        setPrefs((current) => {
            const open = current.expandedGroupIds.includes(groupId);
            return {
                ...current,
                expandedGroupIds: open
                    ? current.expandedGroupIds.filter((id) => id !== groupId)
                    : [...current.expandedGroupIds, groupId],
            };
        });
    }, []);

    const togglePin = useCallback((id) => {
        setPrefs((current) => {
            const exists = current.pinnedIds.includes(id);
            return {
                ...current,
                pinnedIds: exists
                    ? current.pinnedIds.filter((itemId) => itemId !== id)
                    : [...current.pinnedIds, id],
            };
        });
    }, []);

    const movePin = useCallback((id, offset) => {
        setPrefs((current) => {
            const idx = current.pinnedIds.indexOf(id);
            const target = idx + offset;
            if (idx < 0 || target < 0 || target >= current.pinnedIds.length) return current;
            const next = [...current.pinnedIds];
            const [moved] = next.splice(idx, 1);
            next.splice(target, 0, moved);
            return { ...current, pinnedIds: next };
        });
    }, []);

    const reorderPinDrop = useCallback((sourceId, targetId, position) => {
        if (!sourceId || !targetId || sourceId === targetId) return;
        setPrefs((current) => {
            const list = current.pinnedIds.filter((id) => id !== sourceId);
            const targetIdx = list.indexOf(targetId);
            if (targetIdx < 0) return current;
            const insertIdx = position === 'after' ? targetIdx + 1 : targetIdx;
            list.splice(insertIdx, 0, sourceId);
            return { ...current, pinnedIds: list };
        });
    }, []);

    const toggleCollapsed = () => {
        setSettingsOpen(false);
        setEditingPins(false);
        setPrefs((current) => ({ ...current, collapsed: !current.collapsed }));
    };

    const activateItem = (item) => {
        setSettingsOpen(false);
        if (item.externalHref) {
            onMobileClose?.();
            return;
        }
        onNavigate(item.id);
    };

    const renderDestination = (item, { nested = false, inPinned = false, index = 0, showPin = false } = {}) => {
        const isActive = !item.externalHref && activeSection === item.id;
        const isPinned = pinnedSet.has(item.id);
        const canPin = showPin && !prefs.collapsed;
        const isDropBefore = inPinned && dropTarget?.id === item.id && dropTarget?.position === 'before';
        const isDropAfter = inPinned && dropTarget?.id === item.id && dropTarget?.position === 'after';

        const commonProps = {
            className: `cs-nav-item${nested ? ' is-nested' : ''}${isActive ? ' is-active' : ''}`,
            'aria-current': isActive ? 'page' : undefined,
            title: prefs.collapsed ? item.label : undefined,
            'data-cs-tooltip': prefs.collapsed ? item.label : undefined,
            onMouseEnter: () => !item.externalHref && item.id !== 'dashboard' && onPrefetch?.(item.id),
            onFocus: () => !item.externalHref && item.id !== 'dashboard' && onPrefetch?.(item.id),
        };

        const content = (
            <>
                <span className="cs-nav-icon"><SidebarIcon icon={item.icon} /></span>
                <span className="cs-nav-label">{item.label}</span>
                {item.externalHref && !canPin && !(inPinned && editingPins) && (
                    <ExternalLink size={13} className="cs-external-cue" aria-hidden="true" />
                )}
            </>
        );

        return (
            <div
                key={`${inPinned ? 'pin' : nested ? 'ws' : 'top'}-${item.id}`}
                className={`cs-row${inPinned && editingPins && !prefs.collapsed ? ' is-editing-pin' : canPin ? ' has-pin-visible' : ''}${dragId === item.id && inPinned ? ' is-dragging' : ''}${isDropBefore ? ' is-drop-before' : ''}${isDropAfter ? ' is-drop-after' : ''}`}
                draggable={inPinned && !prefs.collapsed}
                onDragStart={inPinned ? (event) => {
                    setDragId(item.id);
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', item.id);
                } : undefined}
                onDragOver={inPinned ? (event) => {
                    if (!dragId || dragId === item.id) return;
                    event.preventDefault();
                    const rect = event.currentTarget.getBoundingClientRect();
                    const position = event.clientY >= rect.top + rect.height / 2 ? 'after' : 'before';
                    setDropTarget({ id: item.id, position });
                } : undefined}
                onDrop={inPinned ? (event) => {
                    event.preventDefault();
                    const source = dragId || event.dataTransfer.getData('text/plain');
                    const rect = event.currentTarget.getBoundingClientRect();
                    const position = event.clientY >= rect.top + rect.height / 2 ? 'after' : 'before';
                    reorderPinDrop(source, item.id, position);
                    setDragId('');
                    setDropTarget(null);
                } : undefined}
                onDragEnd={inPinned ? () => { setDragId(''); setDropTarget(null); } : undefined}
            >
                {inPinned && editingPins && !prefs.collapsed && (
                    <span className="cs-drag-handle" aria-hidden="true" title="Drag to reorder">
                        <GripVertical size={14} />
                    </span>
                )}
                {item.externalHref ? (
                    <a
                        href={item.externalHref}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => activateItem(item)}
                        {...commonProps}
                    >
                        {content}
                    </a>
                ) : (
                    <button
                        type="button"
                        onClick={() => activateItem(item)}
                        {...commonProps}
                    >
                        {content}
                    </button>
                )}
                {inPinned && editingPins && !prefs.collapsed ? (
                    <div className="cs-edit-controls">
                        <button
                            type="button"
                            className="cs-edit-mini-btn"
                            aria-label={`Move ${item.label} up`}
                            disabled={index === 0}
                            onClick={() => movePin(item.id, -1)}
                        >
                            <ArrowUp size={13} />
                        </button>
                        <button
                            type="button"
                            className="cs-edit-mini-btn"
                            aria-label={`Move ${item.label} down`}
                            disabled={index === pinnedItems.length - 1}
                            onClick={() => movePin(item.id, 1)}
                        >
                            <ArrowDown size={13} />
                        </button>
                        <button
                            type="button"
                            className="cs-edit-mini-btn"
                            aria-label={`Unpin ${item.label}`}
                            onClick={() => togglePin(item.id)}
                        >
                            <PinOff size={13} />
                        </button>
                    </div>
                ) : showPin && !prefs.collapsed && (
                    <button
                        type="button"
                        className={`cs-pin-btn${isPinned ? ' is-pinned' : ''}`}
                        aria-label={isPinned ? `Unpin ${item.label}` : `Pin ${item.label}`}
                        title={isPinned ? `Unpin ${item.label}` : `Pin ${item.label}`}
                        onClick={(event) => { event.stopPropagation(); togglePin(item.id); }}
                    >
                        {isPinned ? <PinOff size={14} /> : <Pin size={14} />}
                    </button>
                )}
            </div>
        );
    };

    const settingsSectionActive = settingsItems.some((item) => item.id === activeSection);

    return (
        <>
            <button
                type="button"
                className="cs-sidebar-backdrop"
                aria-label="Close navigation menu"
                tabIndex={mobileOpen ? 0 : -1}
                onClick={onMobileClose}
            />

            <aside
                id="admin-sidebar"
                ref={sidebarRef}
                className={`cs-sidebar${prefs.collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-open' : ''}${editingPins ? ' is-editing-pins' : ''}`}
                aria-label="House of Abodid navigation"
            >
                <div className="cs-sidebar__header">
                    <button
                        type="button"
                        className="cs-brand"
                        onClick={() => onNavigate('dashboard')}
                        aria-label="House of Abodid home"
                        data-cs-tooltip={prefs.collapsed ? 'House of Abodid' : undefined}
                    >
                        <span className="cs-brand__mark" aria-hidden="true">A</span>
                        <span className="cs-brand__copy">
                            <strong>House of Abodid</strong>
                        </span>
                    </button>
                    <button
                        type="button"
                        className="cs-icon-btn cs-sidebar__collapse-toggle"
                        aria-label={prefs.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                        title={prefs.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                        aria-expanded={!prefs.collapsed}
                        onClick={toggleCollapsed}
                    >
                        {prefs.collapsed ? <PanelLeftOpen size={18} strokeWidth={1.7} /> : <PanelLeftClose size={18} strokeWidth={1.7} />}
                    </button>
                    <button
                        type="button"
                        className="cs-icon-btn cs-sidebar__mobile-close"
                        aria-label="Close navigation menu"
                        onClick={onMobileClose}
                    >
                        <X size={19} strokeWidth={1.7} />
                    </button>
                </div>

                <nav className="cs-sidebar__scroll" aria-label="House of Abodid">
                    {/* Always visible */}
                    <div className="cs-section">
                        {alwaysVisibleItems.map((item) => renderDestination(item, { showPin: false }))}
                    </div>

                    <hr className="cs-divider" />

                    {/* Pinned (customisable) */}
                    <section className="cs-section" aria-labelledby="cs-pinned-heading">
                        <div className="cs-section-head">
                            <h2 id="cs-pinned-heading" className="cs-section-label">Pinned</h2>
                            <button
                                type="button"
                                className={`cs-section-action${editingPins ? ' is-active' : ''}`}
                                aria-label={editingPins ? 'Done editing pins' : 'Manage pinned items'}
                                title={editingPins ? 'Done editing pins' : 'Manage pinned items'}
                                aria-pressed={editingPins}
                                onClick={() => setEditingPins((value) => !value)}
                            >
                                <Pencil size={13} strokeWidth={1.8} />
                            </button>
                        </div>
                        {editingPins && (
                            <div className="cs-pin-hint">
                                <span>Drag or reorder pins</span>
                                <button type="button" onClick={() => setEditingPins(false)}>Done</button>
                            </div>
                        )}
                        {pinnedItems.length > 0 ? (
                            pinnedItems.map((item, idx) => renderDestination(item, { inPinned: true, index: idx, showPin: !editingPins }))
                        ) : (
                            <p className="cs-pinned-empty">Hover any Workspace item and click the pin icon to keep it here.</p>
                        )}
                    </section>

                    <hr className="cs-divider" />

                    {/* Workspace (collapsible groups) */}
                    <section className="cs-section" aria-labelledby="cs-workspace-heading">
                        <div className="cs-section-head">
                            <h2 id="cs-workspace-heading" className="cs-section-label">Workspace</h2>
                        </div>
                        {workspaceGroups.map((group) => {
                            const isExpanded = prefs.expandedGroupIds.includes(group.id);
                            const hasActiveChild = group.items.some((item) => !item.externalHref && item.id === activeSection);
                            const panelId = `cs-group-${group.id}`;
                            return (
                                <div key={group.id} className="cs-group">
                                    <button
                                        type="button"
                                        className={`cs-group-toggle${isExpanded ? ' is-expanded' : ''}${hasActiveChild ? ' has-active-child' : ''}`}
                                        aria-expanded={isExpanded}
                                        aria-controls={panelId}
                                        data-cs-tooltip={prefs.collapsed ? group.label : undefined}
                                        onClick={() => {
                                            if (prefs.collapsed) {
                                                setPrefs((current) => ({
                                                    ...current,
                                                    collapsed: false,
                                                    expandedGroupIds: current.expandedGroupIds.includes(group.id)
                                                        ? current.expandedGroupIds
                                                        : [...current.expandedGroupIds, group.id],
                                                }));
                                            } else {
                                                toggleGroup(group.id);
                                            }
                                        }}
                                    >
                                        <span className="cs-nav-icon"><SidebarIcon icon={group.icon} /></span>
                                        <span className="cs-nav-label">{group.label}</span>
                                        <ChevronRight size={15} className="cs-group-chevron" aria-hidden="true" />
                                    </button>
                                    <div id={panelId} className={`cs-group-panel${isExpanded ? ' is-open' : ''}`} hidden={prefs.collapsed ? true : undefined}>
                                        <div className="cs-group-panel-inner">
                                            {group.items.map((item) => renderDestination(item, { nested: true, showPin: true }))}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}

                        {/* Insights direct link */}
                        {insightsItem && renderDestination(insightsItem, { showPin: true })}
                    </section>
                </nav>

                {/* Fixed footer */}
                <div className="cs-sidebar__footer" ref={settingsRef}>
                    {settingsOpen && (
                        <div className="cs-settings-menu" role="menu" aria-label="Settings menu">
                            <div className="cs-settings-menu__title">Settings</div>
                            {settingsItems.map((item) => {
                                const isActive = activeSection === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        role="menuitem"
                                        className={`cs-settings-menu__item${isActive ? ' is-active' : ''}`}
                                        aria-current={isActive ? 'page' : undefined}
                                        onMouseEnter={() => onPrefetch?.(item.id)}
                                        onClick={() => { setSettingsOpen(false); onNavigate(item.id); }}
                                    >
                                        <SidebarIcon icon={item.icon} size={17} />
                                        <span>{item.label}</span>
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                role="menuitem"
                                className="cs-settings-menu__item"
                                onClick={() => { setSettingsOpen(false); setPrefsOpen(true); }}
                            >
                                <SlidersHorizontal size={17} strokeWidth={1.7} aria-hidden="true" />
                                <span>Preferences</span>
                            </button>
                        </div>
                    )}

                    <a
                        href="/"
                        target="_blank"
                        rel="noreferrer"
                        className="cs-footer-item"
                        aria-label="View Website"
                        data-cs-tooltip={prefs.collapsed ? 'View Website' : undefined}
                    >
                        <span className="cs-nav-icon"><Globe size={19} strokeWidth={1.7} aria-hidden="true" /></span>
                        <span className="cs-nav-label">View Website</span>
                    </a>

                    <button
                        type="button"
                        className={`cs-footer-item${settingsSectionActive || settingsOpen ? ' is-active' : ''}`}
                        aria-haspopup="menu"
                        aria-expanded={settingsOpen}
                        aria-label="Settings"
                        data-cs-tooltip={prefs.collapsed ? 'Settings' : undefined}
                        onClick={() => setSettingsOpen((open) => !open)}
                    >
                        <span className="cs-nav-icon"><Settings size={19} strokeWidth={1.7} aria-hidden="true" /></span>
                        <span className="cs-nav-label">Settings</span>
                    </button>

                    <button
                        type="button"
                        className="cs-footer-item is-danger"
                        aria-label="Sign Out"
                        data-cs-tooltip={prefs.collapsed ? 'Sign Out' : undefined}
                        onClick={onLogout}
                    >
                        <span className="cs-nav-icon"><LogOut size={19} strokeWidth={1.7} aria-hidden="true" /></span>
                        <span className="cs-nav-label">Sign Out</span>
                    </button>
                </div>
            </aside>

            {prefsOpen && (
                <div className="cs-prefs-backdrop" onMouseDown={() => setPrefsOpen(false)}>
                    <div
                        className="cs-prefs-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="cs-prefs-title"
                        onMouseDown={(event) => event.stopPropagation()}
                    >
                        <div className="cs-prefs-dialog__head">
                            <h3 id="cs-prefs-title">Sidebar preferences</h3>
                            <button type="button" className="cs-icon-btn" aria-label="Close preferences" onClick={() => setPrefsOpen(false)}>
                                <X size={18} />
                            </button>
                        </div>
                        <label className="cs-prefs-row">
                            <span>Keep sidebar collapsed on desktop</span>
                            <input
                                type="checkbox"
                                checked={prefs.collapsed}
                                onChange={(event) => setPrefs((current) => ({
                                    ...current,
                                    collapsed: event.target.checked,
                                    defaultCollapsed: event.target.checked,
                                }))}
                            />
                        </label>
                        <div className="cs-prefs-actions">
                            <button
                                type="button"
                                className="cs-prefs-btn"
                                onClick={() => setPrefs((current) => ({ ...current, expandedGroupIds: [] }))}
                            >
                                Collapse all groups
                            </button>
                            <button
                                type="button"
                                className="cs-prefs-btn"
                                onClick={() => setPrefs((current) => ({ ...current, pinnedIds: [...DEFAULT_PINNED_IDS] }))}
                            >
                                Reset pins
                            </button>
                            <button type="button" className="cs-prefs-btn is-primary" onClick={() => setPrefsOpen(false)}>
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
