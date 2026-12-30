import React, { useEffect, useRef, useState } from "react";
import PortfolioEditor from "../../portfolio/admin/PortfolioEditor";
import { researchStudio } from "./researchStudio";

export default function ResearchEditor({ projectId }) {
  const [createdId, setCreatedId] = useState(null);
  const [error, setError] = useState("");
  const started = useRef(false);
  useEffect(() => {
    if (projectId !== "new" || started.current) return;
    started.current = true;
    researchStudio.services.createPortfolioProject("Untitled research project")
      .then(setCreatedId)
      .catch((err) => {
        if (err.message === "ADMIN_AUTH_REQUIRED") {
          window.location.href = "/admin/login?next=%2Fadmin%2Fresearch%2Fnew";
        } else setError(err.message || "Could not create a research project.");
      });
  }, [projectId]);
  if (projectId === "new" && !createdId) {
    return <main className="pe-loading-screen" aria-live="polite">
      <span role={error ? "alert" : undefined}>{error || "Creating research project…"}</span>
      {error && <a className="pe-secondary-btn" href={researchStudio.listHref}>Back to research</a>}
    </main>;
  }
  return <PortfolioEditor projectId={createdId || projectId} studio={researchStudio} />;
}
