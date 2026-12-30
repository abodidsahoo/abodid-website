import * as services from "../../../lib/blog/studioServices";
import { blogTaxonomyGroups, toPublicBlogPost, validateBlogDraft } from "../../../lib/blog/studioModel";
import BlogPublishingFields from "./BlogPublishingFields";

export const blogStudio = {
  title: "Blog posts",
  singularLabel: "article",
  titleLabel: "Post title",
  descriptionLabel: "Excerpt / abstract",
  identityLabel: "Article identity",
  typeLabel: "Category",
  createLabel: "New post",
  untitledLabel: "Untitled post",
  publicLabel: "blog",
  listHref: "/admin/dashboard?section=blog",
  editorBase: "/admin/blog",
  publicBase: "/blog",
  previewHref: "/admin/blog/preview",
  projectMetadata: false,
  statusTabs: [
    { id: "all", label: "All" }, { id: "published", label: "Published" },
    { id: "draft", label: "Drafts" }, { id: "archived", label: "Archived" },
  ],
  sortOptions: [
    { id: "manual", label: "Manual order" }, { id: "updated", label: "Recently updated" }, { id: "title", label: "Title A–Z" },
  ],
  services,
  toPublic: toPublicBlogPost,
  validate: validateBlogDraft,
  taxonomyGroups: blogTaxonomyGroups,
  DetailsFields: BlogPublishingFields,
  announceOrder(ids) {
    try {
      window.localStorage.setItem("blog-public-order", JSON.stringify({ ids, updatedAt: Date.now() }));
      if ("BroadcastChannel" in window) {
        const channel = new BroadcastChannel("blog-public-order");
        channel.postMessage({ ids });
        channel.close();
      }
    } catch {}
  },
};
