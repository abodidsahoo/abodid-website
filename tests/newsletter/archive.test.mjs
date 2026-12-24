import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildLegacyArchivePreviewHtml,
    formatArchiveModeLabel,
    isUuid,
    parseNewsletterArchiveEntry,
} from '../../src/lib/newsletter/archive.js';

test('validates archive entry UUIDs', () => {
    assert.equal(isUuid('632e2077-cbc9-4fc5-a9e5-78a05e14ea98'), true);
    assert.equal(isUuid('not-a-uuid'), false);
    assert.equal(isUuid(''), false);
});

test('parses modular test send archive rows', () => {
    const entry = parseNewsletterArchiveEntry({
        id: '11111111-1111-4111-8111-111111111111',
        newsletter_id: null,
        subject: 'Weekend test',
        sent_count: 1,
        created_at: '2026-12-24T10:00:00.000Z',
        message: JSON.stringify({
            version: 1,
            mode: 'test',
            previewText: 'Quick check',
            senderName: 'Abodid',
            senderEmail: 'hello@abodid.com',
            recipientEmail: 'abodidsahoo@gmail.com',
            blocks: [{ id: 'b1', type: 'heading', text: 'Hello' }],
            settings: { outerBackgroundColor: '#f3f2ef' },
        }),
    });

    assert.equal(entry.format, 'blocks');
    assert.equal(entry.mode, 'test');
    assert.equal(formatArchiveModeLabel(entry.mode), 'Test');
    assert.equal(entry.recipientEmail, 'abodidsahoo@gmail.com');
    assert.equal(entry.previewText, 'Quick check');
    assert.equal(entry.blocks.length, 1);
});

test('falls back to linked newsletter metadata for older modular broadcasts', () => {
    const entry = parseNewsletterArchiveEntry(
        {
            id: '22222222-2222-4222-8222-222222222222',
            newsletter_id: '33333333-3333-4333-8333-333333333333',
            subject: 'Issue #01',
            sent_count: 3,
            created_at: '2026-07-20T03:52:13.000Z',
            message: JSON.stringify({
                version: 1,
                blocks: [{ id: 'b1', type: 'text', text: 'Hi' }],
                settings: {},
            }),
        },
        {
            preview_text: 'From linked row',
            sender_name: 'Abodid Sahoo',
            sender_email: 'newsletter@abodid.com',
        },
    );

    assert.equal(entry.format, 'blocks');
    assert.equal(entry.mode, 'broadcast');
    assert.equal(entry.previewText, 'From linked row');
    assert.equal(entry.senderEmail, 'newsletter@abodid.com');
});

test('handles legacy plain-text and HTML broadcasts safely', () => {
    const entry = parseNewsletterArchiveEntry({
        id: '44444444-4444-4444-8444-444444444444',
        newsletter_id: null,
        subject: 'Legacy note',
        sent_count: 8,
        created_at: '2026-02-05T00:00:00.000Z',
        message: 'Hi fam,\n<script>alert(1)</script><p>Old content</p>',
    });

    assert.equal(entry.format, 'legacy');
    assert.equal(entry.blocks, null);
    const preview = buildLegacyArchivePreviewHtml(entry.subject, entry.legacyContent);
    assert.doesNotMatch(preview, /<script>/i);
    assert.match(preview, /Old content/);
});
