import { getNewsletterColumnItems } from './blocks.js';
import { formatPhotoCaption } from '../media/photoCaption.js';
import { isLegacySupabaseMoodboardUrl } from './media.js';

export const GMAIL_CLIP_LIMIT_BYTES = 102 * 1024; // 104,448 bytes (102 KB)
export const GMAIL_CLIP_WARNING_BYTES = 80 * 1024; // 80 KB early warning

const RAW_FILENAME_ALT_PATTERN = /\.(?:jpe?g|png|webp|gif|avif|bmp|tiff?)(?:$|\s)/i;
const SAFE_HTTP_URL_PATTERN = /^https?:\/\//i;
const SAFE_HTTPS_URL_PATTERN = /^https:\/\//i;
const PLACEHOLDER_SUBJECT_PATTERN = /^(?:untitled newsletter|your subject line|best possible heading)$/i;

export const measureEmailHtmlSize = (html = '') => {
    const str = String(html || '');
    const bytes = typeof TextEncoder !== 'undefined'
        ? new TextEncoder().encode(str).length
        : str.length;
    const kilobytes = bytes / 1024;
    const limitKilobytes = GMAIL_CLIP_LIMIT_BYTES / 1024;
    const percent = Math.min(100, Math.round((bytes / GMAIL_CLIP_LIMIT_BYTES) * 100));
    const status = bytes >= GMAIL_CLIP_LIMIT_BYTES
        ? 'clipped'
        : bytes >= GMAIL_CLIP_WARNING_BYTES
            ? 'warning'
            : 'ok';

    return {
        bytes,
        kilobytes,
        limitBytes: GMAIL_CLIP_LIMIT_BYTES,
        limitKilobytes,
        percent,
        status,
    };
};

export const extractNewsletterImageUrls = (blocks = []) => {
    const urls = new Set();
    for (const block of (Array.isArray(blocks) ? blocks : [])) {
        if (block?.type === 'image' || block?.type === 'gif') {
            const url = String(block.imageUrl || block.previewImageUrl || '').trim();
            if (url) urls.add(url);
        }
        if (block?.type === 'columns' && Array.isArray(block.columns)) {
            for (const column of block.columns) {
                for (const item of getNewsletterColumnItems(column)) {
                    if (item?.type === 'image') {
                        const url = String(item.imageUrl || item.previewImageUrl || '').trim();
                        if (url) urls.add(url);
                    }
                }
            }
        }
    }
    return [...urls];
};

const formatInlineLinksPlainText = (text = '', links = []) => {
    const source = String(text || '');
    if (!Array.isArray(links) || !links.length) return source;

    const validLinks = links
        .map((link) => ({
            start: Number(link?.start),
            end: Number(link?.end),
            url: String(link?.url || '').trim(),
        }))
        .filter((link) => Number.isInteger(link.start)
            && Number.isInteger(link.end)
            && link.start >= 0
            && link.end > link.start
            && link.end <= source.length
            && SAFE_HTTPS_URL_PATTERN.test(link.url))
        .sort((a, b) => a.start - b.start || a.end - b.end);

    if (!validLinks.length) return source;

    let cursor = 0;
    let output = '';
    for (const link of validLinks) {
        if (link.start < cursor) continue;
        output += source.slice(cursor, link.start);
        output += `${source.slice(link.start, link.end)} (${link.url})`;
        cursor = link.end;
    }
    return output + source.slice(cursor);
};

export const generateNewsletterPlainText = ({ blocks = [], subject = '', previewText = '' } = {}) => {
    const parts = [];
    const trimmedSubject = String(subject || '').trim();
    const trimmedPreview = String(previewText || '').trim();

    if (trimmedSubject) parts.push(trimmedSubject);
    if (trimmedPreview && trimmedPreview !== trimmedSubject) parts.push(trimmedPreview);

    const renderItem = (item) => {
        if (!item || typeof item !== 'object') return '';
        if (item.type === 'heading' || item.type === 'text') return String(item.text || '').trim();
        if (item.type === 'image' || item.type === 'gif') {
            const url = String(item.imageUrl || item.previewImageUrl || '').trim();
            if (!url) return '';
            const alt = String(item.alt || item.previewImageAlt || 'Image').trim();
            const caption = formatPhotoCaption(item);
            return caption ? `[${alt}] — ${caption}` : `[${alt}]`;
        }
        if (item.type === 'button') {
            const label = String(item.label || '').trim();
            const url = String(item.url || '').trim();
            return label && SAFE_HTTP_URL_PATTERN.test(url) ? `${label}: ${url}` : '';
        }
        if (item.type === 'link') {
            const text = String(item.text || '').trim();
            const url = String(item.url || '').trim();
            return text && SAFE_HTTPS_URL_PATTERN.test(url) ? `${text}: ${url}` : '';
        }
        return '';
    };

    for (const block of (Array.isArray(blocks) ? blocks : [])) {
        if (!block || typeof block !== 'object') continue;

        switch (block.type) {
            case 'headingGroup': {
                const lines = [block.headingText, block.subheadingText]
                    .map((value) => String(value || '').trim())
                    .filter(Boolean);
                if (lines.length) parts.push(lines.join('\n'));
                break;
            }
            case 'heading':
            case 'subheading':
            case 'smallText': {
                const value = String(block.text || '').trim();
                if (value) parts.push(value);
                break;
            }
            case 'text': {
                const value = formatInlineLinksPlainText(block.text, block.links).trim();
                if (value) parts.push(value);
                break;
            }
            case 'link': {
                const text = String(block.text || '').trim();
                const url = String(block.url || '').trim();
                if (text && SAFE_HTTPS_URL_PATTERN.test(url)) parts.push(`${text}: ${url}`);
                break;
            }
            case 'button': {
                const label = String(block.label || '').trim();
                const url = String(block.url || '').trim();
                if (label && SAFE_HTTP_URL_PATTERN.test(url)) parts.push(`${label}: ${url}`);
                break;
            }
            case 'image':
            case 'gif': {
                const line = renderItem(block);
                if (line) parts.push(line);
                break;
            }
            case 'divider':
                parts.push('---');
                break;
            case 'columns': {
                const colTexts = (Array.isArray(block.columns) ? block.columns : [])
                    .map((column) => getNewsletterColumnItems(column).map(renderItem).filter(Boolean).join('\n'))
                    .filter(Boolean);
                if (colTexts.length) parts.push(colTexts.join('\n\n'));
                break;
            }
            case 'footer': {
                const footerLines = [
                    String(block.brandName || 'Abodid Sahoo').trim(),
                    String(block.message || '').trim(),
                    block.websiteUrl ? `${block.websiteLabel || 'Visit website'}: ${String(block.websiteUrl).trim()}` : '',
                    'Unsubscribe: {{unsubscribe_url}}',
                ].filter(Boolean);
                parts.push(footerLines.join('\n'));
                break;
            }
            default:
                break;
        }
    }

    if (!(Array.isArray(blocks) && blocks.some((b) => b?.type === 'footer'))) {
        parts.push('Unsubscribe: {{unsubscribe_url}}');
    }

    return parts.join('\n\n').trim();
};

export const auditNewsletterPreflight = ({
    blocks = [],
    subject = '',
    previewText = '',
    compiledHtml = '',
} = {}) => {
    const issues = [];
    const trimmedSubject = String(subject || '').trim();
    const trimmedPreview = String(previewText || '').trim();

    if (!trimmedSubject) {
        issues.push({
            id: 'missing-subject',
            severity: 'error',
            title: 'Missing subject line',
            detail: 'Add a subject line before sending.',
        });
    } else if (PLACEHOLDER_SUBJECT_PATTERN.test(trimmedSubject)) {
        issues.push({
            id: 'placeholder-subject',
            severity: 'warning',
            title: 'Placeholder subject line',
            detail: `“${trimmedSubject}” looks like a default title.`,
        });
    }

    if (!trimmedPreview) {
        issues.push({
            id: 'missing-preview-text',
            severity: 'warning',
            title: 'Missing preview text',
            detail: 'Inbox previews look stronger with a short opening line.',
        });
    }

    const inspectButton = (item, blockId, labelPrefix = '') => {
        const label = String(item.label || 'Button').trim();
        const url = String(item.url || '').trim();
        if (label && !SAFE_HTTP_URL_PATTERN.test(url)) {
            issues.push({
                id: `button-url-${blockId}-${item.id || ''}`,
                severity: 'warning',
                blockId,
                title: `${labelPrefix}“${label}” button has no link`,
                detail: 'Hidden in sent email until you add a valid http(s) URL.',
            });
        }
    };

    const inspectLink = (item, blockId, labelPrefix = '') => {
        const text = String(item.text || 'Link').trim();
        const url = String(item.url || '').trim();
        if (text && !SAFE_HTTPS_URL_PATTERN.test(url)) {
            issues.push({
                id: `link-url-${blockId}-${item.id || ''}`,
                severity: 'warning',
                blockId,
                title: `${labelPrefix}“${text}” link needs an https:// URL`,
                detail: 'Hidden in sent email until you add a valid https:// URL.',
            });
        }
    };

    const inspectImage = (item, blockId, labelPrefix = '') => {
        const url = String(item.imageUrl || item.previewImageUrl || '').trim();
        const alt = String(item.imageUrl ? item.alt : (item.alt || item.previewImageAlt || '')).trim();
        if (!url) {
            issues.push({
                id: `empty-image-${blockId}-${item.id || ''}`,
                severity: 'warning',
                blockId,
                title: `${labelPrefix}Empty image slot`,
                detail: 'Hidden in sent email until you choose or upload an image.',
            });
            return;
        }
        if (isLegacySupabaseMoodboardUrl(url)) {
            issues.push({
                id: `legacy-image-${blockId}-${item.id || ''}`,
                severity: 'error',
                blockId,
                title: `${labelPrefix}Broken legacy image link`,
                detail: 'Points to a deleted Supabase moodboard-assets URL.',
            });
        }
        if (alt && RAW_FILENAME_ALT_PATTERN.test(alt)) {
            issues.push({
                id: `filename-alt-${blockId}-${item.id || ''}`,
                severity: 'warning',
                blockId,
                title: `${labelPrefix}Filename left in alt text`,
                detail: `“${alt}” — consider replacing it with a brief description.`,
            });
        }
    };

    for (const block of (Array.isArray(blocks) ? blocks : [])) {
        if (!block || typeof block !== 'object') continue;
        if (block.type === 'button') inspectButton(block, block.id);
        if (block.type === 'link') inspectLink(block, block.id);
        if (block.type === 'image' || block.type === 'gif') inspectImage(block, block.id);
        if (block.type === 'columns' && Array.isArray(block.columns)) {
            block.columns.forEach((column, colIndex) => {
                for (const item of getNewsletterColumnItems(column)) {
                    const prefix = `Column ${colIndex + 1}: `;
                    if (item?.type === 'button') inspectButton(item, block.id, prefix);
                    if (item?.type === 'link') inspectLink(item, block.id, prefix);
                    if (item?.type === 'image') inspectImage(item, block.id, prefix);
                }
            });
        }
    }

    const size = measureEmailHtmlSize(compiledHtml);
    if (size.status === 'clipped') {
        issues.push({
            id: 'gmail-clip-limit',
            severity: 'error',
            title: `Email exceeds Gmail's 102 KB limit (${size.kilobytes.toFixed(1)} KB)`,
            detail: 'Gmail will clip the bottom of this email and hide your unsubscribe link.',
        });
    } else if (size.status === 'warning') {
        issues.push({
            id: 'gmail-clip-warning',
            severity: 'warning',
            title: `Email is approaching Gmail's 102 KB limit (${size.kilobytes.toFixed(1)} KB)`,
            detail: 'Trim long blocks if you want safe breathing room in Gmail.',
        });
    }

    return { issues, size };
};
