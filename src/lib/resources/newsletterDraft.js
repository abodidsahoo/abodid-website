import {
  DEFAULT_NEWSLETTER_SETTINGS,
  createNewsletterBlock,
} from '../newsletter/blocks.js';

export const normalizeHttpUrl = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
};

export const getResourceDomain = (value) => {
  const safe = normalizeHttpUrl(value);
  if (!safe) return 'Resource link';
  try {
    return new URL(safe).hostname.replace(/^www\./, '');
  } catch {
    return 'Resource link';
  }
};

const escapeHtml = (value) =>
  String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export const defaultIssueSubject = (items = []) => {
  const count = items.length;
  if (count === 0) return 'Curated picks';
  return `${count} ${count === 1 ? 'thing' : 'things'} worth discovering`;
};

export const defaultIssueIntro = (items = []) => {
  const count = items.length;
  return `A handpicked sequence of ${count === 1 ? 'one link' : `${count} links`} I saved recently — tools, ideas, and references worth your attention.`;
};

export const buildNewsletterDraftPayload = ({
  items = [],
  subject = '',
  intro = '',
  layout = 'editorial',
  senderName = 'Abodid Sahoo',
  senderEmail = 'hello@abodid.com',
}) => {
  const cleanSubject = subject.trim() || defaultIssueSubject(items);
  const cleanIntro = intro.trim() || defaultIssueIntro(items);

  const blocks = [
    createNewsletterBlock('headingGroup', {
      headingText: cleanSubject,
      subheadingText: `${items.length} curated ${items.length === 1 ? 'pick' : 'picks'} from the archive`,
      paddingTop: 32,
      paddingBottom: 24,
    }),
    createNewsletterBlock('smallText', {
      text: cleanIntro,
      paddingTop: 28,
      paddingBottom: 16,
    }),
    createNewsletterBlock('divider', {
      paddingTop: 8,
      paddingBottom: 8,
    }),
  ];

  items.forEach((item, index) => {
    const num = String(index + 1).padStart(2, '0');
    const url = normalizeHttpUrl(item.url);
    const domain = getResourceDomain(url);
    const title = String(item.title || 'Untitled resource').trim();
    const note = String(item.note ?? item.description ?? '').trim();
    const thumb = normalizeHttpUrl(item.thumbnail_url);

    if (layout === 'editorial') {
      if (thumb) {
        blocks.push(createNewsletterBlock('image', {
          imageUrl: thumb,
          alt: title,
          linkUrl: url,
          widthPercent: 100,
          rounded: true,
          paddingTop: 20,
          paddingBottom: 8,
        }));
      }

      blocks.push(createNewsletterBlock('subheading', {
        text: `${num}. ${title}`,
        fontSize: 20,
        fontWeight: 700,
        paddingTop: thumb ? 12 : 20,
        paddingBottom: 6,
      }));

      if (note) {
        blocks.push(createNewsletterBlock('smallText', {
          text: note,
          fontSize: 15,
          lineHeight: 1.6,
          paddingTop: 0,
          paddingBottom: 10,
        }));
      }

      if (url) {
        blocks.push(createNewsletterBlock('link', {
          text: `Explore ${domain} ↗`,
          url,
          fontSize: 14,
          paddingTop: 2,
          paddingBottom: 16,
        }));
      }
    } else {
      blocks.push(createNewsletterBlock('link', {
        text: `${num}. ${title} — ${domain}`,
        url,
        fontSize: 16,
        fontWeight: 700,
        paddingTop: 14,
        paddingBottom: note ? 4 : 12,
      }));

      if (note) {
        blocks.push(createNewsletterBlock('smallText', {
          text: note,
          fontSize: 15,
          lineHeight: 1.55,
          paddingTop: 0,
          paddingBottom: 12,
        }));
      }
    }

    if (index < items.length - 1) {
      blocks.push(createNewsletterBlock('divider', {
        color: '#e5e7eb',
        paddingTop: 8,
        paddingBottom: 8,
      }));
    }
  });

  blocks.push(createNewsletterBlock('divider', {
    paddingTop: 16,
    paddingBottom: 16,
  }));

  blocks.push(createNewsletterBlock('button', {
    label: 'Browse all curated resources',
    url: 'https://abodid.com/resources',
    align: 'left',
    paddingTop: 8,
    paddingBottom: 24,
  }));

  blocks.push(createNewsletterBlock('footer'));

  return {
    subject: cleanSubject,
    preview_text: cleanIntro.slice(0, 140),
    blocks,
    settings: { ...DEFAULT_NEWSLETTER_SETTINGS },
    sender_name: senderName,
    sender_email: senderEmail,
    status: 'draft',
    is_template: false,
    template_name: null,
  };
};

export const buildNewsletterMarkdown = ({ items = [], subject = '', intro = '' }) => {
  const cleanSubject = subject.trim() || defaultIssueSubject(items);
  const cleanIntro = intro.trim() || defaultIssueIntro(items);

  const lines = [`# ${cleanSubject}`, '', cleanIntro, ''];
  items.forEach((item, index) => {
    const url = normalizeHttpUrl(item.url);
    const title = String(item.title || 'Untitled resource').trim();
    const note = String(item.note ?? item.description ?? '').trim();
    const heading = url ? `## ${index + 1}. [${title}](${url})` : `## ${index + 1}. ${title}`;
    lines.push(heading);
    if (note) lines.push('', note);
    if (url) lines.push('', `[Visit ${getResourceDomain(url)}](${url})`);
    lines.push('');
  });
  lines.push('---', '', '[Browse the full curated archive →](https://abodid.com/resources)');
  return lines.join('\n');
};

export const buildNewsletterSnippetHtml = ({ items = [], subject = '', intro = '' }) => {
  const cleanSubject = escapeHtml(subject.trim() || defaultIssueSubject(items));
  const cleanIntro = escapeHtml(intro.trim() || defaultIssueIntro(items));

  const sections = items.map((item, index) => {
    const url = normalizeHttpUrl(item.url);
    const safeUrl = escapeHtml(url);
    const title = escapeHtml(item.title || 'Untitled resource');
    const note = escapeHtml(item.note ?? item.description ?? '');
    const domain = escapeHtml(getResourceDomain(url));
    const thumb = normalizeHttpUrl(item.thumbnail_url);

    return `<div style="margin:0 0 24px;padding:0 0 24px;border-bottom:1px solid #e5e7eb;">
  ${thumb ? `<a href="${safeUrl}" style="display:block;margin-bottom:12px;"><img src="${escapeHtml(thumb)}" alt="${title}" style="width:100%;height:auto;border-radius:8px;display:block;" /></a>` : ''}
  <h2 style="margin:0 0 6px;font-size:18px;line-height:1.3;color:#111827;">${String(index + 1).padStart(2, '0')}. ${url ? `<a href="${safeUrl}" style="color:#111827;text-decoration:none;">${title}</a>` : title}</h2>
  ${note ? `<p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#374151;">${note}</p>` : ''}
  ${url ? `<a href="${safeUrl}" style="font-size:14px;font-weight:600;color:#174ea6;text-decoration:underline;">Explore ${domain} &nearr;</a>` : ''}
</div>`;
  }).join('\n');

  return `<div style="font-family:'Satoshi',-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;color:#1f2430;">
  <h1 style="margin:0 0 12px;font-size:28px;line-height:1.15;color:#111827;">${cleanSubject}</h1>
  <p style="margin:0 0 28px;font-size:16px;line-height:1.6;color:#4b5563;">${cleanIntro}</p>
  ${sections}
  <p style="margin:24px 0 0;font-size:14px;"><a href="https://abodid.com/resources" style="color:#174ea6;font-weight:600;">Browse all curated resources &rarr;</a></p>
</div>`;
};
