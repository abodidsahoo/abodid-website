import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildOneClickUnsubscribeUrl,
    createUnsubscribeToken,
    resolvePublicSiteOrigin,
    verifyUnsubscribeToken,
} from '../../src/lib/newsletter/unsubscribe.js';

test('never emits localhost as the public tracking or unsubscribe origin', () => {
    assert.equal(resolvePublicSiteOrigin('http://localhost:4321/api/admin/broadcast', ''), 'https://abodid.com');
    assert.equal(resolvePublicSiteOrigin('http://127.0.0.1:4321/api/admin/broadcast', 'http://localhost:4321'), 'https://abodid.com');
    assert.equal(resolvePublicSiteOrigin('https://abodid.com/api/admin/broadcast', ''), 'https://abodid.com');
    assert.equal(resolvePublicSiteOrigin('http://localhost:4321/api/admin/broadcast', 'https://abodid.com'), 'https://abodid.com');
});

test('creates and verifies HMAC-signed one-click unsubscribe tokens', () => {
    const secret = 'test-secret-value';
    const token = createUnsubscribeToken('Reader@Example.com', secret);

    assert.ok(token.length > 10);
    assert.equal(verifyUnsubscribeToken('reader@example.com', token, secret), true);
    assert.equal(verifyUnsubscribeToken('other@example.com', token, secret), false);
    assert.equal(verifyUnsubscribeToken('reader@example.com', 'tampered', secret), false);
    assert.equal(verifyUnsubscribeToken('reader@example.com', token, 'wrong-secret'), false);

    const url = buildOneClickUnsubscribeUrl('https://abodid.com', 'Reader@Example.com', secret);
    assert.match(url, /^https:\/\/abodid\.com\/api\/unsubscribe\?email=reader%40example\.com&token=/);
});
