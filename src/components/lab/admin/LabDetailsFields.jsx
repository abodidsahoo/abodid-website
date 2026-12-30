import React, { useId } from "react";
import { LAB_SURFACES } from "../../../lib/lab/studioModel";

export default function LabDetailsFields({ draft, onChange, compact = false }) {
  const id = useId();
  const prefix = compact ? "ps" : "pe";
  const lab = draft.lab || {};
  const update = (patch) => onChange({ lab: { ...lab, ...patch } });

  return (
    <section className={compact ? "ps-field-group" : "pe-card pe-card-pad"} aria-label="Lab experiment settings">
      <h2 className={compact ? "ps-field-label" : "pe-card-title"}>Lab card &amp; experiment link</h2>

      <div className={compact ? "ps-field-group" : "pe-field"}>
        <label className={`${prefix}-field-label`} htmlFor={`${id}-destination`}>
          Live experiment route (card click destination)
        </label>
        <input
          id={`${id}-destination`}
          className={`${prefix}-input`}
          type="text"
          value={lab.destinationPath || ""}
          placeholder="/lab/my-experiment"
          onChange={(event) => update({ destinationPath: event.target.value })}
        />
        <span className={`${prefix}-field-hint`}>
          Clicking the card on /lab redirects straight here. Changing this does not rename the About page URL.
        </span>
      </div>

      <div className={compact ? "ps-field-group" : "pe-field"}>
        <label className={`${prefix}-field-label`} htmlFor={`${id}-dest-label`}>Button label on /lab card</label>
        <input
          id={`${id}-dest-label`}
          className={`${prefix}-input`}
          type="text"
          value={lab.destinationLabel || ""}
          placeholder="Open experiment"
          onChange={(event) => update({ destinationLabel: event.target.value })}
        />
      </div>

      <div className={compact ? "ps-field-group" : "pe-field"}>
        <label className={`${prefix}-field-label`} htmlFor={`${id}-status`}>Status label</label>
        <input
          id={`${id}-status`}
          className={`${prefix}-input`}
          type="text"
          value={lab.statusLabel || ""}
          placeholder="Live, Prototype, Live system…"
          onChange={(event) => update({ statusLabel: event.target.value })}
        />
      </div>

      <div className={compact ? "ps-field-group" : "pe-field"}>
        <label className={`${prefix}-field-label`} htmlFor={`${id}-outcome`}>Outcome</label>
        <textarea
          id={`${id}-outcome`}
          className={`${prefix}-textarea`}
          rows={3}
          value={draft.outcomeText || ""}
          placeholder="e.g. Live interactive app"
          onChange={(event) => onChange({ outcomeText: event.target.value })}
        />
        <span className={`${prefix}-field-hint`}>Shown on the /lab card and in the About page overview.</span>
      </div>

      <div className={compact ? "ps-field-group" : "pe-field"}>
        <label className={`${prefix}-field-label`} htmlFor={`${id}-surface`}>Card colour</label>
        <select
          id={`${id}-surface`}
          className={`${prefix}-input`}
          value={lab.surface || "cream"}
          onChange={(event) => update({ surface: event.target.value })}
        >
          {LAB_SURFACES.map((surface) => (
            <option key={surface} value={surface}>
              {surface.charAt(0).toUpperCase() + surface.slice(1)}
            </option>
          ))}
        </select>
      </div>

      <div className={compact ? "ps-field-group" : "pe-field"}>
        <label className={`${prefix}-field-label`} htmlFor={`${id}-variant`}>Card type</label>
        <select
          id={`${id}-variant`}
          className={`${prefix}-input`}
          value={lab.cardVariant || "media"}
          onChange={(event) => update({ cardVariant: event.target.value })}
        >
          <option value="media">Image or video</option>
          <option value="vault-tags">Interactive Obsidian tags</option>
        </select>
      </div>

      {lab.cardVariant === "vault-tags" && (
        <>
          <div className={compact ? "ps-field-group" : "pe-field"}>
            <label className={`${prefix}-field-label`} htmlFor={`${id}-preview-heading`}>Interactive heading</label>
            <input
              id={`${id}-preview-heading`}
              className={`${prefix}-input`}
              type="text"
              value={lab.previewHeading || ""}
              placeholder="A glimpse into my second brain."
              onChange={(event) => update({ previewHeading: event.target.value })}
            />
          </div>
          <div className={compact ? "ps-field-group" : "pe-field"}>
            <label className={`${prefix}-field-label`} htmlFor={`${id}-preview-cta`}>Interactive prompt</label>
            <input
              id={`${id}-preview-cta`}
              className={`${prefix}-input`}
              type="text"
              value={lab.previewCta || ""}
              placeholder="Open the interactive explorer ↗"
              onChange={(event) => update({ previewCta: event.target.value })}
            />
          </div>
        </>
      )}

      <label className={`${prefix}-toggle-row`}>
        <span>
          <strong>Show on Lab page</strong>
          <small>Display this experiment card on /lab when saved and published.</small>
        </span>
        <input
          type="checkbox"
          checked={lab.visible !== false}
          onChange={(event) => update({ visible: event.target.checked })}
        />
      </label>
    </section>
  );
}
