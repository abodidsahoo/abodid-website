import { describe, expect, it, vi } from 'vitest';
import {
    CONTEXTUAL_ALT_TEXT_PROMPT,
    STANDALONE_ALT_TEXT_PROMPT,
    buildAltPlacementKey,
    generateAltTextViaOpenRouter,
    pickOptimisedImageUrl,
    resolveImageAltText,
    runWithConcurrency,
    sanitizeGeneratedAltText,
} from '../../src/lib/media/altText';

describe('alt text prompts & resolver', () => {
    it('keeps both exact standalone and contextual prompts centrally configured', () => {
        expect(STANDALONE_ALT_TEXT_PROMPT).toContain('standalone alt text for a blind or low-vision reader');
        expect(STANDALONE_ALT_TEXT_PROMPT).toContain('never assuming an image is decorative without usage context');
        expect(CONTEXTUAL_ALT_TEXT_PROMPT).toContain('prioritising the main subject, action, setting and visually significant details relevant to the supplied context');
        expect(CONTEXTUAL_ALT_TEXT_PROMPT).toContain('empty string if confirmed purely decorative');
        expect(STANDALONE_ALT_TEXT_PROMPT).not.toBe(CONTEXTUAL_ALT_TEXT_PROMPT);
    });

    it('resolves alt text strictly as decorative -> contextual -> default -> missing', () => {
        expect(resolveImageAltText({ decorative: true, contextualAlt: 'Override', defaultAlt: 'Default' }))
            .toEqual({ alt: '', source: 'decorative', missing: false });
        expect(resolveImageAltText({ contextualAlt: 'Context alt', defaultAlt: 'Default alt' }))
            .toEqual({ alt: 'Context alt', source: 'contextual', missing: false });
        expect(resolveImageAltText({ contextualAlt: '   ', defaultAlt: 'Default alt' }))
            .toEqual({ alt: 'Default alt', source: 'default', missing: false });
        expect(resolveImageAltText({ contextualAlt: '', defaultAlt: '' }))
            .toEqual({ alt: '', source: 'missing', missing: true });
    });

    it('prefers 800px variant, then 1600px, then original public URL', () => {
        expect(pickOptimisedImageUrl({
            publicUrl: 'https://cdn.example.com/orig.jpg',
            variants: { '800': { url: 'https://cdn.example.com/800.webp' }, '1600': { url: 'https://cdn.example.com/1600.webp' } },
        })).toBe('https://cdn.example.com/800.webp');
        expect(pickOptimisedImageUrl({
            publicUrl: 'https://cdn.example.com/orig.jpg',
            variants: [{ variant_key: '1600', public_url: 'https://cdn.example.com/1600.webp' }],
        })).toBe('https://cdn.example.com/1600.webp');
        expect(pickOptimisedImageUrl({ publicUrl: 'https://cdn.example.com/orig.jpg' }))
            .toBe('https://cdn.example.com/orig.jpg');
    });

    it('sanitizes accidental quotes, fences, and "image of" prefixes', () => {
        expect(sanitizeGeneratedAltText('```"Image of a red brick courtyard under dusk light."```'))
            .toBe('A red brick courtyard under dusk light.');
        expect(sanitizeGeneratedAltText('Alt text: Two chairs beside a sunlit window.'))
            .toBe('Two chairs beside a sunlit window.');
        expect(sanitizeGeneratedAltText('""', true)).toBe('');
        expect(sanitizeGeneratedAltText('decorative', true)).toBe('');
    });

    it('builds deterministic placement keys', () => {
        expect(buildAltPlacementKey('Portfolio', 'proj_123', 'Block 1/Main'))
            .toBe('portfolio:proj_123:block-1-main');
    });
});

describe('OpenRouter vision generator & concurrency', () => {
    it('bounds concurrency and preserves output ordering', async () => {
        let active = 0;
        let peak = 0;
        const out = await runWithConcurrency([1, 2, 3, 4, 5], 2, async (item) => {
            active += 1;
            peak = Math.max(peak, active);
            await new Promise((resolve) => setTimeout(resolve, item === 1 ? 25 : 5));
            active -= 1;
            return item * 10;
        });
        expect(out).toEqual([10, 20, 30, 40, 50]);
        expect(peak).toBeLessThanOrEqual(2);
    });

    it('fails cleanly when OPENROUTER_API_KEY is missing', async () => {
        await expect(generateAltTextViaOpenRouter({
            mode: 'standalone',
            imageUrl: 'https://cdn.example.com/photo.jpg',
            apiKey: '',
        })).rejects.toThrow(/OPENROUTER_API_KEY/);
    });

    it('sends the exact standalone prompt and falls back cleanly on transient error', async () => {
        const calls: Array<{ body: any }> = [];
        const fetchImpl = vi.fn(async (_url: any, init: any) => {
            const body = JSON.parse(init.body);
            calls.push({ body });
            if (calls.length === 1) return new Response('rate limit', { status: 429 });
            return Response.json({
                choices: [{ message: { content: 'Image of a ceramic cup resting on a weathered wooden table beside morning shadows.' } }],
            });
        }) as unknown as typeof fetch;

        const result = await generateAltTextViaOpenRouter({
            mode: 'standalone',
            imageUrl: 'https://cdn.example.com/800.webp',
            apiKey: 'test-key',
            model: 'openai/gpt-4o-mini',
            fallbackModel: 'google/gemini-2.5-flash',
            fetchImpl,
            maxAttempts: 2,
        });

        expect(calls[0].body.messages[0].content).toBe(STANDALONE_ALT_TEXT_PROMPT);
        expect(result.altText).toBe('A ceramic cup resting on a weathered wooden table beside morning shadows.');
        expect(result.decorativeSuggested).toBe(false);
    });

    it('sends contextual details and accepts decorative empty strings in contextual mode', async () => {
        const fetchImpl = vi.fn(async (_url: any, init: any) => {
            const body = JSON.parse(init.body);
            expect(body.messages[0].content).toBe(CONTEXTUAL_ALT_TEXT_PROMPT);
            expect(body.messages[1].content[0].text).toContain('Autumn issue');
            return Response.json({ choices: [{ message: { content: '""' } }] });
        }) as unknown as typeof fetch;

        const result = await generateAltTextViaOpenRouter({
            mode: 'contextual',
            imageUrl: 'https://cdn.example.com/spacer.png',
            context: { area: 'newsletter', title: 'Autumn issue', caption: 'Divider graphic' },
            apiKey: 'test-key',
            fetchImpl,
            maxAttempts: 1,
        });

        expect(result.altText).toBe('');
        expect(result.decorativeSuggested).toBe(true);
    });
});
