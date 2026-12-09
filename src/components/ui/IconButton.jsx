import React from "react";
import UiIcon from "./UiIcon.jsx";
import { getIconButtonClassNames } from "./icons.js";

export default function IconButton({
  href,
  type = "button",
  variant = "outline",
  size = "md",
  shape = "rounded",
  icon,
  ariaLabel,
  iconClass = "",
  target,
  rel,
  className = "",
  children,
  ...rest
}) {
  const classes = getIconButtonClassNames({ variant, size, shape, className });
  const resolvedRel = target === "_blank" && !rel ? "noopener noreferrer" : rel;

  const content = children || (icon ? <UiIcon name={icon} className={iconClass} /> : null);

  if (href) {
    return (
      <a className={classes} href={href} target={target} rel={resolvedRel} aria-label={ariaLabel} {...rest}>
        {content}
      </a>
    );
  }

  return (
    <button className={classes} type={type} aria-label={ariaLabel} {...rest}>
      {content}
    </button>
  );
}
