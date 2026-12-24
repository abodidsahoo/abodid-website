import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyContactTurnstile } from '../../src/lib/contact-protection.js';

const makeRequest = (url = 'https://abodid.com/api/subscribe', headers = {}) => (
    new Request(url, { method: 'POST', headers })
);

test('verifyContactTurnstile accepts a valid newsletter token with matching hostname', async () => {
    const result = await verifyContactTurnstile({
        request: makeRequest('https://abodid.com/api/subscribe', { 'cf-connecting-ip': '203.0.113.10' }),
        token: 'valid-token',
        expectedAction: 'newsletter',
        secret: 'test-secret',
        allowLocalPreview: false,
        fetchImpl: async () => new Response(JSON.stringify({
            success: true,
            action: 'newsletter',
            hostname: 'abodid.com',
        }), { status: 200 }),
    });

    assert.equal(result.success, true);
    assert.equal(result.method, 'turnstile');
});

test('verifyContactTurnstile rejects cross-action replay from contact form', async () => {
    const result = await verifyContactTurnstile({
        request: makeRequest(),
        token: 'contact-token',
        expectedAction: 'newsletter',
        secret: 'test-secret',
        allowLocalPreview: false,
        fetchImpl: async () => new Response(JSON.stringify({
            success: true,
            action: 'contact',
            hostname: 'abodid.com',
        }), { status: 200 }),
    });

    assert.equal(result.success, false);
    assert.equal(result.reason, 'invalid-context');
});

test('verifyContactTurnstile rejects missing token', async () => {
    let called = false;
    const result = await verifyContactTurnstile({
        request: makeRequest(),
        token: '',
        expectedAction: 'newsletter',
        secret: 'test-secret',
        allowLocalPreview: false,
        fetchImpl: async () => {
            called = true;
            return new Response('{}', { status: 200 });
        },
    });

    assert.equal(result.success, false);
    assert.equal(result.reason, 'missing-or-invalid-token');
    assert.equal(called, false);
});

test('verifyContactTurnstile rejects hostname mismatch', async () => {
    const result = await verifyContactTurnstile({
        request: makeRequest('https://abodid.com/api/subscribe'),
        token: 'valid-token',
        expectedAction: 'newsletter',
        secret: 'test-secret',
        allowLocalPreview: false,
        fetchImpl: async () => new Response(JSON.stringify({
            success: true,
            action: 'newsletter',
            hostname: 'evil.example',
        }), { status: 200 }),
    });

    assert.equal(result.success, false);
    assert.equal(result.reason, 'invalid-context');
});

test('verifyContactTurnstile handles local-preview strictly on localhost when enabled', async () => {
    const allowed = await verifyContactTurnstile({
        request: makeRequest('http://localhost:4321/api/subscribe'),
        token: 'local-preview',
        expectedAction: 'newsletter',
        secret: '',
        allowLocalPreview: true,
    });
    assert.equal(allowed.success, true);
    assert.equal(allowed.method, 'local-preview');

    const deniedProdFlag = await verifyContactTurnstile({
        request: makeRequest('http://localhost:4321/api/subscribe'),
        token: 'local-preview',
        expectedAction: 'newsletter',
        secret: 'test-secret',
        allowLocalPreview: false,
        fetchImpl: async () => new Response(JSON.stringify({ success: false }), { status: 200 }),
    });
    assert.equal(deniedProdFlag.success, false);

    const deniedHost = await verifyContactTurnstile({
        request: makeRequest('https://abodid.com/api/subscribe'),
        token: 'local-preview',
        expectedAction: 'newsletter',
        secret: 'test-secret',
        allowLocalPreview: true,
        fetchImpl: async () => new Response(JSON.stringify({ success: false }), { status: 200 }),
    });
    assert.equal(deniedHost.success, false);
});
