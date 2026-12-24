import assert from 'node:assert/strict';
import test from 'node:test';

import { createNewsletterDelivery } from '../../src/lib/newsletter/deliveryPayload.js';

test('newsletter deliveries go only to the intended recipient', () => {
    const delivery = createNewsletterDelivery({
        fromAddress: 'Abodid <newsletter@abodid.com>',
        recipientEmail: 'reader@example.com',
        subject: 'A new newsletter',
        htmlContent: '<p>Hello</p>',
    });

    assert.deepEqual(delivery, {
        from: 'Abodid <newsletter@abodid.com>',
        to: 'reader@example.com',
        subject: 'A new newsletter',
        html: '<p>Hello</p>',
    });
    assert.equal(Object.hasOwn(delivery, 'bcc'), false);
    assert.equal(Object.hasOwn(delivery, 'headers'), false);
});

test('includes plain-text fallback when provided', () => {
    const delivery = createNewsletterDelivery({
        fromAddress: 'Abodid <newsletter@abodid.com>',
        recipientEmail: 'reader@example.com',
        subject: 'A new newsletter',
        htmlContent: '<p>Hello</p>',
        textContent: 'Hello',
    });

    assert.equal(delivery.text, 'Hello');
});

test('adds RFC 8058 one-click List-Unsubscribe headers and replyTo when provided', () => {
    const delivery = createNewsletterDelivery({
        fromAddress: 'Abodid <hello@abodid.com>',
        recipientEmail: 'reader@example.com',
        subject: 'A new newsletter',
        htmlContent: '<p>Hello</p>',
        textContent: 'Hello',
        replyTo: 'hello@abodid.com',
        oneClickUnsubscribeUrl: 'https://abodid.com/api/unsubscribe?email=reader%40example.com&token=abc',
        unsubscribeMailto: 'hello@abodid.com',
    });

    assert.equal(delivery.replyTo, 'hello@abodid.com');
    assert.deepEqual(delivery.headers, {
        'List-Unsubscribe': '<https://abodid.com/api/unsubscribe?email=reader%40example.com&token=abc>, <mailto:hello@abodid.com?subject=Unsubscribe>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
    assert.equal(Object.hasOwn(delivery, 'bcc'), false);
});
