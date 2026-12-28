# Media Library Inspector

The Media Library now defaults to the compact file list from the supplied Studio
Drive Inspector reference. A single click opens details; checkboxes, Command/Ctrl
click and Shift click control bulk selection separately. Double click or Space
opens the existing larger preview. Arrow keys and the Inspector's previous/next
buttons step through files, `/` focuses search, and Escape dismisses panels.

The folder sidebar is 244px wide and can be collapsed. The Inspector occupies
320–380px beside the browser, without covering its rows. Below a library width of
1100px the sidebar becomes a modal drawer; below 720px details fill the viewport.
These thresholds follow the component's available space inside Creator Studio,
not just the viewport. Modal panels trap focus, make surrounding UI inert, dismiss
with Escape or an outside click, and restore focus. Popover promotion has a fixed
position/backdrop fallback. View, desktop sidebar visibility and sorting preferences
are stored locally; storage failures do not prevent browsing.

`src/styles/media-library-tokens.css` owns the requested, scoped Inter roles:
28px folder headings, 14px navigation/file labels, 16px search and 13px metadata.
The supplied fonts are hosted locally with their OFL licence. Palette roles come
from the existing admin system; neutral surfaces, dividers and blue selected
states derive from those roles. Other admin pages keep their existing typography
and controls. The exception is documented in `DESIGN_SYSTEM.md` and the library's
styles are included in the typography check.

The implementation uses the existing authenticated media APIs, folder tree,
listing cache, R2 upload/download services, metadata editor, context menu, Quick
Look, transfer operations and recoverable Trash. No storage migration or asset
operation is performed by the redesign. Display names, object keys, public URLs,
logical folder paths and references retain their existing meanings. The prototype's
illustrative data and simulated mutations are not part of the runtime.

Catalogue metadata is reused on selection. Missing image dimensions are measured
only for the inspected image and cached in memory. Descriptions retain unsaved
drafts while switching assets and save through the existing metadata API. Object
paths and public links can be selected or copied without editing the stored key.

Listings render in increments of 120, including direct-folder responses that may
already contain thousands of records. Filtering and sorting apply to the entire
available dataset before slicing. Server pagination is retained where available.
Search is debounced by 180ms, uses the existing cached index, and retains the
server fallback. Thumbnails are lazy after the first six; rendering of trailing
rows is deferred with reserved intrinsic dimensions. Choosing an asset or changing
layout does not fetch the whole library again.

Verification on Node 24:

- `npx playwright test --config tests/media/playwright.config.ts`: 13 browser
  tests covering upload, ZIP contents, cached navigation, copy/cut/move, metadata,
  folder creation, preview, media-picker integration, referenced-asset Trash
  warnings, cancellation, restoration, 4,000 assets, saved preferences, keyboard
  access through deferred rows, modal focus and widths down to 320px.
- `npx vitest run tests/media/*.test.ts`: 114 tests covering the existing media
  APIs, authentication, storage contracts, metadata, transfers, caching and views.
- `npm run check:typography`: shared typography contract, including the library.
- `npm run build`: production compilation.

Browser/API tests use controlled fixtures rather than writing to live Cloudflare
or Supabase. The production build can use the site's existing photography catalog
fallback when its live catalog is unavailable. No deployment has been performed.
The media browser suite starts its own Astro server on port 4322 so its temporary
QA routes do not depend on a developer server's route watcher; run it separately
from production builds.

The layout follows Material's [list-detail and supporting-pane guidance](https://m3.material.io/foundations/layout/canonical-layouts).
The contextual actions, progressive folder disclosure, explicit dismissal and
recoverable operations follow NN/G's [progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/)
and [user control](https://www.nngroup.com/articles/user-control-and-freedom/) principles.
