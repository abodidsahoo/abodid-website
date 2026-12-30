import { maxUploadBytes, normalizeUploadContentType } from "../media/uploadPolicy";
import { photoDetails } from "../media/photoCaption";
import { supabase } from "../supabaseClient";
import { normalizeCaseStudyConfig, slugify, toSavePayload } from "./schema";

const cleanArray = (value) => Array.isArray(value) ? value : [];

const mapTaxonomy = (term = {}) => ({
  id: term.id,
  groupType: term.groupType || term.group_type || "theme",
  label: term.label || "",
  slug: term.slug || slugify(term.label || ""),
});

const mapOrganisation = (item = {}) => ({
  id: item.id || item.organisation_id || item.organisation?.id,
  name: item.name || item.organisation?.name || "",
  slug: item.slug || item.organisation?.slug || slugify(item.name || item.organisation?.name || ""),
  url: item.url || item.organisation?.url || "",
  relationshipLabel: item.relationshipLabel || item.relationship_label || "",
  displayOrder: item.displayOrder ?? item.display_order ?? 0,
});

const mapCollaborator = (item = {}) => ({
  id: item.id || item.collaborator_id || item.collaborator?.id,
  name: item.name || item.collaborator?.name || "",
  roleLabel: item.roleLabel || item.role_label || "",
  primaryUrl: item.primaryUrl || item.primary_url || item.collaborator?.primary_url || "",
  secondaryUrl: item.secondaryUrl || item.secondary_url || item.collaborator?.secondary_url || "",
  organisation: item.organisation || item.collaborator?.organisation || "",
  displayOrder: item.displayOrder ?? item.display_order ?? 0,
});

const mapLink = (item = {}) => ({
  id: item.id,
  linkType: item.linkType || item.link_type || "external",
  label: item.label || "",
  url: item.url || "",
  displayOrder: item.displayOrder ?? item.display_order ?? 0,
});

const mapBlock = (block = {}) => {
  const storedType = block.blockType || block.block_type;
  const storedSettings = block.settings || block.settings_jsonb || {};
  const legacyLightbox = storedType === "image_gallery";
  const isMultiImage = legacyLightbox || storedType === "image_grid";
  const { lightbox: legacyLightboxSetting, imageSize: _legacyImageSize, ...normalizedSettings } = storedSettings;
  const rawDisplayMode = storedSettings.displayMode || (legacyLightbox || legacyLightboxSetting ? "lightbox" : "grid");
  const displayMode = rawDisplayMode === "lightbox" ? "lightbox" : "grid";
  return {
    id: block.id,
    blockType: legacyLightbox ? "image_grid" : storedType,
    content: block.content || block.content_jsonb || {},
    settings: isMultiImage
      ? { ...normalizedSettings, columns: Number(storedSettings.columns) || 2, displayMode }
      : storedSettings,
    visible: block.visible !== false,
    position: block.position || 0,
  };
};

const hydrateMediaValue = (value, manifests) => {
  if (!value || typeof value !== "object") return value;
  const manifest = manifests.get(value.id || value.assetId);
  if (!manifest) return value;
  const isDecorative = value.decorative === true;
  const localAlt = typeof value.alt === "string" ? value.alt.trim() : "";
  const defaultAlt = typeof manifest.alt === "string" ? manifest.alt.trim() : "";
  const resolvedAlt = isDecorative ? "" : (localAlt || defaultAlt);
  return {
    ...manifest,
    ...value,
    id: manifest.id,
    url: manifest.url || value.url,
    originalUrl: manifest.originalUrl || manifest.url || value.originalUrl || value.url,
    storagePath: manifest.storagePath || value.storagePath,
    variants: manifest.variants || value.variants || {},
    processingStatus: manifest.processingStatus || value.processingStatus,
    alt: resolvedAlt,
    defaultAlt,
    decorative: isDecorative,
  };
};

const hydrateBlock = (block, manifests) => {
  const mapped = mapBlock(block);
  const media = mapped.content?.media;
  if (!media) return mapped;
  return {
    ...mapped,
    content: {
      ...mapped.content,
      media: Array.isArray(media)
        ? media.map((item) => hydrateMediaValue(item, manifests))
        : hydrateMediaValue(media, manifests),
    },
  };
};

const appendLegacyLinksAsBlocks = (blocks = [], rawLinks = []) => {
  const links = cleanArray(rawLinks).map(mapLink).filter((link) => link.label || link.url);
  if (!links.length) return blocks;
  const keyFor = (label, url) => `${String(label || "").trim().toLowerCase()}\u0000${String(url || "").trim().toLowerCase()}`;
  const existing = new Set(blocks.flatMap((block) => {
    if (block.blockType === "external_link") return [keyFor(block.content?.label, block.content?.url)];
    if (block.blockType === "link") return [keyFor(block.content?.text, block.content?.url)];
    return [];
  }));
  const lastPosition = blocks.reduce((highest, block) => Math.max(highest, Number(block.position) || 0), -1);
  const migrated = links.filter((link) => {
    const key = keyFor(link.label, link.url);
    if (existing.has(key)) return false;
    existing.add(key);
    return true;
  }).map((link, index) => ({
    id: `legacy-external-link-${link.id || index + 1}`,
    blockType: "external_link",
    content: { label: link.label, url: link.url },
    settings: { width: "standard", alignment: "left", spacing: "compact" },
    visible: true,
    position: lastPosition + index + 1,
  }));
  return [...blocks, ...migrated];
};

const addMediaId = (ids, item) => {
  const id = item?.id || item?.assetId;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id || "")) {
    ids.add(id);
  }
};

const collectDocumentMediaIds = (document = {}) => {
  const ids = new Set();
  addMediaId(ids, document.coverMedia);
  addMediaId(ids, document.socialImageMedia);
  cleanArray(document.blocks).forEach((block) => {
    const media = block?.content?.media;
    const items = Array.isArray(media) ? media : media ? [media] : [];
    items.forEach((item) => addMediaId(ids, item));
  });
  return ids;
};

const mapStoredProjectDocument = (document = {}, project = {}, mediaManifests = new Map()) => {
  const blocks = appendLegacyLinksAsBlocks(
    cleanArray(document.blocks).map((block) => hydrateBlock(block, mediaManifests)),
    document.links,
  );
  return {
    id: project.id || null,
    lockVersion: project.lock_version ?? 0,
    revisionNumber: (project.published_version ?? 0) + 1,
    title: document.title || project.title || "Untitled project",
    oneLineDescription: document.oneLineDescription || "",
    context: document.context || "",
    specificContribution: document.specificContribution || "",
    yearStart: document.yearStart ?? null,
    yearEnd: document.yearEnd ?? null,
    location: document.location || "",
    duration: document.duration || "",
    outcomeHeading: document.outcomeHeading || "",
    outcomeText: document.outcomeText || "",
    workInProgress: document.workInProgress === true,
    limitedPublic: document.limitedPublic === true,
    coverUrl: document.coverUrl || "",
    coverMedia: document.coverMedia ? hydrateMediaValue(document.coverMedia, mediaManifests) : null,
    coverAlt: document.coverAlt || "",
    coverFocalX: document.coverFocalX ?? 50,
    coverFocalY: document.coverFocalY ?? 50,
    seoTitle: document.seoTitle || "",
    metaDescription: document.metaDescription || "",
    socialImageUrl: document.socialImageUrl || "",
    socialImageMedia: document.socialImageMedia ? hydrateMediaValue(document.socialImageMedia, mediaManifests) : null,
    searchVisible: document.searchVisible !== false,
    layoutStyle: document.layoutStyle || 2,
    caseStudyConfig: normalizeCaseStudyConfig(document.caseStudyConfig),
    blocks,
    taxonomies: cleanArray(document.taxonomies).map(mapTaxonomy),
    organisations: cleanArray(document.organisations).map(mapOrganisation),
    collaborators: cleanArray(document.collaborators).map(mapCollaborator),
    links: [],
  };
};

const mapBackupHistory = (backup = {}) => ({
  id: backup.id,
  revision_number: backup.version_number,
  title: backup.title,
  state: "published",
  published_at: backup.created_at,
  created_at: backup.created_at,
});

export function mapPublicProject(row = {}) {
  const mediaManifests = new Map(cleanArray(row.media_assets).filter(Boolean).map((asset) => [asset.id, asset]));
  if (row.cover_media?.id) mediaManifests.set(row.cover_media.id, row.cover_media);
  if (row.social_image_media?.id) mediaManifests.set(row.social_image_media.id, row.social_image_media);
  const blocks = appendLegacyLinksAsBlocks(
    cleanArray(row.blocks).map((block) => hydrateBlock(block, mediaManifests)).sort((a, b) => a.position - b.position),
    row.links,
  );
  return {
    id: row.project_id || row.id,
    slug: row.slug,
    status: row.status,
    featuredOrder: row.featured_order ?? row.featuredOrder ?? 0,
    title: row.title || "Untitled project",
    oneLineDescription: row.one_line_description || row.oneLineDescription || "",
    context: row.context || "",
    specificContribution: row.specific_contribution || row.specificContribution || "",
    yearStart: row.year_start ?? row.yearStart ?? null,
    yearEnd: row.year_end ?? row.yearEnd ?? null,
    location: row.location || "",
    duration: row.duration || "",
    outcomeHeading: row.outcome_heading || row.outcomeHeading || "",
    outcomeText: row.outcome_text || row.outcomeText || "",
    workInProgress: row.work_in_progress ?? row.workInProgress ?? false,
    limitedPublic: row.limited_public ?? row.limitedPublic ?? false,
    coverUrl: row.cover_url || row.coverUrl || "",
    coverMedia: row.cover_media ? hydrateMediaValue(row.cover_media, mediaManifests) : null,
    coverAlt: row.cover_alt || row.coverAlt || "",
    coverFocalX: row.cover_focal_x ?? row.coverFocalX ?? 50,
    coverFocalY: row.cover_focal_y ?? row.coverFocalY ?? 50,
    seoTitle: row.seo_title || row.seoTitle || "",
    metaDescription: row.meta_description || row.metaDescription || "",
    socialImageUrl: row.social_image_url || row.socialImageUrl || "",
    socialImageMedia: row.social_image_media ? hydrateMediaValue(row.social_image_media, mediaManifests) : null,
    searchVisible: row.search_visible ?? row.searchVisible ?? true,
    layoutStyle: row.layout_style ?? row.layoutStyle ?? 2,
    caseStudyConfig: normalizeCaseStudyConfig(row.case_study_config || row.caseStudyConfig),
    revisionNumber: row.revision_number || row.revisionNumber || 1,
    taxonomies: cleanArray(row.taxonomies).map(mapTaxonomy),
    organisations: cleanArray(row.organisations).map(mapOrganisation),
    collaborators: cleanArray(row.collaborators).map(mapCollaborator),
    links: [],
    blocks,
  };
}

export async function getPublishedPortfolioIndex() {
  const { data, error } = await supabase
    .from("portfolio_public_index")
    .select("*")
    .order("featured_order", { ascending: true });

  if (error) {
    console.error("Portfolio index failed:", error.message);
    return [];
  }
  return (data || []).map(mapPublicProject);
}

export async function getPublishedLabProjects() {
  const { data, error } = await supabase
    .from("portfolio_public_projects")
    .select("*")
    .order("featured_order", { ascending: true });

  if (error) {
    console.error("Lab project index failed:", error.message);
    return [];
  }

  return (data || [])
    .map(mapPublicProject)
    .filter((project) => cleanArray(project.taxonomies).some((term) => {
      const label = String(term.label || "").trim().toLowerCase();
      const slug = String(term.slug || "").trim().toLowerCase();
      return label === "lab" || slug === "lab";
    }));
}

export async function getPublishedPortfolioProject(slug) {
  const { data, error } = await supabase
    .from("portfolio_public_projects")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (error) console.error(`Portfolio project ${slug} failed:`, error.message);
  if (data) return mapPublicProject(data);
  return null;
}

export async function getPortfolioSlugRedirect(slug) {
  const { data, error } = await supabase
    .from("portfolio_public_redirects")
    .select("slug")
    .eq("old_slug", slug)
    .maybeSingle();
  if (error) return null;
  return data?.slug || null;
}

export async function requirePortfolioAdmin() {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) throw new Error("ADMIN_AUTH_REQUIRED");
  const { data: profile, error } = await supabase.from("profiles").select("role").eq("id", session.user.id).single();
  if (error || profile?.role !== "admin") throw new Error("ADMIN_ACCESS_DENIED");
  return session;
}

export async function listAdminProjects() {
  await requirePortfolioAdmin();
  const { data: projects, error } = await supabase
    .from("portfolio_projects")
    .select("*")
    .order("featured_order", { ascending: true });
  if (error) throw error;
  return (projects || []).map((project) => {
    const document = project.content || {};
    const published = project.published_content || null;
    const searchText = [
      ...cleanArray(document.taxonomies).map((item) => item.label),
      ...cleanArray(document.organisations).map((item) => item.name),
      ...cleanArray(document.collaborators).flatMap((item) => [item.name, item.roleLabel]),
    ].filter(Boolean).join(" ");
    const taxonomies = cleanArray(document.taxonomies).map(mapTaxonomy);
    const projectTypeTerm = taxonomies.find((item) => item.groupType === "project_type")
      || taxonomies.find((item) => item.groupType === "genre")
      || null;
    return {
      ...project,
      draft: {
        id: project.id,
        title: document.title || project.title,
        one_line_description: document.oneLineDescription || "",
        cover_url: document.coverUrl || document.coverMedia?.url || "",
        cover_alt: document.coverAlt || "",
        year_start: document.yearStart ?? null,
        project_type: projectTypeTerm?.label || "",
        updated_at: project.updated_at,
        work_in_progress: document.workInProgress === true,
        lock_version: project.lock_version ?? 0,
      },
      published: published ? {
        id: project.id,
        title: published.title || project.title,
        published_at: project.published_at,
      } : null,
      searchText,
    };
  });
}

export async function createPortfolioProject(title) {
  await requirePortfolioAdmin();
  const { data, error } = await supabase.rpc("portfolio_create_project", {
    p_title: title?.trim() || "Untitled project",
  });
  if (error) throw error;
  return data;
}

export async function updatePortfolioProjectIdentity(projectId, patch) {
  await requirePortfolioAdmin();
  const values = {};
  if (patch.slug !== undefined) {
    const { error } = await supabase.rpc("portfolio_update_slug", { p_project_id: projectId, p_slug: slugify(patch.slug) });
    if (error) throw error;
  }
  if (patch.status !== undefined) values.status = patch.status;
  if (patch.visibility !== undefined) values.visibility = patch.visibility;
  if (Object.keys(values).length) {
    const { error } = await supabase.from("portfolio_projects").update(values).eq("id", projectId);
    if (error) throw error;
  }
}

export async function loadAdminProject(projectId) {
  await requirePortfolioAdmin();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId);
  let projectResult = await supabase
    .from("portfolio_projects")
    .select("*")
    .eq(isUuid ? "id" : "slug", projectId)
    .maybeSingle();
  if (!projectResult.data && !isUuid) {
    const redirect = await supabase
      .from("portfolio_slug_redirects")
      .select("project_id")
      .eq("old_slug", projectId)
      .maybeSingle();
    if (redirect.data?.project_id) {
      projectResult = await supabase.from("portfolio_projects").select("*").eq("id", redirect.data.project_id).maybeSingle();
    }
  }
  const { data: project, error: projectError } = projectResult;
  if (projectError) throw projectError;
  if (!project) throw new Error("PORTFOLIO_PROJECT_NOT_FOUND");
  const document = project.content || {};
  const mediaIds = collectDocumentMediaIds(document);
  const historyPromise = supabase
    .from("portfolio_project_backups")
    .select("id,version_number,title,created_at")
    .eq("project_id", project.id)
    .order("version_number", { ascending: false });
  let mediaManifests = new Map();
  const mediaPromise = mediaIds.size
    ? supabase
      .from("media_assets")
      .select("id,public_url,object_key,original_filename,mime_type,file_size,width,height,alt_text,caption,credit,metadata,processing_status,processing_error,created_at,media_variants(variant_key,target_width,actual_width,actual_height,public_url,file_size,mime_type)")
      .in("id", [...mediaIds])
    : Promise.resolve({ data: [], error: null });
  const [historyResult, mediaResult] = await Promise.all([historyPromise, mediaPromise]);
  if (historyResult.error) throw historyResult.error;
  if (mediaResult.error) throw mediaResult.error;
  if (mediaResult.data?.length) {
    const mediaRows = mediaResult.data;
    mediaManifests = new Map((mediaRows || []).map((asset) => {
      const mapped = mapLibraryAsset(asset);
      return [mapped.id, mapped];
    }));
  }

  return {
    project,
    history: cleanArray(historyResult.data).map(mapBackupHistory),
    draft: mapStoredProjectDocument(document, project, mediaManifests),
  };
}

export async function savePortfolioDraft(projectId, draft) {
  await requirePortfolioAdmin();
  const { data, error } = await supabase.rpc("portfolio_save_draft", {
    p_project_id: projectId,
    p_expected_lock_version: draft.lockVersion,
    p_payload: toSavePayload(draft),
  });
  if (error) {
    if (String(error.message).includes("PORTFOLIO_CONFLICT")) {
      const conflict = new Error("PORTFOLIO_CONFLICT");
      conflict.code = "PORTFOLIO_CONFLICT";
      throw conflict;
    }
    throw error;
  }
  return data;
}

export async function publishPortfolioProject(projectId) {
  await requirePortfolioAdmin();
  const { data, error } = await supabase.rpc("portfolio_publish_project", { p_project_id: projectId });
  if (error) throw error;
  return data;
}

export async function restorePortfolioRevision(projectId, revisionId) {
  await requirePortfolioAdmin();
  const { data, error } = await supabase.rpc("portfolio_restore_revision", {
    p_project_id: projectId,
    p_revision_id: revisionId,
  });
  if (error) throw error;
  return data;
}

export async function reorderPortfolioProjects(ids) {
  await requirePortfolioAdmin();
  const { error } = await supabase.rpc("portfolio_reorder_projects", { p_project_ids: ids });
  if (error) throw error;
}

export async function archivePortfolioProject(projectId) {
  return updatePortfolioProjectIdentity(projectId, { status: "archived" });
}

const mediaDimensions = (file) => new Promise((resolve) => {
  if (!file.type?.startsWith("image/") && !file.type?.startsWith("video/")) {
    resolve({ width: null, height: null });
    return;
  }
  const objectUrl = URL.createObjectURL(file);
  const isVideo = file.type?.startsWith("video/");
  if (isVideo) {
    const video = document.createElement("video");
    const fallback = setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: null, height: null });
    }, 5000);
    video.onloadedmetadata = () => {
      clearTimeout(fallback);
      resolve({ width: video.videoWidth || null, height: video.videoHeight || null });
      URL.revokeObjectURL(objectUrl);
    };
    video.onerror = () => {
      clearTimeout(fallback);
      resolve({ width: null, height: null });
      URL.revokeObjectURL(objectUrl);
    };
    video.src = objectUrl;
    return;
  }
  const image = new Image();
  const fallback = setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
    resolve({ width: null, height: null });
  }, 5000);
  image.onload = () => {
    clearTimeout(fallback);
    resolve({ width: image.naturalWidth, height: image.naturalHeight });
    URL.revokeObjectURL(objectUrl);
  };
  image.onerror = () => {
    clearTimeout(fallback);
    resolve({ width: null, height: null });
    URL.revokeObjectURL(objectUrl);
  };
  image.src = objectUrl;
});

export async function uploadPortfolioImage(project, file, metadata = {}) {
  const session = await requirePortfolioAdmin();
  const contentType = normalizeUploadContentType(file.type);
  const maxLimit = maxUploadBytes(contentType);
  if (file.size > maxLimit) throw new Error(`Files must be ${maxLimit / (1024 * 1024)} MB or smaller.`);
  const storageFolder = slugify(project.storage_folder || project.slug) || "project";
  const folder = `photos/originals/${storageFolder}`;
  const dimensionsPromise = mediaDimensions(file);
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session.access_token}`,
  };
  const presignResponse = await fetch("/api/admin/media/presign", {
    method: "POST",
    headers,
    body: JSON.stringify({
      filename: file.name,
      contentType,
      size: file.size,
      folder,
    }),
  });
  const signed = await presignResponse.json().catch(() => ({}));
  if (!presignResponse.ok) throw new Error(signed.error || "Could not prepare the Cloudflare upload.");

  const uploadResponse = await fetch(signed.uploadUrl, {
    method: "PUT",
    headers: signed.requiredHeaders,
    body: file,
  });
  if (!uploadResponse.ok) throw new Error(`Cloudflare rejected the image with status ${uploadResponse.status}.`);

  const dimensions = await dimensionsPromise;
  const completeResponse = await fetch("/api/admin/media/complete", {
    method: "POST",
    headers,
    body: JSON.stringify({
      objectKey: signed.objectKey,
      originalFilename: file.name,
      expectedSize: file.size,
      width: dimensions.width,
      height: dimensions.height,
      projectId: project.id,
    }),
  });
  const complete = await completeResponse.json().catch(() => ({}));
  if (!completeResponse.ok) throw new Error(complete.error || "Could not catalogue the Cloudflare upload.");
  return {
    ...complete.asset,
    id: complete.asset.id,
    mimeType: contentType,
    url: complete.asset.publicUrl,
    originalUrl: complete.asset.publicUrl,
    storagePath: complete.asset.objectKey,
    alt: metadata.alt || "",
    caption: metadata.caption || "",
    credit: metadata.credit || "",
    focalX: 50,
    focalY: 50,
    variants: complete.asset.variants || {},
    processingStatus: complete.asset.processingStatus || "uploaded",
  };
}

export async function deletePortfolioImage(media) {
  const session = await requirePortfolioAdmin();
  if (!media?.id || !media?.storagePath) return { deleted: false, reason: "external" };
  const response = await fetch("/api/admin/media/delete", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ assetId: media.id }),
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 409 && result.reason === "referenced") return result;
  if (!response.ok) throw new Error(result.error || "Could not delete the image.");
  return result;
}

const mapLibraryAsset = (asset) => ({
  id: asset.id,
  url: asset.public_url,
  originalUrl: asset.public_url,
  publicUrl: asset.public_url,
  storagePath: asset.object_key,
  objectKey: asset.object_key,
  originalFilename: asset.original_filename,
  mimeType: asset.mime_type,
  fileSize: asset.file_size,
  width: asset.width,
  height: asset.height,
  alt: asset.alt_text || "",
  ...photoDetails(asset.metadata?.photoDetails),
  caption: asset.caption || "",
  credit: asset.credit || "",
  focalX: 50,
  focalY: 50,
  processingStatus: asset.processing_status || "uploaded",
  processingError: asset.processing_error || null,
  variants: Object.fromEntries((asset.media_variants || []).map((variant) => [variant.variant_key, {
    key: variant.variant_key,
    url: variant.public_url,
    width: variant.actual_width,
    height: variant.actual_height,
    targetWidth: variant.target_width,
    fileSize: variant.file_size,
    mimeType: variant.mime_type,
  }])),
});

const MEDIA_TREE_CACHE_KEY = "abodid-media-tree-v2";
const MEDIA_CACHE_TTL_MS = 5 * 60 * 1000;
const MEDIA_FOLDER_CACHE_TTL_MS = 60 * 1000;
const mediaFolderCache = new Map();
let mediaSearchIndexCache = { savedAt: 0, data: null, promise: null };

const readSharedTreeCache = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(MEDIA_TREE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > MEDIA_CACHE_TTL_MS || !Array.isArray(parsed.data?.nodes)) return null;
    return parsed.data;
  } catch {
    return null;
  }
};

const writeSharedTreeCache = (data) => {
  if (typeof window === "undefined" || !Array.isArray(data?.nodes)) return;
  try {
    window.sessionStorage.setItem(MEDIA_TREE_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Ignore storage quota errors.
  }
};

export function clearPortfolioMediaCache() {
  mediaFolderCache.clear();
  mediaSearchIndexCache = { savedAt: 0, data: null, promise: null };
  if (typeof window !== "undefined") {
    try { window.sessionStorage.removeItem(MEDIA_TREE_CACHE_KEY); } catch {}
  }
}

const mapBrowserAsset = (asset) => ({
  id: asset.id,
  url: asset.publicUrl,
  originalUrl: asset.publicUrl,
  publicUrl: asset.publicUrl,
  storagePath: asset.objectKey,
  objectKey: asset.objectKey,
  folderPath: asset.folderPath ?? (asset.objectKey?.includes("/") ? asset.objectKey.split("/").slice(0, -1).join("/") : ""),
  originalFilename: asset.name,
  mimeType: asset.mimeType,
  fileSize: asset.fileSize,
  width: asset.width,
  height: asset.height,
  alt: asset.altText || "",
  altText: asset.altText || "",
  ...photoDetails(asset),
  caption: asset.caption || "",
  credit: asset.credit || "",
  focalX: 50,
  focalY: 50,
  createdAt: asset.createdAt || asset.updatedAt || null,
  updatedAt: asset.updatedAt || asset.createdAt || null,
  catalogued: Boolean(asset.catalogued),
  processingStatus: asset.processingStatus || (asset.catalogued ? "ready" : "uncatalogued"),
  processingError: asset.processingError || null,
  variants: asset.variants || {},
});

export async function fetchMediaLibraryTree({ refresh = false, signal } = {}) {
  if (!refresh) {
    const cached = readSharedTreeCache();
    if (cached) return cached;
  }
  const session = await requirePortfolioAdmin();
  const params = new URLSearchParams({ view: "tree" });
  if (refresh) params.set("refresh", "1");
  const response = await fetch(`/api/admin/media?${params.toString()}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Could not load folder tree.");
  writeSharedTreeCache(payload);
  return payload;
}

export async function fetchMediaLibrarySearchIndex({ refresh = false, signal } = {}) {
  if (!refresh && mediaSearchIndexCache.data && Date.now() - mediaSearchIndexCache.savedAt < MEDIA_CACHE_TTL_MS) {
    return mediaSearchIndexCache.data;
  }
  if (!refresh && mediaSearchIndexCache.promise) {
    return mediaSearchIndexCache.promise;
  }
  const loader = (async () => {
    const session = await requirePortfolioAdmin();
    const params = new URLSearchParams({ view: "search-index" });
    if (refresh) params.set("refresh", "1");
    const response = await fetch(`/api/admin/media?${params.toString()}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Could not load media index.");
    const mapped = {
      ...payload,
      files: (payload.files || []).map(mapBrowserAsset),
    };
    mediaSearchIndexCache = { savedAt: Date.now(), data: mapped, promise: null };
    return mapped;
  })().catch((err) => {
    mediaSearchIndexCache = { ...mediaSearchIndexCache, promise: null };
    throw err;
  });
  mediaSearchIndexCache.promise = loader;
  return loader;
}

export async function browsePortfolioMediaFolder(folder = "", { refresh = false, signal, imagesOnly = true } = {}) {
  const cacheKey = `${folder}::${imagesOnly ? "img" : "all"}`;
  if (!refresh) {
    const entry = mediaFolderCache.get(cacheKey);
    if (entry && Date.now() - entry.savedAt < MEDIA_FOLDER_CACHE_TTL_MS) return entry.data;
  }
  const session = await requirePortfolioAdmin();
  const params = new URLSearchParams();
  if (folder) params.set("folder", folder);
  if (refresh) params.set("refresh", "1");
  const query = params.toString();
  const response = await fetch(`/api/admin/media${query ? `?${query}` : ""}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Could not browse the Media Library.");
  const data = {
    folderPath: payload.folderPath ?? folder,
    folders: payload.folders || [],
    files: (payload.files || [])
      .filter((asset) => !imagesOnly || asset.mimeType?.startsWith("image/") || asset.mimeType?.startsWith("video/"))
      .map(mapBrowserAsset),
    truncated: Boolean(payload.truncated),
  };
  mediaFolderCache.set(cacheKey, { savedAt: Date.now(), data });
  if (mediaFolderCache.size > 40) mediaFolderCache.delete(mediaFolderCache.keys().next().value);
  return data;
}

export async function searchPortfolioMediaAssets(search = "") {
  await requirePortfolioAdmin();
  const { data, error } = await supabase
    .from("media_assets")
    .select("id,public_url,object_key,original_filename,mime_type,file_size,width,height,alt_text,caption,credit,metadata,processing_status,processing_error,created_at,media_variants(variant_key,target_width,actual_width,actual_height,public_url,file_size,mime_type)")
    .like("mime_type", "image/%")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  const needle = String(search || "").trim().toLowerCase();
  return (data || [])
    .filter((asset) => !needle || `${asset.original_filename} ${asset.object_key}`.toLowerCase().includes(needle))
    .map(mapLibraryAsset);
}
