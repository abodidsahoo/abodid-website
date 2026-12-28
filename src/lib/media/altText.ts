/**
 * Central AI Alt Text configuration, OpenRouter vision generator, and resolver.
 *
 * Prompts are intentionally stored here in one place and kept completely
 * independent of moodboard tagging, captions, and SEO metadata.
 *
 * Cost guardrail: generation is strictly on-demand (explicit user action).
 * Never invoke generateAltTextViaOpenRouter during uploads or page renders.
 */

export const STANDALONE_ALT_TEXT_PROMPT = [
    'Write concise, natural, standalone alt text for a blind or low-vision reader using only the image itself, prioritising the main subject, action, setting and visually significant details without relying on external context or metadata.',
    'Describe observable facts, including meaningful colours, lighting, composition, spatial relationships, expressions and essential visible text, without guessing identities, ethnicity, gender, emotions, intentions, locations or circumstances.',
    'Use 1–2 short, natural sentences, avoid “image of”, SEO keywords, subjective embellishment, redundancy and invented narratives. Return only the alt text, never assuming an image is decorative without usage context.',
].join('\n');

export const CONTEXTUAL_ALT_TEXT_PROMPT = [
    'Write concise, natural alt text for a blind or low-vision reader, prioritising the main subject, action, setting and visually significant details relevant to the supplied context.',
    'Describe observable facts, including meaningful colours, composition, expressions and essential visible text, without guessing identities, ethnicity, gender, emotions, intentions or circumstances.',
    'Use 1–2 short sentences, avoid “image of”, SEO keywords, subjective embellishment and caption repetition. Return only the alt text, or an empty string if confirmed purely decorative.',
].join('\n');

export const ALT_TEXT_MAX_LENGTH = 2000;
export const ALT_TEXT_DEFAULT_CONCURRENCY = 3;
export const ALT_TEXT_DEFAULT_MODEL = 'openai/gpt-4o-mini';
export const ALT_TEXT_FALLBACK_MODEL = 'google/gemini-2.5-flash';

const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_TIMEOUT_MS = 25_000;
const OPENROUTER_MAX_ATTEMPTS = 2;
const OPENROUTER_MAX_RETRY_DELAY_MS = 3_500;
const RETRYABLE_STATUSES = new Set([408, 409, 425, 429, 500, 502, 503, 504]);

export type AltTextSource = 'manual' | 'ai' | 'empty';
export type AltTextStatus = 'idle' | 'pending' | 'generating' | 'ready' | 'failed';
export type ResolvedAltSource = 'decorative' | 'contextual' | 'default' | 'missing';

export interface AltTextResolutionInput {
    decorative?: boolean | null;
    contextualAlt?: string | null;
    defaultAlt?: string | null;
}

export interface AltTextResolution {
    alt: string;
    source: ResolvedAltSource;
    missing: boolean;
}

export interface ContextualAltContext {
    area?: string;
    title?: string;
    caption?: string;
    surroundingText?: string;
    editorialContext?: string;
}

export interface GenerateAltTextOptions {
    mode: 'standalone' | 'contextual';
    imageUrl: string;
    context?: ContextualAltContext;
    apiKey?: string;
    model?: string;
    fallbackModel?: string;
    siteUrl?: string;
    siteName?: string;
    fetchImpl?: typeof fetch;
    maxAttempts?: number;
}

export interface GenerateAltTextResult {
    altText: string;
    decorativeSuggested: boolean;
    model: string;
}

const cleanAltTextValue = (value: unknown): string => {
    if (typeof value !== 'string') return '';
    return value.replace(/\s+/g, ' ').trim();
};

/**
 * Resolves frontend alt text consistently across every placement:
 * explicitly decorative -> alt="" -> contextual override -> default alt text -> missing.
 * Never falls back to filenames.
 */
export function resolveImageAltText({
    decorative = false,
    contextualAlt = '',
    defaultAlt = '',
}: AltTextResolutionInput): AltTextResolution {
    if (decorative === true) {
        return { alt: '', source: 'decorative', missing: false };
    }
    const override = cleanAltTextValue(contextualAlt);
    if (override) {
        return { alt: override, source: 'contextual', missing: false };
    }
    const fallback = cleanAltTextValue(defaultAlt);
    if (fallback) {
        return { alt: fallback, source: 'default', missing: false };
    }
    return { alt: '', source: 'missing', missing: true };
}

/** Picks the lightest optimised variant suitable for vision analysis. */
export function pickOptimisedImageUrl(asset: {
    publicUrl?: string | null;
    public_url?: string | null;
    variants?: Record<string, { url?: string | null }> | Array<{ variant_key?: string; public_url?: string | null }>;
}): string {
    const rawVariants = asset?.variants;
    if (Array.isArray(rawVariants)) {
        const byKey = new Map(rawVariants.map((item) => [String(item.variant_key || ''), item.public_url || '']));
        return byKey.get('800') || byKey.get('1600') || asset.publicUrl || asset.public_url || '';
    }
    if (rawVariants && typeof rawVariants === 'object') {
        return rawVariants['800']?.url || rawVariants['1600']?.url || asset.publicUrl || asset.public_url || '';
    }
    return asset?.publicUrl || asset?.public_url || '';
}

/** Normalizes raw LLM output into clean plain-text alt text. */
export function sanitizeGeneratedAltText(raw: string, allowEmpty = false): string {
    let text = String(raw || '').trim();
    // Strip markdown code fences if a model accidentally wraps its response.
    text = text.replace(/^```(?:text|markdown)?\s*/i, '').replace(/\s*```$/, '').trim();
    // Strip outer straight or curly quotes when wrapping the entire response.
    if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith('“') && text.endsWith('”'))) {
        text = text.slice(1, -1).trim();
    }
    // Treat explicit empty/decorative sentinel as empty string in contextual mode.
    if (allowEmpty && (!text || /^(?:""|''|empty|decorative|none|n\/a)$/i.test(text))) {
        return '';
    }
    // Strip accidental "Alt text:" prefix.
    text = text.replace(/^(?:alt\s*text|description)\s*:\s*/i, '').trim();
    // Trim leading "An image of" / "Photo of" only if followed by a clear subject.
    text = text.replace(/^(?:an?\s+)?(?:image|photo|photograph|picture)\s+of\s+/i, (match) => {
        return match.length < text.length ? '' : match;
    });
    if (text && /^[a-z]/.test(text)) {
        text = text[0].toUpperCase() + text.slice(1);
    }
    return text.replace(/\s+/g, ' ').trim().slice(0, ALT_TEXT_MAX_LENGTH);
}

const formatContextBlock = (context?: ContextualAltContext): string => {
    if (!context) return '';
    const lines: string[] = [];
    const add = (label: string, value?: string) => {
        const cleaned = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
        if (cleaned) lines.push(`${label}: ${cleaned.slice(0, 800)}`);
    };
    add('Content area', context.area);
    add('Title', context.title);
    add('Caption', context.caption);
    add('Surrounding text', context.surroundingText);
    add('Editorial context', context.editorialContext);
    return lines.join('\n');
};

const readRuntimeEnv = () => ({
    apiKey: String((typeof import.meta !== 'undefined' && import.meta.env?.OPENROUTER_API_KEY) || (typeof process !== 'undefined' && process.env?.OPENROUTER_API_KEY) || '').trim(),
    model: String((typeof import.meta !== 'undefined' && import.meta.env?.OPENROUTER_ALT_TEXT_MODEL) || (typeof process !== 'undefined' && process.env?.OPENROUTER_ALT_TEXT_MODEL) || '').trim(),
    fallbackModel: String((typeof import.meta !== 'undefined' && import.meta.env?.OPENROUTER_ALT_TEXT_FALLBACK_MODEL) || (typeof process !== 'undefined' && process.env?.OPENROUTER_ALT_TEXT_FALLBACK_MODEL) || '').trim(),
    siteUrl: String((typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_SITE_URL) || (typeof process !== 'undefined' && process.env?.PUBLIC_SITE_URL) || '').trim(),
    siteName: String((typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_SITE_NAME) || (typeof process !== 'undefined' && process.env?.PUBLIC_SITE_NAME) || '').trim(),
});

const parseRetryAfterMs = (header: string | null): number | null => {
    if (!header) return null;
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
    const parsed = Date.parse(header);
    return Number.isNaN(parsed) ? null : Math.max(0, parsed - Date.now());
};

const sleep = (ms: number) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));

const extractMessageText = (payload: any): string => {
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
        return content
            .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
            .join(' ');
    }
    return '';
};

async function callOpenRouterVision({
    endpoint = OPENROUTER_ENDPOINT,
    apiKey,
    model,
    prompt,
    userText,
    imageUrl,
    siteUrl,
    siteName,
    fetchImpl,
    maxAttempts,
}: {
    endpoint?: string;
    apiKey: string;
    model: string;
    prompt: string;
    userText: string;
    imageUrl: string;
    siteUrl: string;
    siteName: string;
    fetchImpl: typeof fetch;
    maxAttempts: number;
}): Promise<string> {
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const controller = new AbortController();
        const timer = globalThis.setTimeout(() => controller.abort(), OPENROUTER_TIMEOUT_MS);
        try {
            const response = await fetchImpl(endpoint, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': siteUrl || 'https://abodidsahoo.com',
                    'X-Title': siteName || 'Abodid Sahoo Studio Drive',
                },
                body: JSON.stringify({
                    model,
                    temperature: 0.2,
                    max_tokens: 180,
                    messages: [
                        { role: 'system', content: prompt },
                        {
                            role: 'user',
                            content: [
                                { type: 'text', text: userText },
                                { type: 'image_url', image_url: { url: imageUrl } },
                            ],
                        },
                    ],
                }),
                signal: controller.signal,
            });
            globalThis.clearTimeout(timer);

            if (!response.ok) {
                const detail = await response.text().catch(() => '');
                const err = new Error(`OpenRouter returned HTTP ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ''}`);
                if (RETRYABLE_STATUSES.has(response.status) && attempt < maxAttempts - 1) {
                    const retryAfter = parseRetryAfterMs(response.headers.get('retry-after'));
                    const delay = Math.min(OPENROUTER_MAX_RETRY_DELAY_MS, retryAfter ?? 400 * (2 ** attempt));
                    await sleep(delay);
                    lastError = err;
                    continue;
                }
                throw err;
            }

            const payload = await response.json();
            return extractMessageText(payload);
        } catch (error) {
            globalThis.clearTimeout(timer);
            const err = error instanceof Error ? error : new Error('OpenRouter request failed.');
            const isAbort = err.name === 'AbortError';
            lastError = isAbort ? new Error('Alt text generation timed out.') : err;
            if ((isAbort || err instanceof TypeError) && attempt < maxAttempts - 1) {
                await sleep(Math.min(OPENROUTER_MAX_RETRY_DELAY_MS, 400 * (2 ** attempt)));
                continue;
            }
            if (!RETRYABLE_STATUSES.has(0) && !(err instanceof TypeError) && !isAbort) {
                throw lastError;
            }
        }
    }
    throw lastError || new Error('Alt text generation failed.');
}

/**
 * Generates standalone or contextual alt text using OpenRouter vision.
 * Call strictly from authenticated server routes on explicit user request.
 */
export async function generateAltTextViaOpenRouter(options: GenerateAltTextOptions): Promise<GenerateAltTextResult> {
    const runtimeEnv = readRuntimeEnv();
    const apiKey = options.apiKey ?? runtimeEnv.apiKey;
    if (!apiKey) {
        throw new Error('OPENROUTER_API_KEY is not configured on the server.');
    }
    const imageUrl = String(options.imageUrl || '').trim();
    if (!/^https?:\/\//i.test(imageUrl)) {
        throw new Error('A valid public image URL is required for alt text generation.');
    }

    const primaryModel = options.model || runtimeEnv.model || ALT_TEXT_DEFAULT_MODEL;
    const fallbackModel = options.fallbackModel || runtimeEnv.fallbackModel || ALT_TEXT_FALLBACK_MODEL;
    const siteUrl = options.siteUrl ?? runtimeEnv.siteUrl;
    const siteName = options.siteName ?? runtimeEnv.siteName;
    const fetchImpl = options.fetchImpl ?? fetch;
    const maxAttempts = Math.min(3, Math.max(1, options.maxAttempts ?? OPENROUTER_MAX_ATTEMPTS));

    const isContextual = options.mode === 'contextual';
    const prompt = isContextual ? CONTEXTUAL_ALT_TEXT_PROMPT : STANDALONE_ALT_TEXT_PROMPT;
    const contextBlock = isContextual ? formatContextBlock(options.context) : '';
    const userText = isContextual
        ? (contextBlock ? `Supplied context:\n${contextBlock}\n\nWrite the alt text for this image.` : 'Write contextual alt text for this image.')
        : 'Write standalone alt text for this image.';

    const modelsToTry = fallbackModel && fallbackModel !== primaryModel ? [primaryModel, fallbackModel] : [primaryModel];
    let lastError: Error | null = null;
    for (const model of modelsToTry) {
        try {
            const raw = await callOpenRouterVision({
                apiKey,
                model,
                prompt,
                userText,
                imageUrl,
                siteUrl,
                siteName,
                fetchImpl,
                maxAttempts,
            });
            const altText = sanitizeGeneratedAltText(raw, isContextual);
            if (!isContextual && !altText) {
                throw new Error('The model returned empty standalone alt text.');
            }
            return {
                altText,
                decorativeSuggested: isContextual && altText === '',
                model,
            };
        } catch (error) {
            lastError = error instanceof Error ? error : new Error('Alt text generation failed.');
        }
    }
    throw lastError || new Error('Alt text generation failed.');
}

/** Runs async jobs with bounded concurrency while preserving result order. */
export async function runWithConcurrency<T, R>(
    items: T[],
    concurrency: number,
    worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
    const results = new Array<R>(items.length);
    let nextIndex = 0;
    const workerCount = Math.max(1, Math.min(concurrency, items.length));
    await Promise.all(Array.from({ length: workerCount }, async () => {
        while (nextIndex < items.length) {
            const current = nextIndex;
            nextIndex += 1;
            results[current] = await worker(items[current], current);
        }
    }));
    return results;
}

/** Deterministic placement key builder shared across Studio editors and live SSR pages. */
export function buildAltPlacementKey(area: string, entityId: string, slot: string): string {
    const clean = (part: string) => String(part || '').trim().toLowerCase().replace(/[^a-z0-9._:-]+/g, '-').slice(0, 120);
    return [clean(area), clean(entityId), clean(slot)].filter(Boolean).join(':');
}
