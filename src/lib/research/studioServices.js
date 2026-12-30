import { supabase } from "../supabaseClient";
import { CATALOGUE_CACHE_TAGS, revalidateCatalogue } from "../catalogueCache";
import { compileBlocksToMarkdown, convertMarkdownToBlocks } from "../blogAdmin";
import { requirePortfolioAdmin, uploadPortfolioImage as uploadMedia } from "../portfolio/services";
import { slugify, toSavePayload } from "../portfolio/schema";
import { researchRowToDraft, validateResearchDraft } from "./studioModel";

const revalidate = () => revalidateCatalogue(supabase, [CATALOGUE_CACHE_TAGS.research, CATALOGUE_CACHE_TAGS.home]);
const throwError = (error) => {
  if (!error) return;
  if (String(error.message).includes("RESEARCH_CONFLICT")) {
    const conflict = new Error("A newer research draft was saved elsewhere. Reload the latest version.");
    conflict.code = "PORTFOLIO_CONFLICT";
    throw conflict;
  }
  throw error;
};

function mapProject(row, privateDraft, homeSlugs) {
  const live = researchRowToDraft(row, { showOnHome: homeSlugs.has(row.slug) });
  if (!live.blocks.length && row.content?.trim()) live.blocks = convertMarkdownToBlocks(row.content);
  const { legacyMarkdown: _markdown, ...stored } = privateDraft?.document || {};
  const draft = privateDraft ? { ...live, ...stored, id: row.id, lockVersion: privateDraft.lock_version } : live;
  const status = row.visible === false ? "archived" : row.published ? (live.workInProgress ? "wip" : "published") : "draft";
  return {
    project: {
      ...row,
      status,
      content: draft,
      published_content: row.published ? live : null,
      published_at: row.published ? row.updated_at : null,
    },
    draft,
  };
}

async function homeSlugs() {
  const { data, error } = await supabase.from("featured_projects").select("slug").eq("section", "research").eq("show_on_home", true).eq("visible", true);
  throwError(error);
  return new Set((data || []).map((row) => row.slug));
}

export async function listAdminProjects() {
  await requirePortfolioAdmin();
  const [rows, drafts, home] = await Promise.all([
    supabase.from("research").select("*").order("sort_order", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }),
    supabase.from("research_project_drafts").select("*"),
    homeSlugs(),
  ]);
  throwError(rows.error);
  throwError(drafts.error);
  const privateById = new Map((drafts.data || []).map((row) => [row.project_id, row]));
  return (rows.data || []).map((row) => {
    const { project, draft } = mapProject(row, privateById.get(row.id), home);
    return {
      ...project,
      searchText: (draft.taxonomies || []).map((term) => term.label).join(" "),
      draft: {
        title: draft.title,
        one_line_description: draft.oneLineDescription,
        cover_url: draft.coverUrl,
        cover_alt: draft.coverAlt,
        year_start: draft.yearStart,
        project_type: (draft.taxonomies || []).find((term) => term.groupType === "genre")?.label || "Research project",
        updated_at: privateById.get(row.id)?.updated_at || row.updated_at,
      },
    };
  });
}

export async function loadAdminProject(projectId) {
  await requirePortfolioAdmin();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(projectId);
  const { data: row, error } = await supabase.from("research").select("*").eq(isUuid ? "id" : "slug", projectId).maybeSingle();
  throwError(error);
  if (!row) throw new Error("Research project not found.");
  const [privateDraft, home] = await Promise.all([
    supabase.from("research_project_drafts").select("*").eq("project_id", row.id).maybeSingle(),
    homeSlugs(),
  ]);
  throwError(privateDraft.error);
  return { ...mapProject(row, privateDraft.data, home), history: [] };
}

export async function createPortfolioProject(title) {
  await requirePortfolioAdmin();
  const id = crypto.randomUUID();
  const { data: last, error: orderError } = await supabase.from("research").select("sort_order").order("sort_order", { ascending: false, nullsFirst: false }).limit(1);
  throwError(orderError);
  const { error } = await supabase.from("research").insert({
    id,
    title: title?.trim() || "Untitled research project",
    slug: `${slugify(title) || "research-project"}-${id.slice(0, 8)}`,
    published: false,
    visible: true,
    featured: false,
    sort_order: Number(last?.[0]?.sort_order || 0) + 1,
  });
  throwError(error);
  return id;
}

export async function savePortfolioDraft(projectId, draft) {
  await requirePortfolioAdmin();
  const document = toSavePayload(draft);
  const { data, error } = await supabase.rpc("research_save_editor_draft", {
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
    throwError({ message: "RESEARCH_CONFLICT" });
  }
  const issues = validateResearchDraft(current.draft);
  if (issues.length) throw new Error(issues.join(" · "));
  const version = current.draft.lockVersion || await savePortfolioDraft(projectId, current.draft);
  const { error } = await supabase.rpc("research_publish_editor_draft", { p_project_id: projectId, p_expected_version: version });
  throwError(error);
  await revalidate();
}

export async function updatePortfolioProjectIdentity(projectId, patch) {
  await requirePortfolioAdmin();
  const { error } = await supabase.rpc("research_update_editor_identity", {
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
  const { error } = await supabase.rpc("research_reorder_projects", { p_project_ids: ids });
  throwError(error);
  await revalidate();
}

export const uploadPortfolioImage = (project, file, metadata) => uploadMedia({
  ...project,
  // Research media uses a stable independent folder and the shared media catalogue.
  // origin_project_id is a portfolio-only foreign key, so leave it unassigned.
  id: null,
  storage_folder: `research-${project.id}`,
}, file, metadata);
