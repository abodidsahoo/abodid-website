import { supabase } from "../supabaseClient";
import { CATALOGUE_CACHE_TAGS, revalidateCatalogue } from "../catalogueCache";
import { compileBlocksToMarkdown } from "./blocks";
import { requirePortfolioAdmin, uploadPortfolioImage as uploadMedia } from "../portfolio/services";
import { slugify, toSavePayload } from "../portfolio/schema";
import { blogRowToDraft, validateBlogDraft } from "./studioModel";

const revalidate = async () => {
  await revalidateCatalogue(supabase, [CATALOGUE_CACHE_TAGS.blog, CATALOGUE_CACHE_TAGS.home]);
  try {
    const update = { timestamp: Date.now() };
    window.localStorage.setItem("blog-public-update", JSON.stringify(update));
    if ("BroadcastChannel" in window) {
      const channel = new BroadcastChannel("blog-public-update");
      channel.postMessage(update);
      channel.close();
    }
  } catch {}
};
const throwError = (error) => {
  if (!error) return;
  if (String(error.message).includes("BLOG_CONFLICT")) {
    const conflict = new Error("A newer blog draft was saved elsewhere. Reload the latest version.");
    conflict.code = "PORTFOLIO_CONFLICT";
    throw conflict;
  }
  throw error;
};

function mapProject(row, privateDraft) {
  const live = blogRowToDraft(row);
  const { legacyMarkdown: _markdown, ...stored } = privateDraft?.document || {};
  const draft = privateDraft ? { ...live, ...stored, id: row.id, lockVersion: privateDraft.lock_version } : live;
  const archived = row.archived || row.category?.includes("archived");
  return { project: { ...row, status: archived ? "archived" : row.published ? "published" : "draft", content: draft, published_content: row.published ? live : null }, draft };
}

export async function listAdminProjects() {
  await requirePortfolioAdmin();
  const [rows, drafts] = await Promise.all([
    supabase.from("blog").select("*").order("sort_order", { ascending: true, nullsFirst: false }).order("published_at", { ascending: false }),
    supabase.from("blog_project_drafts").select("*"),
  ]);
  throwError(rows.error);
  throwError(drafts.error);
  const privateById = new Map((drafts.data || []).map((row) => [row.project_id, row]));
  return (rows.data || []).map((row) => {
    const { project, draft } = mapProject(row, privateById.get(row.id));
    return {
      ...project,
      searchText: (draft.taxonomies || []).map((term) => term.label).join(" "),
      draft: {
        title: draft.title,
        one_line_description: draft.oneLineDescription,
        cover_url: draft.coverUrl,
        cover_alt: draft.coverAlt,
        year_start: draft.yearStart,
        project_type: (draft.taxonomies || []).find((term) => term.groupType === "category")?.label || "Article",
        updated_at: privateById.get(row.id)?.updated_at || row.updated_at || row.published_at,
      },
    };
  });
}

export async function loadAdminProject(projectId) {
  await requirePortfolioAdmin();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId);
  const { data: row, error } = await supabase.from("blog").select("*").eq(isUuid ? "id" : "slug", projectId).maybeSingle();
  throwError(error);
  if (!row) throw new Error("Blog project not found.");
  const privateDraft = await supabase.from("blog_project_drafts").select("*").eq("project_id", row.id).maybeSingle();
  throwError(privateDraft.error);
  return { ...mapProject(row, privateDraft.data), history: [] };
}

export async function createPortfolioProject(title) {
  await requirePortfolioAdmin();
  const id = crypto.randomUUID();
  const { data: last, error: orderError } = await supabase.from("blog").select("sort_order").order("sort_order", { ascending: false, nullsFirst: false }).limit(1);
  throwError(orderError);
  const { error } = await supabase.from("blog").insert({
    id,
    title: title?.trim() || "Untitled post",
    slug: `${slugify(title) || "post"}-${id.slice(0, 8)}`,
    published: false,
    archived: false,
    updated_at: new Date().toISOString(),
    sort_order: Number(last?.[0]?.sort_order || 0) + 1,
  });
  throwError(error);
  return id;
}

export async function savePortfolioDraft(projectId, draft) {
  await requirePortfolioAdmin();
  const document = toSavePayload(draft);
  const { data, error } = await supabase.rpc("blog_save_editor_draft", {
    p_project_id: projectId,
    p_expected_version: Number(draft.lockVersion || 0),
    p_document: { ...document, legacyMarkdown: compileBlocksToMarkdown(document.blocks.filter((block) => block.visible !== false)) },
  });
  throwError(error);
  return data;
}

export async function publishPortfolioProject(projectId, expectedVersion) {
  await requirePortfolioAdmin();
  const current = await loadAdminProject(projectId);
  if (expectedVersion !== undefined && current.draft.lockVersion !== expectedVersion) {
    throwError({ message: "BLOG_CONFLICT" });
  }
  const issues = validateBlogDraft(current.draft);
  if (issues.length) throw new Error(issues.join(" · "));
  const version = current.draft.lockVersion || await savePortfolioDraft(projectId, current.draft);
  const { error } = await supabase.rpc("blog_publish_editor_draft", { p_project_id: projectId, p_expected_version: version });
  throwError(error);
  await revalidate();
}

export async function updatePortfolioProjectIdentity(projectId, patch) {
  await requirePortfolioAdmin();
  const { error } = await supabase.rpc("blog_update_editor_identity", {
    p_project_id: projectId,
    p_slug: patch.slug === undefined ? null : slugify(patch.slug),
    p_status: patch.status || null,
  });
  throwError(error);
  await revalidate();
}

export const archivePortfolioProject = (projectId) => updatePortfolioProjectIdentity(projectId, { status: "archived" });

export async function reorderPortfolioProjects(ids) {
  await requirePortfolioAdmin();
  const { error } = await supabase.rpc("blog_reorder_projects", { p_project_ids: ids });
  throwError(error);
  await revalidate();
}

export const uploadPortfolioImage = (project, file, metadata) => uploadMedia({
  ...project,
  // Blog media uses a stable independent folder and the shared media catalogue.
  // origin_project_id is a portfolio-only foreign key, so leave it unassigned.
  id: null,
  storage_folder: `blog-${project.id}`,
}, file, metadata);
