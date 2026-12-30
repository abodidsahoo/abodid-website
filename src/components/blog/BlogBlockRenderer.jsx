import React, { useId, useRef, useState } from 'react';
import { decorateAffiliateLink, renderMarkdownWithAffiliate } from '../../lib/affiliate/amazon';
import { normalizePortfolioHref } from '../../lib/portfolio/schema';
import { mediaKind } from '../../lib/media/uploadPolicy';
import PhotoCaption from '../PhotoCaption';
import { formatPhotoCaption } from '../../lib/media/photoCaption';
import '../../styles/blog-blocks.css';

const Markdown = ({ text = '' }) => <div dangerouslySetInnerHTML={{ __html: renderMarkdownWithAffiliate(String(text)).html }} />;
function ArticleLink({ url, children, className }) {
  const href = normalizePortfolioHref(url);
  if (!href) return null;
  const link = decorateAffiliateLink(href);
  return <a className={className} href={link.href} rel={link.rel} target={link.target}>{children}</a>;
}

export function BlogMedia({ media = {}, eager = false, fit }) {
  const url = normalizePortfolioHref(media.url || media.imageUrl || media.src);
  if (!url) return null;
  const kind = mediaKind({ ...media, url });
  const style = fit === 'contain' || fit === 'cover' ? { objectFit: fit } : undefined;
  if (kind === 'video') return <video src={url} controls playsInline preload="metadata" style={style} aria-label={media.alt || media.caption || 'Video'} />;
  if (kind === 'audio') return <audio src={url} controls preload="metadata" aria-label={media.alt || media.caption || 'Audio recording'} />;
  if (kind === 'document') return <ArticleLink url={url}>{media.originalFilename || media.caption || 'Open document'}</ArticleLink>;
  return <img src={url} alt={media.decorative ? '' : media.alt || ''} style={style} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
}

function Gallery({ media = [], lightbox = false, columns = 2, fit }) {
  const items = (Array.isArray(media) ? media : []).filter((item) => item?.url);
  const dialog = useRef(null);
  const titleId = useId();
  const [active, setActive] = useState(0);
  if (!items.length) return null;
  const current = items[active] || items[0];
  const caption = formatPhotoCaption(current);
  const open = (index) => { setActive(index); dialog.current?.showModal(); };
  return <>
    <div className={`blog-block-gallery columns-${Math.min(4, Math.max(1, Number(columns) || 2))}`}>
      {items.map((item, index) => <figure className="blog-block-media" key={item.id || index}>
        {lightbox ? <button type="button" className="blog-image-trigger" aria-label={`View ${item.alt || `image ${index + 1}`} in lightbox`} onClick={() => open(index)}><BlogMedia media={item} fit={fit} /></button> : <BlogMedia media={item} fit={fit} />}
        <PhotoCaption media={item} />
      </figure>)}
    </div>
    {lightbox && <dialog className="blog-image-dialog" ref={dialog} aria-labelledby={titleId} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <header><h1 id={titleId}>Image {active + 1} of {items.length}</h1><button type="button" onClick={() => dialog.current?.close()} autoFocus>Close image viewer</button></header>
      <BlogMedia media={current} />
      {caption && <p>{caption}</p>}
      {items.length > 1 && <footer><button type="button" onClick={() => setActive((active + items.length - 1) % items.length)}>Previous image</button><button type="button" onClick={() => setActive((active + 1) % items.length)}>Next image</button></footer>}
    </dialog>}
  </>;
}

function Column({ column = {} }) {
  const items = Array.isArray(column.items) ? column.items : [
    column.heading && { type: 'heading', text: column.heading },
    column.text && { type: 'text', text: column.text },
    column.linkUrl && { type: 'external_link', text: column.linkText, url: column.linkUrl },
  ].filter(Boolean);
  return <div>{items.map((item, index) => {
    if (item.type === 'heading' && item.text) return <h3 key={item.id || index}>{item.text}</h3>;
    if (item.type === 'text' && item.text) return <Markdown key={item.id || index} text={item.text} />;
    if (item.type === 'image') return <figure className="blog-block-media" key={item.id || index}><BlogMedia media={item} /><PhotoCaption media={item} /></figure>;
    if (item.type === 'button') return <p key={item.id || index}><ArticleLink className="blog-block-button" url={item.url || item.linkUrl}>{item.label || item.text || 'Open link'}</ArticleLink></p>;
    return <p key={item.id || index}><ArticleLink url={item.url || item.linkUrl}>{item.label || item.text || 'Open link'}</ArticleLink></p>;
  })}</div>;
}

function VideoEmbed({ content }) {
  const href = normalizePortfolioHref(content.url);
  if (!href) return null;
  let embed = '';
  try {
    const url = new URL(href);
    const host = url.hostname.replace(/^www\./, '');
    if (['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) {
      const id = host === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') || url.pathname.split('/').pop();
      if (/^[\w-]+$/.test(id || '')) embed = `https://www.youtube-nocookie.com/embed/${id}`;
    } else if (['vimeo.com', 'player.vimeo.com'].includes(host)) {
      const id = url.pathname.split('/').filter(Boolean).pop();
      if (/^\d+$/.test(id || '')) embed = `https://player.vimeo.com/video/${id}`;
    }
  } catch {}
  return <figure className="blog-block-media">{embed ? <iframe className="blog-video-frame" src={embed} loading="lazy" allowFullScreen title={content.caption || 'Embedded video'} /> : <ArticleLink url={href}>{content.caption || 'Watch video'}</ArticleLink>}{content.caption && <figcaption>{content.caption}</figcaption>}</figure>;
}

export default function BlogBlockRenderer({ blocks = [] }) {
  if (!Array.isArray(blocks) || !blocks.length) return null;
  return <div className="prose block-based-prose">{blocks.filter((block) => block && block.visible !== false).map((block, index) => {
    const type = block.blockType || block.type;
    const content = typeof block.content === 'object' && block.content ? block.content : { ...block, text: typeof block.content === 'string' ? block.content : block.text };
    const settings = block.settings || {};
    const key = block.id || index;
    switch (type) {
      case 'body_text': case 'text': case 'paragraph': case 'rich_text': return <Markdown key={key} text={content.text || content.body} />;
      case 'heading': { const Tag = Number(content.level) === 3 ? 'h3' : 'h2'; return content.text ? <Tag key={key}>{content.text}</Tag> : null; }
      case 'quotation': case 'quote': {
        const quote = content.quote || content.text || '';
        if (!String(quote).trim()) return null;
        return <blockquote key={key}><p>{quote}</p>{(content.attribution || content.citation || content.author) && <cite>— {content.attribution || content.citation || content.author}</cite>}</blockquote>;
      }
      case 'highlight': {
        if (!String(content.title || '').trim() && !String(content.text || '').trim()) return null;
        return <aside key={key} className="block-highlight">{content.title && <strong className="block-highlight__title">{content.title}</strong>}{content.text && <Markdown text={content.text} />}</aside>;
      }
      case 'single_image': case 'image': { const media = content.media || content; return <figure key={key} className="blog-block-media"><BlogMedia media={media} fit={settings.mediaFit} /><PhotoCaption media={media} /></figure>; }
      case 'image_grid': case 'image_gallery': return <Gallery key={key} media={content.media || []} columns={settings.columns} lightbox={settings.displayMode === 'lightbox' || type === 'image_gallery'} fit={settings.mediaFit} />;
      case 'video_embed': case 'video': return <VideoEmbed key={key} content={content} />;
      case 'two_columns': case 'columns': {
        const gap = Math.min(96, Math.max(0, Number(settings.columnGap) || 32));
        return <div key={key} className="blog-block-columns" style={{ '--blog-column-gap': `${gap}px` }}>{(content.columns || [{ text: content.leftText }, { text: content.rightText }]).map((column, colIndex) => <Column column={column} key={column.id || colIndex} />)}</div>;
      }
      case 'media_text': {
        const media = content.media || {};
        return <div key={key} className={`blog-block-columns media-${content.mediaPosition || 'left'}`}><figure className="blog-block-media"><BlogMedia media={media} fit={settings.mediaFit} /><PhotoCaption media={media} /></figure><Markdown text={content.text} /></div>;
      }
      case 'external_link': case 'link': return <div key={key} className="blog-block-meta">{content.heading && <p className="blog-block-meta__heading">{content.heading}</p>}<p><ArticleLink url={content.url}>{content.label || content.text || 'Open link'}</ArticleLink></p></div>;
      case 'outcome': return <section key={key} className="blog-block-meta">{content.heading && <h3>{content.heading}</h3>}<Markdown text={content.text} /></section>;
      case 'testimonial': {
        if (!String(content.quote || '').trim()) return null;
        return <div key={key} className="blog-block-meta">{content.heading && <p className="blog-block-meta__heading">{content.heading}</p>}<blockquote><p>{content.quote}</p>{(content.name || content.role) && <cite>{content.link ? <ArticleLink url={content.link}>{content.name || content.link}</ArticleLink> : content.name}{content.name && content.role ? ` · ${content.role}` : content.role}</cite>}</blockquote></div>;
      }
      case 'collaborator': case 'organisation': {
        if (!String(content.name || '').trim()) return null;
        return <div key={key} className="blog-block-meta">{content.heading && <p className="blog-block-meta__heading">{content.heading}</p>}<p>{content.url ? <ArticleLink url={content.url}>{content.name}</ArticleLink> : <strong>{content.name}</strong>}{(content.role || content.location) && ` · ${content.role || content.location}`}</p></div>;
      }
      case 'divider': return <hr key={key} className="block-divider" />;
      case 'spacer': {
        const raw = content.height;
        const height = raw === undefined || raw === null || raw === ''
          ? 48
          : Math.min(480, Math.max(0, Number(raw) || 0));
        if (height <= 0) return null;
        return <div key={key} className="blog-block-spacer" style={{ blockSize: `${height}px` }} aria-hidden="true" />;
      }
      default: return null;
    }
  })}</div>;
}
