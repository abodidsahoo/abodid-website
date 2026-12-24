export const NEWSLETTER_EXHIBITION_FOLDER = 'photos/originals/exhibition-photos';

export const isLegacySupabaseMoodboardUrl = (url) =>
    /^https?:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\/moodboard-assets\//i.test(String(url || '').trim());

export const isNewsletterGifAsset = (asset) => {
    const taggedAsGif = (Array.isArray(asset?.tags) ? asset.tags : [])
        .some((tag) => String(tag || '').trim().toLowerCase() === 'gif');
    if (taggedAsGif) return true;

    return [asset?.image_url, asset?.storage_path, asset?.title]
        .filter(Boolean)
        .some((value) => /\.gif(?:[?#].*)?$/i.test(String(value).trim()));
};

const pickPreferredExhibitionVariant = (file) => {
    const variants = file?.variants && typeof file.variants === 'object' ? file.variants : null;
    const variant800 = variants?.['800'] || variants?.[800] || null;
    return variant800?.url ? variant800 : null;
};

export const mapCloudflareNewsletterMedia = (files = []) => files
    .map((file) => {
        const variant = pickPreferredExhibitionVariant(file);
        const publicUrl = variant?.url || file?.publicUrl || '';
        const mimeType = String(variant?.mimeType || file?.mimeType || '').toLowerCase();
        const width = Number(variant?.width || file?.width) || 0;
        const height = Number(variant?.height || file?.height) || 0;
        const isGif = mimeType === 'image/gif'
            || [publicUrl, file?.objectKey, file?.name]
                .filter(Boolean)
                .some((value) => /\.gif(?:[?#].*)?$/i.test(String(value).trim()));

        if (!publicUrl || !mimeType.startsWith('image/')) return null;

        return {
            id: file.id || file.objectKey || publicUrl,
            publicUrl,
            name: file.name || String(file.objectKey || '').split('/').pop() || 'Exhibition image',
            altText: file.altText || file.name || '',
            isGif,
            isLandscape: width > 0 && height > 0 && width > height,
        };
    })
    .filter(Boolean);

export const loadNewsletterExhibitionMedia = async (accessToken, fetchImpl = fetch) => {
    const params = new URLSearchParams({ folder: NEWSLETTER_EXHIBITION_FOLDER });
    const response = await fetchImpl(`/api/admin/media?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Could not load exhibition images.');
    return mapCloudflareNewsletterMedia(payload.files);
};

export const replaceFirstNewsletterImage = (blocks, sample) => {
    if (!Array.isArray(blocks) || !sample?.publicUrl) return blocks;
    const imageIndex = blocks.findIndex((block) => block?.type === 'image');
    if (imageIndex === -1) return blocks;

    const nextBlocks = [...blocks];
    nextBlocks[imageIndex] = {
        ...nextBlocks[imageIndex],
        imageUrl: sample.publicUrl,
        alt: sample.altText || sample.name || nextBlocks[imageIndex].alt || '',
        previewImageUrl: '',
        previewImageAlt: '',
        previewSource: 'cloudflareExhibitions',
        previewLoading: false,
    };
    return nextBlocks;
};

const shouldReplaceSampleImage = (item) => {
    if (!item || typeof item !== 'object') return false;
    const imageUrl = String(item.imageUrl || '').trim();
    const previewImageUrl = String(item.previewImageUrl || '').trim();

    if (isLegacySupabaseMoodboardUrl(imageUrl) || isLegacySupabaseMoodboardUrl(previewImageUrl)) return true;
    if (item.previewSource === 'cloudflareExhibitions') return true;
    if (!imageUrl) return true;
    return false;
};

const applyExhibitionSample = (item, sample) => ({
    ...item,
    imageUrl: sample.publicUrl,
    alt: sample.altText || sample.name || '',
    previewImageUrl: '',
    previewImageAlt: '',
    previewSource: 'cloudflareExhibitions',
    previewLoading: false,
});

export const replaceNewsletterSampleImages = (blocks, media = [], firstSample = null) => {
    if (!Array.isArray(blocks)) return blocks;
    const pool = Array.isArray(media) && media.length
        ? media
        : (firstSample?.publicUrl ? [firstSample] : []);
    if (!pool.length) return blocks;

    const usedUrls = new Set();
    let usedFirstSample = false;

    const nextSample = () => {
        if (!usedFirstSample && firstSample?.publicUrl && !usedUrls.has(firstSample.publicUrl)) {
            usedFirstSample = true;
            usedUrls.add(firstSample.publicUrl);
            return firstSample;
        }
        const picked = pickNewsletterMedia(pool, 'image', usedUrls);
        if (picked?.publicUrl) usedUrls.add(picked.publicUrl);
        return picked;
    };

    return blocks.map((block) => {
        if (block?.type === 'image') {
            if (!shouldReplaceSampleImage(block)) {
                if (block.imageUrl) usedUrls.add(block.imageUrl);
                return block;
            }
            const sample = nextSample();
            return sample ? applyExhibitionSample(block, sample) : block;
        }

        if (block?.type === 'columns' && Array.isArray(block.columns)) {
            return {
                ...block,
                columns: block.columns.map((column) => ({
                    ...column,
                    items: Array.isArray(column.items) ? column.items.map((item) => {
                        if (item?.type !== 'image') return item;
                        if (!shouldReplaceSampleImage(item)) {
                            if (item.imageUrl) usedUrls.add(item.imageUrl);
                            return item;
                        }
                        const sample = nextSample();
                        return sample ? applyExhibitionSample(item, sample) : item;
                    }) : column.items,
                })),
            };
        }

        return block;
    });
};

export const pickNewsletterMedia = (media, type = 'image', excludedUrls = new Set()) => {
    const eligible = media.filter((item) => type === 'gif' ? item.isGif : !item.isGif);
    const landscape = type === 'image' ? eligible.filter((item) => item.isLandscape) : eligible;
    const preferred = landscape.length ? landscape : eligible;
    const unused = preferred.filter((item) => !excludedUrls.has(item.publicUrl));
    const pool = unused.length ? unused : preferred;
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
};
