import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import BlogBlockRenderer from "../components/blog/BlogBlockRenderer.jsx";

export function renderBlocksToHtml(blocks) {
  return Array.isArray(blocks) && blocks.length
    ? renderToStaticMarkup(React.createElement(BlogBlockRenderer, { blocks }))
    : "";
}
