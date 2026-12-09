export const UI_ICONS = {
  "arrow-down": [
    { tag: "path", attrs: { d: "M12 5v14" } },
    { tag: "path", attrs: { d: "m19 12-7 7-7-7" } },
  ],
  "arrow-up": [
    { tag: "path", attrs: { d: "M12 19V5" } },
    { tag: "path", attrs: { d: "m5 12 7-7 7 7" } },
  ],
  "arrow-right": [
    { tag: "path", attrs: { d: "M5 12h14" } },
    { tag: "path", attrs: { d: "m12 5 7 7-7 7" } },
  ],
  "arrow-left": [
    { tag: "path", attrs: { d: "M19 12H5" } },
    { tag: "path", attrs: { d: "m12 19-7-7 7-7" } },
  ],
  "arrow-up-right": [
    { tag: "path", attrs: { d: "M7 17 17 7" } },
    { tag: "path", attrs: { d: "M7 7h10v10" } },
  ],
  close: [
    { tag: "path", attrs: { d: "M18 6 6 18" } },
    { tag: "path", attrs: { d: "m6 6 12 12" } },
  ],
  check: [{ tag: "path", attrs: { d: "M20 6 9 17l-5-5" } }],
  "chevron-down": [{ tag: "path", attrs: { d: "m6 9 6 6 6-6" } }],
  download: [
    { tag: "path", attrs: { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" } },
    { tag: "polyline", attrs: { points: "7 10 12 15 17 10" } },
    { tag: "line", attrs: { x1: "12", y1: "15", x2: "12", y2: "3" } },
  ],
  search: [
    { tag: "circle", attrs: { cx: "11", cy: "11", r: "7.5" } },
    { tag: "path", attrs: { d: "m16.5 16.5 4.5 4.5" } },
  ],
  clock: [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "9" } },
    { tag: "path", attrs: { d: "M12 7v5l3 2" } },
  ],
};

export function isExternalHref(href, target) {
  if (target === "_blank") return true;
  const value = String(href || "").trim();
  return /^(https?:|mailto:|tel:)/i.test(value);
}

export function isSectionHref(href) {
  return String(href || "").trim().startsWith("#");
}

export function resolveArrowIconName({ href, target, direction, icon } = {}) {
  if (icon === false || icon === null) return null;
  if (typeof icon === "string" && icon in UI_ICONS) return icon;

  if (direction === "down") return "arrow-down";
  if (direction === "up") return "arrow-up";
  if (direction === "left") return "arrow-left";
  if (direction === "right") return "arrow-right";
  if (direction === "external") return "arrow-up-right";

  if (href) {
    if (isExternalHref(href, target)) return "arrow-up-right";
    if (isSectionHref(href)) return "arrow-down";
    return "arrow-right";
  }

  return null;
}

export function cx(...parts) {
  return parts
    .flatMap((part) => (Array.isArray(part) ? part : [part]))
    .filter((part) => typeof part === "string" && part.trim().length > 0)
    .join(" ");
}

export function getButtonClassNames({
  variant = "primary",
  size = "md",
  pill = false,
  fullWidth = false,
  className = "",
} = {}) {
  return cx(
    "ui-button",
    `ui-button--${variant}`,
    size !== "md" && `ui-button--${size}`,
    pill && "ui-button--pill",
    fullWidth && "ui-button--full",
    className,
  );
}

export function getTextLinkClassNames({
  variant = "action",
  className = "",
} = {}) {
  return cx("ui-text-link", `ui-text-link--${variant}`, className);
}

export function getIconButtonClassNames({
  variant = "outline",
  size = "md",
  shape = "rounded",
  className = "",
} = {}) {
  return cx(
    "ui-icon-button",
    `ui-icon-button--${variant}`,
    size !== "md" && `ui-icon-button--${size}`,
    shape === "circle" && "ui-icon-button--circle",
    className,
  );
}
