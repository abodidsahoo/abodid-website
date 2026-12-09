import { marked } from 'marked';
import { load } from 'cheerio';

// Run only at build time. Keep readable Markdown, but never deliver image,
// audio, video, iframe or base64 attachment payloads to the local search copy.
export function textOnlyCoachingMarkdown(markdown) {
  let text = String(markdown || '').replace(/!\[\[[^\]]+\]\]/g, '');
  const replacements = new Map();
  const imageUrls = new Set();
  const linkUrls = new Set();
  marked.walkTokens(marked.lexer(text), token => {
    if (token.type === 'image') {
      replacements.set(token.raw, token.text || '');
      imageUrls.add(token.href);
    }
    if (token.type === 'link') linkUrls.add(token.href);
    if (token.type === 'html') {
      const $ = load(token.raw, {}, false);
      $('script, style, img, picture, video, audio, source, track, iframe, object, embed, svg, link, meta').remove();
      replacements.set(token.raw, $.root().text());
    }
  });
  for (const [raw, replacement] of replacements) {
    // Preserve captions as text; never allow a caption to introduce HTML.
    const escaped = replacement.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    text = text.split(raw).join(escaped);
  }
  return text
    .replace(/^[ \t]{0,3}\[[^\]]+\]:[ \t]*(?:<([^>]+)>|(\S+))[^\n]*(?:\n|$)/gm, (raw, wrapped, bare) => {
      const href = wrapped || bare;
      return imageUrls.has(href) && !linkUrls.has(href) ? '' : raw;
    })
    .replace(/data:(?:image|audio|video|application)\/[^\s)<>"']+/gi, '').trim();
}
