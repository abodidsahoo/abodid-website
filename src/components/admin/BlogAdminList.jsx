import React, { useEffect } from "react";
import PortfolioAdminList from "../portfolio/admin/PortfolioAdminList";
import { blogStudio } from "../blog/admin/blogStudio";

export default function BlogAdminList() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("post") || (params.get("action") === "new" ? "new" : null);
    if (id) window.location.replace(`${blogStudio.editorBase}/${encodeURIComponent(id)}`);
  }, []);
  return <PortfolioAdminList embedded studio={blogStudio} />;
}
