import React from "react";
import UiIcon from "./UiIcon.jsx";
import { getButtonClassNames, resolveArrowIconName } from "./icons.js";

export default function Button({
  href,
  type = "button",
  variant = "primary",
  size = "md",
  pill = false,
  fullWidth = false,
  icon = "auto",
  direction,
  iconPosition = "end",
  iconClass = "",
  target,
  rel,
  className = "",
  children,
  ...rest
}) {
  const classes = getButtonClassNames({ variant, size, pill, fullWidth, className });
  const resolvedIcon =
    icon === "auto"
      ? resolveArrowIconName({ href, target, direction })
      : resolveArrowIconName({ href, target, direction, icon });
  const resolvedRel = target === "_blank" && !rel ? "noopener noreferrer" : rel;

  const content = (
    <>
      {resolvedIcon && iconPosition === "start" && (
        <UiIcon name={resolvedIcon} className={iconClass} />
      )}
      <span className="ui-button__label">{children}</span>
      {resolvedIcon && iconPosition === "end" && (
        <UiIcon name={resolvedIcon} className={iconClass} />
      )}
    </>
  );

  if (href) {
    return (
      <a className={classes} href={href} target={target} rel={resolvedRel} {...rest}>
        {content}
      </a>
    );
  }

  return (
    <button className={classes} type={type} {...rest}>
      {content}
    </button>
  );
}
