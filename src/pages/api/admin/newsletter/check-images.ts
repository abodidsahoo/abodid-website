export const prerender = false;

import type { APIRoute } from 'astro';
import { authorizeAdminRequest, jsonResponse } from '../../../../lib/admin/serverAuth';

const MAX_URLS = 25;
const TIMEOUT_MS = 5000;

const isHttpUrl = (value: string) => {
    try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
};

const checkSingleUrl = async (url: string) => {
    if (!isHttpUrl(url)) {
        return { url, ok: false, status: 0, error: 'Invalid URL' };
    }

    const attempt = async (method: 'HEAD' | 'GET') => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        try {
            const response = await fetch(url, {
                method,
                redirect: 'follow',
                signal: controller.signal,
            });
            return {
                url,
                ok: response.ok,
                status: response.status,
                contentType: response.headers.get('content-type') || '',
            };
        } finally {
            clearTimeout(timer);
        }
    };

    try {
        const head = await attempt('HEAD');
        if (head.ok || (head.status !== 405 && head.status !== 403)) {
            return head;
        }
        return await attempt('GET');
    } catch (error: any) {
        return {
            url,
            ok: false,
            status: 0,
            error: error?.name === 'AbortError' ? 'Timed out' : (error?.message || 'Network error'),
        };
    }
};

export const POST: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    try {
        const body = await request.json().catch(() => ({}));
        const rawUrls = Array.isArray(body?.urls) ? body.urls : [];
        const urls = Array.from(new Set(
            rawUrls.map((value: unknown) => String(value || '').trim()).filter(Boolean),
        )).slice(0, MAX_URLS);

        const results = await Promise.all(urls.map(checkSingleUrl));
        return jsonResponse({ results });
    } catch (error: any) {
        return jsonResponse({ error: error?.message || 'Could not verify image links.' }, 500);
    }
};
