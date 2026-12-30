import React, { useEffect, useRef, useState } from "react";
import PortfolioEditor from "../portfolio/admin/PortfolioEditor";
import { blogStudio } from "../blog/admin/blogStudio";

export default function BlogStudio({ id: projectId }) {
  const [createdId, setCreatedId] = useState(null);
  const [error, setError] = useState("");
  const started = useRef(false);
  useEffect(() => {
    if (projectId !== "new" || started.current) return;
    started.current = true;
    blogStudio.services.createPortfolioProject("Untitled post")
      .then(setCreatedId)
      .catch((err) => {
        if (err.message === "ADMIN_AUTH_REQUIRED") {
          window.location.href = "/admin/login?next=%2Fadmin%2Fblog%2Fnew";
        } else setError(err.message || "Could not create a post.");
      });
  }, [projectId]);
  if (projectId === "new" && !createdId) {
    return <main className="pe-loading-screen" aria-live="polite">
      <span role={error ? "alert" : undefined}>{error || "Creating post…"}</span>
      {error && <a className="pe-secondary-btn" href={blogStudio.listHref}>Back to blog</a>}
    </main>;
  }
  return <PortfolioEditor projectId={createdId || projectId} studio={blogStudio} />;
}
