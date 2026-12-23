import React, { useEffect, useRef, useState } from "react";
import { pages, pageImages } from "../../lib/siteNavigation.js";
import UiIcon from "../ui/UiIcon.jsx";

export function PageList({ section, links, onPreview }) {
  const keys = links || section.links;
  return (
    <ul className="nh-links">
      {keys.map(key => {
        const page = pages[key];
        if (!page) return null;
        return (
          <li key={key}>
            <a
              href={page.href}
              onMouseEnter={onPreview ? () => onPreview(key) : undefined}
              onFocus={onPreview ? () => onPreview(key) : undefined}
            >
              {page.label}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export default function VisualSection({ section }) {
  const [previewKey, setPreviewKey] = useState(null);
  const spread = useRef(null);
  const page = section.links.includes(previewKey) ? pages[previewKey] : null;
  const feature = page
    ? {
        image: pageImages[previewKey],
        title: page.label,
        href: page.href,
      }
    : section.feature;

  useEffect(() => {
    if (!spread.current) return;
    // Warm only the visible section so a brief hover can display its previews.
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      for (const key of section.links) {
        if (!pageImages[key]) continue;
        const image = new Image();
        image.src = pageImages[key];
      }
      observer.disconnect();
    });
    observer.observe(spread.current);
    return () => observer.disconnect();
  }, [section]);

  return (
    <div className={`nh-visual__spread${section.groups ? " nh-visual__spread--grouped" : ""}`} ref={spread}>
      <nav className="nh-visual__nav" aria-label={section.name}>
        {section.groups ? (
          <div className="nh-visual__groups">
            {section.groups.map(group => (
              <div key={group.label} className="nh-visual__group">
                <p className="nh-group-label">{group.label}</p>
                <PageList links={group.links} onPreview={setPreviewKey} />
              </div>
            ))}
          </div>
        ) : (
          <PageList section={section} onPreview={setPreviewKey} />
        )}
      </nav>
      <a className="nh-visual__feature" href={feature.href}>
        <img src={feature.image} alt="" width="480" height="300" decoding="async" loading="lazy" />
        <span className="nh-visual__feature-row">
          <span className="nh-visual__feature-title">{feature.title}</span>
          <UiIcon name="arrow-right" />
        </span>
      </a>
    </div>
  );
}
