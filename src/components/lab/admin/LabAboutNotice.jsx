import React from "react";
import { ExternalLink, Info } from "lucide-react";
import { labAboutPath } from "../../../lib/lab/studioModel";

export default function LabAboutNotice({ draft, project, compact = false }) {
  const entryKey = project?.slug || draft?.lab?.entryKey || "";
  const aboutHref = labAboutPath(entryKey);
  const experimentHref = draft?.lab?.destinationPath || project?.destination_path || "";
  const isSafeRoute = /^\/[A-Za-z0-9][A-Za-z0-9/_-]*$/.test(String(experimentHref).trim());

  return (
    <div
      className={compact ? "ps-inspector-note" : "pe-banner"}
      role="note"
      aria-label="Editing Lab About page"
      style={{
        display: "flex",
        alignItems: compact ? "flex-start" : "center",
        justifyContent: "space-between",
        gap: 12,
        padding: compact ? "10px 12px" : "12px 16px",
        borderRadius: 10,
        border: "1px solid var(--pe-active-border, var(--ps-active-border, rgba(26, 86, 219, 0.22)))",
        background: "var(--pe-active-bg, var(--ps-active-bg, #E8F0FE))",
        color: "var(--pe-active-ink, var(--ps-active-ink, #174EA6))",
        flexWrap: "wrap",
      }}
    >
      <span style={{ display: "flex", alignItems: "flex-start", gap: 8, minWidth: 0, flex: "1 1 220px" }}>
        <Info size={16} strokeWidth={1.8} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0 }} />
        <span>
          <strong>Editing the About page</strong> — This editor updates <code>{aboutHref}</code>, not the live experiment itself
          {experimentHref ? <> (<code>{experimentHref}</code>)</> : null}. Cards on <code>/lab</code> still link directly to the experiment.
        </span>
      </span>
      {isSafeRoute && (
        <a
          className={compact ? "ps-link-btn" : "pe-secondary-btn"}
          href={experimentHref}
          target="_blank"
          rel="noopener noreferrer"
          style={{ flexShrink: 0 }}
        >
          Open experiment
          <ExternalLink size={13} strokeWidth={1.7} aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
