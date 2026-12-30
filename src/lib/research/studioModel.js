import { createEmptyDraft, normalizeTaxonomyTerm, toPublicPortfolioProjection, validateBlock } from "../portfolio/schema.js";
import { researchPresentation } from "../researchPresentation.js";

export const researchTaxonomyGroups = [
  { groupType: "genre", label: "Genre", placeholder: "e.g. Photography, Artistic research…" },
  { groupType: "role", label: "Role", placeholder: "e.g. Artist-researcher, Photographer…" },
  { groupType: "theme", label: "Tags", placeholder: "e.g. Memory, Archives, Identity…" },
];

export function researchRowToDraft(row, { showOnHome = false } = {}) {
  const settings = row.editor_settings || {};
  const terms = [
    row.genre && normalizeTaxonomyTerm(row.genre, "genre"),
    row.role && normalizeTaxonomyTerm(row.role, "role"),
    ...(Array.isArray(row.tags) ? row.tags : []).map((tag) => normalizeTaxonomyTerm(tag, "theme")),
  ].filter(Boolean);
  return {
    ...createEmptyDraft(row.title || "Untitled research project"),
    yearStart: row.created_at ? new Date(row.created_at).getFullYear() : null,
    oneLineDescription: row.description || "",
    context: row.description || "",
    coverUrl: row.cover_image || "",
    coverAlt: row.gallery_images?.[0]?.alt || `${row.title || "Research project"} project cover`,
    outcomeHeading: "Research Outcome",
    outcomeText: row.outcome || "",
    taxonomies: terms,
    ...settings,
    id: row.id,
    lockVersion: 0,
    blocks: (Array.isArray(row.blocks) ? row.blocks : []).map((block, index) => ({
      ...block,
      id: block.id || `research-${row.id}-${index}`,
      blockType: block.blockType || block.type,
      content: block.content || {},
      settings: block.settings || {},
      visible: block.visible !== false,
    })),
    research: {
      featured: row.featured === true,
      showOnHome,
      accent: row.accent || "lime",
      experimentUrl: row.experiment_url || "",
    },
  };
}

// Both the unsaved preview and public route use this projection. Draft-only
// fields never become public, and legacy outcome pairs remain in their source.
export function toPublicResearchProject(draft = {}) {
  const { research = {}, lockVersion: _lock, legacyMarkdown: _markdown, ...document } = draft;
  const projected = toPublicPortfolioProjection(document);
  const presentation = researchPresentation(projected.blocks);
  const limited = Boolean(draft.workInProgress && draft.limitedPublic);
  return {
    ...projected,
    blocks: presentation.blocks,
    category: (projected.taxonomies || []).find((term) => term.groupType === "genre")?.label || "Research project",
    role: (projected.taxonomies || []).filter((term) => term.groupType === "role").map((term) => term.label).join(" · "),
    outcomeStatus: limited ? null : presentation.outcomeStatus || null,
    outcomeText: limited ? "" : presentation.outcomeText || projected.outcomeText || "",
    accent: research.accent || "lime",
    experimentUrl: research.experimentUrl || "",
    backHref: "/research",
    backLabel: "← All Research",
    isResearch: true,
  };
}

export function validateResearchDraft(draft) {
  const errors = [];
  if (!draft?.title?.trim()) errors.push("Project title is required");
  if (!draft?.oneLineDescription?.trim()) errors.push("Short description is required");
  if (!draft?.coverUrl?.trim()) errors.push("Cover image is required");
  (draft?.blocks || []).filter((block) => block.visible !== false).forEach((block, index) => {
    validateBlock(block).forEach((error) => errors.push(`Block ${index + 1}: ${error}`));
  });
  return errors;
}
