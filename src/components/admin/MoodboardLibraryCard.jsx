import React, { memo, useCallback } from 'react';
import { AlertCircle, Check, Clock, CornerDownLeft, Eye, EyeOff, Loader2, RotateCw, Sparkles, X } from 'lucide-react';

export function normalizeTagArray(rawTags) {
    if (!Array.isArray(rawTags)) return [];
    return rawTags
        .map((tag) => (typeof tag === 'string' ? tag.trim() : ''))
        .filter(Boolean);
}

function isGifAsset(item) {
    const url = item?.image_url || '';
    const path = item?.storage_path || '';
    return /\.gif(\?|$)/i.test(url) || /\.gif$/i.test(path);
}

// Native input values and ref-backed drafts keep each keystroke out of React's
// library render. Memoization also limits save updates to the affected card.
export default memo(function MoodboardLibraryCard({
    item, displaySrc, isFailed, isSaving, masterTagStatus = 'idle',
    isDeferred = false, isEagerImage = false,
    tagDraftsRef, tagInputRefs, onDraftChange, onAddTag, onRemoveTag,
    onDelete, onTogglePublished, onBuildMasterTags, onImageError, onImageRetry,
}) {
    const tags = normalizeTagArray(item.tags);
    const hasTags = tags.length > 0;
    const isGif = isGifAsset(item);
    const isQueued = masterTagStatus === 'queued';
    const isBuilding = masterTagStatus === 'building';
    const isDone = masterTagStatus === 'done';
    const isBusy = isQueued || isBuilding;
    const showTagsAdded = isDone || (!isBusy && hasTags);
    const masterTagLabel = isBuilding
        ? 'Building tags'
        : isQueued
            ? 'Queued'
            : showTagsAdded
                ? 'Tags added'
                : 'Build Master tags';
    const registerInput = useCallback((node) => {
        if (node) tagInputRefs.current.set(item.id, node);
        else tagInputRefs.current.delete(item.id);
    }, [item.id, tagInputRefs]);

    return (
        <article className={`library-card ${item.published ? '' : 'is-hidden'}${isDeferred ? ' is-deferred' : ''}`}>
            <div className="library-image-wrap">
                <img
                    className="library-image"
                    src={displaySrc}
                    alt={item.title || 'Moodboard image'}
                    width={item.image_width || undefined}
                    height={item.image_height || undefined}
                    loading={isEagerImage ? 'eager' : 'lazy'}
                    decoding="async"
                    onError={(event) => onImageError(item.id, event)}
                />

                {/* GIF badge for animated GIF assets */}
                {isGif && (
                    <span className="library-gif-badge" title="Animated GIF image">GIF</span>
                )}

                {isFailed && (
                    <div className="library-image-fallback">
                        <AlertCircle size={22} className="fallback-alert-icon" />
                        <span>Loading image...</span>
                        <button
                            type="button"
                            className="fallback-retry-btn"
                            onClick={() => onImageRetry(item.id)}
                        >
                            <RotateCw size={12} /> Reload
                        </button>
                    </div>
                )}

                <button
                    type="button"
                    className="library-remove-btn"
                    onClick={() => onDelete(item)}
                    aria-label="Remove image from mood board"
                    title="Remove from mood board"
                >
                    <X size={17} aria-hidden="true" />
                </button>

                <button
                    type="button"
                    className="library-visibility-btn"
                    onClick={() => onTogglePublished(item)}
                    aria-label={item.published ? 'Hide image from mood board' : 'Show image on mood board'}
                    title={item.published ? 'Hide from mood board' : 'Show on mood board'}
                >
                    {item.published
                        ? <EyeOff size={14} aria-hidden="true" />
                        : <Eye size={14} aria-hidden="true" />}
                    <span>{item.published ? 'Hide' : 'Show'}</span>
                </button>
            </div>

            {/* Redesigned Clean Tag Area (Add tag input first, tag list below) */}
            <div className="library-meta">
                {item.source_url && (
                    <a
                        className="library-source-link"
                        href={item.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={item.source_url}
                    >
                        {item.artist_name ? `Credit: ${item.artist_name}` : 'View original source'} ↗
                    </a>
                )}

                {/* Clean, compact tag input pill at top of card meta */}
                <div className="library-tag-input-pill">
                    <input
                        ref={registerInput}
                        className="library-tag-input"
                        defaultValue={tagDraftsRef.current[item.id] || ''}
                        placeholder="Add tag..."
                        onChange={(event) => onDraftChange(item.id, event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                                event.preventDefault();
                                onAddTag(item);
                            }
                            if (event.key === 'Escape') {
                                event.preventDefault();
                                event.currentTarget.value = '';
                                onDraftChange(item.id, '');
                            }
                        }}
                    />
                    {isSaving ? (
                        <span className="tag-enter-badge saving" title="Saving tag...">
                            <Loader2 size={11} className="tag-save-spin" />
                        </span>
                    ) : (
                        <kbd className="tag-enter-badge" title="Press Enter to auto-save">
                            <CornerDownLeft size={11} strokeWidth={2.4} aria-hidden="true" />
                        </kbd>
                    )}
                </div>

                <button
                    type="button"
                    className={`library-master-tag-btn${isQueued ? ' is-queued' : ''}${showTagsAdded ? ' is-done' : ''}`}
                    onClick={() => onBuildMasterTags(item)}
                    disabled={isBusy || isDone || isSaving}
                    aria-label={`${masterTagLabel} for ${item.title || 'this image'}`}
                    title={isDone ? 'Tags added' : showTagsAdded ? 'Tags added (click to build more Master tags)' : undefined}
                >
                    {isBuilding ? (
                        <Loader2 size={12} className="tag-save-spin" aria-hidden="true" />
                    ) : isQueued ? (
                        <Clock size={12} aria-hidden="true" />
                    ) : showTagsAdded ? (
                        <span className="master-tag-check-badge" aria-hidden="true">
                            <Check size={9} strokeWidth={3} aria-hidden="true" />
                        </span>
                    ) : (
                        <Sparkles size={12} aria-hidden="true" />
                    )}
                    <span>{masterTagLabel}</span>
                </button>

                {/* Tag chips below input in uniform container */}
                <div className="library-tag-list" aria-label="Image tags">
                    {tags.length > 0 ? (
                        tags.map((tag) => (
                            <span key={`${item.id}-${tag}`} className="library-tag-chip">
                                <span className="library-tag-name">{tag}</span>
                                <button
                                    type="button"
                                    className="library-tag-remove-btn"
                                    onClick={() => onRemoveTag(item, tag)}
                                    title={`Remove "${tag}"`}
                                    aria-label={`Remove tag ${tag}`}
                                    disabled={isSaving}
                                >
                                    <X size={10} aria-hidden="true" />
                                </button>
                            </span>
                        ))
                    ) : (
                        <span className="library-tags-empty">No tags yet</span>
                    )}
                </div>
            </div>
        </article>
    );
});
