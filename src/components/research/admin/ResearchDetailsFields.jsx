import React, { useId } from "react";

export default function ResearchDetailsFields({ draft, onChange, compact = false }) {
  const id = useId();
  const prefix = compact ? "ps" : "pe";
  const research = draft.research || {};
  const update = (patch) => onChange({ research: { ...research, ...patch } });
  return (
    <section className={compact ? "ps-field-group" : "pe-card pe-card-pad"} aria-label="Research publishing">
      <h2 className={compact ? "ps-field-label" : "pe-card-title"}>Research publishing</h2>
      <div className={compact ? "ps-field-group" : "pe-field"}>
        <label className={`${prefix}-field-label`} htmlFor={`${id}-outcome`}>Research outcome</label>
        <textarea id={`${id}-outcome`} className={`${prefix}-textarea`} rows={3} value={draft.outcomeText || ""} onChange={(event) => onChange({ outcomeText: event.target.value })} />
        <span className={compact ? "ps-field-hint" : "pe-field-hint"}>An Outcome or Status section in the story takes priority.</span>
      </div>
      <div className={compact ? "ps-field-group" : "pe-field"}>
        <label className={`${prefix}-field-label`} htmlFor={`${id}-experiment`}>Experiment URL</label>
        <input id={`${id}-experiment`} className={`${prefix}-input`} type="text" inputMode="url" value={research.experimentUrl || ""} placeholder="https://… or /lab/…" onChange={(event) => update({ experimentUrl: event.target.value })} />
      </div>
      <div className={compact ? "ps-field-group" : "pe-field"}>
        <label className={`${prefix}-field-label`} htmlFor={`${id}-accent`}>Card colour</label>
        <select id={`${id}-accent`} className={`${prefix}-input`} value={research.accent || "lime"} onChange={(event) => update({ accent: event.target.value })}>
          {["lime", "pink", "yellow", "cyan", "orange", "purple"].map((colour) => <option key={colour} value={colour}>{colour.charAt(0).toUpperCase() + colour.slice(1)}</option>)}
        </select>
      </div>
      <label className={`${prefix}-toggle-row`}>
        <span><strong>Show on Research page</strong><small>Include this project in the public research index when published.</small></span>
        <input type="checkbox" checked={Boolean(research.featured)} onChange={(event) => update({ featured: event.target.checked })} />
      </label>
      <label className={`${prefix}-toggle-row`}>
        <span><strong>Feature on Homepage</strong><small>Include this project in Selected work when published.</small></span>
        <input type="checkbox" checked={Boolean(research.showOnHome)} onChange={(event) => update({ showOnHome: event.target.checked })} />
      </label>
    </section>
  );
}
