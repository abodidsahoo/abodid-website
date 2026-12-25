import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    listPhotoStoryData,
    syncPhotoStoriesFromPhotography,
    updateProjectCoreStoryline,
    upsertPhotoStoryByUrl,
    upsertPhotoStoryLabelsByUrl,
} from '../../lib/services/photoStories';
import {
    getPhotoStoryProjectsFingerprint,
    markPhotoStoriesSynced,
    readPhotoStoryCache,
    revalidatePhotoStoryCache,
    shouldSyncPhotoStories,
    writePhotoStoryCache,
} from '../../lib/services/photoStoriesCache';
import AdminPageHeader from './AdminPageHeader';

function getPhotoStoryThumbnailUrl(photoUrl) {
    if (typeof photoUrl !== 'string' || !photoUrl.trim()) return '';
    try {
        const parsed = new URL(photoUrl);
        if (parsed.hostname !== 'assets.abodid.com') return photoUrl;
        const nextPath = parsed.pathname.replace(/^(\/photos\/variants\/[^/]+)\/1600\//, '$1/800/');
        if (nextPath === parsed.pathname) return photoUrl;
        parsed.pathname = nextPath;
        return parsed.toString();
    } catch {
        return photoUrl;
    }
}

function splitPhotoUrl(photoUrl) {
    if (typeof photoUrl !== 'string' || !photoUrl.trim()) {
        return { location: '', pathLabel: '', href: '' };
    }
    try {
        const parsed = new URL(photoUrl);
        if (parsed.hostname === 'assets.abodid.com' && parsed.pathname.startsWith('/photos/')) {
            return {
                location: 'assets.abodid.com/photos',
                pathLabel: `${parsed.pathname.slice(1)}${parsed.search}${parsed.hash}`,
                href: photoUrl,
            };
        }
        return {
            location: parsed.hostname,
            pathLabel: `${parsed.pathname.replace(/^\/+/, '') || '/'}${parsed.search}${parsed.hash}`,
            href: photoUrl,
        };
    } catch {
        return { location: '', pathLabel: photoUrl, href: photoUrl };
    }
}

function getDefaultPhotoStory(asset, project) {
    if (!asset) return '';
    return asset.storyMarkdown || project?.coreStoryline || asset.sampleStoryMarkdown || '';
}

function PhotoStoryImage({ photoUrl, previewUrl, fullUrl, alt, preferOriginal = false }) {
    const [fallbackUrl, setFallbackUrl] = useState(null);
    const preferredSrc = preferOriginal
        ? (fullUrl || photoUrl)
        : (previewUrl || getPhotoStoryThumbnailUrl(photoUrl));
    const src = fallbackUrl === preferredSrc ? photoUrl : preferredSrc;

    if (!src) {
        return <div className="photo-story-image-empty">No cover</div>;
    }

    return (
        <img
            src={src}
            alt={alt}
            loading="lazy"
            decoding="async"
            onError={() => {
                if (src !== photoUrl) setFallbackUrl(preferredSrc);
            }}
        />
    );
}

function PhotoStoryUrl({ photoUrl }) {
    if (!photoUrl) return null;
    const displayUrl = splitPhotoUrl(photoUrl);

    return (
        <div className="story-url">
            {displayUrl.location && (
                <div className="story-url-location">
                    <span>Location</span>
                    <strong>{displayUrl.location}</strong>
                </div>
            )}
            <a href={displayUrl.href} target="_blank" rel="noopener noreferrer">
                <code>{displayUrl.pathLabel}</code>
            </a>
        </div>
    );
}

function PhotoStoryLightbox({ open, photoUrl, fullUrl, title, onClose }) {
    const dialogRef = useRef(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) {
            dialog.showModal();
        } else if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    if (!open || !photoUrl) return null;

    return (
        <dialog
            ref={dialogRef}
            className="photo-story-lightbox"
            aria-label={title ? `Full preview: ${title}` : 'Full photo preview'}
            onClose={onClose}
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div className="photo-story-lightbox-frame">
                <button
                    type="button"
                    className="photo-story-lightbox-close"
                    onClick={onClose}
                    aria-label="Close full preview"
                >
                    ×
                </button>
                <PhotoStoryImage
                    photoUrl={photoUrl}
                    fullUrl={fullUrl}
                    alt={title || 'Photo preview'}
                    preferOriginal
                />
            </div>
        </dialog>
    );
}

export default function PhotoStoryManager({ userId = null }) {
    const initialCacheRef = useRef(undefined);
    if (initialCacheRef.current === undefined) {
        initialCacheRef.current = readPhotoStoryCache({ userId });
    }
    const initialCache = initialCacheRef.current;

    const [projects, setProjects] = useState(() => initialCache?.projects || []);
    const [assets, setAssets] = useState(() => initialCache?.assets || []);
    const [loading, setLoading] = useState(() => !initialCache);
    const [showSyncStatus, setShowSyncStatus] = useState(false);
    const [saving, setSaving] = useState(false);
    const [coreSaving, setCoreSaving] = useState(false);
    const [labelSaving, setLabelSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [notice, setNotice] = useState('');
    const [openProjectId, setOpenProjectId] = useState('');
    const [selectedProjectId, setSelectedProjectId] = useState(() => initialCache?.projects[0]?.id || '');
    const [selectedPhotoUrl, setSelectedPhotoUrl] = useState('');
    const [storyDraft, setStoryDraft] = useState('');
    const [isDirty, setIsDirty] = useState(false);
    const [coreDraft, setCoreDraft] = useState('');
    const [isCoreDirty, setIsCoreDirty] = useState(false);
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const noticeTimeoutRef = useRef(null);
    const syncStatusTimeoutRef = useRef(null);
    const projectsRef = useRef(initialCache?.projects || []);
    const fingerprintRef = useRef(
        initialCache ? getPhotoStoryProjectsFingerprint(initialCache.projects) : '',
    );
    const activeStoryKeyRef = useRef('');
    const activeCoreKeyRef = useRef('');
    const isDirtyRef = useRef(false);
    const isCoreDirtyRef = useRef(false);
    isDirtyRef.current = isDirty;
    isCoreDirtyRef.current = isCoreDirty;

    const openProject = useMemo(
        () => projects.find((project) => project.id === openProjectId) || null,
        [projects, openProjectId],
    );

    const selectedProject = useMemo(() => {
        if (openProject) return openProject;
        return projects.find((project) => project.id === selectedProjectId) || null;
    }, [openProject, projects, selectedProjectId]);

    const selectedAsset = useMemo(() => {
        if (!openProject) return null;
        return openProject.assets.find((asset) => asset.photoUrl === selectedPhotoUrl) || null;
    }, [openProject, selectedPhotoUrl]);

    const completedCount = useMemo(
        () => assets.filter((asset) => asset.hasStory).length,
        [assets],
    );

    const showNotice = (message) => {
        setNotice(message);
        window.clearTimeout(noticeTimeoutRef.current);
        noticeTimeoutRef.current = window.setTimeout(() => setNotice(''), 3000);
    };

    const syncSelectionsToData = (data) => {
        setOpenProjectId((current) => (
            current && data.projects.some((project) => project.id === current) ? current : ''
        ));
        setSelectedProjectId((current) => {
            if (current && data.projects.some((project) => project.id === current)) return current;
            return data.projects[0]?.id || '';
        });
        setSelectedPhotoUrl((current) => {
            if (current && data.assets.some((asset) => asset.photoUrl === current)) return current;
            return '';
        });
    };

    const applyProjectsUpdate = (updater) => {
        const nextProjects = updater(projectsRef.current);
        const nextData = writePhotoStoryCache(nextProjects, { userId });
        projectsRef.current = nextData.projects;
        fingerprintRef.current = getPhotoStoryProjectsFingerprint(nextData.projects);
        setProjects(nextData.projects);
        setAssets(nextData.assets);
    };

    useEffect(() => {
        let cancelled = false;
        const cached = readPhotoStoryCache({ userId });
        const hasCachedData = Boolean(cached);

        if (cached) {
            const cachedFingerprint = getPhotoStoryProjectsFingerprint(cached.projects);
            if (cachedFingerprint !== fingerprintRef.current) {
                projectsRef.current = cached.projects;
                fingerprintRef.current = cachedFingerprint;
                setProjects(cached.projects);
                setAssets(cached.assets);
                syncSelectionsToData(cached);
            }
            setLoading(false);
            window.clearTimeout(syncStatusTimeoutRef.current);
            syncStatusTimeoutRef.current = window.setTimeout(() => {
                if (!cancelled) setShowSyncStatus(true);
            }, 250);
        } else {
            setLoading(true);
        }

        const refreshAssets = async () => {
            try {
                const result = await revalidatePhotoStoryCache(listPhotoStoryData, { userId });
                if (cancelled) return;

                if (result.committed && result.data) {
                    const nextFingerprint = getPhotoStoryProjectsFingerprint(result.data.projects);
                    if (!hasCachedData || nextFingerprint !== fingerprintRef.current) {
                        projectsRef.current = result.data.projects;
                        fingerprintRef.current = nextFingerprint;
                        setProjects(result.data.projects);
                        setAssets(result.data.assets);
                        syncSelectionsToData(result.data);
                    }
                    setErrorMsg('');
                }

                // Auto-sync missing blank photo_stories rows in the background when due.
                if (shouldSyncPhotoStories({ userId })) {
                    syncPhotoStoriesFromPhotography()
                        .then(() => {
                            markPhotoStoriesSynced({ userId });
                        })
                        .catch((syncError) => {
                            console.warn('Background photo story sync failed:', syncError);
                        });
                }
            } catch (error) {
                if (cancelled) return;
                console.error(error);
                if (hasCachedData) {
                    setErrorMsg('Could not refresh photo stories. Showing cached data.');
                } else {
                    setErrorMsg(error?.message || 'Failed to load photo stories.');
                }
            } finally {
                window.clearTimeout(syncStatusTimeoutRef.current);
                if (!cancelled) {
                    setLoading(false);
                    setShowSyncStatus(false);
                }
            }
        };

        void refreshAssets();

        return () => {
            cancelled = true;
            window.clearTimeout(syncStatusTimeoutRef.current);
        };
    }, [userId]);

    useEffect(() => {
        return () => {
            window.clearTimeout(noticeTimeoutRef.current);
            window.clearTimeout(syncStatusTimeoutRef.current);
        };
    }, []);

    useEffect(() => {
        if (!openProject || !selectedAsset) {
            activeStoryKeyRef.current = '';
            setStoryDraft('');
            setIsDirty(false);
            return;
        }
        const nextKey = `${openProject.id}::${selectedAsset.photoUrl}`;
        const keyChanged = activeStoryKeyRef.current !== nextKey;
        if (!keyChanged && isDirtyRef.current) return;
        activeStoryKeyRef.current = nextKey;
        setStoryDraft(getDefaultPhotoStory(selectedAsset, openProject));
        setIsDirty(false);
    }, [
        openProject?.id,
        openProject?.coreStoryline,
        selectedAsset?.photoUrl,
        selectedAsset?.storyMarkdown,
        selectedAsset?.sampleStoryMarkdown,
    ]);

    useEffect(() => {
        if (!selectedProject) {
            activeCoreKeyRef.current = '';
            setCoreDraft('');
            setIsCoreDirty(false);
            return;
        }
        const nextKey = selectedProject.id;
        const keyChanged = activeCoreKeyRef.current !== nextKey;
        if (!keyChanged && isCoreDirtyRef.current) return;
        activeCoreKeyRef.current = nextKey;
        setCoreDraft(selectedProject.coreStoryline || '');
        setIsCoreDirty(false);
    }, [selectedProject?.id, selectedProject?.coreStoryline]);

    const confirmLeaveUnsaved = (targetKind) => {
        if (isDirty) {
            return window.confirm('You have unsaved text for this photo. Switch anyway?');
        }
        if (isCoreDirty) {
            return window.confirm(`You have unsaved changes to this project's core storyline. ${targetKind} anyway?`);
        }
        return true;
    };

    const handleSelectBucket = (projectId) => {
        if (projectId === selectedProjectId) return;
        if (!confirmLeaveUnsaved('Switch')) return;
        setSelectedProjectId(projectId);
        setLightboxOpen(false);
    };

    const handleOpenProject = (projectId) => {
        const target = projects.find((project) => project.id === projectId);
        if (!target) return;
        if (openProjectId !== projectId && !confirmLeaveUnsaved('Open folder')) return;

        setSelectedProjectId(projectId);
        setOpenProjectId(projectId);
        setLightboxOpen(false);
        setSelectedPhotoUrl((current) => (
            current && target.assets.some((asset) => asset.photoUrl === current)
                ? current
                : target.assets[0]?.photoUrl || ''
        ));
    };

    const handleCloseProject = () => {
        if (!confirmLeaveUnsaved('Go back')) return;
        setSelectedProjectId(openProjectId || selectedProjectId);
        setOpenProjectId('');
        setLightboxOpen(false);
    };

    const handleSelectPhoto = (photoUrl) => {
        if (photoUrl !== selectedPhotoUrl && isDirty) {
            const confirmLeave = window.confirm('You have unsaved text for this photo. Switch anyway?');
            if (!confirmLeave) return;
        }
        setSelectedPhotoUrl(photoUrl);
    };

    const patchPhotoInState = (photoUrl, updater) => {
        applyProjectsUpdate((prev) => prev.map((project) => {
            if (!project.assets.some((asset) => asset.photoUrl === photoUrl)) return project;
            const nextAssets = project.assets.map((asset) => (
                asset.photoUrl === photoUrl ? updater(asset) : asset
            ));
            return {
                ...project,
                assets: nextAssets,
                completedCount: nextAssets.filter((asset) => asset.hasStory).length,
            };
        }));
    };

    const handleUpdateStory = async () => {
        if (!selectedAsset) return;

        setSaving(true);
        setErrorMsg('');

        try {
            const saved = await upsertPhotoStoryByUrl(selectedAsset.photoUrl, storyDraft);
            const nextStory = saved.story_markdown || '';

            patchPhotoInState(selectedAsset.photoUrl, (asset) => ({
                ...asset,
                storyId: saved.id,
                storyMarkdown: nextStory,
                sampleStoryMarkdown: saved.sample_story_markdown || asset.sampleStoryMarkdown || '',
                effectiveStoryMarkdown: nextStory
                    || asset.projectCoreStoryline
                    || saved.sample_story_markdown
                    || asset.sampleStoryMarkdown
                    || '',
                isStoryLocked: Boolean(saved.is_story_locked),
                hasStory: Boolean(saved.is_story_locked),
                storyUpdatedAt: saved.updated_at,
                storyCreatedAt: saved.created_at,
            }));

            setIsDirty(false);
            showNotice('Story updated and locked to this photo URL.');
        } catch (error) {
            console.error(error);
            setErrorMsg(error?.message || 'Failed to update story.');
        } finally {
            setSaving(false);
        }
    };

    const handlePullCoreStoryline = () => {
        if (!openProject?.coreStoryline?.trim()) return;
        setStoryDraft(openProject.coreStoryline);
        setIsDirty(true);
        showNotice('Core storyline pulled into draft. Edit as needed and click Update Story.');
    };

    const handleSaveCoreStoryline = async () => {
        if (!selectedProject) return;

        setCoreSaving(true);
        setErrorMsg('');

        try {
            const saved = await updateProjectCoreStoryline(selectedProject.id, coreDraft);
            const nextCore = saved.core_storyline || '';

            applyProjectsUpdate((prev) => prev.map((project) => {
                if (project.id !== selectedProject.id) return project;
                return {
                    ...project,
                    coreStoryline: nextCore,
                    assets: project.assets.map((asset) => ({
                        ...asset,
                        projectCoreStoryline: nextCore,
                        effectiveStoryMarkdown: asset.storyMarkdown || nextCore || asset.sampleStoryMarkdown || '',
                    })),
                };
            }));

            setIsCoreDirty(false);
            showNotice(`Core storyline saved for ${selectedProject.title}.`);
        } catch (error) {
            console.error(error);
            setErrorMsg(error?.message || 'Failed to save core storyline.');
        } finally {
            setCoreSaving(false);
        }
    };

    const handleToggleLabel = async (labelKey) => {
        if (!selectedAsset) return;

        const isArtToggle = labelKey === 'art';
        const nextValue = isArtToggle ? !selectedAsset.isArt : !selectedAsset.isCommercial;
        setLabelSaving(true);
        setErrorMsg('');

        try {
            const saved = await upsertPhotoStoryLabelsByUrl(selectedAsset.photoUrl, {
                isArt: isArtToggle ? nextValue : undefined,
                isCommercial: isArtToggle ? undefined : nextValue,
            });

            patchPhotoInState(selectedAsset.photoUrl, (asset) => ({
                ...asset,
                storyId: saved.id,
                sampleStoryMarkdown: saved.sample_story_markdown || asset.sampleStoryMarkdown || '',
                effectiveStoryMarkdown: (saved.story_markdown || asset.storyMarkdown || '')
                    || asset.projectCoreStoryline
                    || (saved.sample_story_markdown || asset.sampleStoryMarkdown || ''),
                isStoryLocked: Boolean(saved.is_story_locked),
                hasStory: Boolean(saved.is_story_locked),
                isArt: Boolean(saved.is_art),
                isCommercial: Boolean(saved.is_commercial),
                storyUpdatedAt: saved.updated_at,
                storyCreatedAt: saved.created_at,
            }));
        } catch (error) {
            console.error(error);
            setErrorMsg(error?.message || 'Failed to update labels.');
        } finally {
            setLabelSaving(false);
        }
    };

    const lightboxPhotoUrl = openProject ? selectedAsset?.photoUrl : selectedProject?.coverImage;
    const lightboxFullUrl = openProject ? selectedAsset?.fullUrl : selectedProject?.coverFullUrl;
    const lightboxTitle = openProject ? selectedAsset?.projectTitle : selectedProject?.title;

    return (
        <section className="photo-story-manager" aria-labelledby="photo-stories-title">
            <div className="photo-story-header">
                <AdminPageHeader
                    className="photo-story-page-header"
                    headingId="photo-stories-title"
                    title="Photo Stories"
                    description="Every photo carries a story."
                />
                {!loading && (
                    <div className="photo-story-header-actions">
                        <div
                            className="photo-story-count"
                            aria-label={`${completedCount} of ${assets.length} photo stories completed`}
                        >
                            <strong>{completedCount}<span>/{assets.length}</span></strong>
                            <small>
                                stories completed
                                {showSyncStatus && <span role="status" aria-live="polite"> · syncing…</span>}
                            </small>
                        </div>
                    </div>
                )}
            </div>

            {notice && <div className="photo-story-notice success">{notice}</div>}
            {errorMsg && <div className="photo-story-notice error">{errorMsg}</div>}

            {loading ? (
                <div className="photo-story-loading" role="status" aria-live="polite">
                    <span className="photo-story-loading-label">Loading photo stories…</span>
                </div>
            ) : (
                <div className="photo-story-layout">
                    <section className="photo-grid-panel">
                        {openProject ? (
                            <>
                                <div className="panel-header-bar">
                                    <button
                                        type="button"
                                        className="bucket-back-btn"
                                        onClick={handleCloseProject}
                                    >
                                        ← Photo Buckets
                                    </button>
                                    <div className="panel-header-meta">
                                        <span className="panel-title-inline">{openProject.title}</span>
                                        <span className="panel-count-inline">
                                            {openProject.completedCount}/{openProject.assets.length}
                                        </span>
                                    </div>
                                </div>
                                <div className="photo-grid-scroll">
                                    <div className="photo-grid photo-grid--thumbs">
                                        {openProject.assets.map((asset) => (
                                            <button
                                                type="button"
                                                key={asset.photoUrl}
                                                className={`photo-tile ${asset.photoUrl === selectedPhotoUrl ? 'active' : ''}`}
                                                onClick={() => handleSelectPhoto(asset.photoUrl)}
                                                title={asset.projectTitle}
                                            >
                                                <PhotoStoryImage
                                                    photoUrl={asset.photoUrl}
                                                    previewUrl={asset.previewUrl}
                                                    fullUrl={asset.fullUrl}
                                                    alt={asset.projectTitle}
                                                />
                                                <span className={`story-dot ${asset.hasStory ? 'done' : 'pending'}`} />
                                                <span className="photo-tile-meta">
                                                    {asset.sourceType === 'cover' ? 'Cover' : 'Gallery'}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="panel-header-bar">
                                    <div className="panel-title">Photo Buckets</div>
                                    <span className="panel-hint">
                                        {projects.length} projects · Double-click to open
                                    </span>
                                </div>
                                <div className="photo-grid-scroll">
                                    <div className="photo-grid photo-grid--buckets">
                                        {projects.map((project) => {
                                            const hasCore = Boolean(project.coreStoryline?.trim());
                                            const isActive = project.id === selectedProjectId;
                                            return (
                                                <article
                                                    key={project.id}
                                                    className={`bucket-card ${isActive ? 'active' : ''}`}
                                                >
                                                    <button
                                                        type="button"
                                                        className="bucket-card-select"
                                                        onClick={() => handleSelectBucket(project.id)}
                                                        onDoubleClick={() => handleOpenProject(project.id)}
                                                        onKeyDown={(event) => {
                                                            if (event.key === 'Enter') {
                                                                event.preventDefault();
                                                                handleOpenProject(project.id);
                                                            }
                                                        }}
                                                        aria-label={`${project.title} — ${project.completedCount} of ${project.assets.length} stories completed. Press Enter or double-click to open.`}
                                                    >
                                                        <PhotoStoryImage
                                                            photoUrl={project.coverImage}
                                                            previewUrl={project.coverPreviewUrl}
                                                            fullUrl={project.coverFullUrl}
                                                            alt={project.title}
                                                        />
                                                        <span className="bucket-card-scrim" aria-hidden="true" />
                                                        <span className="bucket-card-info">
                                                            {project.category.length > 0 && (
                                                                <span className="bucket-card-category">
                                                                    {project.category.slice(0, 2).join(' · ')}
                                                                </span>
                                                            )}
                                                            <strong className="bucket-card-title">{project.title}</strong>
                                                            <span className="bucket-card-stats">
                                                                <span>{project.completedCount}/{project.assets.length} stories</span>
                                                                {hasCore && <span className="bucket-core-badge">Core</span>}
                                                            </span>
                                                        </span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="bucket-card-open"
                                                        onClick={() => handleOpenProject(project.id)}
                                                        aria-label={`Open ${project.title} folder`}
                                                        title="Open folder"
                                                    >
                                                        Open →
                                                    </button>
                                                </article>
                                            );
                                        })}
                                    </div>
                                </div>
                            </>
                        )}
                    </section>

                    <aside className="story-editor-panel">
                        {openProject ? (
                            <>
                                <div className="panel-title">Story of the Photo</div>
                                {selectedAsset ? (
                                    <>
                                        <div className="selected-meta">
                                            <div className="selected-meta-title">{selectedAsset.projectTitle}</div>
                                            <div className="label-toggle-row">
                                                <button
                                                    type="button"
                                                    className={`label-pill art ${selectedAsset.isArt ? 'active' : ''}`}
                                                    onClick={() => handleToggleLabel('art')}
                                                    disabled={labelSaving || saving}
                                                >
                                                    Art
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`label-pill commercial ${selectedAsset.isCommercial ? 'active' : ''}`}
                                                    onClick={() => handleToggleLabel('commercial')}
                                                    disabled={labelSaving || saving}
                                                >
                                                    Commercial
                                                </button>
                                            </div>
                                        </div>

                                        <div className="story-workspace">
                                            <button
                                                type="button"
                                                className="selected-photo-preview"
                                                onClick={() => setLightboxOpen(true)}
                                                aria-label={`Open ${selectedAsset.projectTitle} preview in lightbox`}
                                            >
                                                <PhotoStoryImage
                                                    photoUrl={selectedAsset.photoUrl}
                                                    previewUrl={selectedAsset.previewUrl}
                                                    fullUrl={selectedAsset.fullUrl}
                                                    alt={`${selectedAsset.projectTitle} preview`}
                                                />
                                            </button>

                                            <div className="story-editor-column">
                                                <textarea
                                                    className="story-textarea"
                                                    value={storyDraft}
                                                    onChange={(event) => {
                                                        setStoryDraft(event.target.value);
                                                        setIsDirty(true);
                                                    }}
                                                    placeholder="Write a short markdown-style story for this photo..."
                                                />

                                                <div className="story-editor-actions">
                                                    <button
                                                        type="button"
                                                        className="update-story-btn"
                                                        disabled={saving || labelSaving}
                                                        onClick={handleUpdateStory}
                                                    >
                                                        {saving ? 'Updating...' : 'Update Story'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="reset-story-btn"
                                                        disabled={saving || labelSaving || !openProject.coreStoryline?.trim()}
                                                        onClick={handlePullCoreStoryline}
                                                        title={openProject.coreStoryline?.trim()
                                                            ? 'Load this project’s default core storyline into the editor'
                                                            : 'Add a core storyline on the project bucket first'}
                                                    >
                                                        Pull core storyline
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="reset-story-btn"
                                                        disabled={saving || labelSaving}
                                                        onClick={() => {
                                                            setStoryDraft(getDefaultPhotoStory(selectedAsset, openProject));
                                                            setIsDirty(false);
                                                        }}
                                                    >
                                                        Reset
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        <PhotoStoryUrl photoUrl={selectedAsset.previewUrl || selectedAsset.photoUrl} />
                                    </>
                                ) : (
                                    <p className="empty-select">Select a photo to edit its story.</p>
                                )}
                            </>
                        ) : (
                            <>
                                <div className="panel-title">Core Storyline</div>
                                {selectedProject ? (
                                    <>
                                        <div className="selected-meta">
                                            <div className="selected-meta-title">{selectedProject.title}</div>
                                            <span className="selected-meta-count">
                                                {selectedProject.completedCount}/{selectedProject.assets.length} stories written
                                            </span>
                                        </div>

                                        <div className="story-workspace">
                                            <button
                                                type="button"
                                                className="selected-photo-preview"
                                                onClick={() => setLightboxOpen(true)}
                                                aria-label={`Open ${selectedProject.title} cover preview in lightbox`}
                                            >
                                                <PhotoStoryImage
                                                    photoUrl={selectedProject.coverImage}
                                                    previewUrl={selectedProject.coverPreviewUrl}
                                                    fullUrl={selectedProject.coverFullUrl}
                                                    alt={`${selectedProject.title} cover preview`}
                                                />
                                            </button>

                                            <div className="story-editor-column">
                                                <textarea
                                                    className="story-textarea"
                                                    value={coreDraft}
                                                    onChange={(event) => {
                                                        setCoreDraft(event.target.value);
                                                        setIsCoreDirty(true);
                                                    }}
                                                    placeholder="Write a default storyline shared by this project. Photos without their own story pull this automatically..."
                                                />

                                                <div className="story-editor-actions">
                                                    <button
                                                        type="button"
                                                        className="update-story-btn"
                                                        disabled={coreSaving}
                                                        onClick={handleSaveCoreStoryline}
                                                    >
                                                        {coreSaving ? 'Saving...' : 'Save Core Storyline'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="reset-story-btn"
                                                        disabled={coreSaving}
                                                        onClick={() => {
                                                            setCoreDraft(selectedProject.coreStoryline || '');
                                                            setIsCoreDirty(false);
                                                        }}
                                                    >
                                                        Reset
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="reset-story-btn"
                                                        disabled={coreSaving}
                                                        onClick={() => handleOpenProject(selectedProject.id)}
                                                    >
                                                        Open folder →
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        <PhotoStoryUrl photoUrl={selectedProject.coverPreviewUrl || selectedProject.coverImage} />
                                    </>
                                ) : (
                                    <p className="empty-select">Select a project bucket to set its core storyline.</p>
                                )}
                            </>
                        )}
                    </aside>
                </div>
            )}

            <PhotoStoryLightbox
                open={lightboxOpen}
                photoUrl={lightboxPhotoUrl}
                fullUrl={lightboxFullUrl}
                title={lightboxTitle}
                onClose={() => setLightboxOpen(false)}
            />

            <style>{`
                .photo-story-manager {
                    width: 100%;
                    max-width: var(--admin-page-content-max);
                    flex: 1 1 auto;
                    min-height: 0;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 0.7rem;
                    overflow: hidden;
                }

                .photo-story-loading {
                    flex: 1 1 auto;
                    min-height: 220px;
                    border: 1px solid var(--border-subtle);
                    border-radius: 12px;
                    background: var(--bg-surface);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 2rem;
                    text-align: center;
                }

                .photo-story-loading-label {
                    color: var(--text-secondary);
                    font-size: 0.84rem;
                    font-weight: 600;
                }

                .photo-story-header {
                    flex: 0 0 auto;
                    display: flex;
                    justify-content: space-between;
                    gap: 2rem;
                    align-items: flex-end;
                    padding: var(--admin-page-heading-offset-block) var(--admin-page-heading-offset-inline) 0.9rem;
                    border-bottom: 1px solid var(--border-subtle);
                }

                .photo-story-page-header {
                    min-width: 0;
                    flex: 1 1 34rem;
                }

                .photo-story-header-actions {
                    display: flex;
                    align-items: center;
                    flex: 0 0 auto;
                    gap: 0.9rem;
                    padding-bottom: 0.25rem;
                }

                .photo-story-count {
                    display: flex;
                    flex-direction: column;
                    align-items: flex-end;
                    gap: 0.15rem;
                }

                .photo-story-count strong {
                    color: var(--text-primary);
                    font-size: var(--admin-page-subtitle-size);
                    font-weight: 420;
                    line-height: 1;
                    letter-spacing: -0.035em;
                }

                .photo-story-count strong span {
                    color: var(--text-tertiary);
                    font-weight: 300;
                }

                .photo-story-count small {
                    color: var(--text-tertiary);
                    font-size: 0.62rem;
                }

                .photo-story-notice {
                    flex: 0 0 auto;
                    border-radius: 8px;
                    padding: 0.55rem 0.75rem;
                    font-size: 0.78rem;
                }

                .photo-story-notice.success {
                    background: rgba(16, 185, 129, 0.12);
                    border: 1px solid rgba(16, 185, 129, 0.35);
                    color: #34d399;
                }

                .photo-story-notice.error {
                    background: rgba(239, 68, 68, 0.1);
                    border: 1px solid rgba(239, 68, 68, 0.35);
                    color: #fca5a5;
                }

                .photo-story-layout {
                    flex: 1 1 auto;
                    min-height: 0;
                    display: grid;
                    grid-template-columns: minmax(0, 1.45fr) minmax(300px, 1fr);
                    gap: 0.9rem;
                    overflow: hidden;
                }

                .photo-grid-panel,
                .story-editor-panel {
                    border: 1px solid var(--border-subtle);
                    background: var(--bg-surface);
                    border-radius: 12px;
                    padding: 0.8rem;
                    min-height: 0;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 0.6rem;
                    overflow: hidden;
                }

                .panel-header-bar {
                    flex: 0 0 auto;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.65rem;
                    min-width: 0;
                }

                .panel-header-meta {
                    display: flex;
                    align-items: baseline;
                    gap: 0.5rem;
                    min-width: 0;
                    overflow: hidden;
                }

                .panel-title {
                    font-size: 0.75rem;
                    letter-spacing: 0.08em;
                    text-transform: uppercase;
                    color: var(--text-secondary);
                    font-weight: 700;
                    flex: 0 0 auto;
                }

                .panel-title-inline {
                    font-size: 0.82rem;
                    font-weight: 650;
                    color: var(--text-primary);
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }

                .panel-count-inline,
                .panel-hint {
                    font-size: 0.7rem;
                    color: var(--text-tertiary);
                    white-space: nowrap;
                    flex: 0 0 auto;
                }

                .bucket-back-btn {
                    flex: 0 0 auto;
                    border: 1px solid var(--border-subtle);
                    border-radius: 7px;
                    background: transparent;
                    color: var(--text-primary);
                    padding: 0.32rem 0.62rem;
                    font-size: 0.72rem;
                    font-weight: 600;
                    cursor: pointer;
                    white-space: nowrap;
                }

                .bucket-back-btn:hover,
                .bucket-back-btn:focus-visible {
                    background: var(--bg-surface-hover);
                    border-color: var(--border-strong);
                    outline: none;
                }

                .photo-grid-scroll {
                    flex: 1 1 auto;
                    min-height: 0;
                    overflow-y: auto;
                    overflow-x: hidden;
                    padding-right: 0.25rem;
                    overscroll-behavior: contain;
                }

                .photo-grid {
                    display: grid;
                    width: 100%;
                    align-content: start;
                    grid-auto-rows: max-content;
                    padding-bottom: 0.25rem;
                }

                .photo-grid--buckets {
                    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
                    gap: 0.85rem;
                }

                .photo-grid--thumbs {
                    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
                    gap: 0.6rem;
                }

                .bucket-card {
                    position: relative;
                    width: 100%;
                    min-height: 0;
                    border: 1px solid var(--border-subtle);
                    border-radius: 12px;
                    background: color-mix(in srgb, var(--ui-shadow-color) 18%, transparent);
                    aspect-ratio: 4 / 3;
                    overflow: hidden;
                    transition: border-color 140ms ease, box-shadow 140ms ease;
                }

                .bucket-card.active {
                    border-color: var(--text-primary);
                    box-shadow: 0 0 0 1px var(--text-primary);
                }

                .bucket-card-select {
                    width: 100%;
                    height: 100%;
                    padding: 0;
                    border: 0;
                    background: transparent;
                    color: inherit;
                    display: block;
                    position: relative;
                    text-align: left;
                    cursor: pointer;
                }

                .bucket-card-select:focus-visible {
                    outline: 2px solid var(--text-primary);
                    outline-offset: -2px;
                }

                .bucket-card-select img,
                .photo-story-image-empty {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }

                .photo-story-image-empty {
                    display: grid;
                    place-items: center;
                    color: var(--text-tertiary);
                    font-size: 0.72rem;
                    background: var(--bg-surface);
                }

                .bucket-card-scrim {
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(
                        to top,
                        color-mix(in srgb, var(--ui-shadow-color) 86%, transparent) 0%,
                        color-mix(in srgb, var(--ui-shadow-color) 36%, transparent) 45%,
                        transparent 100%
                    );
                    pointer-events: none;
                }

                .bucket-card-info {
                    position: absolute;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    padding: 0.75rem 0.85rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.22rem;
                    color: var(--color-primary-text);
                    pointer-events: none;
                }

                .bucket-card-category {
                    font-size: 0.62rem;
                    letter-spacing: 0.08em;
                    text-transform: uppercase;
                    opacity: 0.8;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .bucket-card-title {
                    font-size: 0.92rem;
                    font-weight: 650;
                    line-height: 1.25;
                    display: -webkit-box;
                    -webkit-line-clamp: 2;
                    -webkit-box-orient: vertical;
                    overflow: hidden;
                }

                .bucket-card-stats {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    font-size: 0.68rem;
                    opacity: 0.86;
                }

                .bucket-core-badge {
                    border: 1px solid color-mix(in srgb, var(--color-primary-text) 45%, transparent);
                    border-radius: 999px;
                    padding: 0.08rem 0.4rem;
                    font-size: 0.58rem;
                    font-weight: 700;
                    letter-spacing: 0.06em;
                    text-transform: uppercase;
                }

                .bucket-card-open {
                    position: absolute;
                    top: 0.55rem;
                    right: 0.55rem;
                    border: 1px solid color-mix(in srgb, var(--color-primary-text) 35%, transparent);
                    border-radius: 999px;
                    background: color-mix(in srgb, var(--ui-shadow-color) 62%, transparent);
                    color: var(--color-primary-text);
                    padding: 0.24rem 0.55rem;
                    font-size: 0.64rem;
                    font-weight: 600;
                    cursor: pointer;
                    opacity: 0.88;
                    transition: opacity 140ms ease, background-color 140ms ease;
                }

                .bucket-card:hover .bucket-card-open,
                .bucket-card.active .bucket-card-open,
                .bucket-card-open:focus-visible {
                    opacity: 1;
                    background: color-mix(in srgb, var(--ui-shadow-color) 84%, transparent);
                    outline: none;
                }

                .photo-tile {
                    border: 1px solid var(--border-subtle);
                    border-radius: 10px;
                    background: color-mix(in srgb, var(--color-surface) 2%, transparent);
                    cursor: pointer;
                    padding: 0;
                    position: relative;
                    aspect-ratio: 1 / 1;
                    overflow: hidden;
                }

                .photo-tile.active {
                    border-color: rgba(59, 130, 246, 0.8);
                    box-shadow: 0 0 0 1px rgba(59, 130, 246, 0.3);
                }

                .photo-tile img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }

                .story-dot {
                    position: absolute;
                    top: 8px;
                    right: 8px;
                    width: 10px;
                    height: 10px;
                    border-radius: 50%;
                    border: 1px solid color-mix(in srgb, var(--color-surface) 80%, transparent);
                    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-shadow-color) 45%, transparent);
                }

                .story-dot.pending {
                    background: #3b82f6;
                }

                .story-dot.done {
                    background: #10b981;
                }

                .photo-tile-meta {
                    position: absolute;
                    left: 7px;
                    bottom: 7px;
                    font-size: 0.62rem;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    color: var(--color-primary-text);
                    background: color-mix(in srgb, var(--ui-shadow-color) 56%, transparent);
                    border-radius: 6px;
                    padding: 0.15rem 0.4rem;
                    border: 1px solid color-mix(in srgb, var(--color-surface) 25%, transparent);
                }

                .selected-meta {
                    flex: 0 0 auto;
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                }

                .selected-meta-title {
                    font-size: 0.94rem;
                    font-weight: 650;
                    color: var(--text-primary);
                    min-width: 0;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }

                .selected-meta-count {
                    font-size: 0.7rem;
                    color: var(--text-tertiary);
                    white-space: nowrap;
                }

                .label-toggle-row {
                    display: flex;
                    gap: 0.4rem;
                    flex: 0 0 auto;
                }

                .label-pill {
                    border: 1px solid var(--border-subtle);
                    background: transparent;
                    color: var(--text-secondary);
                    border-radius: 999px;
                    padding: 0.25rem 0.65rem;
                    font-size: 0.68rem;
                    font-weight: 700;
                    letter-spacing: 0.02em;
                    cursor: pointer;
                    transition: all 160ms ease;
                }

                .label-pill.active.art {
                    border-color: rgba(56, 189, 248, 0.75);
                    color: #67e8f9;
                    background: rgba(56, 189, 248, 0.15);
                }

                .label-pill.active.commercial {
                    border-color: rgba(249, 115, 22, 0.75);
                    color: #fdba74;
                    background: rgba(249, 115, 22, 0.16);
                }

                .label-pill:disabled {
                    opacity: 0.6;
                    cursor: not-allowed;
                }

                .story-workspace {
                    flex: 1 1 auto;
                    min-height: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 0.6rem;
                }

                .selected-photo-preview {
                    position: relative;
                    flex: 1 1 54%;
                    min-height: 150px;
                    max-height: 310px;
                    width: 100%;
                    padding: 0;
                    border: 1px solid var(--border-subtle);
                    border-radius: 10px;
                    overflow: hidden;
                    background: color-mix(in srgb, var(--ui-shadow-color) 8%, var(--bg-color));
                    cursor: zoom-in;
                    display: block;
                    transition: border-color 140ms ease;
                }

                .selected-photo-preview:hover,
                .selected-photo-preview:focus-visible {
                    border-color: var(--text-primary);
                    outline: none;
                }

                .selected-photo-preview img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }

                .photo-story-lightbox {
                    padding: 0;
                    border: 0;
                    background: transparent;
                    max-width: min(92vw, 1320px);
                    max-height: 90vh;
                    overflow: visible;
                }

                .photo-story-lightbox::backdrop {
                    background: color-mix(in srgb, var(--ui-shadow-color) 84%, transparent);
                    backdrop-filter: blur(6px);
                }

                .photo-story-lightbox-frame {
                    position: relative;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .photo-story-lightbox-frame img {
                    display: block;
                    max-width: min(92vw, 1320px);
                    max-height: 86vh;
                    width: auto;
                    height: auto;
                    object-fit: contain;
                    border-radius: 10px;
                    border: 1px solid color-mix(in srgb, var(--color-primary-text) 20%, transparent);
                    background: color-mix(in srgb, var(--ui-shadow-color) 70%, transparent);
                }

                .photo-story-lightbox-close {
                    position: absolute;
                    top: 0.65rem;
                    right: 0.65rem;
                    width: 34px;
                    height: 34px;
                    border-radius: 999px;
                    border: 1px solid color-mix(in srgb, var(--color-primary-text) 35%, transparent);
                    background: color-mix(in srgb, var(--ui-shadow-color) 74%, transparent);
                    color: var(--color-primary-text);
                    font-size: 1.25rem;
                    line-height: 1;
                    display: grid;
                    place-items: center;
                    cursor: pointer;
                }

                .photo-story-lightbox-close:hover,
                .photo-story-lightbox-close:focus-visible {
                    border-color: var(--color-primary-text);
                    background: color-mix(in srgb, var(--ui-shadow-color) 92%, transparent);
                    outline: none;
                }

                .story-editor-column {
                    flex: 1 1 46%;
                    min-height: 132px;
                    display: flex;
                    flex-direction: column;
                    gap: 0.5rem;
                    min-width: 0;
                }

                .story-textarea {
                    flex: 1 1 0;
                    width: 100%;
                    min-height: 92px;
                    max-height: 185px;
                    resize: none;
                    border: 1px solid var(--border-subtle);
                    border-radius: 10px;
                    background: var(--bg-color);
                    color: var(--text-primary);
                    font-family: var(--font-mono);
                    font-size: 0.85rem;
                    line-height: 1.5;
                    padding: 0.65rem 0.75rem;
                    transition: border-color 140ms ease;
                }

                .story-textarea:focus,
                .story-textarea:focus-visible {
                    outline: none;
                    border-color: var(--admin-field-focus-border);
                    box-shadow: var(--admin-field-focus-ring);
                }

                .story-editor-actions {
                    flex: 0 0 auto;
                    display: flex;
                    flex-wrap: wrap;
                    gap: 0.45rem;
                }

                .update-story-btn,
                .reset-story-btn {
                    border: 1px solid var(--border-subtle);
                    border-radius: 8px;
                    padding: 0.46rem 0.78rem;
                    font-size: 0.74rem;
                    font-weight: 650;
                    cursor: pointer;
                    white-space: nowrap;
                }

                .update-story-btn {
                    background: var(--color-primary);
                    border-color: var(--color-primary);
                    color: var(--color-primary-text);
                }

                .update-story-btn:disabled,
                .reset-story-btn:disabled {
                    opacity: 0.5;
                    cursor: not-allowed;
                }

                .reset-story-btn {
                    background: transparent;
                    color: var(--text-primary);
                }

                .story-url {
                    flex: 0 0 auto;
                    display: flex;
                    flex-direction: column;
                    gap: 0.25rem;
                    font-size: 0.68rem;
                    color: var(--text-secondary);
                    word-break: break-word;
                }

                .story-url-location {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 0.35rem;
                    font-size: 0.66rem;
                    color: var(--text-tertiary);
                }

                .story-url-location strong {
                    color: var(--text-primary);
                    font-weight: 600;
                }

                .story-url a {
                    color: inherit;
                    text-decoration: none;
                    display: inline-block;
                    max-width: 100%;
                }

                .story-url a:hover code,
                .story-url a:focus-visible code {
                    border-color: var(--text-secondary);
                    color: var(--text-primary);
                }

                .story-url code {
                    display: inline-block;
                    font-size: 0.64rem;
                    background: color-mix(in srgb, var(--color-surface) 6%, transparent);
                    border: 1px solid var(--border-subtle);
                    border-radius: 6px;
                    padding: 0.18rem 0.38rem;
                    transition: border-color 140ms ease, color 140ms ease;
                }

                .empty-select {
                    margin: 0;
                    color: var(--text-secondary);
                    font-size: 0.82rem;
                }

                @media (max-width: 1100px) {
                    .photo-story-manager {
                        height: auto;
                        overflow: visible;
                    }

                    .photo-story-layout {
                        grid-template-columns: 1fr;
                        overflow: visible;
                    }

                    .photo-grid-panel,
                    .story-editor-panel {
                        height: auto;
                        overflow: visible;
                    }

                    .photo-grid-scroll {
                        max-height: 56vh;
                    }

                    .selected-photo-preview {
                        flex: 0 0 auto;
                        aspect-ratio: 4 / 3;
                        max-height: 320px;
                    }

                    .story-textarea {
                        flex: 0 0 auto;
                        min-height: 120px;
                        max-height: none;
                        resize: vertical;
                    }
                }

                @media (max-width: 1180px) {
                    .photo-story-header {
                        align-items: flex-start;
                        flex-direction: column;
                    }

                    .photo-story-header-actions {
                        width: 100%;
                        justify-content: space-between;
                    }

                    .photo-story-count {
                        align-items: flex-start;
                    }
                }
            `}</style>
        </section>
    );
}
