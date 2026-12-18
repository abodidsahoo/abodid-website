# Opportunity list icons

The list cards read `organisation_icon_url` from each opportunity's existing
`saved_opportunities.content` JSON. No additional table or schema migration is required.
The private serializer and public collection response both include this optional field.
Missing or failed images fall back to the existing category illustration.

## Category icon colour and contrast

`OpportunityCategoryIcon` renders the transparent PNGs as alpha masks filled with
`currentColor`. Category marks therefore follow the local foreground role when a
theme changes, including bright ink on dark backgrounds and dark ink on light
backgrounds. Cards, list badges, list logo fallbacks, detail dialogs and the landing
demo share this renderer. Organisation logos retain their original colours.

Use at least **3:1** icon-to-background contrast, following
[WCAG non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).
The inherited foreground uses the site's surface pairing, whose publishing check
already requires **4.5:1** text contrast. Keep the icons on the same surface as their
labels; a nested surface must declare its own foreground contract.

The eight originals in `public/images/opportunities/categories/` are unchanged
copies of `https://assets.abodid.com/web-assets/apps/opportunity-tracker/{name}.png`
(`job`, `open-call`, `residency`, `conference`, `event`, `grant`, `fellowship`, `all`).
Same-origin files keep CSS masks working on local, preview and production hosts
without depending on the asset host's CORS allowlist. `other` uses `all.png`.
In forced-colours mode, only the mask's fill opts out of background replacement;
its foreground still inherits the system colour from its parent.

## Organisation samples

Six samples were curated on 30 October 2026: three Newly Added entries (UCL,
Condé Nast, Google) and three Closing Soon entries (Matsu Biennial, Doing Sociology,
Royal College of Art). Original images were extracted from their listing pages or
the identified organizer's official site. Employer logos take precedence over
job-board branding. Matsu's site icon was checked against its full logo.
RCA's original 16px favicon was replaced with the official 180px touch icon when
the card layout was enlarged, to keep it sharp.

Images are stored as PNGs in the existing public `misc` bucket under
`opportunity-icons/<opportunity-id>/<content-hash>.png`. Their original URLs, hashes,
stored URLs, and linked record IDs are recorded in
[`opportunity-list-icon-sample.json`](./opportunity-list-icon-sample.json).
The original image URL is also retained as `content.organisation_icon_source_url`.

Only these six records have been populated. Other entries use their category icon;
this change does not add automatic image extraction or infer new category/theme tags.
