const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value) => UUID_PATTERN.test(String(value || '').trim());

export const formatArchiveModeLabel = (mode) => {
    if (mode === 'test') return 'Test';
    if (mode === 'selected') return 'Selected';
    return 'Sent';
};

export const parseNewsletterArchiveEntry = (row, linkedNewsletter = null) => {
    const rawMessage = typeof row?.message === 'string' ? row.message : '';
    let parsed = null;

    if (rawMessage.trim().startsWith('{')) {
        try {
            const candidate = JSON.parse(rawMessage);
            if (candidate && typeof candidate === 'object' && Array.isArray(candidate.blocks)) {
                parsed = candidate;
            }
        } catch {
            parsed = null;
        }
    }

    const mode = parsed?.mode === 'test' || parsed?.mode === 'selected' || parsed?.mode === 'broadcast'
        ? parsed.mode
        : 'broadcast';

    return {
        id: row.id,
        newsletterId: row.newsletter_id || null,
        subject: row.subject || 'Untitled newsletter',
        sentCount: Number(row.sent_count) || 0,
        createdAt: row.created_at,
        mode,
        previewText: parsed?.previewText ?? linkedNewsletter?.preview_text ?? '',
        senderName: parsed?.senderName ?? linkedNewsletter?.sender_name ?? 'Abodid Sahoo',
        senderEmail: parsed?.senderEmail ?? linkedNewsletter?.sender_email ?? 'hello@abodid.com',
        recipientEmail: parsed?.recipientEmail || '',
        format: parsed ? 'blocks' : 'legacy',
        blocks: parsed ? parsed.blocks : null,
        settings: parsed?.settings || null,
        legacyContent: parsed ? '' : rawMessage,
    };
};

export const buildLegacyArchivePreviewHtml = (subject, content) => {
    const escapedSubject = String(subject || 'Newsletter')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
    const body = String(content || '').trim()
        ? (/<[a-z][\s\S]*>/i.test(String(content))
            ? String(content).replace(/<script[\s\S]*?<\/script>/gi, '')
            : String(content)
                .replaceAll('&', '&amp;')
                .replaceAll('<', '&lt;')
                .replaceAll('>', '&gt;')
                .replace(/\r?\n/g, '<br />'))
        : '<p style="color:#666;">No message body saved for this older broadcast.</p>';

    return `<!doctype html><html><head><meta charset="utf-8" /></head><body style="margin:0;padding:24px;background:#f3f2ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#222;"><div style="max-width:640px;margin:0 auto;padding:28px;background:#fff;border-radius:8px;line-height:1.6;"><h1 style="margin:0 0 16px;font-size:22px;">${escapedSubject}</h1><div>${body}</div></div></body></html>`;
};
