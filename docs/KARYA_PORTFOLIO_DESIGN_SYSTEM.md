# Karya portfolio design system

The private `/karya` presentation uses a shared layout contract on top of its
existing Satoshi/Noto Serif typography and alternating editorial surfaces.
`src/styles/karya-portfolio.css` owns geometry; project data chooses a content
pattern. Do not add project-ID selectors to place individual photographs.

## Slide frame

- Keep the chapter label, title, role and one-line Karya Fit together in a
  non-shrinking header. Keep a separate 20–32px gap between header and media.
- In Deck mode, media uses the remaining height inside the slide's existing
  padding. Photo cells can shrink; the title gap and outer margins cannot.
- In Scroll mode, use the same gutters, header rhythm and gallery component.
- Keep ordinary controls on inherited type sizes and shared colour roles.
  Never shrink the text to fit a project.

## Photo galleries

`layout: 'photo-gallery'` renders `KaryaPhotoGallery.astro`.

- The children's community workshop is the reference: four columns, three rows,
  eleven photographs, and one portrait occupying two rows in the first column.
- Show at most three rows and eleven photographs per page. Smaller collections
  use two or three columns. At most one portrait per page spans two rows; all
  other photographs occupy one cell. No full-height or three-row image spans.
- Use the shared gap (7–11px) and 10px image corners. Crop inside image masks
  with `object-fit: cover`; containment is retained for document images.
- Larger collections get balanced pages, never extra rows or smaller thumbnails.
  All original photographs remain in the gallery and full-project lightbox.
- Below 560px of available gallery width, use two columns and at most three
  rows. Repack into more pages, keeping the current photograph in view.
- Place page status and Previous/Next buttons below the grid, inside the slide.
  Arrow keys within a gallery change its page. Page controls do not navigate
  to another portfolio slide. Reading order matches visual order.
- Use full-image lightboxes for closer inspection; thumbnail masks never alter
  the source files. Each photograph retains its alt text and caption there.

Packing limits live in `src/lib/karyaGallery.mjs` and are verified by
`tests/portfolio/karya-gallery.test.mjs`.

## Films

- Use `duo` for two related films, with equal player widths and 16:9 viewports.
- Place each film's title, individual credits and context below its player.
  The shared slide header states their common theme and Karya Fit.
- Show Me the Way and Akelapan share the music-video slide. `#akelapan` remains
  an alias for that slide. Their individual roles and locations remain visible.
- Existing tourism, Budweiser and documentary pairs use the same player geometry.
- On narrower screens, stack the two players inside the media region. On
  shorter Deck viewports, shrink the players while retaining their aspect ratio
  and keeping the credits directly beneath them inside the frame.

## Exceptions

The cover, showreel, book reader/flipbook, invoice, working-budget case study,
knowledge vault and interactive web previews retain their content-specific
formats. They share the slide frame and header spacing. Single photographs and
small pairs/trios remain focus views; larger photographic collections use the
shared gallery instead of bespoke mosaics.

## Adding work

1. Add the entry and its media to `src/data/karya/karyaDeck.ts`.
2. Choose a pattern: focus, pair, photo gallery, book or case study.
3. Supply portrait/landscape metadata and concise, accurate individual credits.
4. Add its stable slide ID to the appropriate `KARYA_SECTIONS` chapter.
5. Verify margins, the title gap, gallery paging and full-image access in both
   Scroll and Deck modes, with and without the sidebar, and at narrow widths.
6. Run `npm run check:typography`, the gallery test and `npm run build`.
