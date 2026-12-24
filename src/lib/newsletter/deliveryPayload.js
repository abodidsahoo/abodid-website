export function createNewsletterDelivery({
    fromAddress,
    recipientEmail,
    subject,
    htmlContent,
    textContent,
    replyTo,
    oneClickUnsubscribeUrl,
    unsubscribeMailto,
}) {
    const payload = {
        from: fromAddress,
        to: recipientEmail,
        subject,
        html: htmlContent,
    };
    if (typeof textContent === 'string' && textContent.trim()) {
        payload.text = textContent;
    }
    if (typeof replyTo === 'string' && replyTo.trim()) {
        payload.replyTo = replyTo.trim();
    }
    if (typeof oneClickUnsubscribeUrl === 'string' && oneClickUnsubscribeUrl.trim()) {
        const targets = [`<${oneClickUnsubscribeUrl.trim()}>`];
        if (typeof unsubscribeMailto === 'string' && unsubscribeMailto.trim()) {
            targets.push(`<mailto:${unsubscribeMailto.trim()}?subject=Unsubscribe>`);
        }
        payload.headers = {
            'List-Unsubscribe': targets.join(', '),
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        };
    }
    return payload;
}
