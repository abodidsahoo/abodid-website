import crypto from 'node:crypto';

export const DEFAULT_PUBLIC_SITE_ORIGIN = 'https://abodid.com';

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

export const resolvePublicSiteOrigin = (requestUrl, configuredSiteUrl = '') => {
    const candidate = String(configuredSiteUrl || '').trim();
    if (candidate) {
        try {
            const parsed = new URL(candidate);
            if ((parsed.protocol === 'https:' || parsed.protocol === 'http:')
                && !/^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(parsed.hostname)) {
                return parsed.origin;
            }
        } catch {
            // Fall through to request URL check.
        }
    }

    try {
        const parsed = new URL(String(requestUrl || ''));
        if (parsed.protocol === 'https:'
            && !/^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(parsed.hostname)) {
            return parsed.origin;
        }
    } catch {
        // Fall through to default production origin.
    }

    return DEFAULT_PUBLIC_SITE_ORIGIN;
};

export const createUnsubscribeToken = (email, secret) => {
    const normalized = normalizeEmail(email);
    const key = String(secret || '');
    if (!normalized || !key) return '';
    return crypto
        .createHmac('sha256', `newsletter-unsubscribe:${key}`)
        .update(normalized)
        .digest('base64url');
};

export const verifyUnsubscribeToken = (email, token, secret) => {
    const expected = createUnsubscribeToken(email, secret);
    const received = String(token || '').trim();
    if (!expected || !received) return false;
    const expectedBuf = Buffer.from(expected, 'utf8');
    const receivedBuf = Buffer.from(received, 'utf8');
    if (expectedBuf.length !== receivedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, receivedBuf);
};

export const buildOneClickUnsubscribeUrl = (origin, email, secret) => {
    const normalized = normalizeEmail(email);
    const token = createUnsubscribeToken(normalized, secret);
    const params = new URLSearchParams({ email: normalized });
    if (token) params.set('token', token);
    return `${origin}/api/unsubscribe?${params.toString()}`;
};
