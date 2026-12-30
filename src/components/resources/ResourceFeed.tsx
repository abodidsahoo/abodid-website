import React, { useState, useEffect, useMemo } from 'react';
import type { HubResource } from '../../lib/resources/types';
import { getApprovedResources } from '../../lib/resources/db';
import { supabase } from '../../lib/supabaseClient';
import { AMAZON_DISCLOSURE_TEXT, hasAffiliateUrl } from '../../lib/affiliate/amazon';

// --- Re-implementing Resource Card (React) ---
const ReactResourceCard = ({
    resource,
    editorial = false
}: {
    resource: HubResource;
    editorial?: boolean;
}) => {
    const getAudienceColor = (audience: string | null) => {
        switch (audience) {
            case 'Designer': return '#c084fc';
            case 'Artist': return '#f472b6';
            case 'Filmmaker': return '#60a5fa';
            case 'Creative Technologist': return '#4ade80';
            case 'Researcher': return '#fbbf24';
            case 'General Audience': return '#94a3b8';
            default: return '#9ca3af';
        }
    };
    const accentColor = getAudienceColor(resource.audience);

    const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--cursor-x', `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty('--cursor-y', `${e.clientY - rect.top}px`);
    };

    return (
        <a
            href={`/resources/${resource.id}`}
            className="resource-card-react"
            style={{ '--accent-color': accentColor } as any}
            onMouseMove={editorial ? undefined : handleMouseMove}
        >
            {/* Thumbnail - Clean, no overlay */}
            <div className="thumbnail-container">
                {resource.thumbnail_url ? (
                    <img src={resource.thumbnail_url} alt={editorial ? '' : resource.title || 'Resource'} className="thumbnail" loading="lazy" />
                ) : (
                    <div className="thumbnail-placeholder" aria-hidden={editorial || undefined}>{editorial ? '↗' : '🔗'}</div>
                )}
            </div>

            <div className="content">
                <h3 className="title"><span>{resource.title}</span></h3>

                {resource.description && <p className="description">{resource.description}</p>}

                <div className="meta">
                    <div className="tags">
                        {resource.tags?.slice(0, 3).map((t, idx) => (
                            t && <span key={t.id || `tag-${idx}`} className="tag">{t.name}</span>
                        ))}
                    </div>
                    {editorial && <span className="resource-card-arrow" aria-hidden="true">↗</span>}
                </div>
            </div>

            {!editorial && <span className="hover-cue" aria-hidden="true">👆 Click to view details</span>}
        </a>
    );
};

// --- Main Feed Component ---

interface Props {
    initialResources: HubResource[];
    availableTags?: { id: string; name: string }[];
    showSearch?: boolean;
    variant?: 'default' | 'editorial';
    initialQuery?: string;
    initialAudience?: string;
}

export default function ResourceFeed({ initialResources, showSearch = true, variant = 'default', initialQuery = '', initialAudience = '' }: Props) {
    const editorial = variant === 'editorial';
    // Store ALL resources for client-side filtering
    const [allResources, setAllResources] = useState<HubResource[]>(initialResources);

    const [query, setQuery] = useState(initialQuery);
    const [audience, setAudience] = useState(initialAudience);
    const [viewerRole, setViewerRole] = useState<'admin' | 'curator' | 'user' | null>(null);

    // Detect curator/admin role so public visitors simply browse curated posts.
    useEffect(() => {
        if (!supabase) return;
        let active = true;
        const resolveRole = async () => {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                if (!active) return;
                if (!session?.user || session.user.is_anonymous) {
                    setViewerRole(null);
                    return;
                }
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('role')
                    .eq('id', session.user.id)
                    .single();
                if (!active) return;
                setViewerRole((profile?.role as 'admin' | 'curator' | 'user') || 'user');
            } catch {
                if (active) setViewerRole(null);
            }
        };
        void resolveRole();
        const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
            void resolveRole();
        });
        return () => {
            active = false;
            subscription.unsubscribe();
        };
    }, []);

    // Fetch immediately when the static shell has no data. If server/build data
    // is already present, refresh during idle time so it does not compete with
    // the initial render.
    useEffect(() => {
        const fetchFresh = async () => {
            try {
                // Using the requested auto-refresh logic
                const freshData = await getApprovedResources();
                if (freshData && freshData.length > 0) {
                    setAllResources(freshData);
                }
            } catch (e) {
                console.error("Failed to refresh feed:", e);
            }
        };

        if (initialResources.length === 0) {
            fetchFresh();
            return;
        }

        if ('requestIdleCallback' in window) {
            const handle = window.requestIdleCallback(fetchFresh, { timeout: 2000 });
            return () => window.cancelIdleCallback(handle);
        }

        const timeout = globalThis.setTimeout(fetchFresh, 500);
        return () => globalThis.clearTimeout(timeout);
    }, []);

    // Client-Side Filter Logic (Instant)
    const filteredResources = useMemo(() => {
        let result = allResources;

        // 1. Filter by Audience
        if (audience) {
            result = result.filter(r => r.audience === audience);
        }

        // 2. Filter by Query (Simple text match on Title/Desc/Tags)
        if (query.trim()) {
            const q = query.trim().toLowerCase();
            result = result.filter(r =>
                r.title.toLowerCase().includes(q) ||
                (r.description && r.description.toLowerCase().includes(q)) ||
                (r.tags && r.tags.some(t => t.name.toLowerCase().includes(q)))
            );
        }

        return result;
    }, [allResources, query, audience]);

    const hasAffiliateResources = useMemo(
        () => hasAffiliateUrl(filteredResources.map((r) => r.url)),
        [filteredResources]
    );

    const audiences = [
        'General Audience',
        'Designer',
        'Artist',
        'Filmmaker',
        'Creative Technologist',
        'Researcher'
    ];

    const canManage = viewerRole === 'admin' || viewerRole === 'curator';
    const manageHref = viewerRole === 'admin'
        ? '/admin/dashboard?section=hub_resources&action=new'
        : '/resources/submit';

    return (
        <div className="feed-container" suppressHydrationWarning={true}>

            {/* Big Search Header */}
            {showSearch && (
                <div className="resource-discovery">
                    <div className="filter-header">
                        <div className="search-wrapper-large">
                            <svg className="search-icon-large" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                            <input
                                type="text"
                                aria-label="Search resources"
                                aria-controls={editorial ? 'resource-results' : undefined}
                                className="search-input-large"
                                placeholder="Search for tools, inspiration, articles..."
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                autoFocus={false}
                            />
                        </div>
                        {canManage && (
                            <a href={manageHref} className="submit-to-hub-btn">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <line x1="12" y1="5" x2="12" y2="19"></line>
                                    <line x1="5" y1="12" x2="19" y2="12"></line>
                                </svg>
                                Add resource
                            </a>
                        )}
                    </div>

                    {/* Audience Filters */}
                    <div className="audience-section" role="group" aria-label="Filter resources by audience">
                        <div className="audience-label">Find resources relevant for:</div>
                        <div className="audience-filters">
                            <button
                                className={`filter-chip ${audience === '' ? 'active' : ''}`}
                                aria-pressed={audience === ''}
                                onClick={() => setAudience('')}
                            >
                                Everyone
                            </button>
                            {audiences.map(aud => (
                                <button
                                    key={aud}
                                    className={`filter-chip ${audience === aud ? 'active' : ''}`}
                                    aria-pressed={audience === aud}
                                    onClick={() => setAudience(aud === audience ? '' : aud)}
                                >
                                    {aud}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Resources Grid */}
            {editorial && (
                <div className="resource-results-heading">
                    <h2>{query.trim() || audience ? 'Filtered resources' : 'All resources'}</h2>
                    <div className="resource-results-meta">
                        <span role="status" aria-live="polite" aria-atomic="true">
                            {filteredResources.length} {filteredResources.length === 1 ? 'resource' : 'resources'}
                        </span>
                        {(query || audience) && <button className="resource-clear" onClick={() => { setQuery(''); setAudience(''); }}>Clear filters</button>}
                    </div>
                </div>
            )}
            {hasAffiliateResources && (
                <aside
                    role="note"
                    aria-label="Affiliate disclosure"
                    data-affiliate-disclosure
                    className="resource-affiliate-disclosure"
                >
                    <p>{AMAZON_DISCLOSURE_TEXT}</p>
                </aside>
            )}
            <div className="resource-grid" id={editorial ? 'resource-results' : undefined}>
                {filteredResources.map(res => (
                    <div key={res.id} style={{ height: '100%', animation: editorial ? undefined : 'fadeIn 0.3s ease' }}>
                        <ReactResourceCard resource={res} editorial={editorial} />
                    </div>
                ))}
            </div>

            {filteredResources.length === 0 && (
                <div className="resource-empty" style={{ textAlign: 'center', padding: '64px 0', color: 'var(--text-secondary)' }}>
                    <p style={{ fontSize: '1.2rem', marginBottom: '8px' }}>No matches found.</p>
                    <button
                        onClick={() => { setQuery(''); setAudience(''); }}
                        style={{ background: 'none', border: 'none', textDecoration: 'underline', cursor: 'pointer', color: 'inherit' }}
                    >
                        Clear Filters
                    </button>
                </div>
            )}

            <style>{`
            .feed-container {
                display: flex;
                flex-direction: column;
                gap: 32px;
            }

            .resource-discovery {
                display: flex;
                flex-direction: column;
                gap: 32px;
            }

            /* Large Search */
            .filter-header {
                width: 100%;
                display: flex;
                gap: 16px;
                align-items: center;
                flex-wrap: wrap;
            }

            .search-wrapper-large {
                position: relative;
                flex: 1;
                min-width: 300px;
                max-width: 600px;
            }

            .search-input-large {
                width: 100%;
                padding: 16px 24px 16px 60px;
                border-radius: 12px;
                border: 1px solid var(--border-subtle);
                background: var(--bg-surface);
                color: var(--text-primary);
                font-size: 1.1rem;
                font-family: inherit;
                box-shadow: 0 4px 12px color-mix(in srgb, var(--ui-shadow-color) 3%, transparent);
                transition: all 0.2s ease;
            }

            .search-input-large:focus {
                outline: none;
                border-color: var(--text-primary);
                box-shadow: 0 8px 24px color-mix(in srgb, var(--ui-shadow-color) 8%, transparent);
            }

            .search-icon-large {
                position: absolute;
                left: 24px;
                top: 50%;
                transform: translateY(-50%);
                color: var(--text-tertiary);
                pointer-events: none;
                opacity: 0.7;
            }

            .submit-to-hub-btn {
                display: inline-flex;
                align-items: center;
                gap: 10px;
                padding: 16px 32px;
                border-radius: 12px;
                background: var(--btn-primary-bg);
                color: var(--btn-primary-text);
                font-size: 1.05rem;
                font-weight: 600;
                text-decoration: none;
                white-space: nowrap;
                box-shadow: 0 4px 12px color-mix(in srgb, var(--ui-shadow-color) 10%, transparent);
                transition: all 0.2s ease;
                border: 1px solid var(--btn-primary-bg);
            }

            a.submit-to-hub-btn:link,
            a.submit-to-hub-btn:visited,
            a.submit-to-hub-btn:hover,
            a.submit-to-hub-btn:focus-visible {
                color: var(--color-primary-text);
                text-decoration: none;
                -webkit-text-fill-color: var(--color-primary-text);
            }

            a.submit-to-hub-btn:hover,
            a.submit-to-hub-btn:focus-visible {
                transform: translateY(-1px);
                background: color-mix(in srgb, var(--btn-primary-bg) 88%, black);
                border-color: color-mix(in srgb, var(--btn-primary-bg) 88%, black);
                color: var(--color-primary-text);
                box-shadow: 0 6px 16px color-mix(in srgb, var(--ui-shadow-color) 15%, transparent);
            }

            .submit-to-hub-btn svg {
                flex-shrink: 0;
            }

            /* Audience Section */
            .audience-section {
                text-align: left; /* Left align label */
            }

            .audience-label {
                font-size: 13px;
                color: var(--text-secondary);
                margin-bottom: 12px;
                text-transform: uppercase;
                letter-spacing: 0.05em;
                font-weight: 600;
            }
            
            .audience-filters {
                display: flex;
                flex-wrap: wrap;
                justify-content: flex-start; /* Left align chips */
                gap: 12px;
            }

            .filter-chip {
                padding: 8px 20px;
                border-radius: 100px;
                background: transparent;
                border: 1px solid var(--border-subtle);
                color: var(--text-secondary);
                font-size: 14px;
                font-weight: 500;
                cursor: pointer;
                transition: all 0.2s cubic-bezier(0.2, 0, 0, 1);
            }

            .filter-chip:hover {
                background: var(--bg-surface-hover);
                transform: translateY(-2px);
            }

            .filter-chip.active {
                background: var(--chip-active-bg);
                color: var(--chip-active-text);
                border-color: var(--chip-active-bg);
                box-shadow: 0 4px 12px color-mix(in srgb, var(--ui-shadow-color) 15%, transparent);
                transform: scale(1.05);
            }

            /* Grid Animation */
            @keyframes fadeIn {
                from { opacity: 0; transform: translateY(10px); }
                to { opacity: 1; transform: translateY(0); }
            }

            .resource-affiliate-disclosure {
                padding: 0.75rem 1rem;
                border: 1px solid color-mix(in srgb, var(--color-text) 24%, transparent);
                border-left: 3px solid var(--color-primary);
                border-radius: 10px;
                background: var(--color-surface);
                color: var(--color-text);
            }

            .resource-affiliate-disclosure p {
                margin: 0;
                font: var(--type-role-label-font);
                letter-spacing: var(--type-role-label-track);
            }

            .resource-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
                gap: 24px;
                margin-top: 16px;
            }

            /* Styles reused from Card */
            .resource-card-react {
                display: flex;
                flex-direction: column;
                background: var(--bg-surface);
                border: 1px solid var(--border-subtle);
                border-radius: 12px;
                overflow: hidden;
                height: 100%;
                transition: transform 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease;
                text-decoration: none;
                position: relative;
                border-left: 4px solid var(--accent-color);
                cursor: pointer;
            }

            .resource-card-react:hover {
                transform: translateY(-4px);
                box-shadow: 0 12px 24px color-mix(in srgb, var(--ui-shadow-color) 8%, transparent);
                border-color: var(--border-strong);
            }

            .thumbnail-container {
                aspect-ratio: 16/9;
                position: relative;
                background: var(--bg-surface-hover);
                overflow: hidden;
                border-bottom: 1px solid var(--border-subtle);
            }

            .thumbnail {
                width: 100%;
                height: 100%;
                object-fit: cover;
                transition: transform 0.5s ease, filter 0.5s ease, opacity 0.5s ease;
                filter: grayscale(0.8) opacity(0.8);
            }

             .resource-card-react:hover .thumbnail {
                transform: scale(1.05);
                filter: grayscale(0) opacity(1);
            }

            .thumbnail-placeholder {
                width: 100%;
                height: 100%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 2rem;
                opacity: 0.3;
            }
            .content {
                padding: 16px;
                display: flex;
                flex-direction: column;
                flex-grow: 1;
            }

            .header-row {
                display: flex;
                align-items: baseline;
                gap: 8px;
                margin-bottom: 8px;
            }

            .audience-dot {
                width: 6px;
                height: 6px;
                border-radius: 50%;
                background-color: var(--accent-color);
                flex-shrink: 0;
            }

            .title {
                font-size: 16px;
                font-weight: 700;
                color: var(--text-primary);
                margin: 0 0 8px 0;
                line-height: 1.4;
                /* Two-line support with fixed height */
                display: -webkit-box;
                -webkit-line-clamp: 2;
                -webkit-box-orient: vertical;
                overflow: hidden;
                min-height: 44px; /* Ensures consistent card height */
            }

            .description {
                font-size: 14px;
                color: var(--text-secondary);
                margin-bottom: 16px;
                line-height: 1.5;
                display: -webkit-box;
                -webkit-line-clamp: 2;
                -webkit-box-orient: vertical;
                overflow: hidden;
            }

            .meta {
                margin-top: auto;
            }

            .tags {
                display: flex;
                gap: 6px;
                flex-wrap: wrap;
            }

            .tag {
                font-size: 11px;
                color: var(--text-secondary);
                background: var(--bg-surface-hover);
                padding: 2px 8px;
                border-radius: 4px;
                border: 1px solid var(--border-subtle);
                font-weight: 500;
            }

            .resource-card-react:hover .title {
                color: var(--accent-color);
            }

            .hover-cue {
                position: absolute;
                left: var(--cursor-x, 50%);
                top: var(--cursor-y, 50%);
                transform: translate(14px, -18px) scale(0.95);
                pointer-events: none;
                opacity: 0;
                transition: opacity 0.15s ease, transform 0.15s ease;
                background: rgba(17, 24, 39, 0.9);
                color: #f9fafb;
                border: 1px solid color-mix(in srgb, var(--color-surface) 25%, transparent);
                border-radius: 999px;
                padding: 6px 10px;
                font-size: 11px;
                font-weight: 600;
                letter-spacing: 0.01em;
                white-space: nowrap;
                z-index: 4;
            }

            .resource-card-react:hover .hover-cue {
                opacity: 1;
                transform: translate(14px, -18px) scale(1);
            }

            @media (hover: none), (pointer: coarse) {
                .hover-cue {
                    display: none;
                }
            }

        `}</style>
        </div>
    );
}
