import { useEffect, useMemo, useRef, useState } from 'react';
import {
    AlertOctagon,
    AlertTriangle,
    Archive,
    ArrowLeft,
    Bookmark,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Clock,
    ExternalLink,
    FileText,
    Grip,
    HelpCircle,
    Inbox,
    LayoutTemplate,
    Mail,
    Maximize2,
    Menu,
    Monitor,
    MoreVertical,
    Pencil,
    Printer,
    Reply,
    Search,
    Send,
    Settings,
    SlidersHorizontal,
    Smartphone,
    Star,
    Tablet,
    Tag,
    Trash2,
    X,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import {
    cloneNewsletterBlock,
    createNewsletterBlock,
    createDefaultNewsletterBlocks,
    DEFAULT_NEWSLETTER_HEADING_TEXT,
    DEFAULT_NEWSLETTER_SETTINGS,
    DEFAULT_NEWSLETTER_SUBHEADING_TEXT,
    getNewsletterColumnItems,
    newsletterHasContent,
} from '../../lib/newsletter/blocks.js';
import { compileNewsletterEmail } from '../../lib/newsletter/compiler.js';
import {
    auditNewsletterPreflight,
    extractNewsletterImageUrls,
} from '../../lib/newsletter/preflight.js';
import {
    buildLegacyArchivePreviewHtml,
    formatArchiveModeLabel,
} from '../../lib/newsletter/archive.js';
import {
    isLegacySupabaseMoodboardUrl,
    isNewsletterGifAsset,
    pickNewsletterMedia,
    replaceNewsletterSampleImages,
} from '../../lib/newsletter/media.js';
import NewsletterBlockEditor, { NewsletterBlockInsertToolbar } from './NewsletterBlockEditor';
import AdminPageHeader from './AdminPageHeader';
import './newsletter-sender.css';

const EMPTY_EMAIL_PREVIEW_DOCUMENT = '<!doctype html><html><head></head><body></body></html>';
const NEWSLETTER_TEST_EMAIL = 'abodidsahoo@gmail.com';
const NEWSLETTER_AUTOSAVE_KEY = 'abodid_newsletter_draft_v1';
const NEWSLETTER_HISTORY_LIMIT = 40;

const playSendSuccessChime = () => {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const notes = [
            { freq: 523.25, start: 0, dur: 0.42 },     // C5
            { freq: 659.25, start: 0.09, dur: 0.48 },  // E5
            { freq: 783.99, start: 0.18, dur: 0.65 },  // G5
        ];

        notes.forEach(({ freq, start, dur }) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + start);
            gain.gain.setValueAtTime(0.0001, now + start);
            gain.gain.exponentialRampToValueAtTime(0.075, now + start + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + start);
            osc.stop(now + start + dur + 0.05);
        });

        window.setTimeout(() => {
            void ctx.close().catch(() => {});
        }, 1200);
    } catch {
        // Ignore audio playback errors in muted/restricted environments.
    }
};
const isPlaceholderSubject = (value) => {
    const trimmed = String(value || '').trim();
    return !trimmed || /^untitled newsletter$/i.test(trimmed);
};

const NEWSLETTER_REVIEW_LABELS = {
    headingGroup: 'Heading + Sub',
    heading: 'Heading',
    subheading: 'Subheading',
    smallText: 'Short text',
    text: 'Paragraph',
    link: 'Link',
    image: 'Image',
    gif: 'GIF',
    button: 'Button',
    divider: 'Divider',
    spacer: 'Spacer',
    columns: 'Columns',
};

const newsletterBlockWillRender = (block) => {
    if (!block || typeof block !== 'object') return false;
    if (block.type === 'headingGroup') return Boolean(block.headingText?.trim() || block.subheadingText?.trim());
    if (['heading', 'subheading', 'smallText', 'text'].includes(block.type)) return Boolean(block.text?.trim());
    if (block.type === 'link') return Boolean(block.text?.trim() && block.url?.trim());
    if (block.type === 'image' || block.type === 'gif') return Boolean(block.imageUrl?.trim() || block.previewImageUrl?.trim());
    if (block.type === 'button') return Boolean(block.label?.trim() && block.url?.trim());
    if (block.type === 'divider' || block.type === 'spacer') return true;
    if (block.type === 'columns') return block.columns?.some((column) => getNewsletterColumnItems(column).some((item) => {
        if (item.type === 'heading' || item.type === 'text') return Boolean(item.text?.trim());
        if (item.type === 'image') return Boolean(item.imageUrl?.trim() || item.previewImageUrl?.trim());
        if (item.type === 'button' || item.type === 'link') return Boolean(item.label?.trim() || item.text?.trim()) && Boolean(item.url?.trim());
        return false;
    }));
    return false;
};

const newsletterReviewLabel = (block) => block.type === 'link' && /(?:\.pdf(?:$|[?#])|download=)/i.test(block.url || '')
    ? 'File link'
    : NEWSLETTER_REVIEW_LABELS[block.type] || block.type;

const getPrimaryNewsletterHeading = (newsletterBlocks = []) => {
    const headingGroup = newsletterBlocks.find((block) => block.type === 'headingGroup' && block.headingText?.trim());
    if (headingGroup) return headingGroup.headingText.trim();
    return newsletterBlocks.find((block) => block.type === 'heading' && block.text?.trim())?.text.trim() || '';
};

const getPrimaryNewsletterSubheading = (newsletterBlocks = []) => {
    const headingGroup = newsletterBlocks.find((block) => block.type === 'headingGroup' && block.subheadingText?.trim());
    if (headingGroup) return headingGroup.subheadingText.trim();
    return newsletterBlocks.find((block) => block.type === 'subheading' && block.text?.trim())?.text.trim() || '';
};

const loadMoodboardMedia = async () => {
    const { data, error } = await supabase
        .from('moodboard_items')
        .select('id, image_url, storage_path, title, tags, published, image_width, image_height, aspect_ratio')
        .eq('published', true)
        .order('created_at', { ascending: false })
        .limit(2000);

    if (error) throw error;
    return (data || []).filter((item) => item.image_url && !isLegacySupabaseMoodboardUrl(item.image_url)).map((item) => ({
        id: item.id,
        publicUrl: item.image_url,
        name: item.title || String(item.storage_path || '').split('/').pop() || 'Mood board image',
        altText: item.title || '',
        isGif: isNewsletterGifAsset(item),
        isLandscape: Number(item.aspect_ratio) > 1
            || (Number(item.image_width) > 0
                && Number(item.image_height) > 0
                && Number(item.image_width) > Number(item.image_height)),
    }));
};

const mediaPreview = (sample) => sample ? {
    imageUrl: sample.publicUrl,
    alt: sample.altText || sample.name || '',
    previewImageUrl: '',
    previewImageAlt: '',
} : {};

const promotePreviewMedia = (item) => {
    const cleanImageUrl = isLegacySupabaseMoodboardUrl(item?.imageUrl) ? '' : item?.imageUrl;
    const cleanPreviewUrl = isLegacySupabaseMoodboardUrl(item?.previewImageUrl) ? '' : item?.previewImageUrl;
    const nextItem = (cleanImageUrl !== item?.imageUrl || cleanPreviewUrl !== item?.previewImageUrl)
        ? {
            ...item,
            imageUrl: cleanImageUrl || '',
            previewImageUrl: cleanPreviewUrl || '',
            previewImageAlt: cleanPreviewUrl ? (item?.previewImageAlt || '') : '',
        }
        : item;

    return nextItem?.imageUrl || !nextItem?.previewImageUrl
        ? nextItem
        : {
            ...nextItem,
            imageUrl: nextItem.previewImageUrl,
            alt: nextItem.alt || nextItem.previewImageAlt || '',
            previewImageUrl: '',
            previewImageAlt: '',
        };
};

const removeRetiredNewsletterBlocks = (blocks) => (Array.isArray(blocks) ? blocks : [])
    .filter((block) => block?.type !== 'caseStudy');

const addMoodboardPreviews = (blocks, moodboardMedia) => {
    const availableMedia = Array.isArray(moodboardMedia) ? moodboardMedia : [];
    return blocks.map((block) => {
        if (block.type === 'image' || block.type === 'gif') {
            const promotedBlock = promotePreviewMedia(block);
            if (promotedBlock.imageUrl) return { ...promotedBlock, previewLoading: false };
            const sample = pickNewsletterMedia(availableMedia, block.type);
            return { ...promotedBlock, ...mediaPreview(sample), previewLoading: false };
        }

        if (block.type === 'columns' && Array.isArray(block.columns)) {
            const usedImageUrls = new Set(block.columns.flatMap((column) => (column.items || [])
                .filter((item) => item.type === 'image')
                .map((item) => item.imageUrl || item.previewImageUrl)
                .filter(Boolean)));
            return {
                ...block,
                columns: block.columns.map((column) => ({
                    ...column,
                    items: Array.isArray(column.items) ? column.items.map((item) => {
                        if (item.type !== 'image') return item;
                        const promotedItem = promotePreviewMedia(item);
                        if (promotedItem.imageUrl) return { ...promotedItem, previewLoading: false };
                        const sample = pickNewsletterMedia(availableMedia, 'image', usedImageUrls);
                        if (sample) usedImageUrls.add(sample.publicUrl);
                        return { ...promotedItem, ...mediaPreview(sample), previewLoading: false };
                    }) : column.items,
                })),
            };
        }

        return block;
    });
};

function syncPreviewAttributes(targetElement, sourceElement) {
    const sourceAttributeNames = new Set(Array.from(sourceElement.attributes, ({ name }) => name));

    Array.from(targetElement.attributes).forEach(({ name }) => {
        if (!sourceAttributeNames.has(name)) targetElement.removeAttribute(name);
    });

    Array.from(sourceElement.attributes).forEach(({ name, value }) => {
        if (targetElement.getAttribute(name) !== value) targetElement.setAttribute(name, value);
    });
}

function syncPreviewNode(targetNode, sourceNode, activeEditable = null) {
    if (targetNode.nodeType !== sourceNode.nodeType || targetNode.nodeName !== sourceNode.nodeName) {
        targetNode.replaceWith(sourceNode.cloneNode(true));
        return;
    }

    if (targetNode.nodeType === 3 || targetNode.nodeType === 8) {
        if (targetNode.nodeValue !== sourceNode.nodeValue) targetNode.nodeValue = sourceNode.nodeValue;
        return;
    }

    if (targetNode.nodeType !== 1) return;
    syncPreviewAttributes(targetNode, sourceNode);

    // Keep cursor steady when typing directly inside a contentEditable node.
    if (activeEditable && targetNode === activeEditable) {
        return;
    }

    let childIndex = 0;
    while (childIndex < sourceNode.childNodes.length || childIndex < targetNode.childNodes.length) {
        const targetChild = targetNode.childNodes[childIndex];
        const sourceChild = sourceNode.childNodes[childIndex];

        if (!sourceChild && targetChild) {
            targetChild.remove();
            continue;
        }

        if (sourceChild && !targetChild) {
            targetNode.appendChild(sourceChild.cloneNode(true));
            childIndex += 1;
            continue;
        }

        syncPreviewNode(targetChild, sourceChild, activeEditable);
        childIndex += 1;
    }
}

function updateEmailPreviewFrame(frame, html) {
    const previewDocument = frame?.contentDocument;
    if (!previewDocument?.documentElement || typeof DOMParser === 'undefined') return;

    const parsedDocument = new DOMParser().parseFromString(html, 'text/html');
    const scrollTop = previewDocument.scrollingElement?.scrollTop || 0;
    const activeElement = previewDocument.activeElement;
    const activeEditable = activeElement?.getAttribute?.('contenteditable') === 'true'
        ? activeElement
        : null;
    syncPreviewNode(previewDocument.documentElement, parsedDocument.documentElement, activeEditable);
    if (previewDocument.scrollingElement) previewDocument.scrollingElement.scrollTop = scrollTop;
}

function StableEmailPreview({
    title,
    html,
    interactive = false,
    blocks = [],
    onInlineEdit = null,
    onBlockAction = null,
}) {
    const frameRef = useRef(null);
    const shellRef = useRef(null);
    const latestHtmlRef = useRef(html);
    const onInlineEditRef = useRef(onInlineEdit);
    const onBlockActionRef = useRef(onBlockAction);
    const hoveredBlockIdRef = useRef(null);
    const [hoverOverlay, setHoverOverlay] = useState(null);

    latestHtmlRef.current = html;
    onInlineEditRef.current = onInlineEdit;
    onBlockActionRef.current = onBlockAction;

    const updateOverlayRect = (blockId) => {
        if (!interactive || !blockId) {
            setHoverOverlay(null);
            return;
        }
        const doc = frameRef.current?.contentDocument;
        if (!doc) return;
        const target = Array.from(doc.querySelectorAll('table[data-block-id]'))
            .find((el) => el.getAttribute('data-block-id') === blockId);
        if (!target) {
            setHoverOverlay(null);
            return;
        }
        const rect = target.getBoundingClientRect();
        const frameHeight = frameRef.current?.clientHeight || 0;
        if (rect.bottom < 0 || rect.top > frameHeight) {
            setHoverOverlay(null);
            return;
        }
        setHoverOverlay({
            blockId,
            blockType: target.getAttribute('data-block-type') || '',
            top: Math.max(6, rect.top + 6),
        });
    };

    const bindInteractiveListeners = () => {
        if (!interactive) return;
        const doc = frameRef.current?.contentDocument;
        const win = frameRef.current?.contentWindow;
        if (!doc || !win || doc.__abodidInteractiveBound) return;
        doc.__abodidInteractiveBound = true;

        doc.addEventListener('mouseover', (event) => {
            const blockEl = event.target?.closest?.('table[data-block-id]');
            const blockId = blockEl?.getAttribute('data-block-id') || null;
            hoveredBlockIdRef.current = blockId;
            updateOverlayRect(blockId);
        });

        doc.addEventListener('scroll', () => {
            if (hoveredBlockIdRef.current) {
                window.requestAnimationFrame(() => updateOverlayRect(hoveredBlockIdRef.current));
            }
        }, { passive: true });

        win.addEventListener('resize', () => {
            if (hoveredBlockIdRef.current) {
                window.requestAnimationFrame(() => updateOverlayRect(hoveredBlockIdRef.current));
            }
        });

        doc.addEventListener('input', (event) => {
            const el = event.target?.closest?.('[contenteditable="true"][data-block-id][data-editable-field]');
            if (!el || !onInlineEditRef.current) return;
            const rawText = el.getAttribute('data-single-line') === 'true'
                ? (el.textContent || '').replace(/\r?\n/g, ' ')
                : (el.innerText || '').replace(/\r\n/g, '\n');
            onInlineEditRef.current({
                blockId: el.getAttribute('data-block-id'),
                field: el.getAttribute('data-editable-field'),
                columnId: el.getAttribute('data-column-id') || '',
                itemId: el.getAttribute('data-item-id') || '',
                value: rawText,
            });
        });

        doc.addEventListener('keydown', (event) => {
            const el = event.target?.closest?.('[contenteditable="true"][data-single-line="true"]');
            if (el && event.key === 'Enter') {
                event.preventDefault();
                el.blur();
            }
        });

        doc.addEventListener('paste', (event) => {
            const el = event.target?.closest?.('[contenteditable="true"]');
            if (!el) return;
            event.preventDefault();
            const plain = event.clipboardData?.getData('text/plain') || '';
            const cleaned = el.getAttribute('data-single-line') === 'true'
                ? plain.replace(/\r?\n/g, ' ')
                : plain;
            doc.execCommand('insertText', false, cleaned);
        });

        doc.addEventListener('click', (event) => {
            const editable = event.target?.closest?.('[contenteditable="true"]');
            if (editable) {
                const anchor = editable.closest('a');
                if (anchor || editable.tagName === 'A') {
                    event.preventDefault();
                }
                return;
            }
            const anchor = event.target?.closest?.('a');
            const blockEl = event.target?.closest?.('table[data-block-id]');
            const blockId = blockEl?.getAttribute('data-block-id');
            if (!blockId) return;

            if (anchor) event.preventDefault();
            const lockedText = event.target?.closest?.('[data-link-locked="true"]');
            if (lockedText || blockEl.getAttribute('data-block-type') !== 'footer') {
                onBlockActionRef.current?.('edit', blockId);
            }
        });
    };

    useEffect(() => {
        const animationFrame = window.requestAnimationFrame(() => {
            updateEmailPreviewFrame(frameRef.current, latestHtmlRef.current);
            bindInteractiveListeners();
            if (interactive && hoveredBlockIdRef.current) {
                updateOverlayRect(hoveredBlockIdRef.current);
            }
        });

        return () => window.cancelAnimationFrame(animationFrame);
    }, [html, interactive]);

    const hoveredIndex = hoverOverlay ? blocks.findIndex((b) => b.id === hoverOverlay.blockId) : -1;
    const isFooter = hoverOverlay?.blockType === 'footer';

    if (!interactive) {
        return (
            <iframe
                ref={frameRef}
                title={title}
                srcDoc={EMPTY_EMAIL_PREVIEW_DOCUMENT}
                sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                onLoad={() => updateEmailPreviewFrame(frameRef.current, latestHtmlRef.current)}
            />
        );
    }

    return (
        <div
            ref={shellRef}
            className="interactive-preview-shell"
            onMouseLeave={() => {
                hoveredBlockIdRef.current = null;
                setHoverOverlay(null);
            }}
        >
            <iframe
                ref={frameRef}
                title={title}
                srcDoc={EMPTY_EMAIL_PREVIEW_DOCUMENT}
                sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                onLoad={() => {
                    updateEmailPreviewFrame(frameRef.current, latestHtmlRef.current);
                    bindInteractiveListeners();
                }}
            />
            {hoverOverlay && !isFooter && hoveredIndex !== -1 && (
                <div
                    className="preview-block-overlay"
                    style={{ top: `${hoverOverlay.top}px` }}
                    role="toolbar"
                    aria-label="Block quick actions"
                >
                    <button
                        type="button"
                        title="Move up"
                        disabled={hoveredIndex === 0}
                        onClick={() => onBlockAction?.('move-up', hoverOverlay.blockId)}
                    >
                        ↑
                    </button>
                    <button
                        type="button"
                        title="Move down"
                        disabled={hoveredIndex >= blocks.length - 1}
                        onClick={() => onBlockAction?.('move-down', hoverOverlay.blockId)}
                    >
                        ↓
                    </button>
                    <button
                        type="button"
                        title="Duplicate block"
                        onClick={() => onBlockAction?.('duplicate', hoverOverlay.blockId)}
                    >
                        Duplicate
                    </button>
                    <button
                        type="button"
                        title="Edit settings on left"
                        onClick={() => onBlockAction?.('edit', hoverOverlay.blockId)}
                    >
                        Edit
                    </button>
                    <button
                        type="button"
                        className="is-remove"
                        title="Remove block"
                        onClick={() => {
                            const id = hoverOverlay.blockId;
                            hoveredBlockIdRef.current = null;
                            setHoverOverlay(null);
                            onBlockAction?.('remove', id);
                        }}
                    >
                        −
                    </button>
                </div>
            )}
        </div>
    );
}

function EmailBackdropControl({ value, onChange }) {
    const pickerValue = /^#[0-9a-f]{6}$/i.test(value || '')
        ? value
        : DEFAULT_NEWSLETTER_SETTINGS.outerBackgroundColor;

    return (
        <label className="email-backdrop-control">
            <span>Email backdrop</span>
            <span className="email-backdrop-inputs">
                <input
                    type="color"
                    value={pickerValue}
                    onChange={(event) => onChange(event.target.value)}
                    aria-label="Email backdrop colour picker"
                />
                <input
                    type="text"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    aria-label="Email backdrop hex value"
                    maxLength={7}
                />
            </span>
        </label>
    );
}

function FullGmailPreview({
    subject,
    senderName,
    senderEmail,
    html,
    backdropColor,
    onBackdropChange,
    onClose,
}) {
    const displaySubject = subject.trim() || 'Your subject line';
    const displaySender = senderName.trim() || 'Abodid Sahoo';

    return (
        <div className="full-gmail-preview-backdrop">
            <section
                className="full-gmail-preview-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="full-gmail-preview-title"
            >
                <button
                    type="button"
                    className="full-gmail-preview-close"
                    onClick={onClose}
                    aria-label="Close full Gmail preview"
                    autoFocus
                >
                    <X size={20} strokeWidth={2} aria-hidden="true" />
                </button>

                <header className="full-gmail-topbar">
                    <span className="full-gmail-menu" aria-hidden="true">
                        <Menu size={20} strokeWidth={1.8} />
                    </span>
                    <span className="full-gmail-brand">
                        <img src="/images/admin/gmail-logo.png" alt="" width="28" height="28" />
                        <strong>Gmail</strong>
                    </span>
                    <span className="full-gmail-search" aria-hidden="true">
                        <Search size={18} strokeWidth={1.8} />
                        <span>Search mail</span>
                        <SlidersHorizontal size={17} strokeWidth={1.8} className="full-gmail-search-filter" />
                    </span>
                    <span className="full-gmail-top-actions" aria-hidden="true">
                        <i><HelpCircle size={19} strokeWidth={1.8} /></i>
                        <i><Settings size={19} strokeWidth={1.8} /></i>
                        <i><Grip size={19} strokeWidth={1.8} /></i>
                        <i className="avatar">A</i>
                    </span>
                </header>

                <div className="full-gmail-workspace">
                    <aside className="full-gmail-sidebar" aria-label="Gmail navigation mockup">
                        <button type="button" className="full-gmail-compose" tabIndex={-1}>
                            <Pencil size={18} strokeWidth={1.8} aria-hidden="true" />
                            <span>Compose</span>
                        </button>
                        <nav>
                            <span className="active"><i aria-hidden="true"><Inbox size={17} strokeWidth={2} /></i>Inbox<strong>21</strong></span>
                            <span><i aria-hidden="true"><Star size={17} strokeWidth={1.8} /></i>Starred</span>
                            <span><i aria-hidden="true"><Clock size={17} strokeWidth={1.8} /></i>Snoozed</span>
                            <span><i aria-hidden="true"><Bookmark size={17} strokeWidth={1.8} /></i>Important</span>
                            <span><i aria-hidden="true"><Send size={17} strokeWidth={1.8} /></i>Sent</span>
                            <span><i aria-hidden="true"><FileText size={17} strokeWidth={1.8} /></i>Drafts<strong>8</strong></span>
                            <span><i aria-hidden="true"><ChevronDown size={17} strokeWidth={1.8} /></i>More</span>
                        </nav>
                    </aside>

                    <main className="full-gmail-thread">
                        <div className="full-gmail-reader-toolbar">
                            <span className="full-gmail-reader-icons" aria-hidden="true">
                                <i><ArrowLeft size={17} strokeWidth={1.85} /></i>
                                <i><Archive size={17} strokeWidth={1.8} /></i>
                                <i><AlertOctagon size={17} strokeWidth={1.8} /></i>
                                <i><Trash2 size={17} strokeWidth={1.8} /></i>
                                <b />
                                <i><Mail size={17} strokeWidth={1.8} /></i>
                                <i><Clock size={17} strokeWidth={1.8} /></i>
                                <i><Tag size={17} strokeWidth={1.8} /></i>
                                <i><MoreVertical size={17} strokeWidth={1.8} /></i>
                            </span>
                            <EmailBackdropControl value={backdropColor} onChange={onBackdropChange} />
                            <span className="full-gmail-reader-count" aria-hidden="true">
                                <span>1 of 1</span>
                                <i><ChevronLeft size={16} strokeWidth={1.9} /></i>
                                <i><ChevronRight size={16} strokeWidth={1.9} /></i>
                            </span>
                        </div>

                        <div className="full-gmail-subject-row">
                            <h2 id="full-gmail-preview-title">{displaySubject}</h2>
                            <span className="full-gmail-important-mark" aria-hidden="true">
                                <Bookmark size={16} strokeWidth={1.8} />
                            </span>
                            <small className="full-gmail-inbox-chip">
                                Inbox
                                <X size={11} strokeWidth={2.2} aria-hidden="true" />
                            </small>
                            <span className="full-gmail-subject-actions" aria-hidden="true">
                                <i><Printer size={17} strokeWidth={1.8} /></i>
                                <i><ExternalLink size={17} strokeWidth={1.8} /></i>
                            </span>
                        </div>

                        <div className="full-gmail-sender-row">
                            <span className="full-gmail-sender-avatar" aria-hidden="true">{displaySender.charAt(0).toUpperCase()}</span>
                            <div className="full-gmail-sender-copy">
                                <div className="full-gmail-sender-line">
                                    <strong>{displaySender}</strong>
                                    <small>&lt;{senderEmail}&gt;</small>
                                    <span className="full-gmail-unsubscribe">Unsubscribe</span>
                                </div>
                                <span className="full-gmail-recipient-line">
                                    to me
                                    <ChevronDown size={13} strokeWidth={2} aria-hidden="true" />
                                </span>
                            </div>
                            <span className="full-gmail-sender-actions" aria-hidden="true">
                                <span className="full-gmail-time">Now</span>
                                <i><Star size={16} strokeWidth={1.8} /></i>
                                <i><Reply size={16} strokeWidth={1.8} /></i>
                                <i><MoreVertical size={16} strokeWidth={1.8} /></i>
                            </span>
                        </div>

                        <div className="full-gmail-email-viewport" style={{ backgroundColor: backdropColor }}>
                            <StableEmailPreview title="Full-window Gmail newsletter preview" html={html} />
                        </div>
                    </main>
                </div>
            </section>
        </div>
    );
}

export default function NewsletterSender({
    accessToken,
    exhibitionSample = null,
    exhibitionMedia = [],
    exhibitionMediaReady = false,
}) {
    const [subject, setSubject] = useState('');
    const [previewText, setPreviewText] = useState('');
    const [blocks, setBlocks] = useState(() => replaceNewsletterSampleImages(
        createDefaultNewsletterBlocks(),
        exhibitionMedia,
        exhibitionSample,
    ));
    const [emailSettings, setEmailSettings] = useState(() => ({ ...DEFAULT_NEWSLETTER_SETTINGS }));
    const [newsletterId, setNewsletterId] = useState(null);
    const [selectedTemplateId, setSelectedTemplateId] = useState(null);
    const [templateName, setTemplateName] = useState('');
    const [savedTemplates, setSavedTemplates] = useState([]);
    const [draftStatus, setDraftStatus] = useState('idle');
    const [draftStatusMsg, setDraftStatusMsg] = useState('');
    const [isDraftDirty, setIsDraftDirty] = useState(false);
    const [draftsAvailable, setDraftsAvailable] = useState(true);
    const [status, setStatus] = useState('idle');
    const [statusMsg, setStatusMsg] = useState('');
    const [subscriberCount, setSubscriberCount] = useState(0);
    const [subscribers, setSubscribers] = useState([]);
    const [subscribersLoading, setSubscribersLoading] = useState(true);
    const [subscriberError, setSubscriberError] = useState('');
    const [subscriberSearch, setSubscriberSearch] = useState('');
    const [audienceMode, setAudienceMode] = useState('all');
    const [selectedSubscriberIds, setSelectedSubscriberIds] = useState([]);
    const [isSubscriberPickerOpen, setIsSubscriberPickerOpen] = useState(false);
    const [isAddSubscriberOpen, setIsAddSubscriberOpen] = useState(false);
    const [previewMode, setPreviewMode] = useState('desktop');
    const [previewPaneView, setPreviewPaneView] = useState('email');
    const [phoneInboxView, setPhoneInboxView] = useState('inbox');
    const [simulateGmailAndroid, setSimulateGmailAndroid] = useState(true);
    const [isFullGmailPreviewOpen, setIsFullGmailPreviewOpen] = useState(false);
    const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
    const [confirmSendInfo, setConfirmSendInfo] = useState(null);
    const [sendSuccessInfo, setSendSuccessInfo] = useState(null);
    const [deletingTemplateId, setDeletingTemplateId] = useState(null);
    const [phonePlatform, setPhonePlatform] = useState('ios');
    const [activeCampaignTab, setActiveCampaignTab] = useState('design');
    const [archiveItems, setArchiveItems] = useState([]);
    const [archiveLoading, setArchiveLoading] = useState(false);
    const [archiveError, setArchiveError] = useState('');
    const [archiveFilter, setArchiveFilter] = useState('all');
    const [selectedArchiveId, setSelectedArchiveId] = useState(null);
    const [deletingArchiveId, setDeletingArchiveId] = useState(null);
    const [focusBlockId, setFocusBlockId] = useState(null);
    const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });
    const [recoverableDraft, setRecoverableDraft] = useState(null);
    const [imageCheckState, setImageCheckState] = useState({ loading: false, results: null, error: '' });
    const [showPreflightDetails, setShowPreflightDetails] = useState(false);
    const [newSubscriber, setNewSubscriber] = useState('');
    const [addSubStatus, setAddSubStatus] = useState('');
    const [senderName, setSenderName] = useState('Abodid Sahoo');
    const [senderEmail, setSenderEmail] = useState('hello@abodid.com');
    const [savedSenderEmails, setSavedSenderEmails] = useState([
        'hello@abodid.com',
        'newsletter@abodid.com',
    ]);
    const [isAddingEmail, setIsAddingEmail] = useState(false);
    const [tempNewEmail, setTempNewEmail] = useState('');
    const moodboardMediaRef = useRef([]);
    const moodboardMediaPromiseRef = useRef(null);
    const activeTemplateIdRef = useRef(null);
    const loadedDraftIdRef = useRef(null);
    const [pendingDraftId, setPendingDraftId] = useState(() => {
        try {
            return new URLSearchParams(window.location.search).get('draft') || null;
        } catch {
            return null;
        }
    });
    const historyRef = useRef({ past: [], future: [], lastTypingAt: 0 });
    const latestStateRef = useRef(null);
    latestStateRef.current = { blocks, subject, previewText, emailSettings };

    useEffect(() => {
        fetchSubscribers();
        fetchSavedTemplates();
        try {
            const raw = window.localStorage.getItem(NEWSLETTER_AUTOSAVE_KEY);
            if (raw) {
                const saved = JSON.parse(raw);
                if (saved && Array.isArray(saved.blocks) && saved.blocks.length && saved.savedAt) {
                    setRecoverableDraft(saved);
                }
            }
        } catch {
            // Ignore malformed local drafts.
        }
    }, []);

    useEffect(() => {
        if (!isDraftDirty || !newsletterHasContent(blocks)) return undefined;
        const timer = window.setTimeout(() => {
            try {
                window.localStorage.setItem(NEWSLETTER_AUTOSAVE_KEY, JSON.stringify({
                    subject,
                    previewText,
                    blocks,
                    emailSettings,
                    senderName,
                    senderEmail,
                    selectedTemplateId,
                    savedAt: new Date().toISOString(),
                }));
            } catch {
                // Storage quota exceeded — ignore safely.
            }
        }, 800);
        return () => window.clearTimeout(timer);
    }, [isDraftDirty, blocks, subject, previewText, emailSettings, senderName, senderEmail, selectedTemplateId]);

    const clearAutosavedDraft = () => {
        try {
            window.localStorage.removeItem(NEWSLETTER_AUTOSAVE_KEY);
        } catch {
            // Ignore.
        }
        setRecoverableDraft(null);
    };

    const restoreAutosavedDraft = () => {
        if (!recoverableDraft) return;
        pushHistorySnapshot();
        setSubject(recoverableDraft.subject || '');
        setPreviewText(recoverableDraft.previewText || '');
        setBlocks(removeRetiredNewsletterBlocks(recoverableDraft.blocks));
        setEmailSettings({
            ...DEFAULT_NEWSLETTER_SETTINGS,
            ...(recoverableDraft.emailSettings || {}),
            canvasBackgroundColor: DEFAULT_NEWSLETTER_SETTINGS.canvasBackgroundColor,
        });
        if (recoverableDraft.senderName) setSenderName(recoverableDraft.senderName);
        if (recoverableDraft.senderEmail) setSenderEmail(recoverableDraft.senderEmail);
        if (recoverableDraft.selectedTemplateId) {
            setSelectedTemplateId(recoverableDraft.selectedTemplateId);
            activeTemplateIdRef.current = recoverableDraft.selectedTemplateId;
        }
        setIsDraftDirty(true);
        setRecoverableDraft(null);
        setDraftStatusMsg('Restored your unsaved draft.');
    };

    const syncHistoryMeta = () => {
        setHistoryMeta({
            canUndo: historyRef.current.past.length > 0,
            canRedo: historyRef.current.future.length > 0,
        });
    };

    const captureSnapshot = () => {
        const cur = latestStateRef.current;
        return structuredClone({
            blocks: cur.blocks,
            subject: cur.subject,
            previewText: cur.previewText,
            emailSettings: cur.emailSettings,
        });
    };

    const pushHistorySnapshot = ({ coalesceTyping = false } = {}) => {
        const now = Date.now();
        if (coalesceTyping && now - historyRef.current.lastTypingAt < 1000) {
            historyRef.current.lastTypingAt = now;
            return;
        }
        historyRef.current.lastTypingAt = coalesceTyping ? now : 0;
        historyRef.current.past.push(captureSnapshot());
        if (historyRef.current.past.length > NEWSLETTER_HISTORY_LIMIT) {
            historyRef.current.past.shift();
        }
        historyRef.current.future = [];
        syncHistoryMeta();
    };

    const handleUndo = () => {
        if (!historyRef.current.past.length) return;
        const previous = historyRef.current.past.pop();
        historyRef.current.future.push(captureSnapshot());
        setBlocks(previous.blocks);
        setSubject(previous.subject);
        setPreviewText(previous.previewText);
        setEmailSettings(previous.emailSettings);
        setIsDraftDirty(true);
        syncHistoryMeta();
    };

    const handleRedo = () => {
        if (!historyRef.current.future.length) return;
        const next = historyRef.current.future.pop();
        historyRef.current.past.push(captureSnapshot());
        setBlocks(next.blocks);
        setSubject(next.subject);
        setPreviewText(next.previewText);
        setEmailSettings(next.emailSettings);
        setIsDraftDirty(true);
        syncHistoryMeta();
    };

    useEffect(() => {
        const onKeyDown = (event) => {
            const target = event.target;
            const inEditable = target && (
                target.tagName === 'INPUT'
                || target.tagName === 'TEXTAREA'
                || target.tagName === 'SELECT'
                || target.isContentEditable
            );
            if (inEditable || activeCampaignTab !== 'design') return;
            const mod = event.metaKey || event.ctrlKey;
            if (!mod) return;
            if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
                event.preventDefault();
                handleUndo();
            } else if ((event.key.toLowerCase() === 'z' && event.shiftKey) || event.key.toLowerCase() === 'y') {
                event.preventDefault();
                handleRedo();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [activeCampaignTab]);

    useEffect(() => {
        if (!isSubscriberPickerOpen) return undefined;

        const previousOverflow = document.body.style.overflow;
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') setIsSubscriberPickerOpen(false);
        };

        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', closeOnEscape);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', closeOnEscape);
        };
    }, [isSubscriberPickerOpen]);

    useEffect(() => {
        if (!isSubscriberPickerOpen) setIsAddSubscriberOpen(false);
    }, [isSubscriberPickerOpen]);

    useEffect(() => {
        if (!isFullGmailPreviewOpen) return undefined;

        const previousOverflow = document.body.style.overflow;
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') setIsFullGmailPreviewOpen(false);
        };

        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', closeOnEscape);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', closeOnEscape);
        };
    }, [isFullGmailPreviewOpen]);

    const fetchSubscribers = async () => {
        setSubscribersLoading(true);
        setSubscriberError('');

        const { data, error } = await supabase
            .from('subscribers')
            .select('id, email, name')
            .eq('status', 'active')
            .order('email', { ascending: true });

        if (error) {
            setSubscribers([]);
            setSubscriberCount(0);
            setSubscriberError('Could not load subscribers. Please refresh and try again.');
        } else {
            const activeSubscribers = data || [];
            const activeIds = new Set(activeSubscribers.map((subscriber) => subscriber.id));
            setSubscribers(activeSubscribers);
            setSubscriberCount(activeSubscribers.length);
            setSelectedSubscriberIds((currentIds) => currentIds.filter((id) => activeIds.has(id)));
        }
        setSubscribersLoading(false);

        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError || !user) {
            setDraftStatus('error');
            setDraftStatusMsg('Your session has expired. Refresh the page and sign in again.');
            return null;
        }
    };

    const fetchSavedTemplates = async () => {
        const { data, error } = await supabase
            .from('newsletters')
            .select('id, template_name, subject, preview_text, blocks, settings, sender_name, sender_email, status, updated_at')
            .eq('is_template', true)
            .order('updated_at', { ascending: false });

        if (error) {
            setDraftsAvailable(false);
            setDraftStatusMsg('Saved formats will be available after the newsletter template migration is applied.');
            return;
        }

        setDraftsAvailable(true);
        setSavedTemplates(data || []);
    };

    const fetchArchive = async (tokenOverride = null) => {
        setArchiveLoading(true);
        setArchiveError('');

        try {
            let token = tokenOverride || accessToken;
            if (!token) {
                const { data } = await supabase.auth.getSession();
                token = data.session?.access_token;
            }
            if (!token) {
                setArchiveError('Sign in again to view sent newsletters.');
                return;
            }

            const response = await fetch('/api/admin/newsletter/archive', {
                cache: 'no-store',
                headers: { Authorization: `Bearer ${token}` },
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.error || 'Could not load sent newsletters.');

            const items = Array.isArray(payload.items) ? payload.items : [];
            setArchiveItems(items);
            setSelectedArchiveId((currentId) => (
                currentId && items.some((item) => item.id === currentId)
                    ? currentId
                    : (items[0]?.id || null)
            ));
        } catch (error) {
            setArchiveError(error.message || 'Could not load sent newsletters.');
        } finally {
            setArchiveLoading(false);
        }
    };

    useEffect(() => {
        if (activeCampaignTab === 'sent') {
            void fetchArchive();
        }
    }, [activeCampaignTab, accessToken]);

    const handleDeleteArchiveItem = async (item) => {
        if (!item?.id) return;
        const label = item.mode === 'test' ? 'test email' : 'sent newsletter';
        if (!window.confirm(`Permanently delete the ${label} “${item.subject}”? This cannot be undone.`)) return;

        setDeletingArchiveId(item.id);
        setArchiveError('');
        try {
            const { data } = await supabase.auth.getSession();
            const token = data.session?.access_token || accessToken;
            const response = await fetch('/api/admin/newsletter/archive', {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    id: item.id,
                    deleteLinkedNewsletter: item.mode !== 'test',
                }),
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.error || 'Could not delete archive entry.');

            setArchiveItems((currentItems) => {
                const nextItems = currentItems.filter((entry) => entry.id !== item.id);
                setSelectedArchiveId((currentId) => currentId === item.id ? (nextItems[0]?.id || null) : currentId);
                return nextItems;
            });
        } catch (error) {
            setArchiveError(error.message || 'Could not delete archive entry.');
        } finally {
            setDeletingArchiveId(null);
        }
    };

    const loadArchiveIntoDesigner = (item) => {
        if (!item || item.format !== 'blocks' || !Array.isArray(item.blocks)) return;
        if (isDraftDirty && !window.confirm('Replace the current design with this archived newsletter?')) return;

        activeTemplateIdRef.current = null;
        setNewsletterId(null);
        setSelectedTemplateId(null);
        setSubject(item.subject || '');
        setPreviewText(item.previewText || '');
        setBlocks(removeRetiredNewsletterBlocks(item.blocks));
        setEmailSettings({
            ...DEFAULT_NEWSLETTER_SETTINGS,
            ...(item.settings || {}),
            canvasBackgroundColor: DEFAULT_NEWSLETTER_SETTINGS.canvasBackgroundColor,
        });
        if (item.senderName) setSenderName(item.senderName);
        if (item.senderEmail) setSenderEmail(item.senderEmail);
        setIsDraftDirty(true);
        setActiveCampaignTab('design');
    };

    const markDraftDirty = () => {
        setIsDraftDirty(true);
        if (draftStatus === 'saved') setDraftStatus('idle');
    };

    const updateSubject = (value) => {
        setSubject(value);
        markDraftDirty();
    };

    const updatePreviewText = (value) => {
        setPreviewText(value);
        markDraftDirty();
    };

    const updateEmailBackdrop = (value) => {
        setEmailSettings((currentSettings) => ({
            ...currentSettings,
            outerBackgroundColor: value,
        }));
        markDraftDirty();
    };

    const updateBlocks = (nextBlocks) => {
        pushHistorySnapshot({ coalesceTyping: true });
        const currentHeading = getPrimaryNewsletterHeading(blocks);
        const currentSubheading = getPrimaryNewsletterSubheading(blocks);
        const nextHeading = getPrimaryNewsletterHeading(nextBlocks);
        const nextSubheading = getPrimaryNewsletterSubheading(nextBlocks);

        setSubject((currentSubject) => (
            isPlaceholderSubject(currentSubject) || currentSubject.trim() === currentHeading
                ? nextHeading
                : currentSubject
        ));
        setPreviewText((currentPreviewText) => (
            !currentPreviewText.trim() || currentPreviewText.trim() === currentSubheading
                ? nextSubheading
                : currentPreviewText
        ));
        setBlocks(nextBlocks);
        markDraftDirty();
    };

    const focusBlockInEditor = (blockId) => {
        setFocusBlockId(null);
        window.requestAnimationFrame(() => setFocusBlockId(blockId));
    };

    const handleInlinePreviewEdit = ({ blockId, field, value, columnId, itemId }) => {
        pushHistorySnapshot({ coalesceTyping: true });
        const nextBlocks = (latestStateRef.current.blocks || []).map((block) => {
            if (block.id !== blockId) return block;
            if (columnId && itemId && block.type === 'columns' && Array.isArray(block.columns)) {
                return {
                    ...block,
                    columns: block.columns.map((column) => column.id !== columnId ? column : {
                        ...column,
                        items: (column.items || []).map((item) => item.id !== itemId ? item : {
                            ...item,
                            [field]: value,
                        }),
                    }),
                };
            }
            return { ...block, [field]: value };
        });

        const currentHeading = getPrimaryNewsletterHeading(latestStateRef.current.blocks);
        const currentSubheading = getPrimaryNewsletterSubheading(latestStateRef.current.blocks);
        const nextHeading = getPrimaryNewsletterHeading(nextBlocks);
        const nextSubheading = getPrimaryNewsletterSubheading(nextBlocks);

        if (field === 'headingText' || (field === 'text' && nextHeading !== currentHeading)) {
            setSubject((cur) => (isPlaceholderSubject(cur) || cur.trim() === currentHeading ? nextHeading : cur));
        }
        if (field === 'subheadingText' || (field === 'text' && nextSubheading !== currentSubheading)) {
            setPreviewText((cur) => (!cur.trim() || cur.trim() === currentSubheading ? nextSubheading : cur));
        }
        setBlocks(nextBlocks);
        markDraftDirty();
    };

    const handlePreviewBlockAction = (action, blockId) => {
        if (action === 'edit') {
            focusBlockInEditor(blockId);
            return;
        }
        const currentBlocks = latestStateRef.current.blocks || [];
        const index = currentBlocks.findIndex((b) => b.id === blockId);
        if (index === -1) return;

        pushHistorySnapshot();
        const nextBlocks = [...currentBlocks];
        if (action === 'move-up' && index > 0) {
            [nextBlocks[index - 1], nextBlocks[index]] = [nextBlocks[index], nextBlocks[index - 1]];
        } else if (action === 'move-down' && index < nextBlocks.length - 1) {
            [nextBlocks[index + 1], nextBlocks[index]] = [nextBlocks[index], nextBlocks[index + 1]];
        } else if (action === 'duplicate') {
            const copy = cloneNewsletterBlock(nextBlocks[index]);
            nextBlocks.splice(index + 1, 0, copy);
            focusBlockInEditor(copy.id);
        } else if (action === 'remove') {
            nextBlocks.splice(index, 1);
        }
        setBlocks(nextBlocks);
        markDraftDirty();
    };

    const handleCheckImageLinks = async () => {
        const urls = extractNewsletterImageUrls(blocks);
        if (!urls.length) {
            setImageCheckState({ loading: false, results: [], error: '' });
            return;
        }
        setImageCheckState({ loading: true, results: null, error: '' });
        try {
            const { data } = await supabase.auth.getSession();
            const token = data.session?.access_token || accessToken;
            const response = await fetch('/api/admin/newsletter/check-images', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ urls }),
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.error || 'Could not verify image links.');
            setImageCheckState({ loading: false, results: payload.results || [], error: '' });
        } catch (error) {
            setImageCheckState({ loading: false, results: null, error: error.message || 'Could not verify image links.' });
        }
    };

    const getMoodboardMedia = async () => {
        if (moodboardMediaRef.current.length) return moodboardMediaRef.current;
        if (!accessToken) return [];
        if (!moodboardMediaPromiseRef.current) {
            moodboardMediaPromiseRef.current = loadMoodboardMedia()
                .then((media) => {
                    moodboardMediaRef.current = media;
                    return media;
                })
                .catch(() => [])
                .finally(() => {
                    moodboardMediaPromiseRef.current = null;
                });
        }
        return moodboardMediaPromiseRef.current;
    };

    const getRandomMediaPreview = (type = 'image', excludedUrls = new Set()) => {
        const usesExhibitionPool = type === 'image' && exhibitionMedia.length > 0;
        const pool = usesExhibitionPool ? exhibitionMedia : moodboardMediaRef.current;
        const sample = pickNewsletterMedia(pool, type, excludedUrls);
        if (!sample) return {};
        return {
            ...mediaPreview(sample),
            previewSource: usesExhibitionPool ? 'cloudflareExhibitions' : (type === 'gif' ? 'moodboardGif' : 'moodboard'),
        };
    };

    useEffect(() => {
        moodboardMediaRef.current = [];
        moodboardMediaPromiseRef.current = null;
        if (accessToken) {
            void getMoodboardMedia().then((media) => {
                if (!activeTemplateIdRef.current) return;
                setBlocks((currentBlocks) => addMoodboardPreviews(currentBlocks, media));
            });
        }
    }, [accessToken]);

    const addNewsletterBlock = (type) => {
        pushHistorySnapshot();
        const usesMediaPreview = type === 'image' || type === 'gif' || type === 'columns';
        let newBlock;

        if (type === 'columns') {
            const emptyColumnsBlock = createNewsletterBlock(type);
            const fallbackPool = exhibitionMedia.length ? exhibitionMedia : moodboardMediaRef.current;
            newBlock = fallbackPool.length
                ? (exhibitionMedia.length
                    ? replaceNewsletterSampleImages([emptyColumnsBlock], exhibitionMedia)[0]
                    : addMoodboardPreviews([emptyColumnsBlock], moodboardMediaRef.current)[0])
                : {
                    ...emptyColumnsBlock,
                    columns: emptyColumnsBlock.columns.map((column) => ({
                        ...column,
                        items: column.items.map((item) => item.type === 'image'
                            ? { ...item, previewLoading: true }
                            : item),
                    })),
                };
        } else {
            const preview = usesMediaPreview ? getRandomMediaPreview(type) : {};
            const overrides = usesMediaPreview
                ? { ...preview, previewLoading: !preview.imageUrl && !preview.previewImageUrl }
                : {};
            newBlock = createNewsletterBlock(type, overrides);
        }

        setBlocks((currentBlocks) => {
            const footerIndex = currentBlocks.findIndex((block) => block.type === 'footer');
            const insertAt = footerIndex === -1 ? currentBlocks.length : footerIndex;
            const nextBlocks = [...currentBlocks];
            nextBlocks.splice(insertAt, 0, newBlock);
            return nextBlocks;
        });
        markDraftDirty();
        setFocusBlockId(newBlock.id);

        const needsPreview = type === 'columns'
            ? newBlock.columns.some((column) => column.items.some((item) => item.type === 'image' && !item.imageUrl && !item.previewImageUrl))
            : usesMediaPreview && !newBlock.imageUrl && !newBlock.previewImageUrl;

        if (needsPreview) {
            void getMoodboardMedia().then((media) => {
                setBlocks((currentBlocks) => currentBlocks.map((block) => {
                    if (block.id !== newBlock.id) return block;
                    if (type === 'columns') return addMoodboardPreviews([block], media)[0];
                    if (block.imageUrl || block.previewImageUrl) return block;
                    return { ...block, ...mediaPreview(pickNewsletterMedia(media, type)), previewLoading: false };
                }));
            });
        }
    };

    const loadTemplate = (id) => {
        if (!id) return;
        if (isDraftDirty && !window.confirm('Replace the current design with this saved format?')) return;
        const selected = savedTemplates.find((template) => template.id === id);
        if (!selected) return;
        const isDefaultTemplate = selected.id === savedTemplates[0]?.id;
        if (isDefaultTemplate && !exhibitionMediaReady) return;

        activeTemplateIdRef.current = selected.id;
        setNewsletterId(null);
        setSelectedTemplateId(selected.id);
        setTemplateName(selected.template_name || selected.subject || 'Untitled newsletter format');
        const supportedBlocks = removeRetiredNewsletterBlocks(selected.blocks);
        const nextBlocks = supportedBlocks.length ? supportedBlocks : createDefaultNewsletterBlocks();
        const withExhibitionSamples = replaceNewsletterSampleImages(
            nextBlocks,
            exhibitionMedia,
            isDefaultTemplate ? exhibitionSample : null,
        );
        const displayedBlocks = addMoodboardPreviews(withExhibitionSamples, moodboardMediaRef.current);
        setSubject(isPlaceholderSubject(selected.subject)
            ? getPrimaryNewsletterHeading(nextBlocks)
            : selected.subject);
        setPreviewText(selected.preview_text || getPrimaryNewsletterSubheading(nextBlocks));
        setBlocks(displayedBlocks);
        setEmailSettings({
            ...DEFAULT_NEWSLETTER_SETTINGS,
            ...(selected.settings || {}),
            canvasBackgroundColor: DEFAULT_NEWSLETTER_SETTINGS.canvasBackgroundColor,
        });
        setSenderName(selected.sender_name || 'Abodid Sahoo');
        const nextSenderEmail = selected.sender_email || 'hello@abodid.com';
        setSenderEmail(nextSenderEmail);
        setSavedSenderEmails((currentEmails) => currentEmails.includes(nextSenderEmail)
            ? currentEmails
            : [...currentEmails, nextSenderEmail]);
        setIsDraftDirty(false);
        setDraftStatus('saved');
        setDraftStatusMsg('');

    };

    useEffect(() => {
        if (!pendingDraftId || loadedDraftIdRef.current === pendingDraftId) return;
        let cancelled = false;
        loadedDraftIdRef.current = pendingDraftId;

        const loadDraftById = async () => {
            const { data, error } = await supabase
                .from('newsletters')
                .select('id, subject, preview_text, blocks, settings, sender_name, sender_email')
                .eq('id', pendingDraftId)
                .single();

            if (cancelled) return;
            if (error || !data) {
                setPendingDraftId(null);
                setDraftStatus('error');
                setDraftStatusMsg('Could not load that curated newsletter draft.');
                return;
            }

            activeTemplateIdRef.current = null;
            setNewsletterId(data.id);
            setSelectedTemplateId(null);
            setSubject(data.subject || '');
            setPreviewText(data.preview_text || '');
            setBlocks(removeRetiredNewsletterBlocks(data.blocks || []));
            setEmailSettings({
                ...DEFAULT_NEWSLETTER_SETTINGS,
                ...(data.settings || {}),
                canvasBackgroundColor: DEFAULT_NEWSLETTER_SETTINGS.canvasBackgroundColor,
            });
            if (data.sender_name) setSenderName(data.sender_name);
            if (data.sender_email) setSenderEmail(data.sender_email);
            setIsDraftDirty(false);
            setRecoverableDraft(null);
            setDraftStatus('saved');
            setDraftStatusMsg('Loaded your curated picks draft. Review and send whenever ready.');
            setActiveCampaignTab('design');

            // Clear query param so refreshes don't override later edits
            try {
                const url = new URL(window.location.href);
                if (url.searchParams.has('draft')) {
                    url.searchParams.delete('draft');
                    window.history.replaceState({}, '', url);
                }
            } catch {
                // Ignore history errors.
            }
        };

        void loadDraftById();
        return () => { cancelled = true; };
    }, [pendingDraftId]);

    useEffect(() => {
        if (!savedTemplates.length
            || pendingDraftId
            || newsletterId
            || selectedTemplateId
            || isDraftDirty
            || !exhibitionMediaReady) return;
        loadTemplate(savedTemplates[0].id);
    }, [
        savedTemplates,
        pendingDraftId,
        newsletterId,
        selectedTemplateId,
        isDraftDirty,
        exhibitionMediaReady,
        exhibitionSample,
        exhibitionMedia,
    ]);

    const saveCampaignDraft = async () => {
        if (!draftsAvailable) {
            setDraftStatus('error');
            setDraftStatusMsg('Campaign storage is not ready yet. Apply the newsletter database migration first.');
            return null;
        }

        setDraftStatus('saving');
        setDraftStatusMsg('Saving draft…');

        const { data: { user } } = await supabase.auth.getUser();
        const payload = {
            subject: subject.trim() || 'Untitled newsletter',
            preview_text: previewText,
            blocks,
            settings: emailSettings,
            sender_name: senderName,
            sender_email: senderEmail,
            status: 'draft',
            is_template: false,
            template_name: null,
        };

        const request = newsletterId
            ? supabase.from('newsletters').update(payload).eq('id', newsletterId).select().single()
            : supabase.from('newsletters').insert({ ...payload, created_by: user.id }).select().single();
        const { data, error } = await request;

        if (error) {
            setDraftStatus('error');
            setDraftStatusMsg(`Draft could not be saved: ${error.message}`);
            return null;
        }

        setNewsletterId(data.id);
        setIsDraftDirty(false);
        clearAutosavedDraft();
        setDraftStatus('saved');
        setDraftStatusMsg('Campaign saved and ready for delivery.');
        return data.id;
    };

    const saveTemplate = async () => {
        const normalizedName = templateName.trim();
        if (!normalizedName) {
            setDraftStatus('error');
            setDraftStatusMsg('Give this newsletter format a name first.');
            return;
        }
        if (!draftsAvailable) {
            setDraftStatus('error');
            setDraftStatusMsg('Saved formats are not ready yet. Apply the newsletter template migration first.');
            return;
        }

        setDraftStatus('saving');
        setDraftStatusMsg('Tucking this format away…');

        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError || !user) {
            setDraftStatus('error');
            setDraftStatusMsg('Your session has expired. Refresh and sign in again.');
            return;
        }

        const payload = {
            template_name: normalizedName,
            is_template: true,
            subject: subject.trim() || 'Untitled newsletter',
            preview_text: previewText,
            blocks,
            settings: emailSettings,
            sender_name: senderName,
            sender_email: senderEmail,
            status: 'draft',
        };
        const { data, error } = await supabase
            .from('newsletters')
            .insert({ ...payload, created_by: user.id })
            .select()
            .single();

        if (error) {
            setDraftStatus('error');
            setDraftStatusMsg(`This template could not be saved: ${error.message}`);
            return;
        }

        setSelectedTemplateId(data.id);
        activeTemplateIdRef.current = data.id;
        setTemplateName(data.template_name || normalizedName);
        setIsDraftDirty(false);
        clearAutosavedDraft();
        setDraftStatus('saved');
        setDraftStatusMsg(`Saved as new template “${data.template_name || normalizedName}”.`);
        await fetchSavedTemplates();
    };

    const deleteTemplate = async (template) => {
        if (!template?.id) return;
        const name = template.template_name || template.subject || 'Untitled newsletter';
        if (!window.confirm(`Permanently delete the template “${name}”? This cannot be undone.`)) return;

        setDeletingTemplateId(template.id);
        setDraftStatusMsg('');
        const { error } = await supabase
            .from('newsletters')
            .delete()
            .eq('id', template.id)
            .eq('is_template', true);

        setDeletingTemplateId(null);
        if (error) {
            setDraftStatus('error');
            setDraftStatusMsg(`Could not delete template: ${error.message}`);
            return;
        }

        if (selectedTemplateId === template.id) {
            setSelectedTemplateId(null);
            activeTemplateIdRef.current = null;
        }
        setSavedTemplates((current) => current.filter((item) => item.id !== template.id));
        setDraftStatus('saved');
        setDraftStatusMsg(`Deleted template “${name}”.`);
    };

    const handleAddSubscriber = async () => {
        if (!newSubscriber || !newSubscriber.includes('@')) {
            setAddSubStatus('Enter a valid email address.');
            return;
        }

        setAddSubStatus('Adding…');
        const { error } = await supabase
            .from('subscribers')
            .insert({ email: newSubscriber, source: 'admin_manual', status: 'active' });

        if (error) {
            setAddSubStatus(`Error: ${error.message}`);
        } else {
            setAddSubStatus('Added!');
            setNewSubscriber('');
            await fetchSubscribers();
            setIsAddSubscriberOpen(false);
            setAddSubStatus('');
        }
    };

    const handleSend = async (isTest = false, skipConfirm = false) => {
        if (!subject.trim() || !newsletterHasContent(blocks)) {
            setStatus('error');
            setStatusMsg('Add a subject line and at least one content block before sending.');
            return;
        }

        if (!senderEmail.endsWith('@abodid.com')) {
            setStatus('error');
            setStatusMsg('Sender email must end in @abodid.com.');
            return;
        }

        const count = isTest
            ? 1
            : audienceMode === 'selected'
                ? selectedSubscriberIds.length
                : subscriberCount;

        if (!isTest && audienceMode === 'selected' && count === 0) {
            setStatus('error');
            setStatusMsg('Select at least one subscriber before sending.');
            return;
        }

        const audienceDescription = audienceMode === 'selected'
            ? `${count} selected subscriber${count === 1 ? '' : 's'}`
            : `all ${count} active subscribers`;

        if (!isTest && !skipConfirm) {
            setConfirmSendInfo({ count, audienceDescription });
            return;
        }

        let deliveryNewsletterId = newsletterId;
        if (!isTest && (isDraftDirty || !deliveryNewsletterId)) {
            deliveryNewsletterId = await saveCampaignDraft();
            if (!deliveryNewsletterId) {
                setStatus('error');
                setStatusMsg('Save the newsletter draft before sending.');
                return;
            }
        }

        setStatus('sending');
        setStatusMsg(isTest ? 'Sending test email…' : `Sending to ${audienceDescription}…`);

        try {
            const idempotencyKey = globalThis.crypto?.randomUUID
                ? globalThis.crypto.randomUUID()
                : `nl-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

            const performSend = async (token) => {
                const response = await fetch('/api/admin/broadcast', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        newsletterId: deliveryNewsletterId,
                        subject,
                        previewText,
                        blocks,
                        settings: emailSettings,
                        senderName,
                        senderEmail,
                        isTest,
                        audienceMode,
                        recipientIds: audienceMode === 'selected' ? selectedSubscriberIds : undefined,
                        idempotencyKey,
                    }),
                });

                if (response.status === 401) throw new Error('Unauthorized');
                const result = await response.json();
                if (!response.ok) throw new Error(result.error || 'Failed to send');
                return result;
            };

            const sessionData = await supabase.auth.getSession();
            let token = sessionData.data.session?.access_token;
            let result;

            try {
                result = await performSend(token);
            } catch (firstError) {
                if (firstError.message !== 'Unauthorized') throw firstError;
                const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
                if (refreshError || !refreshData.session) {
                    throw new Error('Session expired. Please refresh the page and log in again.');
                }
                token = refreshData.session.access_token;
                result = await performSend(token);
            }

            setStatus('success');
            let nextMessage = isTest
                ? `Test sent to ${NEWSLETTER_TEST_EMAIL}.`
                : audienceMode === 'selected'
                    ? `Campaign sent to ${result.count} selected subscribers.`
                    : `Campaign sent to ${result.count} subscribers.`;

            if (result.failures > 0) {
                setStatus('error');
                nextMessage += ` ${result.failures} failed to send.`;
                if (result.errors?.length) nextMessage += ` Errors: ${result.errors.join(', ')}`;
            }
            setStatusMsg(nextMessage);
            if (!isTest) {
                setIsDraftDirty(false);
                clearAutosavedDraft();
            }
            if (!result.failures) {
                playSendSuccessChime();
                if (!isTest) {
                    setSendSuccessInfo({
                        count: result.count,
                        subject: subject.trim() || 'Untitled newsletter',
                        audienceMode,
                    });
                }
            }
            void fetchArchive(token);
        } catch (error) {
            setStatus('error');
            setStatusMsg(error.message);
        }
    };

    const handleAddSenderEmail = () => {
        if (tempNewEmail && tempNewEmail.endsWith('@abodid.com') && !savedSenderEmails.includes(tempNewEmail)) {
            setSavedSenderEmails([...savedSenderEmails, tempNewEmail]);
            setSenderEmail(tempNewEmail);
            markDraftDirty();
            setIsAddingEmail(false);
            setTempNewEmail('');
        } else if (!tempNewEmail.endsWith('@abodid.com')) {
            alert('Email must end with @abodid.com');
        }
    };

    const toggleSubscriberSelection = (subscriberId) => {
        setAudienceMode('selected');
        setSelectedSubscriberIds((currentIds) => currentIds.includes(subscriberId)
            ? currentIds.filter((id) => id !== subscriberId)
            : [...currentIds, subscriberId]);
    };

    const normalizedSubscriberSearch = subscriberSearch.trim().toLowerCase();
    const filteredSubscribers = subscribers.filter((subscriber) => {
        if (!normalizedSubscriberSearch) return true;
        return [subscriber.email, subscriber.name]
            .filter(Boolean)
            .some((value) => value.toLowerCase().includes(normalizedSubscriberSearch));
    });
    const selectedSubscriberIdSet = new Set(selectedSubscriberIds);
    const allVisibleSubscribersSelected = audienceMode === 'selected'
        && filteredSubscribers.length > 0
        && filteredSubscribers.every((subscriber) => selectedSubscriberIdSet.has(subscriber.id));

    const toggleVisibleSubscribers = () => {
        setAudienceMode('selected');
        setSelectedSubscriberIds((currentIds) => {
            const nextIds = new Set(currentIds);
            filteredSubscribers.forEach((subscriber) => {
                if (allVisibleSubscribersSelected) nextIds.delete(subscriber.id);
                else nextIds.add(subscriber.id);
            });
            return [...nextIds];
        });
    };

    const deliveryRecipientCount = audienceMode === 'selected'
        ? selectedSubscriberIds.length
        : subscriberCount;
    const hasNewsletterContent = newsletterHasContent(blocks);
    const primaryHeading = blocks.find((b) => b.type === 'heading')?.text?.trim() || '';
    const displaySubject = subject.trim() || primaryHeading || 'Your subject line';
    const hasNewsletterHeading = blocks.some((block) => (block.type === 'headingGroup' && block.headingText?.trim())
        || (block.type === 'heading' && block.text?.trim()));
    const hasNewsletterSubheading = blocks.some((block) => (block.type === 'headingGroup' && block.subheadingText?.trim())
        || (block.type === 'subheading' && block.text?.trim()));
    const populatedContentBlocks = blocks.filter((block) => block.type !== 'footer' && newsletterBlockWillRender(block));
    const contentBlockSummary = Array.from(populatedContentBlocks.reduce((summary, block) => {
        const label = newsletterReviewLabel(block);
        summary.set(label, (summary.get(label) || 0) + 1);
        return summary;
    }, new Map()), ([label, count]) => ({ label, count }));
    const emailBackgroundColor = /^#[0-9a-f]{6}$/i.test(emailSettings.outerBackgroundColor || '')
        ? emailSettings.outerBackgroundColor
        : DEFAULT_NEWSLETTER_SETTINGS.outerBackgroundColor;
    const usesDefaultEmailBackground = emailBackgroundColor.toLowerCase()
        === DEFAULT_NEWSLETTER_SETTINGS.outerBackgroundColor.toLowerCase();
    const campaignReady = Boolean(subject.trim() && hasNewsletterContent && deliveryRecipientCount > 0);
    const isSendingTest = status === 'sending' && statusMsg.toLowerCase().includes('test');
    const compiledPreview = useMemo(() => compileNewsletterEmail({
        blocks,
        settings: emailSettings,
        previewText,
        renderPlaceholders: true,
        responsive: previewMode === 'phone',
        simulateGmailAndroid: previewMode === 'phone' && simulateGmailAndroid,
    }).replaceAll('{{first_name}}', 'Abodid').replaceAll('{{unsubscribe_url}}', '#'), [blocks, emailSettings, previewText, previewMode, simulateGmailAndroid]);
    const compiledDesktopPreview = useMemo(() => compileNewsletterEmail({
        blocks,
        settings: emailSettings,
        previewText,
        renderPlaceholders: true,
        responsive: false,
    }).replaceAll('{{first_name}}', 'Abodid').replaceAll('{{unsubscribe_url}}', '#'), [blocks, emailSettings, previewText]);

    const compiledInteractiveDesignPreview = useMemo(() => compileNewsletterEmail({
        blocks,
        settings: emailSettings,
        previewText,
        renderPlaceholders: true,
        responsive: false,
        interactivePreview: true,
    }).replaceAll('{{first_name}}', 'Abodid').replaceAll('{{unsubscribe_url}}', '#'), [blocks, emailSettings, previewText]);

    const compiledDeliveryHtml = useMemo(() => compileNewsletterEmail({
        blocks,
        settings: emailSettings,
        previewText,
        renderPlaceholders: false,
    }), [blocks, emailSettings, previewText]);

    const preflightReport = useMemo(() => auditNewsletterPreflight({
        blocks,
        subject,
        previewText,
        compiledHtml: compiledDeliveryHtml,
    }), [blocks, subject, previewText, compiledDeliveryHtml]);

    const brokenImageResults = (imageCheckState.results || []).filter((r) => !r.ok);

    const filteredArchiveItems = useMemo(() => archiveItems.filter((item) => {
        if (archiveFilter === 'tests') return item.mode === 'test';
        if (archiveFilter === 'sent') return item.mode !== 'test';
        return true;
    }), [archiveItems, archiveFilter]);
    const selectedArchiveItem = filteredArchiveItems.find((item) => item.id === selectedArchiveId)
        || filteredArchiveItems[0]
        || null;
    const archiveTestCount = archiveItems.filter((item) => item.mode === 'test').length;
    const archiveSentCount = archiveItems.length - archiveTestCount;
    const selectedArchiveHtml = useMemo(() => {
        if (!selectedArchiveItem) return EMPTY_EMAIL_PREVIEW_DOCUMENT;
        if (selectedArchiveItem.format === 'blocks' && Array.isArray(selectedArchiveItem.blocks)) {
            return compileNewsletterEmail({
                blocks: selectedArchiveItem.blocks,
                settings: selectedArchiveItem.settings || DEFAULT_NEWSLETTER_SETTINGS,
                previewText: selectedArchiveItem.previewText || '',
                responsive: false,
            }).replaceAll('{{first_name}}', 'Abodid').replaceAll('{{unsubscribe_url}}', '#');
        }
        return buildLegacyArchivePreviewHtml(selectedArchiveItem.subject, selectedArchiveItem.legacyContent);
    }, [selectedArchiveItem]);

    const handleCampaignTabKeyDown = (event) => {
        const tabOrder = ['design', 'preview', 'deliver', 'sent'];
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;

        event.preventDefault();
        const currentIndex = tabOrder.indexOf(activeCampaignTab);
        const nextTab = event.key === 'Home'
            ? tabOrder[0]
            : event.key === 'End'
                ? tabOrder[tabOrder.length - 1]
                : event.key === 'ArrowRight'
                    ? tabOrder[(currentIndex + 1) % tabOrder.length]
                    : tabOrder[(currentIndex - 1 + tabOrder.length) % tabOrder.length];

        setActiveCampaignTab(nextTab);
        document.getElementById(`campaign-${nextTab}-tab`)?.focus();
    };

    return (
        <div className="newsletter-sender">
            <div className="admin-page-intro admin-page-intro--separated">
                <AdminPageHeader
                    headingId="newsletter-studio-title"
                    title="Newsletter Studio"
                    description="Your 1,000 true fans are waiting."
                />
            </div>

            <div className="campaign-tabs-bar">
            <div
                className="campaign-workspace-tabs"
                role="tablist"
                aria-label="Newsletter campaign workspace"
                data-active={activeCampaignTab}
                onKeyDown={handleCampaignTabKeyDown}
            >
                <button
                    id="campaign-design-tab"
                    type="button"
                    role="tab"
                    className={`campaign-workspace-tab design ${activeCampaignTab === 'design' ? 'active' : ''}`}
                    aria-selected={activeCampaignTab === 'design'}
                    aria-controls="campaign-design-panel"
                    tabIndex={activeCampaignTab === 'design' ? 0 : -1}
                    onClick={() => setActiveCampaignTab('design')}
                >
                    <span>Design</span>
                </button>
                <button
                    id="campaign-preview-tab"
                    type="button"
                    role="tab"
                    className={`campaign-workspace-tab preview ${activeCampaignTab === 'preview' ? 'active' : ''}`}
                    aria-selected={activeCampaignTab === 'preview'}
                    aria-controls="campaign-preview-panel"
                    tabIndex={activeCampaignTab === 'preview' ? 0 : -1}
                    onClick={() => setActiveCampaignTab('preview')}
                >
                    <span>Preview</span>
                </button>
                <button
                    id="campaign-deliver-tab"
                    type="button"
                    role="tab"
                    className={`campaign-workspace-tab deliver ${activeCampaignTab === 'deliver' ? 'active' : ''}`}
                    aria-selected={activeCampaignTab === 'deliver'}
                    aria-controls="campaign-deliver-panel"
                    tabIndex={activeCampaignTab === 'deliver' ? 0 : -1}
                    onClick={() => setActiveCampaignTab('deliver')}
                >
                    <span>Send</span>
                </button>
                <button
                    id="campaign-sent-tab"
                    type="button"
                    role="tab"
                    className={`campaign-workspace-tab sent ${activeCampaignTab === 'sent' ? 'active' : ''}`}
                    aria-selected={activeCampaignTab === 'sent'}
                    aria-controls="campaign-sent-panel"
                    tabIndex={activeCampaignTab === 'sent' ? 0 : -1}
                    onClick={() => setActiveCampaignTab('sent')}
                >
                    <span>Archives</span>
                </button>
                <span className="campaign-tab-glider" aria-hidden="true" />
            </div>

            <button
                type="button"
                className="templates-trigger-btn"
                onClick={() => setIsTemplatesOpen(true)}
            >
                <LayoutTemplate size={15} strokeWidth={1.85} aria-hidden="true" />
                <span>Templates</span>
            </button>
            </div>

            <div
                id="campaign-design-panel"
                className="campaign-tab-panel"
                role="tabpanel"
                aria-labelledby="campaign-design-tab"
                tabIndex={0}
                hidden={activeCampaignTab !== 'design'}
            >
                <div className="design-workspace-grid">
                    <section className="studio-panel compose-panel design-editor-panel" aria-labelledby="draft-title">
                        <div className="panel-heading">
                            <div>
                                <span className="step-label">Design</span>
                                <h3 id="draft-title">Design your newsletter</h3>
                            </div>
                        </div>

                        <NewsletterBlockInsertToolbar blocks={blocks} onAddBlock={addNewsletterBlock} />

                        <hr className="newsletter-content-divider" />

                        <div className="newsletter-content-heading">
                            <h4>Newsletter Content</h4>
                            <div className="newsletter-history-controls" role="group" aria-label="Edit history">
                                <button
                                    type="button"
                                    onClick={handleUndo}
                                    disabled={!historyMeta.canUndo}
                                    title="Undo (Cmd/Ctrl+Z)"
                                >
                                    Undo
                                </button>
                                <button
                                    type="button"
                                    onClick={handleRedo}
                                    disabled={!historyMeta.canRedo}
                                    title="Redo (Cmd/Ctrl+Shift+Z)"
                                >
                                    Redo
                                </button>
                            </div>
                        </div>

                        {recoverableDraft && (
                            <div className="newsletter-draft-banner" role="status">
                                <span>
                                    Unsaved draft from{' '}
                                    {new Date(recoverableDraft.savedAt).toLocaleString(undefined, {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    })}
                                </span>
                                <div className="newsletter-draft-banner-actions">
                                    <button type="button" className="btn sec" onClick={restoreAutosavedDraft}>Restore</button>
                                    <button type="button" className="btn sec" onClick={clearAutosavedDraft}>Discard</button>
                                </div>
                            </div>
                        )}

                        <NewsletterBlockEditor
                            blocks={blocks}
                            onChange={updateBlocks}
                            settings={emailSettings}
                            focusBlockId={focusBlockId}
                            mediaAccessToken={accessToken}
                            getRandomMediaPreview={getRandomMediaPreview}
                        />
                    </section>

                    <section className="studio-panel workspace-preview-panel workspace-preview-column" aria-labelledby="design-live-preview-title">
                        <div className="design-preview-topbar">
                            <span className="preview-inline-hint">Click text to edit · Hover blocks to reorder or remove</span>
                            <EmailBackdropControl
                                value={emailSettings.outerBackgroundColor}
                                onChange={updateEmailBackdrop}
                            />
                        </div>
                        <div className="preview-stage">
                            <div className="email-preview-frame desktop">
                                <StableEmailPreview
                                    title="Live newsletter design preview"
                                    html={compiledInteractiveDesignPreview}
                                    interactive
                                    blocks={blocks}
                                    onInlineEdit={handleInlinePreviewEdit}
                                    onBlockAction={handlePreviewBlockAction}
                                />
                            </div>
                        </div>
                    </section>
                </div>
            </div>

            <div
                id="campaign-preview-panel"
                className="campaign-tab-panel"
                role="tabpanel"
                aria-labelledby="campaign-preview-tab"
                tabIndex={0}
                hidden={activeCampaignTab !== 'preview'}
            >
                <div className="preview-workspace-grid">
                <section className="studio-panel preview-panel preview-inspector-panel" aria-labelledby="live-preview-title">
                    <div className="panel-heading preview-header">
                        <div>
                            <span className="step-label">Preview</span>
                            <h3 id="live-preview-title">Inbox details</h3>
                        </div>
                    </div>

                    <div className="preview-metadata-grid is-top is-stacked">
                        <div className="field-group">
                            <label htmlFor="preview-sender-name">From name</label>
                            <input
                                id="preview-sender-name"
                                type="text"
                                value={senderName}
                                onChange={(event) => {
                                    setSenderName(event.target.value);
                                    markDraftDirty();
                                }}
                                placeholder="e.g. Abodid Sahoo"
                                className="box-input"
                            />
                        </div>

                        <div className={`field-group${isPlaceholderSubject(subject) ? ' is-attention' : ''}`}>
                            <div className="field-label-row">
                                <label htmlFor="newsletter-subject">Subject line</label>
                                {isPlaceholderSubject(subject) && (
                                    <span className="subject-attention-hint">Add before sending</span>
                                )}
                            </div>
                            <input
                                id="newsletter-subject"
                                type="text"
                                value={subject}
                                onChange={(event) => updateSubject(event.target.value)}
                                placeholder={primaryHeading || "What will make someone want to open this?"}
                                className="box-input"
                            />
                        </div>

                        <div className="field-group preview-text-field">
                            <div className="field-label-row">
                                <label htmlFor="newsletter-preview-text">Preview text</label>
                                <span className={previewText.length > 90 ? 'character-count warning' : 'character-count'}>
                                    {previewText.length}/90
                                </span>
                            </div>
                            <input
                                id="newsletter-preview-text"
                                type="text"
                                className="box-input"
                                placeholder="A useful reason to open the email"
                                value={previewText}
                                onChange={(event) => updatePreviewText(event.target.value)}
                            />
                        </div>
                    </div>
                </section>

                <section className="studio-panel workspace-preview-panel workspace-preview-column" aria-label="Email and inbox preview">
                    <div className="preview-stage-toolbar">
                        <div className="studio-segment" role="group" aria-label="Preview view">
                            <button
                                type="button"
                                className={previewPaneView === 'email' ? 'active' : ''}
                                aria-pressed={previewPaneView === 'email'}
                                onClick={() => setPreviewPaneView('email')}
                            >
                                Email
                            </button>
                            <button
                                type="button"
                                className={previewPaneView === 'inbox' ? 'active' : ''}
                                aria-pressed={previewPaneView === 'inbox'}
                                onClick={() => setPreviewPaneView('inbox')}
                            >
                                Inbox
                            </button>
                        </div>

                        <div className="studio-segment is-icons" role="group" aria-label="Preview device">
                            <button
                                type="button"
                                className={previewMode === 'desktop' ? 'active' : ''}
                                onClick={() => setPreviewMode('desktop')}
                                aria-pressed={previewMode === 'desktop'}
                                aria-label="Desktop preview"
                                title="Desktop"
                            >
                                <Monitor size={15} strokeWidth={1.9} aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                className={previewMode === 'tablet' ? 'active' : ''}
                                onClick={() => setPreviewMode('tablet')}
                                aria-pressed={previewMode === 'tablet'}
                                aria-label="Tablet preview"
                                title="Tablet"
                            >
                                <Tablet size={15} strokeWidth={1.9} aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                className={previewMode === 'phone' ? 'active' : ''}
                                onClick={() => setPreviewMode('phone')}
                                aria-pressed={previewMode === 'phone'}
                                aria-label="Phone preview"
                                title="Phone"
                            >
                                <Smartphone size={15} strokeWidth={1.9} aria-hidden="true" />
                            </button>
                        </div>

                        <button
                            type="button"
                            className="preview-expand-btn"
                            onClick={() => setIsFullGmailPreviewOpen(true)}
                            aria-label="Open full Gmail preview"
                            title="Full Gmail preview"
                        >
                            <Maximize2 size={15} strokeWidth={1.9} aria-hidden="true" />
                        </button>
                    </div>

                    <div className="preview-stage">
                        {previewPaneView === 'email' ? (
                            <div className="email-stage-wrap">
                                <div className={`email-preview-frame ${previewMode}${previewMode === 'phone' && simulateGmailAndroid ? ' gmail-android-shell' : ''}`}>
                                    <div className={previewMode === 'phone' && simulateGmailAndroid ? 'gmail-android-card' : 'email-preview-card'}>
                                        <StableEmailPreview
                                            title="Compiled newsletter email preview"
                                            html={previewMode === 'desktop' ? compiledDesktopPreview : compiledPreview}
                                        />
                                    </div>
                                </div>
                                {previewMode === 'phone' && (
                                    <label className="gmail-sim-toggle">
                                        <input
                                            type="checkbox"
                                            checked={simulateGmailAndroid}
                                            onChange={(event) => setSimulateGmailAndroid(event.target.checked)}
                                        />
                                        Simulate Gmail Android (system font &amp; card margin)
                                    </label>
                                )}
                            </div>
                        ) : (
                            <div
                                className={`inbox-preview inbox-preview-stage is-${previewMode}`}
                                aria-label={previewMode === 'phone' && phoneInboxView === 'lockscreen'
                                    ? `${phonePlatform === 'pixel' ? 'Google Pixel Gmail' : 'Apple iPhone Mail'} lock-screen notification preview`
                                    : `Gmail ${previewMode} inbox appearance preview`}
                            >
                                {previewMode === 'phone' && phoneInboxView === 'lockscreen' ? (
                                    <div className="phone-lockscreen-stage">
                                        <div className="studio-segment phone-platform-toggle" role="group" aria-label="Phone platform">
                                            <button
                                                type="button"
                                                className={phonePlatform === 'ios' ? 'active' : ''}
                                                aria-pressed={phonePlatform === 'ios'}
                                                onClick={() => setPhonePlatform('ios')}
                                            >
                                                iPhone
                                            </button>
                                            <button
                                                type="button"
                                                className={phonePlatform === 'pixel' ? 'active' : ''}
                                                aria-pressed={phonePlatform === 'pixel'}
                                                onClick={() => setPhonePlatform('pixel')}
                                            >
                                                Pixel
                                            </button>
                                        </div>
                                        <div className={`phone-preview-shell ${phonePlatform === 'pixel' ? 'is-pixel' : 'is-ios'}`}>
                                            <div className={`phone-lock-screen ${phonePlatform === 'pixel' ? 'gmail-notification-screen is-pixel' : 'is-ios'}`}>
                                                <div className="phone-status-bar" aria-hidden="true">
                                                    <span className="phone-status-carrier">{phonePlatform === 'pixel' ? '9:41' : ''}</span>
                                                    <span className="phone-status-icons">
                                                        <i className="phone-cellular"><b /><b /><b /><b /></i>
                                                        <i className="phone-wifi" />
                                                        <i className="phone-battery" />
                                                    </span>
                                                </div>
                                                {phonePlatform === 'ios' ? (
                                                    <span className="phone-dynamic-island" aria-hidden="true" />
                                                ) : (
                                                    <span className="phone-punch-hole" aria-hidden="true" />
                                                )}
                                                <div className="phone-date" aria-hidden="true">Thu, Dec 24</div>
                                                <div className="phone-clock" aria-hidden="true">9:41</div>

                                                <article className={`phone-notification-card ${phonePlatform === 'pixel' ? 'gmail-notification' : 'mail-notification'}`}>
                                                    {phonePlatform === 'pixel' ? (
                                                        <span className="phone-mail-icon gmail" aria-hidden="true">
                                                            <img src="/images/admin/gmail-logo.png" alt="" width="22" height="22" />
                                                        </span>
                                                    ) : (
                                                        <span className="phone-mail-icon apple-mail" aria-hidden="true"><i /></span>
                                                    )}
                                                    <div className="phone-notification-content">
                                                        <div className="phone-notification-heading">
                                                            <strong className="phone-notification-sender">{senderName || 'Abodid Sahoo'}</strong>
                                                            <span className="phone-notification-age">now</span>
                                                        </div>
                                                        <strong className={`phone-notification-subject ${displaySubject !== 'Your subject line' ? '' : 'placeholder'}`}>
                                                            {displaySubject}
                                                        </strong>
                                                        <p className={previewText ? '' : 'placeholder'}>
                                                            {previewText || 'Your preview text will appear here'}
                                                        </p>
                                                    </div>
                                                </article>
                                                <div className="phone-lock-shortcuts" aria-hidden="true">
                                                    <span className="phone-lock-shortcut phone-flashlight"><i /></span>
                                                    <span className="phone-lock-shortcut phone-camera"><i /></span>
                                                </div>
                                                <span className="phone-home-indicator" aria-hidden="true" />
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className={`gmail-preview ${previewMode === 'phone' ? 'mobile' : 'desktop'}${previewMode === 'tablet' ? ' tablet' : ''}`}>
                                        <div className="gmail-topbar" aria-hidden="true">
                                            <span className="gmail-menu-icon"><Menu size={16} strokeWidth={1.8} /></span>
                                            <span className="gmail-wordmark">
                                                <img src="/images/admin/gmail-logo.png" alt="" width="18" height="18" />
                                                Gmail
                                            </span>
                                            <span className="gmail-search"><Search size={14} strokeWidth={1.8} /> Search mail</span>
                                            <span className="gmail-topbar-icon"><HelpCircle size={15} strokeWidth={1.8} /></span>
                                            <span className="gmail-topbar-icon"><Settings size={15} strokeWidth={1.8} /></span>
                                            <span className="gmail-avatar">A</span>
                                        </div>
                                        <div className="gmail-toolbar" aria-hidden="true">
                                            <span className="gmail-checkbox" />
                                            <ChevronDown size={13} strokeWidth={1.8} />
                                            <MoreVertical size={13} strokeWidth={1.8} />
                                            <span className="gmail-toolbar-count">1–1 of 1</span>
                                            <ChevronLeft size={14} strokeWidth={1.8} />
                                            <ChevronRight size={14} strokeWidth={1.8} />
                                        </div>
                                        <div className="gmail-message-row">
                                            <span className="gmail-checkbox" aria-hidden="true" />
                                            <span className="gmail-star" aria-hidden="true"><Star size={14} strokeWidth={1.8} /></span>
                                            <span className="inbox-preview-sender">{senderName || 'Abodid Sahoo'}</span>
                                            <span className="gmail-message-content">
                                                <span className={`inbox-preview-subject ${displaySubject !== 'Your subject line' ? '' : 'placeholder'}`}>
                                                    {displaySubject}
                                                </span>
                                                <span className="inbox-preview-separator" aria-hidden="true"> — </span>
                                                <span className={`inbox-preview-text ${previewText ? '' : 'placeholder'}`}>
                                                    {previewText || 'Your preview text will appear here'}
                                                </span>
                                            </span>
                                            <span className="gmail-message-time">Now</span>
                                        </div>
                                    </div>
                                )}
                                {previewMode === 'phone' && (
                                    <div className="studio-segment phone-view-switcher" role="group" aria-label="Phone inbox view mode">
                                        <button
                                            type="button"
                                            className={phoneInboxView === 'inbox' ? 'active' : ''}
                                            aria-pressed={phoneInboxView === 'inbox'}
                                            onClick={() => setPhoneInboxView('inbox')}
                                        >
                                            Inbox
                                        </button>
                                        <button
                                            type="button"
                                            className={phoneInboxView === 'lockscreen' ? 'active' : ''}
                                            aria-pressed={phoneInboxView === 'lockscreen'}
                                            onClick={() => setPhoneInboxView('lockscreen')}
                                        >
                                            Lock screen
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </section>
                </div>
            </div>

            <div
                id="campaign-deliver-panel"
                className="campaign-tab-panel"
                role="tabpanel"
                aria-labelledby="campaign-deliver-tab"
                tabIndex={0}
                hidden={activeCampaignTab !== 'deliver'}
            >
            <section className="campaign-management compact-delivery-workspace" aria-label="Campaign audience and delivery">
                <div className="send-workspace-grid">
                    <section className="management-panel pre-send-review-panel" aria-labelledby="pre-send-review-title">
                        <div className="management-panel-heading">
                            <div>
                                <span className="panel-number">1</span>
                                <div>
                                    <h4 id="pre-send-review-title">Pre-send review</h4>
                                </div>
                            </div>
                            <div className={`readiness-badge ${campaignReady && preflightReport.issues.every((i) => i.severity !== 'error') ? 'ready' : ''}`}>
                                <span aria-hidden="true">{campaignReady && preflightReport.issues.every((i) => i.severity !== 'error') ? '✓' : '!'}</span>
                                {campaignReady && preflightReport.issues.every((i) => i.severity !== 'error') ? 'Ready' : 'Check details'}
                            </div>
                        </div>

                        <div className="pre-send-review-body">
                            <ul className="send-summary-grid">
                                <li className={(senderName.trim() && subject.trim() && previewText.trim()) ? 'is-ok' : 'is-warn'}>
                                    <span className="send-check-badge" aria-hidden="true">
                                        {(senderName.trim() && subject.trim() && previewText.trim())
                                            ? <Check size={12} strokeWidth={2.6} />
                                            : <AlertTriangle size={11} strokeWidth={2.4} />}
                                    </span>
                                    <div className="send-summary-copy">
                                        <strong>Inbox details</strong>
                                        <small>{(senderName.trim() && subject.trim() && previewText.trim()) ? 'Name, subject, preview' : 'Missing field'}</small>
                                    </div>
                                </li>
                                <li className={hasNewsletterContent ? 'is-ok' : 'is-warn'}>
                                    <span className="send-check-badge" aria-hidden="true">
                                        {hasNewsletterContent
                                            ? <Check size={12} strokeWidth={2.6} />
                                            : <AlertTriangle size={11} strokeWidth={2.4} />}
                                    </span>
                                    <div className="send-summary-copy">
                                        <strong>Email content</strong>
                                        <small>{hasNewsletterContent ? `${populatedContentBlocks.length} block${populatedContentBlocks.length === 1 ? '' : 's'} ready` : 'No content'}</small>
                                    </div>
                                </li>
                                <li className="is-ok">
                                    <span className="send-check-badge" aria-hidden="true">
                                        <Check size={12} strokeWidth={2.6} />
                                    </span>
                                    <div className="send-summary-copy">
                                        <strong>Background</strong>
                                        <small className="send-bg-meta">
                                            <i
                                                className="send-bg-swatch"
                                                style={{ backgroundColor: emailBackgroundColor }}
                                                aria-hidden="true"
                                            />
                                            {usesDefaultEmailBackground ? 'Default' : 'Custom'} {emailBackgroundColor.toUpperCase()}
                                        </small>
                                    </div>
                                </li>
                            </ul>

                            <div className={`gmail-size-meter is-${preflightReport.size.status}`}>
                                <div className="gmail-size-meter-head">
                                    <span>Gmail clipping limit</span>
                                    <strong>
                                        {preflightReport.size.kilobytes.toFixed(1)} KB / {preflightReport.size.limitKilobytes.toFixed(0)} KB
                                    </strong>
                                </div>
                                <div className="gmail-size-meter-track" aria-hidden="true">
                                    <span style={{ width: `${preflightReport.size.percent}%` }} />
                                </div>
                                <small>
                                    {preflightReport.size.status === 'clipped'
                                        ? 'Over 102 KB — Gmail will clip your footer and unsubscribe link.'
                                        : preflightReport.size.status === 'warning'
                                            ? 'Getting close to Gmail’s 102 KB clip threshold.'
                                            : 'Safe — Gmail will display the full email.'}
                                </small>
                            </div>

                            <div className={`preflight-disclosure${preflightReport.issues.length === 0 && brokenImageResults.length === 0 ? ' is-clear' : ' has-issues'}`}>
                                <div className="preflight-disclosure-bar">
                                    <button
                                        type="button"
                                        className="preflight-disclosure-trigger"
                                        onClick={() => setShowPreflightDetails((open) => !open)}
                                        aria-expanded={showPreflightDetails}
                                        disabled={preflightReport.issues.length === 0 && brokenImageResults.length === 0}
                                    >
                                        <span className="preflight-status-icon" aria-hidden="true">
                                            {preflightReport.issues.length === 0 && brokenImageResults.length === 0
                                                ? <Check size={13} strokeWidth={2.5} />
                                                : <AlertTriangle size={13} strokeWidth={2.2} />}
                                        </span>
                                        <span className="preflight-disclosure-text">
                                            <strong>
                                                {preflightReport.issues.length === 0 && brokenImageResults.length === 0
                                                    ? 'All preflight checks passed'
                                                    : `${preflightReport.issues.length + brokenImageResults.length} item${preflightReport.issues.length + brokenImageResults.length === 1 ? '' : 's'} to review`}
                                            </strong>
                                            <small>
                                                {imageCheckState.results
                                                    ? (imageCheckState.results.length === 0
                                                        ? 'No images to verify'
                                                        : brokenImageResults.length === 0
                                                            ? `All ${imageCheckState.results.length} image links OK`
                                                            : `${brokenImageResults.length} broken image link${brokenImageResults.length === 1 ? '' : 's'}`)
                                                    : (preflightReport.issues.length === 0
                                                        ? 'Plain-text fallback included'
                                                        : 'Click to inspect & fix')}
                                            </small>
                                        </span>
                                        {(preflightReport.issues.length > 0 || brokenImageResults.length > 0) && (
                                            <ChevronDown
                                                size={16}
                                                strokeWidth={2}
                                                className={`preflight-chevron${showPreflightDetails ? ' is-open' : ''}`}
                                                aria-hidden="true"
                                            />
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        className="preflight-check-images-btn"
                                        onClick={() => void handleCheckImageLinks()}
                                        disabled={imageCheckState.loading}
                                    >
                                        {imageCheckState.loading ? 'Checking…' : 'Check images'}
                                    </button>
                                </div>

                                {imageCheckState.error && (
                                    <p className="preflight-inline-err">{imageCheckState.error}</p>
                                )}

                                {showPreflightDetails && preflightReport.issues.length > 0 && (
                                    <ul className="preflight-clean-list">
                                        {preflightReport.issues.map((issue) => (
                                            <li key={issue.id} className={`preflight-clean-row is-${issue.severity}`}>
                                                <div>
                                                    <strong>{issue.title}</strong>
                                                    <small>{issue.detail}</small>
                                                </div>
                                                {issue.blockId && (
                                                    <button
                                                        type="button"
                                                        className="preflight-fix-btn"
                                                        onClick={() => {
                                                            setActiveCampaignTab('design');
                                                            focusBlockInEditor(issue.blockId);
                                                        }}
                                                    >
                                                        Fix
                                                    </button>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                    </section>

                    <section className="management-panel delivery-panel send-side-panel" aria-labelledby="delivery-title">
                        <div className="management-panel-heading compact">
                            <div>
                                <span className="panel-number">2</span>
                                <div>
                                    <h4 id="delivery-title">Audience &amp; send</h4>
                                </div>
                            </div>
                        </div>

                        <div className="send-compact-section">
                            <div className="send-audience-head">
                                <h5>Audience</h5>
                            </div>
                            <div className="studio-segment send-audience-segment" role="group" aria-label="Audience type">
                                <button
                                    type="button"
                                    className={audienceMode === 'all' ? 'active' : ''}
                                    aria-pressed={audienceMode === 'all'}
                                    onClick={() => {
                                        setAudienceMode('all');
                                        setIsSubscriberPickerOpen(false);
                                    }}
                                >
                                    All active ({subscriberCount})
                                </button>
                                <button
                                    type="button"
                                    className={audienceMode === 'selected' ? 'active' : ''}
                                    aria-pressed={audienceMode === 'selected'}
                                    onClick={() => {
                                        setAudienceMode('selected');
                                        setIsSubscriberPickerOpen(true);
                                    }}
                                >
                                    Selected ({selectedSubscriberIds.length})
                                </button>
                            </div>
                            {audienceMode === 'selected' && (
                                <button
                                    type="button"
                                    className="btn sec full-width"
                                    onClick={() => setIsSubscriberPickerOpen(true)}
                                >
                                    {selectedSubscriberIds.length ? 'Edit selection' : 'Choose subscribers'}
                                </button>
                            )}
                        </div>

                        <div className="delivery-section">
                            <h5>From email</h5>
                            <div className="field-group">
                                {!isAddingEmail ? (
                                    <span className="sender-email-select-shell">
                                        <select
                                            id="sender-email"
                                            className="box-input"
                                            value={senderEmail}
                                            aria-label="From email"
                                            onChange={(event) => {
                                                if (event.target.value === 'ADD_NEW') setIsAddingEmail(true);
                                                else {
                                                    setSenderEmail(event.target.value);
                                                    markDraftDirty();
                                                }
                                            }}
                                        >
                                            {savedSenderEmails.map((email) => <option key={email} value={email}>{email}</option>)}
                                            <option value="ADD_NEW">+ Add another sender</option>
                                        </select>
                                        <span className="sender-email-chevron" aria-hidden="true" />
                                    </span>
                                ) : (
                                    <div className="inline-input-actions">
                                        <input
                                            id="sender-email"
                                            type="email"
                                            className="box-input"
                                            placeholder="news@abodid.com"
                                            value={tempNewEmail}
                                            onChange={(event) => setTempNewEmail(event.target.value)}
                                            autoFocus
                                        />
                                        <button type="button" className="btn sec" onClick={() => setIsAddingEmail(false)}>Cancel</button>
                                        <button type="button" className="btn pri" onClick={handleAddSenderEmail}>Save</button>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="final-send-section">
                            <div className="send-recipient-hero">
                                <strong>{deliveryRecipientCount}</strong>
                                <span>recipient{deliveryRecipientCount === 1 ? '' : 's'} ready</span>
                            </div>
                            <button
                                type="button"
                                className="btn pri send-button"
                                onClick={() => handleSend(false)}
                                disabled={status === 'sending' || !campaignReady}
                            >
                                {status === 'sending' && !isSendingTest
                                    ? 'Sending campaign…'
                                    : audienceMode === 'selected'
                                        ? `Send to ${selectedSubscriberIds.length} selected`
                                        : `Send to all ${subscriberCount}`}
                            </button>
                            <p className="send-note">You will be asked to confirm before sending.</p>
                        </div>

                        <div className="send-test-row">
                            <div>
                                <strong>Test email</strong>
                                <small>{NEWSLETTER_TEST_EMAIL}</small>
                            </div>
                            <button
                                type="button"
                                className="btn sec"
                                onClick={() => handleSend(true)}
                                disabled={status === 'sending' || !subject.trim() || !hasNewsletterContent}
                            >
                                {isSendingTest ? 'Sending…' : 'Send test'}
                            </button>
                        </div>

                        {status !== 'idle' && (
                            <div className={`status-alert ${status}`} role="status" aria-live="polite">
                                {statusMsg}
                            </div>
                        )}
                    </section>
                </div>

                {isSubscriberPickerOpen && (
                    <div
                        className="templates-modal-backdrop"
                        onMouseDown={(event) => {
                            if (event.target === event.currentTarget) setIsSubscriberPickerOpen(false);
                        }}
                    >
                        <section
                            className="templates-modal audience-picker-modal"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="subscriber-picker-title"
                        >
                            <header className="templates-modal-head">
                                <h4 id="subscriber-picker-title">Choose subscribers</h4>
                                <button
                                    type="button"
                                    className="templates-modal-close"
                                    onClick={() => setIsSubscriberPickerOpen(false)}
                                    aria-label="Close subscriber list"
                                >
                                    <X size={16} strokeWidth={2} aria-hidden="true" />
                                </button>
                            </header>

                            <div className="audience-picker-toolbar">
                                <div className="audience-search-box">
                                    <Search size={15} strokeWidth={1.9} aria-hidden="true" />
                                    <input
                                        type="search"
                                        value={subscriberSearch}
                                        onChange={(event) => setSubscriberSearch(event.target.value)}
                                        placeholder="Search email or name…"
                                        aria-label="Search subscribers by email or name"
                                        autoFocus
                                    />
                                </div>
                                <button
                                    type="button"
                                    className={`audience-add-toggle${isAddSubscriberOpen ? ' active' : ''}`}
                                    aria-expanded={isAddSubscriberOpen}
                                    onClick={() => {
                                        setIsAddSubscriberOpen((open) => !open);
                                        setAddSubStatus('');
                                    }}
                                >
                                    {isAddSubscriberOpen ? 'Close' : '+ Add'}
                                </button>
                            </div>

                            {isAddSubscriberOpen && (
                                <form
                                    className="audience-add-bar"
                                    onSubmit={(event) => {
                                        event.preventDefault();
                                        void handleAddSubscriber();
                                    }}
                                >
                                    <input
                                        id="new-subscriber-email"
                                        type="email"
                                        placeholder="name@example.com"
                                        className="templates-name-input"
                                        value={newSubscriber}
                                        onChange={(event) => setNewSubscriber(event.target.value)}
                                        aria-label="New subscriber email address"
                                    />
                                    <button type="submit" className="templates-save-btn">
                                        Add
                                    </button>
                                    {addSubStatus && (
                                        <p className={`audience-add-status${addSubStatus === 'Added!' ? ' is-ok' : ' is-err'}`}>
                                            {addSubStatus}
                                        </p>
                                    )}
                                </form>
                            )}

                            <div className="audience-picker-meta">
                                <label className="audience-select-all">
                                    <input
                                        type="checkbox"
                                        checked={allVisibleSubscribersSelected}
                                        onChange={toggleVisibleSubscribers}
                                        disabled={filteredSubscribers.length === 0}
                                    />
                                    <span>{allVisibleSubscribersSelected ? 'Deselect visible' : 'Select visible'}</span>
                                </label>
                                <div className="audience-meta-right">
                                    <span className="audience-selected-count">{selectedSubscriberIds.length} selected</span>
                                    <button
                                        type="button"
                                        className="audience-clear-btn"
                                        onClick={() => setSelectedSubscriberIds([])}
                                        disabled={selectedSubscriberIds.length === 0}
                                    >
                                        Clear
                                    </button>
                                </div>
                            </div>

                            <div className="audience-list" role="list">
                                {subscriberError ? (
                                    <p className="templates-empty is-err">{subscriberError}</p>
                                ) : subscribersLoading ? (
                                    <p className="templates-empty">Loading subscribers…</p>
                                ) : filteredSubscribers.length === 0 ? (
                                    <p className="templates-empty">No subscribers match your search.</p>
                                ) : filteredSubscribers.map((subscriber) => {
                                    const isSelected = selectedSubscriberIdSet.has(subscriber.id);
                                    return (
                                        <label
                                            key={subscriber.id}
                                            role="listitem"
                                            className={`audience-row${isSelected ? ' is-selected' : ''}`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => toggleSubscriberSelection(subscriber.id)}
                                                aria-label={`Select ${subscriber.email}`}
                                            />
                                            <span className="audience-row-copy">
                                                <strong>{subscriber.email}</strong>
                                                {subscriber.name && <small>{subscriber.name}</small>}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>

                            <footer className="audience-picker-footer">
                                <span>{filteredSubscribers.length} subscriber{filteredSubscribers.length === 1 ? '' : 's'} shown</span>
                                <button
                                    type="button"
                                    className="templates-save-btn audience-done-btn"
                                    onClick={() => setIsSubscriberPickerOpen(false)}
                                >
                                    Done
                                </button>
                            </footer>
                        </section>
                    </div>
                )}
            </section>
            </div>

            <div
                id="campaign-sent-panel"
                className="campaign-tab-panel"
                role="tabpanel"
                aria-labelledby="campaign-sent-tab"
                tabIndex={0}
                hidden={activeCampaignTab !== 'sent'}
            >
                <div className="sent-archive-grid">
                    <section className="studio-panel sent-archive-list-panel" aria-labelledby="sent-archive-title">
                        <div className="panel-heading">
                            <div>
                                <span className="step-label">Archive</span>
                                <h3 id="sent-archive-title">Past newsletters &amp; tests</h3>
                            </div>
                            <button
                                type="button"
                                className="btn sec"
                                onClick={() => void fetchArchive()}
                                disabled={archiveLoading}
                            >
                                {archiveLoading ? 'Loading…' : 'Refresh'}
                            </button>
                        </div>

                        <div className="sent-archive-filters" role="group" aria-label="Filter sent emails">
                            <button
                                type="button"
                                className={archiveFilter === 'all' ? 'active' : ''}
                                aria-pressed={archiveFilter === 'all'}
                                onClick={() => setArchiveFilter('all')}
                            >
                                All ({archiveItems.length})
                            </button>
                            <button
                                type="button"
                                className={archiveFilter === 'sent' ? 'active' : ''}
                                aria-pressed={archiveFilter === 'sent'}
                                onClick={() => setArchiveFilter('sent')}
                            >
                                Sent ({archiveSentCount})
                            </button>
                            <button
                                type="button"
                                className={archiveFilter === 'tests' ? 'active' : ''}
                                aria-pressed={archiveFilter === 'tests'}
                                onClick={() => setArchiveFilter('tests')}
                            >
                                Tests ({archiveTestCount})
                            </button>
                        </div>

                        {archiveError && <p className="draft-status error">{archiveError}</p>}

                        <div className="sent-archive-list" role="list">
                            {archiveLoading && archiveItems.length === 0 ? (
                                <p className="sent-archive-empty">Loading archive…</p>
                            ) : filteredArchiveItems.length === 0 ? (
                                <p className="sent-archive-empty">No archived emails in this filter yet.</p>
                            ) : filteredArchiveItems.map((item) => {
                                const isActive = selectedArchiveItem?.id === item.id;
                                const dateLabel = item.createdAt
                                    ? new Date(item.createdAt).toLocaleString(undefined, {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    })
                                    : '';
                                const recipientLabel = item.mode === 'test' && item.recipientEmail
                                    ? item.recipientEmail
                                    : `${item.sentCount} recipient${item.sentCount === 1 ? '' : 's'}`;

                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        role="listitem"
                                        className={`sent-archive-row ${isActive ? 'active' : ''}`}
                                        onClick={() => setSelectedArchiveId(item.id)}
                                    >
                                        <span className="sent-archive-row-top">
                                            <strong>{item.subject}</strong>
                                            <span className={`sent-archive-badge is-${item.mode}`}>
                                                {formatArchiveModeLabel(item.mode)}
                                            </span>
                                        </span>
                                        <small>{dateLabel} · {recipientLabel}</small>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="studio-panel sent-archive-preview-panel" aria-label="Archived newsletter preview">
                        {selectedArchiveItem ? (
                            <>
                                <div className="sent-archive-preview-bar">
                                    <div>
                                        <h4>{selectedArchiveItem.subject}</h4>
                                        <small>
                                            {formatArchiveModeLabel(selectedArchiveItem.mode)} · From {selectedArchiveItem.senderName} &lt;{selectedArchiveItem.senderEmail}&gt;
                                            {selectedArchiveItem.mode === 'test' && selectedArchiveItem.recipientEmail
                                                ? ` → ${selectedArchiveItem.recipientEmail}`
                                                : ` · ${selectedArchiveItem.sentCount} recipient${selectedArchiveItem.sentCount === 1 ? '' : 's'}`}
                                        </small>
                                    </div>
                                    <div className="sent-archive-actions">
                                        {selectedArchiveItem.format === 'blocks' && (
                                            <button
                                                type="button"
                                                className="btn sec"
                                                onClick={() => loadArchiveIntoDesigner(selectedArchiveItem)}
                                            >
                                                Load into designer
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            className="btn danger"
                                            onClick={() => void handleDeleteArchiveItem(selectedArchiveItem)}
                                            disabled={deletingArchiveId === selectedArchiveItem.id}
                                        >
                                            {deletingArchiveId === selectedArchiveItem.id ? 'Deleting…' : 'Delete permanently'}
                                        </button>
                                    </div>
                                </div>
                                <div className="preview-stage">
                                    <div className="email-preview-frame desktop">
                                        <StableEmailPreview
                                            title={`Archived email: ${selectedArchiveItem.subject}`}
                                            html={selectedArchiveHtml}
                                        />
                                    </div>
                                </div>
                            </>
                        ) : (
                            <p className="sent-archive-empty">Select a past newsletter or test email to preview it here.</p>
                        )}
                    </section>
                </div>
            </div>

            {isTemplatesOpen && (
                <div
                    className="templates-modal-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setIsTemplatesOpen(false);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') setIsTemplatesOpen(false);
                    }}
                >
                    <section
                        className="templates-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="templates-dialog-title"
                    >
                        <header className="templates-modal-head">
                            <h4 id="templates-dialog-title">Templates</h4>
                            <button
                                type="button"
                                className="templates-modal-close"
                                onClick={() => setIsTemplatesOpen(false)}
                                aria-label="Close templates"
                            >
                                <X size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                        </header>

                        <form
                            className="templates-save-bar"
                            onSubmit={(event) => {
                                event.preventDefault();
                                void saveTemplate();
                            }}
                        >
                            <input
                                id="newsletter-template-name"
                                className="templates-name-input"
                                value={templateName}
                                onChange={(event) => setTemplateName(event.target.value)}
                                placeholder="Save current as…"
                                aria-label="Template name"
                            />
                            <button
                                type="submit"
                                className="templates-save-btn"
                                disabled={draftStatus === 'saving' || !draftsAvailable}
                            >
                                {draftStatus === 'saving' ? 'Saving…' : 'Save'}
                            </button>
                        </form>
                        {draftStatusMsg && (
                            <p className={`templates-status is-${draftStatus}`}>{draftStatusMsg}</p>
                        )}

                        <div className="templates-items" role="list">
                            {savedTemplates.length === 0 ? (
                                <p className="templates-empty">No saved templates yet.</p>
                            ) : savedTemplates.map((template) => {
                                const isCurrent = selectedTemplateId === template.id;
                                return (
                                    <div
                                        key={template.id}
                                        role="listitem"
                                        className={`templates-item${isCurrent ? ' is-current' : ''}`}
                                    >
                                        <button
                                            type="button"
                                            className="templates-item-main"
                                            onClick={() => {
                                                loadTemplate(template.id);
                                                setIsTemplatesOpen(false);
                                                setActiveCampaignTab('design');
                                            }}
                                        >
                                            <span className="templates-item-title">
                                                {template.template_name || template.subject || 'Untitled newsletter'}
                                                {isCurrent && <i className="templates-current-dot" aria-label="Current template" />}
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            className="templates-use-btn"
                                            onClick={() => {
                                                loadTemplate(template.id);
                                                setIsTemplatesOpen(false);
                                                setActiveCampaignTab('design');
                                            }}
                                        >
                                            {isCurrent ? 'Reload' : 'Use'}
                                        </button>
                                        <button
                                            type="button"
                                            className="templates-trash-btn"
                                            onClick={() => void deleteTemplate(template)}
                                            disabled={deletingTemplateId === template.id}
                                            aria-label={`Delete ${template.template_name || 'template'}`}
                                            title="Delete template"
                                        >
                                            <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                </div>
            )}

            {confirmSendInfo && (
                <div
                    className="templates-modal-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setConfirmSendInfo(null);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') setConfirmSendInfo(null);
                    }}
                >
                    <section
                        className="templates-modal confirm-send-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="confirm-send-title"
                    >
                        <header className="templates-modal-head">
                            <h4 id="confirm-send-title">Confirm send</h4>
                            <button
                                type="button"
                                className="templates-modal-close"
                                onClick={() => setConfirmSendInfo(null)}
                                aria-label="Cancel send"
                                autoFocus
                            >
                                <X size={16} strokeWidth={2} aria-hidden="true" />
                            </button>
                        </header>

                        <dl className="confirm-send-summary">
                            <div>
                                <dt>Subject</dt>
                                <dd>{subject.trim() || 'Untitled newsletter'}</dd>
                            </div>
                            <div>
                                <dt>From</dt>
                                <dd>{senderName.trim() || 'Abodid Sahoo'} &lt;{senderEmail}&gt;</dd>
                            </div>
                            <div>
                                <dt>Audience</dt>
                                <dd>{confirmSendInfo.audienceDescription}</dd>
                            </div>
                        </dl>

                        <footer className="confirm-send-actions">
                            <button
                                type="button"
                                className="confirm-send-cancel"
                                onClick={() => setConfirmSendInfo(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="templates-save-btn confirm-send-submit"
                                onClick={() => {
                                    setConfirmSendInfo(null);
                                    void handleSend(false, true);
                                }}
                            >
                                Send now
                            </button>
                        </footer>
                    </section>
                </div>
            )}

            {sendSuccessInfo && (
                <div
                    className="templates-modal-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setSendSuccessInfo(null);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') setSendSuccessInfo(null);
                    }}
                >
                    <section
                        className="templates-modal send-success-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="send-success-title"
                    >
                        <div className="send-success-body">
                            <span className="send-success-icon" aria-hidden="true">✓</span>
                            <h4 id="send-success-title">Campaign sent</h4>
                            <p>
                                Delivered to <strong>{sendSuccessInfo.count}</strong>{' '}
                                {sendSuccessInfo.audienceMode === 'selected' ? 'selected ' : ''}
                                subscriber{sendSuccessInfo.count === 1 ? '' : 's'}.
                            </p>
                            <small>{sendSuccessInfo.subject}</small>
                        </div>

                        <footer className="confirm-send-actions">
                            <button
                                type="button"
                                className="confirm-send-cancel"
                                onClick={() => {
                                    setSendSuccessInfo(null);
                                    setActiveCampaignTab('sent');
                                }}
                            >
                                View in Archives
                            </button>
                            <button
                                type="button"
                                className="templates-save-btn confirm-send-submit"
                                onClick={() => setSendSuccessInfo(null)}
                                autoFocus
                            >
                                Done
                            </button>
                        </footer>
                    </section>
                </div>
            )}

            {isFullGmailPreviewOpen && (
                <FullGmailPreview
                    subject={subject}
                    senderName={senderName}
                    senderEmail={senderEmail}
                    html={compiledDesktopPreview}
                    backdropColor={emailSettings.outerBackgroundColor}
                    onBackdropChange={updateEmailBackdrop}
                    onClose={() => setIsFullGmailPreviewOpen(false)}
                />
            )}
        </div>
    );
}
