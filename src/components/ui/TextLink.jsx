import React from "react";
import UiIcon from "./UiIcon.jsx";
import { getTextLinkClassNames, resolveArrowIconName, cx } from "./icons.js";

export default function TextLink({
  href,
  type = "button",
  variant = "action",
  icon = "auto",
  direction,
  iconPosition = "end",
  iconClass = "",
  labelClass = "",
  target,
  rel,
  className = "",
  children,
  ...rest
}) {
  const classes = getTextLinkClassNames({ variant, className });
  const effectiveIcon = icon === "auto" && variant === "inline" && !direction ? false : icon;
  const resolvedIcon =
    effectiveIcon === "auto"
      ? resolveArrowIconName({ href, target, direction })
      : resolveArrowIconName({ href, target, direction, icon: effectiveIcon });
  const resolvedRel = target === "_blank" && !rel ? "noopener noreferrer" : rel;

  const content = (
    <>
      {resolvedIcon && iconPosition === "start" && (
        <UiIcon name={resolvedIcon} className={iconClass} />
      )}
      <span className={cx("ui-text-link__label", labelClass)}>{children}</span>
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
