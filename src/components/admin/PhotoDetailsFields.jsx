import React, { useId } from "react";
import "./photo-details-fields.css";

const fields = [
  { key: "imageTitle", label: "Image title", placeholder: "e.g. Desire, guilt and memory", maxLength: 240 },
  { key: "imageMedium", label: "Medium", placeholder: "e.g. Digital photograph", maxLength: 120 },
  { key: "captureYear", label: "Capture year", placeholder: "YYYY", maxLength: 4 },
];

export default function PhotoDetailsFields({ value, onChange, legend = "Image details (optional)", disabled = false }) {
  const id = useId();
  return (
    <fieldset className="photo-details-fields" disabled={disabled}>
      <legend>{legend}</legend>
      {fields.map(({ key, label, placeholder, maxLength }) => (
        <label key={key} htmlFor={`${id}-${key}`}>
          {label}
          <input
            id={`${id}-${key}`}
            type="text"
            value={value?.[key] ?? ""}
            placeholder={placeholder}
            maxLength={maxLength}
            inputMode={key === "captureYear" ? "numeric" : undefined}
            pattern={key === "captureYear" ? "[1-9][0-9]{3}" : undefined}
            onChange={(event) => onChange({ [key]: key === "captureYear"
              ? event.target.value.replace(/[^0-9]/g, "").slice(0, 4)
              : event.target.value })}
          />
        </label>
      ))}
    </fieldset>
  );
}
