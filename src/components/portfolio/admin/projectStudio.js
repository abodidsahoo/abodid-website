import * as services from "../../../lib/portfolio/services";
import { toPublicPortfolioProjection } from "../../../lib/portfolio/schema";

// The studio UI is shared; each publication owns its routes and persistence.
export const portfolioStudio = {
  title: "Projects",
  publicLabel: "portfolio",
  listHref: "/admin/dashboard?section=portfolio_projects",
  editorBase: "/admin/projects",
  publicBase: "/work",
  previewHref: "/admin/projects/preview",
  services,
  toPublic: toPublicPortfolioProjection,
};
