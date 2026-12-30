import React, { useEffect } from "react";
import PortfolioAdminList from "../portfolio/admin/PortfolioAdminList";
import { labStudio } from "../lab/admin/labStudio";

export default function LabExperimentsManager() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("experiment") || params.get("project") || (params.get("action") === "new" ? "new" : null);
    if (id) window.location.replace(`${labStudio.editorBase}/${encodeURIComponent(id)}`);
  }, []);
  return <PortfolioAdminList embedded studio={labStudio} />;
}
