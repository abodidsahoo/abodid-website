import React from "react";
import PortfolioDraftPreview from "../../portfolio/admin/PortfolioDraftPreview";
import BlogArticle from "../BlogArticle";

const ArticlePreview = ({ project }) => <BlogArticle post={project} preview />;
export default function BlogDraftPreview({ projectId }) {
  return <PortfolioDraftPreview projectId={projectId} Renderer={ArticlePreview} />;
}
