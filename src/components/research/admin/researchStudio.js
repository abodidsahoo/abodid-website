import * as services from "../../../lib/research/studioServices";
import { researchTaxonomyGroups, toPublicResearchProject, validateResearchDraft } from "../../../lib/research/studioModel";
import ResearchDetailsFields from "./ResearchDetailsFields";

export const researchStudio = {
  title: "Research",
  publicLabel: "research",
  listHref: "/admin/dashboard?section=research",
  editorBase: "/admin/research",
  publicBase: "/research",
  previewHref: "/admin/projects/preview",
  services,
  toPublic: toPublicResearchProject,
  validate: validateResearchDraft,
  taxonomyGroups: researchTaxonomyGroups,
  DetailsFields: ResearchDetailsFields,
};
