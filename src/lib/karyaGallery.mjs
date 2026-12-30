/** Shared packing rules for the Karya photo gallery. One lead portrait may
 * occupy two cells; every other image occupies exactly one cell. */
export const KARYA_GALLERY = Object.freeze({ rows: 3, columns: 4, narrowColumns: 2, maxPhotos: 11 });

/** @param {readonly { portrait: boolean }[]} photos @param {boolean} [narrow] */
export function planKaryaGallery(photos, narrow = false) {
  if (!photos.length) return { columns: narrow ? 2 : 4, pages: [] };
  const hasPortrait = photos.some(photo => photo.portrait);
  const maxColumns = narrow ? KARYA_GALLERY.narrowColumns : KARYA_GALLERY.columns;
  const capacity = Math.min(KARYA_GALLERY.maxPhotos, maxColumns * KARYA_GALLERY.rows - Number(hasPortrait));
  const pageCount = Math.ceil(photos.length / capacity);
  // Balance pages rather than leaving one or two large photographs at the end.
  const pageSize = Math.ceil(photos.length / pageCount);
  const columns = narrow ? maxColumns : Math.min(maxColumns,
    Math.max(pageSize >= 5 ? 3 : 2, Math.ceil((pageSize + Number(hasPortrait)) / KARYA_GALLERY.rows)));
  const pages = [];
  for (let start = 0; start < photos.length; start += pageSize) {
    const indices = Array.from({ length: Math.min(pageSize, photos.length - start) }, (_, i) => start + i);
    const portrait = indices.find(index => photos[index].portrait);
    const tall = portrait !== undefined && indices.length > 2;
    // Match reading and keyboard order to the visible layout.
    const ordered = tall ? [portrait, ...indices.filter(index => index !== portrait)] : indices;
    pages.push({ indices: ordered, tallIndex: tall ? portrait : -1,
      rows: Math.min(KARYA_GALLERY.rows, Math.ceil((indices.length + Number(tall)) / columns)) });
  }
  return { columns, pages };
}
