import { supabase } from "../supabaseClient";
import { CATALOGUE_CACHE_TAGS, revalidateCatalogue } from "../catalogueCache";
import { requirePortfolioAdmin, uploadPortfolioImage as uploadMedia } from "../portfolio/services";
import { slugify, toSavePayload } from "../portfolio/schema";
import { labRowToDraft, toPublicLabAbout, validateLabDraft } from "./studioModel";

const revalidate = () => revalidateCatalogue(supabase, [CATALOGUE_CACHE_TAGS.lab, CATALOGUE_CACHE_TAGS.home]);

const throwError = (error) => {
  if (!error) return;
  if (String(error.message).includes("LAB_CONFLICT")) {
    const conflict = new Error("A newer Lab About draft was saved elsewhere. Reload the latest version.");
    conflict.code = "PORTFOLIO_CONFLICT";
    throw conflict;
  }
  throw error;
};

function mapProject(row, privateDraft) {
  const live = labRowToDraft(row);
  const { legacyMarkdown: _markdown, ...stored } = privateDraft?.document || {};
  const draft = privateDraft
    ? {
        ...live,
        ...stored,
        id: row.id,
        lockVersion: privateDraft.lock_version,
        lab: { ...live.lab, ...(stored.lab || {}), entryKey: row.entry_key || "" },
      }
    : live;
  const status = row.visible === false ? "archived" : row.about_published ? "published" : "draft";
  return {
    project: {
      ...row,
      slug: row.entry_key,
      status,
      content: draft,
      published_content: row.about_published ? live : null,
      published_at: row.about_published ? (row.about_updated_at || row.updated_at) : null,
    },
    draft,
  };
}

export async function listAdminProjects() {
  await requirePortfolioAdmin();
  const [rows, drafts] = await Promise.all([
    supabase.from("lab_catalogue_entries").select("*").order("sort_order", { ascending: true }),
    supabase.from("lab_about_drafts").select("*"),
  ]);
  throwError(rows.error);
  throwError(drafts.error);
  const privateById = new Map((drafts.data || []).map((row) => [row.project_id, row]));
  return (rows.data || []).map((row) => {
    const { project, draft } = mapProject(row, privateById.get(row.id));
    return {
      ...project,
      searchText: [row.destination_path, ...(draft.taxonomies || []).map((term) => term.label)].filter(Boolean).join(" "),
      draft: {
        title: draft.title,
        one_line_description: draft.oneLineDescription,
        cover_url: draft.coverUrl,
        cover_alt: draft.coverAlt,
        year_start: draft.yearStart,
        project_type: (draft.taxonomies || []).find((term) => term.groupType === "discipline")?.label || row.discipline || "Lab experiment",
        updated_at: privateById.get(row.id)?.updated_at || row.about_updated_at || row.updated_at,
      },
    };
  });
}

export async function loadAdminProject(projectId) {
  await requirePortfolioAdmin();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId);
  const { data: row, error } = await supabase
    .from("lab_catalogue_entries")
    .select("*")
    .eq(isUuid ? "id" : "entry_key", projectId)
    .maybeSingle();
  throwError(error);
  if (!row) throw new Error("Lab experiment not found.");
  const privateDraft = await supabase.from("lab_about_drafts").select("*").eq("project_id", row.id).maybeSingle();
  throwError(privateDraft.error);
  return { ...mapProject(row, privateDraft.data), history: [] };
}

export async function createPortfolioProject(title) {
  await requirePortfolioAdmin();
  const id = crypto.randomUUID();
  const entryKey = `${slugify(title) || "experiment"}-${id.slice(0, 8)}`;
  const { data: last, error: orderError } = await supabase
    .from("lab_catalogue_entries")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);
  throwError(orderError);
  const { error } = await supabase.from("lab_catalogue_entries").insert({
    id,
    entry_key: entryKey,
    title: title?.trim() || "Untitled experiment",
    description: "",
    destination_path: `/lab/${entryKey}`,
    destination_label: "Open experiment",
    surface: "cream",
    card_variant: "media",
    status_label: "Live",
    year_label: String(new Date().getFullYear()),
    visible: false,
    about_published: false,
    sort_order: Number(last?.[0]?.sort_order || 0) + 1,
  });
  throwError(error);
  return id;
}

export async function savePortfolioDraft(projectId, draft) {
  await requirePortfolioAdmin();
  const document = toSavePayload(draft);
  const { data, error } = await supabase.rpc("lab_save_editor_draft", {
    p_project_id: projectId,
    p_expected_version: Number(draft.lockVersion || 0),
    p_document: document,
  });
  throwError(error);
  return data;
}

export async function publishPortfolioProject(projectId, expectedVersion) {
  await requirePortfolioAdmin();
  const current = await loadAdminProject(projectId);
  if (expectedVersion !== undefined && current.draft.lockVersion !== expectedVersion) {
    throwError({ message: "LAB_CONFLICT" });
  }
  const issues = validateLabDraft(current.draft);
  if (issues.length) throw new Error(issues.join(" · "));
  const version = current.draft.lockVersion || await savePortfolioDraft(projectId, current.draft);
  const { error } = await supabase.rpc("lab_publish_editor_draft", {
    p_project_id: projectId,
    p_expected_version: version,
  });
  throwError(error);
  await revalidate();
}

export async function updatePortfolioProjectIdentity(projectId, patch) {
  await requirePortfolioAdmin();
  const { error } = await supabase.rpc("lab_update_editor_identity", {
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
  const { error } = await supabase.rpc("lab_catalogue_reorder", { p_entry_ids: ids });
  throwError(error);
  await revalidate();
}

export const uploadPortfolioImage = (project, file, metadata) => uploadMedia({
  ...project,
  // Lab media uses a stable independent folder and the shared media catalogue.
  // origin_project_id is a portfolio-only foreign key, so leave it unassigned.
  id: null,
  storage_folder: `lab-${project.id}`,
}, file, metadata);

export async function getPublishedLabAbout(slug) {
  if (!slug) return null;
  const { data: row, error } = await supabase
    .from("lab_catalogue_entries")
    .select("*")
    .eq("entry_key", slug)
    .eq("visible", true)
    .eq("about_published", true)
    .maybeSingle();
  if (error || !row) return null;
  return {
    ...toPublicLabAbout(labRowToDraft(row)),
    id: row.entry_key,
    slug: row.entry_key,
    entry: row,
  };
}

export async function getNextPublishedLabAbout(currentSlug) {
  const { data, error } = await supabase
    .from("lab_catalogue_entries")
    .select("entry_key,title,discipline,destination_path,about_published")
    .eq("visible", true)
    .order("sort_order", { ascending: true });
  if (error || !data?.length) return null;
  const index = data.findIndex((item) => item.entry_key === currentSlug);
  const next = index >= 0 ? data[(index + 1) % data.length] : data[0];
  if (!next || next.entry_key === currentSlug) return null;
  return {
    id: next.entry_key,
    slug: next.entry_key,
    title: next.title,
    category: next.discipline || "Lab experiment",
    href: next.about_published ? `/lab/${next.entry_key}/about` : next.destination_path,
  };
}
