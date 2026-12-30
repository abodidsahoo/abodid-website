import React, { useEffect } from "react";
import PortfolioAdminList from "../portfolio/admin/PortfolioAdminList";
import { researchStudio } from "../research/admin/researchStudio";

export default function ResearchManager() {
  useEffect(() => {
    // Preserve previously bookmarked links to the old embedded editor.
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get("project") || (params.get("action") === "new" ? "new" : null);
    if (projectId) window.location.replace(`${researchStudio.editorBase}/${encodeURIComponent(projectId)}`);
  }, []);
  return <PortfolioAdminList embedded studio={researchStudio} />;
}
