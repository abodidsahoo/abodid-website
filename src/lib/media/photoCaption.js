const clean = (value) => typeof value === "string" ? value.trim() : "";

export function photoDetails(value = {}) {
  const year = clean(String(value?.captureYear ?? ""));
  return {
    imageTitle: clean(value?.imageTitle).slice(0, 240),
    imageMedium: clean(value?.imageMedium).slice(0, 120),
    captureYear: /^[1-9][0-9]{3}$/.test(year) ? year : "",
  };
}

export function formatPhotoCaption(media = {}) {
  const { imageTitle, imageMedium, captureYear } = photoDetails(media);
  const description = clean(media?.caption);
  const subject = imageTitle && description && imageTitle !== description
    ? `${imageTitle}${/[.!?]$/.test(imageTitle) ? "" : "."} ${description}`
    : imageTitle || description;
  const details = [imageMedium, captureYear].filter(Boolean).join(", ");
  const credit = clean(media?.credit);
  return [subject, details, credit && `Credit: ${credit}`].filter(Boolean).join(" • ");
}
