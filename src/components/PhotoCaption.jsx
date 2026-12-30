import React from "react";
import { formatPhotoCaption } from "../lib/media/photoCaption";
import "../styles/photo-caption.css";

export default function PhotoCaption({ media, fallback }) {
  const caption = formatPhotoCaption(media) || fallback;
  return caption ? <figcaption className="photo-caption">{caption}</figcaption> : null;
}
