import React from "react";
import BlogBlockRenderer, { BlogMedia } from "./BlogBlockRenderer";
import PhotoCaption from "../PhotoCaption";
import ShareButtons from "../ShareButtons";
import UiIcon from "../ui/UiIcon";
import { AMAZON_DISCLOSURE_TEXT, blocksContainAffiliateLinks, renderMarkdownWithAffiliate } from "../../lib/affiliate/amazon";
import "../../styles/blog-post.css";

export default function BlogArticle({ post, relatedPost, nextPost, shareUrl, preview = false }) {
  const hasAuthoredBlocks = Array.isArray(post.blocks) && post.blocks.length > 0;
  const blocks = hasAuthoredBlocks ? post.blocks.filter((block) => block.visible !== false) : [];
  const legacy = hasAuthoredBlocks ? null : renderMarkdownWithAffiliate(post.content || "");
  const hasAffiliate = hasAuthoredBlocks ? blocksContainAffiliateLinks(blocks) : legacy?.hasAffiliateLinks;
  const date = post.published_at || post.created_at;
  const validDate = date && !Number.isNaN(new Date(date).getTime());
  const category = Array.isArray(post.category) ? post.category[0] : post.category;
  return <main className="blog-post-page">
    <article className="blog-post-document" aria-labelledby="post-title">
      <div className="blog-post-inner">
        <header className="blog-post-header">
          <div className="blog-post-meta-bar">
            <span className="blog-post-tag">{category || "Blog"}</span>
            <span className="blog-post-date">{validDate ? new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "Unpublished draft"}</span>
          </div>
          <h1 id="post-title" className="blog-post-title">{post.title}</h1>
          {post.excerpt && <p className="blog-post-excerpt">{post.excerpt}</p>}
        </header>
        {post.cover_image && <figure className="blog-cover-figure">
          <div className="blog-cover-image-container">
            <BlogMedia media={{ ...post.cover_media, url: post.cover_image, alt: post.cover_alt ?? post.title }} eager />
          </div>
          <PhotoCaption media={post.cover_media} />
        </figure>}
        <section className="blog-post-content" aria-label={`Article content: ${post.title}`}>
          {hasAffiliate && <aside className="affiliate-disclosure" role="note" aria-label="Affiliate disclosure" data-affiliate-disclosure><p>{AMAZON_DISCLOSURE_TEXT}</p></aside>}
          <div className="blog-post-real-content" id="blog-post-real-content">
            {hasAuthoredBlocks ? <BlogBlockRenderer blocks={blocks} /> : <div className="prose" dangerouslySetInnerHTML={{ __html: legacy.html }} />}
          </div>
          <div className="blog-post-utility-row">
            <a href="/blog" className="blog-back-pill" data-astro-prefetch="hover"><UiIcon name="arrow-left" /><span>Back to Blog</span></a>
            {!preview && <ShareButtons title={post.title} url={shareUrl} />}
          </div>
          {relatedPost && <div className="blog-related-section">
            <span className="blog-related-label">Recommended Further Reading</span>
            <a href={relatedPost.href} className="blog-related-card" data-destination-title={relatedPost.title} data-astro-prefetch="viewport">
              <div className="blog-related-image-wrapper">{relatedPost.image
                ? <img src={relatedPost.image} alt={relatedPost.title} className="blog-related-image" loading="lazy" />
                : <div className="blog-related-image-placeholder"><span>{relatedPost.category || "Essay"}</span></div>}
              </div>
              <div className="blog-related-content">
                <div className="blog-related-meta"><span className="blog-related-tag">{Array.isArray(relatedPost.category) ? relatedPost.category[0] : relatedPost.category}</span><span className="blog-related-date">{relatedPost.date}</span></div>
                <h3 className="blog-related-title">{relatedPost.title}</h3>
                {(relatedPost.excerpt || relatedPost.description) && <p className="blog-related-excerpt">{relatedPost.excerpt || relatedPost.description}</p>}
                <div className="blog-related-action"><span>Read Article</span><UiIcon name="arrow-right" className="arrow" /></div>
              </div>
            </a>
          </div>}
          <nav className="blog-post-nav" aria-label="Article navigation">
            <a href="/blog" className="blog-nav-link blog-nav-link--back" data-astro-prefetch="hover"><UiIcon name="arrow-left" /><span>Back to Index</span></a>
            {nextPost && <a href={nextPost.href} className="blog-nav-link blog-nav-link--next" data-astro-prefetch="hover"><span>Next Article</span><UiIcon name="arrow-right" /></a>}
          </nav>
        </section>
      </div>
    </article>
  </main>;
}
