import React from "react";
import { UI_ICONS, cx } from "./icons.js";

export default function UiIcon({ name, className = "", size = "1em" }) {
  const elements = UI_ICONS[name] || [];
  if (!elements.length) return null;

  return (
    <svg
      className={cx("ui-control-icon", `ui-control-icon--${name}`, className)}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {elements.map((item, index) => {
        if (item.tag === "path") return <path key={index} {...item.attrs} />;
        if (item.tag === "circle") return <circle key={index} {...item.attrs} />;
        if (item.tag === "rect") return <rect key={index} {...item.attrs} />;
        if (item.tag === "polyline") return <polyline key={index} {...item.attrs} />;
        if (item.tag === "line") return <line key={index} {...item.attrs} />;
        return null;
      })}
    </svg>
  );
}
