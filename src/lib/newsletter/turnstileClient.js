const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TURNSTILE_SCRIPT_SELECTOR = 'script[data-newsletter-turnstile-script]';

let scriptPromise = null;

const isLocalHost = () => (
    typeof window !== 'undefined'
    && ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
);

const loadTurnstileScript = () => {
    if (typeof window === 'undefined') return Promise.reject(new Error('Window unavailable'));
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (scriptPromise) return scriptPromise;

    scriptPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector(TURNSTILE_SCRIPT_SELECTOR)
            || document.querySelector('script[src^="https://challenges.cloudflare.com/turnstile"]');
        if (existing) {
            if (window.turnstile) {
                resolve(window.turnstile);
                return;
            }
            existing.addEventListener('load', () => resolve(window.turnstile), { once: true });
            existing.addEventListener('error', () => {
                scriptPromise = null;
                reject(new Error('Could not load human verification.'));
            }, { once: true });
            return;
        }

        const script = document.createElement('script');
        script.src = TURNSTILE_SCRIPT_URL;
        script.async = true;
        script.defer = true;
        script.dataset.newsletterTurnstileScript = 'true';
        script.addEventListener('load', () => resolve(window.turnstile), { once: true });
        script.addEventListener('error', () => {
            scriptPromise = null;
            reject(new Error('Could not load human verification.'));
        }, { once: true });
        document.head.appendChild(script);
    });

    return scriptPromise;
};

export const createNewsletterTurnstile = (container, { siteKey = '', isLocalPreview = false } = {}) => {
    const useLocalPreview = isLocalPreview && isLocalHost();
    let widgetId = null;
    let currentToken = useLocalPreview ? 'local-preview' : '';
    let waiters = [];
    let destroyed = false;

    const flushWaiters = (error = null, token = '') => {
        const pending = waiters;
        waiters = [];
        pending.forEach(({ resolve, reject, timer }) => {
            window.clearTimeout(timer);
            if (error) reject(error);
            else resolve(token);
        });
    };

    const ensureRendered = async () => {
        if (useLocalPreview || destroyed) return;
        if (!siteKey) throw new Error('Human verification is temporarily unavailable. Please try again later.');
        if (!container) throw new Error('Human verification container is unavailable.');
        if (widgetId !== null) return;

        const turnstile = await loadTurnstileScript();
        if (destroyed || !turnstile || widgetId !== null) return;

        widgetId = turnstile.render(container, {
            sitekey: siteKey,
            action: 'newsletter',
            appearance: 'interaction-only',
            theme: 'auto',
            size: 'flexible',
            callback: (token) => {
                currentToken = token;
                flushWaiters(null, token);
            },
            'expired-callback': () => {
                currentToken = '';
            },
            'error-callback': () => {
                currentToken = '';
                flushWaiters(new Error('Human verification failed. Please try again.'));
            },
        });
    };

    if (!useLocalPreview && siteKey && container && typeof window !== 'undefined') {
        void ensureRendered().catch(() => {});
    }

    return {
        async getToken() {
            if (useLocalPreview) return 'local-preview';
            if (currentToken) return currentToken;

            await ensureRendered();
            if (currentToken) return currentToken;

            return new Promise((resolve, reject) => {
                const timer = window.setTimeout(() => {
                    waiters = waiters.filter((item) => item.timer !== timer);
                    reject(new Error('Verification is taking too long. Please try again.'));
                }, 12000);
                waiters.push({ resolve, reject, timer });
            });
        },
        reset() {
            if (useLocalPreview) {
                currentToken = 'local-preview';
                return;
            }
            currentToken = '';
            if (typeof window !== 'undefined' && window.turnstile && widgetId !== null) {
                window.turnstile.reset(widgetId);
            }
        },
        destroy() {
            destroyed = true;
            flushWaiters(new Error('Verification cancelled.'));
            if (typeof window !== 'undefined' && window.turnstile && widgetId !== null) {
                try {
                    window.turnstile.remove(widgetId);
                } catch {
                    // Ignore already-removed widget.
                }
            }
            widgetId = null;
        },
    };
};
