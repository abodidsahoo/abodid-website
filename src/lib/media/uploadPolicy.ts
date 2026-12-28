// Shared by the file picker and server verification. File extensions are not an
// allowlist: browsers often leave the MIME type blank for design/source files.
export const MAX_IMAGE_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_FILE_UPLOAD_BYTES = 100 * 1024 * 1024;

export const normalizeUploadContentType = (value: unknown) => {
    const type = typeof value === "string" ? value.trim().toLowerCase() : "";
    return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(type)
        ? type
        : "application/octet-stream";
};

export const maxUploadBytes = (contentType: string) =>
    contentType.startsWith("image/") ? MAX_IMAGE_UPLOAD_BYTES : MAX_FILE_UPLOAD_BYTES;

// Legacy placements can have only a URL. Prefer MIME metadata when available.
export const mediaKind = (media: { mimeType?: string; url?: string; publicUrl?: string; originalFilename?: string }) => {
    const mime = media.mimeType || "";
    const path = (media.url || media.publicUrl || media.originalFilename || "").split(/[?#]/)[0];
    if (mime.startsWith("image/")) return "image";
    if (mime.startsWith("audio/")) return "audio";
    if (mime.startsWith("video/")) return "video";
    if (mime && mime !== "application/octet-stream") return "document";
    if (/\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(path)) return "audio";
    if (/\.(mp4|webm|mov)$/i.test(path)) return "video";
    if (/\.(pdf|docx?|txt|rtf|pptx?|xlsx?|zip)$/i.test(path)) return "document";
    if (/\.(jpe?g|png|gif|webp|avif|svg)$/i.test(path)) return "image";
    return mime === "application/octet-stream" ? "document" : "image";
};
