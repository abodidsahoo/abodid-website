import { getPostBySlug, getNextPost, getRelatedPost } from "../../lib/api";
import { renderMarkdownWithAffiliate } from "../../lib/affiliate/amazon";
import { blogRowToDraft, toPublicBlogPost } from "../../lib/blog/studioModel";
import { CATALOGUE_CACHE_TAGS } from "../../lib/catalogueCache";
import { renderBlocksToHtml } from "../../lib/blogBlockRenderer.js";

export const prerender = false;

export async function GET({ request }: { request: Request }) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug");

  if (!slug) {
    return new Response(JSON.stringify({ error: "Missing slug parameter" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const row = await getPostBySlug(slug);
    const post = row ? { ...row, ...toPublicBlogPost(blogRowToDraft(row)) } : null;

    if (!post) {
      return new Response(JSON.stringify({ error: "Post not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const hasBlocks = Array.isArray(post.blocks) && post.blocks.length > 0;
    const contentHtml = hasBlocks
      ? renderBlocksToHtml(post.blocks)
      : renderMarkdownWithAffiliate(post.content || "").html;

    const primaryCategory = post?.category
      ? Array.isArray(post.category)
        ? post.category[0]
        : post.category
      : null;

    const [nextPost, relatedPost] = await Promise.all([
      getNextPost(slug),
      getRelatedPost(slug, primaryCategory),
    ]);

    return new Response(
      JSON.stringify({
        post,
        hasBlocks,
        contentHtml,
        nextPost,
        relatedPost,
      }),
      {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=60, s-maxage=31536000, stale-while-revalidate=31536000",
          "Vercel-Cache-Tag": CATALOGUE_CACHE_TAGS.blog,
          "Vercel-CDN-Cache-Control": "s-maxage=31536000, stale-while-revalidate=31536000",
        },
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: "Failed to fetch post", details: String(error) }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
