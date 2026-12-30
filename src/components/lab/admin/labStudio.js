import * as services from "../../../lib/lab/studioServices";
import { labAboutPath, labTaxonomyGroups, toPublicLabAbout, validateLabDraft } from "../../../lib/lab/studioModel";
import LabAboutNotice from "./LabAboutNotice";
import LabDetailsFields from "./LabDetailsFields";

export const labStudio = {
  title: "Lab experiments",
  singularLabel: "experiment",
  itemLabel: "Experiment",
  detailsLabel: "About page details",
  titleLabel: "Experiment title",
  descriptionLabel: "Card description",
  identityLabel: "About page identity",
  slugLabel: "About page key",
  typeLabel: "Discipline",
  createLabel: "New experiment",
  untitledLabel: "Untitled experiment",
  publicLabel: "lab",
  listHref: "/admin/dashboard?section=lab_experiments",
  editorBase: "/admin/lab",
  publicBase: "/lab",
  publicItemPath: labAboutPath,
  previewHref: "/admin/projects/preview",
  statusTabs: [
    { id: "all", label: "All" },
    { id: "published", label: "Published" },
    { id: "draft", label: "Drafts" },
    { id: "archived", label: "Hidden" },
  ],
  sortOptions: [
    { id: "manual", label: "Manual order" },
    { id: "updated", label: "Recently updated" },
    { id: "title", label: "Title A–Z" },
    { id: "year", label: "Newest year" },
  ],
  services,
  toPublic: toPublicLabAbout,
  validate: validateLabDraft,
  taxonomyGroups: labTaxonomyGroups,
  EditorNotice: LabAboutNotice,
  DetailsFields: LabDetailsFields,
};
