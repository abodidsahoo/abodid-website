# Design Studio token architecture

Design Studio is the editable source of truth for the shared visual language. It controls colour roles and numeric primitives. Pages and components consume these shared roles.

## Token layers

1. **Editable primitives** — values saved by Design Studio, such as `--color-primary`, `--ds-card-title-weight`, and `--ds-radius-card`.
2. **Semantic roles** — computed values such as `--type-role-card-title-size`, `--type-role-reading-size`, and `--design-radius-panel`.
3. **Component aliases** — local names such as `--services-blue` or `--paper-font` that point to a semantic role or canonical palette token.

New components should consume semantic roles instead of introducing another unrelated scale.

## Surface and foreground contracts

Colour-bearing components declare their surface explicitly with `data-pop-surface`. The shared system then supplies the background, foreground, muted text, focus outline and text-selection colours as one contract.

- Background, raised surface, secondary, accent, Additional Colour 1 and Additional Colour 3 use `--color-text`.
- Primary and Additional Colour 2 use `--color-primary-text` for their foreground.
- Action surfaces use `--color-button-text`, independently of body text.
- Text selection reverses the local surface family using the primary and button roles.
- Nested colour blocks declare their own `data-pop-surface` and naturally reset the inherited contract.

Do not infer a surface from partial class names or inline-style text. Do not force descendant colours with `!important`. This prevents an outer blue panel from corrupting a nested yellow button, while still allowing the button to inherit a complete accessible pairing.

Design Studio evaluates nine base pairings and four derived hover/pressed pairings continuously and blocks publishing if any normal-text pairing falls below 4.5:1.

## Editable colour roles

| Control | CSS variable | Existing uses |
| --- | --- | --- |
| Primary colour | `--color-primary` | Site canvas, navigation, structural bands |
| Secondary colour | `--color-secondary` | Editorial panels and writing sections |
| Button colour | `--color-button` | Primary actions, active controls and highlighted cards |
| Accent colour | `--color-accent` | Occasional actions, navigation cards and hover states |
| Additional Colour 1 | `--color-additional-1` | Supporting panels and notices |
| Additional Colour 2 | `--color-additional-2` | Forms, closing bands and focus outlines |
| Additional Colour 3 | `--color-additional-3` | Optional cards and highlights |
| Background colour | `--color-background` | Reading panels, inputs and foreground on deep surfaces |
| Raised surface colour | `--color-surface` | Utility controls and neutral cards |
| Text colour | `--color-text` | Text, icons and keylines |
| Button text colour | `--color-button-text` | Shared action labels and icons |
| Primary surface text colour | `--color-primary-text` | Foreground on primary and deep supporting surfaces |
| Success colour | `--color-success` | Positive feedback |
| Error colour | `--color-error` | Failure and validation feedback |

These are the existing ten palette slots with role-based names and the same initial values. A role can serve several component types. Button colour also controls existing highlighted cards and badges.

Saved drafts, history and browser caches using the previous colour-named keys are translated on read. Explicit role keys take precedence. Publications also include compatibility keys for older open pages. No database rewrite is needed. The existing `data-pop-surface` identifiers and visual modifier classes remain compatibility identifiers for component markup.

The Creative Companies Database, lab experiments such as Punctum, archived editions and the separately deployed Podcast Studio intentionally own their palettes. Photography-derived colours and user-selected board backgrounds are content. Third-party identity controls retain official brand colours. Historical design references describe earlier editions. New shared CSS should use the role variables in this table.

## Universal UI colours

`src/styles/ui-colors.css` defines shared action, field, border, overlay, shadow, focus and disabled roles. Hover and pressed colours mix the selected background with its label colour at 8% and 14%. These exact blends are checked by `evaluateSurfaceContracts`. Components alias these roles instead of storing their own highlight hex values. The newsletter, enquiry form, header, footer, PWA prompt and generic primary actions use this system.

Derived values are declared at body, surface and preview boundaries so nested palettes can recompute locally. The primary/button foreground choices fall back to the previous background/text roles when loading older saved settings. Form feedback includes readable text as well as semantic colour.

Inverse paint, such as a toggle thumb, must preserve the foreground/background
pairing. Use `currentColor` for foreground paint and an explicit
`var(--site-palette-paper, var(--color-background))` for its inverse. The legacy
theme paint transform otherwise maps ordinary solid backgrounds to paper, which
can hide a thumb against its track. Toggles also show their state through position
and an On/Off label, including when sharp corners are selected.

The light/dark canvas, surface and text controls remain distinct. Their secondary text, hover surfaces, borders, header and footer values derive from those mode controls. The Land layout loads the published palette too, while the Admin layout is intentionally decoupled (`src/styles/admin-base.css`, no `DesignTokenRuntime`, locked to light mode with no dark-mode toggle) so public themes, corners, colours, and Design Studio changes do not affect `/admin`. Live project previews under `/admin/projects/preview` and `SiteThemeStudio` iframes render as separate documents and still reflect the published site styling. The global surface contract applies to each surface itself, allowing a nested action or paper panel to own its foreground.

## Media Library Inspector

The Media Library uses a scoped compact Inter treatment requested for its file
browser: 28px folder headings, 14px navigation and file labels, 16px search and
13px metadata. `src/styles/media-library-tokens.css` owns these semantic
`--type-role-media-*-font` and tracking roles; its locally hosted fonts include
their OFL licence. This is an intentional operational UI exception to the
ordinary Satoshi hierarchy. Surrounding Creator Studio pages retain their
existing typography and controls.

The library consumes the admin's primary, surface, text, success and error
roles. Dividers, pale folder surfaces and selected states derive from those
roles rather than adding a parallel palette. Its navigation uses surface and
weight changes with `aria-current="page"`, without left-edge accent strips.

## Typography roles

Typography contract **v2** uses Satoshi upright throughout ordinary site UI. The
seven treatments share eight size anchors. Page title and section title retain
their separate compatibility keys but use the same heading scale; reading uses
the body size and rhythm.

| Treatment | Mobile → desktop at the default root size | Default weight | Line height |
| --- | --- | --- | --- |
| Display / masthead | 48 → 96px | 750 | 1.05 |
| Page / section heading | 48 → 80px | 750 | 1.05 |
| Card title | 24 → 32px | 750 | 1.2 |
| Lead / featured quote | 24 → 32px | 450 | 1.4 |
| Body / long-form reading | 18px | 450 | 1.6 |
| Interface / controls | 16px | 600 | 1.4 |
| Small / metadata | 14px | 600 | 1.4 |

The table describes rendered CSS pixels for a 16px root. Implement sizes in
`rem`, using the semantic roles in `src/styles/design-system.css`. Responsive
headings combine a rem contribution with a viewport contribution and clamp to
the shared endpoints. Body, controls and metadata keep a fixed rem size.

Use **350 light**, **450 regular**, **600 medium**, and **750 bold**. Reserve
light weight for large editorial text, paired with bold text at the same size.
Do not use light weight for small labels or reading copy. The shared wordmark
has a documented brand size; decorative arrows can use contextual `em` sizing.

Prefer the full role shorthand and its matching tracking value:

```css
.project-title {
  font: var(--type-role-card-title-font);
  letter-spacing: var(--type-role-card-title-track);
}
.project-summary {
  font: var(--type-role-body-font);
  max-inline-size: var(--type-measure-body);
}
```

Utility classes include `t-display`, `t-title`, `t-heading`, `t-card-title`,
`t-lead`, `t-body`, `t-ui`, and `t-label`. Use `--type-role-subheading-font`
for compact article subsections: 24px / 600, subordinate to card-sized section
headings and above body copy.

Project titles in the Work, Research and Lab catalogues intentionally share
the original Lab treatment through `--type-role-project-title-font` and
`--type-role-project-title-track`: 32–70.4px, weight 620, line height 0.92 and
tracking -0.055em. This requested editorial exception applies only to project
catalogue titles; ordinary card titles retain the v2 role. Titles balance their
lines and may wrap long words so narrow cards can grow with their content.

`src/styles/project-catalogue.css` owns the shared Work, Research and Lab card
copy spacing, metadata and destination links. Eyebrows and Role/Outcome labels
use the 14px metadata role, medium weight and uppercase; values keep their
authored case at the same size in regular weight with body tracking. Metadata
columns stack on phones. Destination labels use the 16px interface role in
uppercase, with a 44px minimum height and no button box or hover colour fill.
Hover and keyboard focus underline only the label span; the separate `↗`
indicator stays undecorated. Work repeats 7:5, then 5:7 card spans for every pair
on wide screens and stacks on phones; a final unpaired card fills the row.

Blog and journal article titles use `--type-role-article-title-font` and
`--type-role-article-title-track` (36–56px, weight 750, line height 1.08 and
tracking -0.04em), stepping down from the 48–80px page-title role so multi-word
headlines break cleanly inside the 740px reading frame while staying distinct
from the 24–32px excerpt lead below them.

The focused Obsidian coaching note reader uses the requested compact editorial
variant `--type-role-note-title-font`: 32–48px on desktop and
`--type-role-note-title-mobile-font`: 28–32px below 768px. Both retain the shared
display family, bold weight and article tracking. Its
`--type-role-note-reading-font` retains the shared 18px regular reading role
with the requested unitless 1.7 line height, within a 720px maximum column.
This variant is specific to individual note reading; the archive and other
ordinary pages retain their existing role scale. Authored emphasis in this
reader preserves Markdown italics through a scoped typography-layer exception.

Exhibition-style photo captions use the metadata role and tracking in italics
with sentence case and no surface or border. A solid dot separates caption
sections when more than one section is present.

Cap reading columns with `--type-measure-body` (62ch), introductory text with
`--type-measure-lead` (32ch), and headings where appropriate with
`--type-measure-heading` (20ch). Narrow containers can shrink below these caps.
Use natural wrapping and content-driven heights. Adjust layout or stack adjacent
actions when text needs room; do not shrink text to fit a card. Keep semantic
heading order independent of visual size. Test at 320px and with enlarged text.

`PageSectionHeader.astro` is the standard header for About, Work, Research,
Experiments and Morning Digest. It pairs the display role (48–96px) with
`--type-role-lead-compact-font` (the existing 24px lead endpoint), switching to
the 18px body role in narrow containers. Its introduction uses
`--type-measure-page-intro` (26ch), a 62.5:37.5 column split and a 2rem gap. The
copy block aligns to the right edge on wide layouts, targeting three balanced
lines with the approved copy; it returns to the left edge when stacked. The final
text baselines align on wide layouts, with block-end alignment as a fallback.
Below a 69rem container width, the title and introduction stack with a 1.25rem
gap; below 37.5rem, the introduction uses the body role. All five page families
use the shared page gutter and section spacing, followed by a 4rem content gap.

Keep these short introductions balanced and aim for at least four words per
line, including the final line. Review actual wrapping at desktop, tablet and
phone widths after copy edits; CSS balancing does not enforce word counts.
Preserve approved wording and allow natural reflow with enlarged text rather
than forcing breaks or reducing type to fit. Introductions are continuous text:
do not lock phrases into inline blocks, insert hard line breaks, or impose a
fixed line count. Smooth visual line lengths take priority over enforcing a word
count when the approved copy contains long words. Introductory eyebrow labels
are omitted from this header family.

About uses the same page header, unboxed 14px uppercase metadata, 18px body
copy and shared `TextLink` actions. Its credential and capability cards use the
ordinary card-title role rather than the project catalogue title exception.
Panel and card corners, keylines and gutters come from the shared design
tokens. Additional client names are a text list, without button-like pills.

Friday Evenings uses one shared 1480px footer frame, aligned to each page's
content gutters, including its standalone newsletter page. Its two columns
stack through a named container query, rather than page-specific overrides.
The coffee-and-books illustration remains; topic icons, postage decoration,
signature and highlighted slogan badges are omitted. The subscription action
uses a dark Text-colour surface with Background-colour text in Original, and
the selected ink/paper pair in two-colour themes.

`npm run check:typography` checks migrated page families and shared components
for new local font-size/weight scales. New standard components should join its
file list. Intentional art direction requires a documented exception, rather
than a broad override of ordinary UI.

Old saved token publications are upgraded **in memory** to v2 typography while
retaining their colours, layout values, corner settings and stored history.
New saves include `__typographyVersion: 2`; later edits made in Design Studio
remain effective on reload. Colour-only publication preserves the effective
typography. No database rewrite or additional table is required.

The private `/karya` interview presentation retains its existing Satoshi/Noto
Serif slide typography and alternating light/dark editorial surfaces as an
intentional art-directed exception. Chapter labels inherit the presentation's
metadata style. New chapter controls inherit its text size, use the shared dark
surface and foreground colour roles, and wrap descriptions without introducing
a local type scale. `karya-navigation.css` and `karya-portfolio.css` are included
in the typography check. The shared gallery, media-pair and header geometry is
documented in [Karya portfolio design system](docs/KARYA_PORTFOLIO_DESIGN_SYSTEM.md).

## Publishing model

- Editing updates the Design Studio preview only.
- While the Colours tab is active, Defaults and History load colours only.
- Publishing from Colours merges the colour values into the current published numeric settings. A version check rejects stale or concurrent publications.
- **Save draft** stores work without changing the public site.
- **Publish across site** atomically promotes the complete token set.
- Published values are cached in the browser and refreshed from Supabase on page load.
- Bundled CSS values remain as fallbacks when the network or database is unavailable.
- Every publication is captured in `design_system_versions` and can be loaded back as a draft.

## Site themes

Creator Studio → Site Design → Themes previews and publishes the public site's
appearance. **Original** uses the existing published design tokens and local
page styles. **Crimson & Cream** ships as a saved two-colour preset. Saved themes
can be edited independently and previewed on real pages in the admin panel.
Publishing takes a snapshot of the selected pair. Saving a preset does not
update its live snapshot.

Select **Original** and **Publish theme** to switch back. Theme publication
updates only `published_theme` in the settings row. The Original colours,
existing history and shared typography and layout values remain in the design
tokens. The existing Colors tab edits the Original palette.

Two-colour themes use one background and one foreground role for light and
dark display modes. The Vite PostCSS transform supplies those roles to older
colour declarations when the theme is active. Embedded component styles can
use the same optional roles with their original CSS values as fallbacks.
Independently themed routes are listed in `src/lib/siteThemes.js`.

Payment embeds are a separate CSS boundary. The same-origin PayPal wrapper
copies the resolved surface, foreground, field and feedback roles from its
iframe element, including after theme changes. Its branded payment buttons
retain PayPal's styles. Stripe's cross-origin buy-button card, amount and
validation colours remain provider-owned and must be configured through the
saved buy button in the Stripe dashboard; the site palette cannot reach them.

Each theme also saves a corner style. **Sharp** squares off authored corners,
including local and inline component styles, across the Astro site. **Rounded**
uses each component's regular styles and can override the shared panel, card,
control and media radii. **Use original radii** clears those four overrides.
Switching to Sharp retains the theme's saved Rounded values.

Original inherits the existing published palette and starts with its regular
radii. Crimson & Cream is seeded with Sharp. Saving either theme updates its
draft, and **Publish theme** promotes its saved appearance. Earlier published
themes without a corner setting render with their regular component radii.

**Header and footer** is saved per theme. The shared header pairs the abodid.com
wordmark with journal navigation and the Visual Index menu. The shared footer
uses the Friday Evenings postcard and colophon. Compact-footer pages show the
colophon alone. **Divider lines** uses full-width separators. **Boxed** frames
the menu button and applies the theme’s panel corners to the postcard.
Earlier themes without a layout setting use Boxed.

Use upright type by default throughout the site. Pair light and bold weights for
editorial contrast and preserve semantic emphasis in article markup.

Use `NativeSelect` for styled dropdown fields. It keeps the browser's picker
and sets a shared text inset, chevron inset, and gap. The chevron is centered
vertically and follows the inline end in either reading direction.

## Exception policy

Art-directed experiments may keep local tokens when their difference is meaningful. Local tokens should still alias the shared system where possible. A literal colour, size or weight should be reserved for a genuine exception and documented next to the declaration.

An exception must never override the semantic foreground of an entire descendant tree. If an element introduces a new colour field, give that element its own surface contract instead.

## Relevant files

- `src/lib/designTokens.js` — editable token schema, labels, limits and defaults.
- `src/styles/design-system.css` — semantic role calculations.
- `src/styles/design-studio.css` — the Pop Editorial Creator Studio interface.
- `src/components/admin/DesignStudio.jsx` — Creator Studio interface.
- `src/components/DesignTokenRuntime.astro` — public runtime loader.
- `supabase/migrations/20260923120000_create_design_system_settings.sql` — persistence, permissions and version history.
