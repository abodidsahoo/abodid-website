import { createEmptyDraft, isVideoMediaUrl, normalizeTaxonomyTerm, toPublicPortfolioProjection, validateBlock } from "../portfolio/schema.js";

export const LAB_SURFACES = ["pink", "blue", "yellow", "cream", "lime"];

export const labTaxonomyGroups = [
  { groupType: "discipline", label: "Discipline", placeholder: "e.g. Creative coding, Visual attention…" },
  { groupType: "role", label: "Role", placeholder: "e.g. Concept, Interaction Design…" },
  { groupType: "theme", label: "Tags", placeholder: "e.g. Spatial UI, Web Audio…" },
];

const splitTerms = (value, groupType) => String(value || "")
  .split(/\s*[·•,]\s*/)
  .map((item) => item.trim())
  .filter(Boolean)
  .map((label) => normalizeTaxonomyTerm(label, groupType))
  .filter(Boolean);

const INTERNAL_ROUTE_PATTERN = /^\/[A-Za-z0-9][A-Za-z0-9/_-]*$/;

export function labAboutPath(entryKey = "") {
  const clean = String(entryKey || "").trim().replace(/^\/+|\/+$/g, "");
  return clean ? `/lab/${clean}/about` : "/lab";
}

export function labRowToDraft(row = {}) {
  const settings = row.editor_settings || {};
  const terms = [
    ...splitTerms(row.discipline, "discipline"),
    ...splitTerms(row.role, "role"),
    ...(Array.isArray(settings.taxonomies) ? settings.taxonomies : []).filter((term) => term?.groupType === "theme"),
  ];
  const parsedYear = Number.parseInt(String(row.year_label || ""), 10);
  const yearStart = Number.isFinite(parsedYear) ? parsedYear : null;
  const coverUrl = row.thumbnail_url || row.video_url || "";
  return {
    ...createEmptyDraft(row.title || "Untitled experiment"),
    yearStart,
    oneLineDescription: row.description || "",
    context: row.description || "",
    coverUrl,
    coverAlt: row.thumbnail_alt || `${row.title || "Lab experiment"} preview`,
    outcomeHeading: "Outcome",
    outcomeText: row.outcome || "",
    taxonomies: terms,
    ...settings,
    id: row.id,
    lockVersion: 0,
    blocks: (Array.isArray(row.blocks) ? row.blocks : []).map((block, index) => ({
      ...block,
      id: block.id || `lab-${row.id}-${index}`,
      blockType: block.blockType || block.type,
      content: block.content || {},
      settings: block.settings || {},
      visible: block.visible !== false,
    })),
    lab: {
      destinationPath: row.destination_path || `/lab/${row.entry_key || ""}`,
      destinationLabel: row.destination_label || "Open experiment",
      statusLabel: row.status_label || "Live",
      surface: LAB_SURFACES.includes(row.surface) ? row.surface : "cream",
      cardVariant: row.card_variant === "vault-tags" ? "vault-tags" : "media",
      videoUrl: row.video_url || (isVideoMediaUrl(coverUrl) ? coverUrl : ""),
      previewHeading: row.preview_heading || "",
      previewCta: row.preview_cta || "",
      visible: row.visible !== false,
      ...(settings.lab || {}),
      entryKey: row.entry_key || "",
    },
  };
}

// Shared projection for both the unsaved editor preview and the live /lab/<slug>/about route.
export function toPublicLabAbout(draft = {}) {
  const { lab = {}, lockVersion: _lock, legacyMarkdown: _markdown, ...document } = draft;
  const projected = toPublicPortfolioProjection(document);
  const limited = Boolean(draft.workInProgress && draft.limitedPublic);
  const discipline = (projected.taxonomies || [])
    .filter((term) => term.groupType === "discipline")
    .map((term) => term.label)
    .join(" · ");
  const role = (projected.taxonomies || [])
    .filter((term) => term.groupType === "role")
    .map((term) => term.label)
    .join(" · ");

  return {
    ...projected,
    category: discipline || "Lab experiment",
    role,
    outcomeHeading: projected.outcomeHeading || "Outcome",
    outcomeText: limited ? "" : projected.outcomeText || "",
    outcomeStatus: limited ? null : lab.statusLabel || null,
    experimentUrl: lab.destinationPath || "",
    liveLabel: lab.destinationLabel || "Open experiment",
    accent: lab.surface === "blue" ? "pink" : lab.surface || "yellow",
    backHref: "/lab",
    backLabel: "← All Experiments",
    isLabAbout: true,
  };
}

export function validateLabDraft(draft) {
  const errors = [];
  if (!draft?.title?.trim()) errors.push("Experiment title is required");
  if (!draft?.oneLineDescription?.trim()) errors.push("Card description is required");
  const destination = String(draft?.lab?.destinationPath || "").trim();
  if (!INTERNAL_ROUTE_PATTERN.test(destination)) {
    errors.push("Live experiment route must be a safe internal path starting with /");
  }
  const cardVariant = draft?.lab?.cardVariant || "media";
  if (cardVariant === "media" && !draft?.coverUrl?.trim()) {
    errors.push("Cover media is required");
  }
  (draft?.blocks || []).filter((block) => block.visible !== false).forEach((block, index) => {
    validateBlock(block).forEach((error) => errors.push(`Block ${index + 1}: ${error}`));
  });
  return errors;
}
