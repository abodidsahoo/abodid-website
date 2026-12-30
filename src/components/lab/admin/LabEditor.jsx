import React, { useEffect, useRef, useState } from "react";
import PortfolioEditor from "../../portfolio/admin/PortfolioEditor";
import { labStudio } from "./labStudio";

export default function LabEditor({ projectId }) {
  const [createdId, setCreatedId] = useState(null);
  const [error, setError] = useState("");
  const started = useRef(false);
  useEffect(() => {
    if (projectId !== "new" || started.current) return;
    started.current = true;
    labStudio.services.createPortfolioProject("Untitled experiment")
      .then(setCreatedId)
      .catch((err) => {
        if (err.message === "ADMIN_AUTH_REQUIRED") {
          window.location.href = "/admin/login?next=%2Fadmin%2Flab%2Fnew";
        } else {
          setError(err.message || "Could not create a Lab experiment.");
        }
      });
  }, [projectId]);

  if (projectId === "new" && !createdId) {
    return (
      <main className="pe-loading-screen" aria-live="polite">
        <span role={error ? "alert" : undefined}>{error || "Creating Lab experiment…"}</span>
        {error && <a className="pe-secondary-btn" href={labStudio.listHref}>Back to lab experiments</a>}
      </main>
    );
  }
  return <PortfolioEditor projectId={createdId || projectId} studio={labStudio} />;
}
