// ─── Convert Legacy Markdown Content to Individual Block JSON ──────────────────
export function convertMarkdownToBlocks(markdown) {
    if (!markdown || !markdown.trim()) return [];

    const blocks = [];
    const sections = markdown.split(/\n\s*\n/);

    for (const section of sections) {
        const trimmed = section.trim();
        if (!trimmed) continue;

        // Image: ![alt](url)
        const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
        if (imgMatch) {
            blocks.push({
                id: crypto.randomUUID(),
                blockType: 'single_image',
                content: {
                    media: {
                        url: imgMatch[2],
                        alt: imgMatch[1] || '',
                        caption: ''
                    }
                },
                settings: { width: 'standard', spacing: 'default' }
            });
            continue;
        }

        // Heading: # Heading or ## Heading
        const headMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
        if (headMatch) {
            const level = Math.min(3, Math.max(2, headMatch[1].length));
            blocks.push({
                id: crypto.randomUUID(),
                blockType: 'heading',
                content: {
                    text: headMatch[2],
                    level
                },
                settings: { width: 'standard', spacing: 'default' }
            });
            continue;
        }

        // Divider: --- or ***
        if (trimmed.match(/^---+$/) || trimmed.match(/^\*\*\*+$/)) {
            blocks.push({
                id: crypto.randomUUID(),
                blockType: 'divider',
                content: {},
                settings: { width: 'standard', spacing: 'default' }
            });
            continue;
        }

        // Quote: > text
        if (trimmed.startsWith('> ')) {
            const quoteText = trimmed.split('\n').map(l => l.replace(/^>\s?/, '')).join('\n').trim();
            blocks.push({
                id: crypto.randomUUID(),
                blockType: 'quotation',
                content: {
                    quote: quoteText,
                    attribution: ''
                },
                settings: { width: 'standard', spacing: 'default' }
            });
            continue;
        }

        // Distinct body paragraph block
        blocks.push({
            id: crypto.randomUUID(),
            blockType: 'body_text',
            content: { text: trimmed },
            settings: { width: 'standard', spacing: 'default' }
        });
    }

    return blocks;
}

// ─── Compile Blocks back to Markdown for search & fallback sync ──────────────
function compileColumnToMarkdown(column = {}) {
    if (Array.isArray(column.items)) {
        return column.items.map((item) => {
            if (!item) return '';
            switch (item.type) {
                case 'heading': return item.text ? `### ${item.text}` : '';
                case 'text': return item.text || '';
                case 'image': return item.url ? `![${item.alt || 'Image'}](${item.url})` : '';
                case 'button':
                case 'link':
                case 'external_link':
                    return item.url ? `[${item.label || item.text || item.url}](${item.url})` : '';
                default: return '';
            }
        }).filter(Boolean).join('\n\n');
    }
    return [
        column.heading ? `### ${column.heading}` : '',
        column.text || '',
        column.linkUrl ? `[${column.linkText || column.linkUrl}](${column.linkUrl})` : '',
    ].filter(Boolean).join('\n\n');
}

export function compileBlocksToMarkdown(blocks) {
    if (!Array.isArray(blocks)) return '';
    return blocks.filter((block) => block && block.visible !== false).map(block => {
        const c = block.content || {};
        switch (block.blockType || block.type) {
            case 'body_text':
            case 'text':
            case 'paragraph':
            case 'rich_text':
                return c.text || c.body || '';
            case 'heading': return c.text ? `${'#'.repeat(Number(c.level) === 3 ? 3 : 2)} ${c.text}` : '';
            case 'quotation':
            case 'quote': {
                const quote = c.quote || c.text || '';
                if (!quote) return '';
                const attribution = c.attribution || c.citation || c.author || '';
                return `> ${quote}${attribution ? `\n> — ${attribution}` : ''}`;
            }
            case 'highlight': {
                const lines = [c.title ? `**${c.title}**` : '', c.text || ''].filter(Boolean);
                return lines.length ? `> ${lines.join('\n> ')}` : '';
            }
            case 'divider': return '---';
            case 'single_image':
            case 'image': {
                const media = c.media || c;
                return media?.url ? `![${media.alt || media.caption || 'Image'}](${media.url})` : '';
            }
            case 'image_grid':
            case 'image_gallery':
                return (Array.isArray(c.media) ? c.media : [])
                    .filter((media) => media?.url)
                    .map((media) => `![${media.alt || media.caption || 'Image'}](${media.url})`)
                    .join('\n\n');
            case 'media_text': {
                const media = c.media?.url ? `![${c.media.alt || c.media.caption || 'Image'}](${c.media.url})` : '';
                return [media, c.text || ''].filter(Boolean).join('\n\n');
            }
            case 'video_embed':
            case 'video':
                return c.url ? `[${c.caption || 'Video'}](${c.url})` : '';
            case 'two_columns':
            case 'columns': {
                if (Array.isArray(c.columns)) {
                    return c.columns.map(compileColumnToMarkdown).filter(Boolean).join('\n\n');
                }
                return [c.leftText || '', c.rightText || ''].filter(Boolean).join('\n\n');
            }
            case 'outcome':
                return [c.heading ? `### ${c.heading}` : '', c.text || ''].filter(Boolean).join('\n\n');
            case 'testimonial': {
                if (!c.quote) return '';
                const byline = [c.name, c.role].filter(Boolean).join(' · ');
                return `> ${c.quote}${byline ? `\n> — ${byline}` : ''}`;
            }
            case 'collaborator':
            case 'organisation': {
                if (!c.name) return '';
                const label = c.url ? `[${c.name}](${c.url})` : c.name;
                const detail = c.role || c.location || '';
                return `${label}${detail ? ` — ${detail}` : ''}`;
            }
            case 'external_link':
            case 'link':
                return c.url ? `[${c.label || c.text || c.url}](${c.url})` : '';
            default: return '';
        }
    }).filter(Boolean).join('\n\n');
}

