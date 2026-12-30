import React, { useId } from "react";
import { localDateTime } from "../../../lib/blog/studioModel";

export default function BlogPublishingFields({ draft, onChange, compact = false }) {
  const id = useId();
  const prefix = compact ? "ps" : "pe";
  return <section className={compact ? "ps-field-group" : "pe-card pe-card-pad"} aria-label="Article publishing">
    <h2 className={compact ? "ps-field-label" : "pe-card-title"}>Article publishing</h2>
    <div className={compact ? "ps-field-group" : "pe-field"}>
      <label className={`${prefix}-field-label`} htmlFor={id}>Publication date</label>
      <input id={id} className={`${prefix}-input`} type="datetime-local" value={localDateTime(draft.blog?.publishedAt)} onChange={(event) => onChange({ blog: { ...draft.blog, publishedAt: event.target.value ? new Date(event.target.value).toISOString() : "" } })} />
      <span className={`${prefix}-field-hint`}>Uses your local time zone. Existing dates are preserved when republishing. Future dates schedule the article.</span>
    </div>
  </section>;
}
