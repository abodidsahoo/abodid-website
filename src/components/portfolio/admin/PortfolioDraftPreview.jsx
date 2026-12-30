import React, { useEffect, useState } from "react";
import PortfolioProjectRenderer from "../PortfolioProjectRenderer";

export default function PortfolioDraftPreview({ projectId, Renderer = PortfolioProjectRenderer }) {
  const [project, setProject] = useState(null);

  useEffect(() => {
    const applyPreviewUpdate = (event) => {
      if (event.origin === "null" || event.origin !== window.location.origin || event.source !== window.parent) return;
      if (event.data?.type !== "portfolio:preview:update" || event.data?.projectId !== projectId) return;
      if (event.data.project) {
        setProject(event.data.project);
        try {
          window.sessionStorage.setItem(`portfolio:preview:${projectId}`, JSON.stringify(event.data.project));
        } catch {}
      }
      if (event.data.refreshTheme) window.dispatchEvent(new Event("design-tokens:refresh"));
    };

    try {
      const previewToken = new URLSearchParams(window.location.search).get("snapshot");
      if (previewToken) {
        const transferKey = `portfolio:preview-transfer:${previewToken}`;
        const transferred = window.localStorage.getItem(transferKey);
        if (transferred && JSON.parse(transferred).id === projectId) {
          window.sessionStorage.setItem(`portfolio:preview:${projectId}`, transferred);
          window.localStorage.removeItem(transferKey);
        }
      }
      const stored = window.sessionStorage.getItem(`portfolio:preview:${projectId}`);
      if (stored) setProject(JSON.parse(stored));
    } catch {
      setProject(null);
    }

    window.addEventListener("message", applyPreviewUpdate);
    return () => window.removeEventListener("message", applyPreviewUpdate);
  }, [projectId]);

  if (!project) {
    return <div className="portfolio-draft-preview-empty">Preview data is unavailable. Close this preview and open it again from the editor.</div>;
  }

  return <Renderer project={project} preview />;
}
