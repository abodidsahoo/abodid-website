# Karya Portfolio Deck — Repository & Asset Audit

Generated before building `/karya` (`src/pages/karya.astro`). Every project, URL, image, and credential on `/karya` comes directly from this repository, the live Supabase database, or Abodid’s direct notes supplied for this deck. Nothing is fabricated.

## Brand Extraction (`https://www.karya.in`)

- **Typography:** `Noto Serif` (editorial serif, variable 100–900) + `DM Sans` (clean sans) — paired on `/karya` with self-hosted `Satoshi-Variable` (abodid.com brand font) for bold/thin display contrast. Zero monospace fonts used.
- **Core Color Tokens (verified from `karya.in` Chakra theme):**
  - Page Cream: `#FCF8F4` (`--chakra-colors-brand-pageCream`)
  - Warm Gray / Sand: `#F6F1EC` (`--chakra-colors-brand-warmGray`)
  - Hairline Stroke: `#E6D9CB` (`--chakra-colors-brand-onBackgroundStroke`)
  - Dark Sea: `#0A313C` (`--chakra-colors-brand-darkSea`)
  - Deep Blue: `#166176` (`--chakra-colors-brand-deepBlue`)
  - Impact Green: `#14B166` / accessible deep `#0B6B3F`
  - Sea Mist: `#E5F9FF` (`--chakra-colors-brand-sea02`)
  - Lime Wash: `#F7FFDE` (`--chakra-colors-brand-lime02`)
  - Charcoal Ink: `#171310` (`--chakra-colors-gray-900`)
- **Soft Emotional Complementary Pastels (deck room surfaces):** Blush Clay `#F7EBE4`, Sage Dew `#E8F4ED`, Lavender Dusk `#EFEBF4`, Sunbeam Lime `#F2F8D9`.

## Verified Assets Placed in `/karya`

| Chapter | Item | Source in Repo / Supabase | Media / Link |
| --- | --- | --- | --- |
| 01 Cover | Portrait | `src/pages/about.astro` | `https://assets.abodid.com/photos/variants/landing-page-01/800/35-img-0652-edited-comp-0200b8a693.webp` |
| 03 Roots & Routes | NIT Rourkela Photogrammetry | `src/data/researchPortfolio.ts` | `/images/research-portfolio/photogrammetry-poster.jpg` |
| 04 Filmmaking | Showreel 2025 | `src/components/Showreel.astro` | `https://assets.abodid.com/videos/landing-page/showreel-2025.mp4` |
| 04 Filmmaking | Odisha Tourism | Supabase `films` | `https://vimeo.com/265220711` + thumbnail |
| 04 Filmmaking | Guatemala Tourism | Supabase `films` | `https://www.youtube.com/watch?v=M2qFEgO-qoc` + thumbnail |
| 04 Filmmaking | Budweiser — Bud Banter Club (Wieden+Kennedy) | Supabase `films` | `https://vimeo.com/1081716668` + thumbnail |
| 04 Filmmaking | Budweiser Streetwear (Animal) | Supabase `films` | `https://vimeo.com/451507630?fl=pl&fe=vl` + thumbnail |
| 04 Filmmaking | Bloombai (Pursuit of Portraits × Animal) | Supabase `films` | `https://vimeo.com/411314960` + thumbnail |
| 04 Filmmaking | Show Me the Way (VH1 India) | Supabase `films` | `https://www.youtube.com/watch?v=fooE0W_mFSY` + thumbnail |
| 04 Filmmaking | Hermosa Design Studio (English & Hindi) | Supabase `films` + user PDFs | `https://vimeo.com/1081726500`, `https://www.youtube.com/watch?v=EMsZT9PCFms`, `/karya/hermosa-budget-spread.webp`, `/karya/hermosa-brand-film-budget.pdf`, `/karya/furnmill-ppm/` (65-page WebP preview) |
| 04 Filmmaking | The Jawa Experience — Rajasthan | Supabase `films` | `https://www.youtube.com/watch?v=SYUQyPzpwhA` + thumbnail |
| 04 Filmmaking | Akelapan | Supabase `films` | `https://www.youtube.com/watch?v=ugOlw3Z4sbk` + thumbnail |
| 04 Press | Rolling Stone India, Homegrown, Edex Live | Supabase `media_mentions` | Direct verified article URLs |
| 05 Community | Baghuni: Feature Film (Rural Odisha, Kalahandi) | 19 user uploads | `/karya/bhaguni-kalahandi/bh-01..19.webp` (responsive 5+5+5+4 / 3-col / 2-col grid + lightbox strip) |
| 05 Community | Baghuni: On Set (Unit Stills, Dance Like a Tiger) | 17 user uploads | `/karya/bhaguni-kalahandi/set-01..17.webp` (responsive 6+6+5 / 3-col / 2-col grid + lightbox strip) |
| 05 Community | Educate Girls — Sovni | Supabase `films` | `https://www.youtube.com/watch?v=rgi6gSZiWqE` + thumbnail |
| 05 Community | Educate Girls — Monica | Supabase `films` | `https://www.youtube.com/watch?v=LwUfhr4hB5Y` + thumbnail |
| 05 Community | The Living Room Tour (Pride & Love) | Supabase `films` | `https://www.youtube.com/watch?v=tSVvI_nMZD8`, `https://www.youtube.com/watch?v=DcAOTVnof6I` |
| 05 Community | Atlas of People & Pictures | `src/pages/atlasofpeopleandpictures.astro` | `kent-project-responses-abodid-33 copy`, `abodid-project-photo-writing-fukun-01` |
| 05 Community | Odia Textiles Abroad (Sambalpuri, Kotpad, Pattachitra) | Supabase `blog` | `/blog/how-i-took-odia-culture-abroad-through-brand-collaborations` + UK 2026 still |
| 05 Community | Film Heritage Foundation (FHF) | Supabase `blog` | `/blog/my-journey-inside-the-film-heritage-foundation-fhf-film-preservation-workshop` + cover |
| 05 Community | Food & Local Culture: Baappa’s Tasty Roti (Dambulla, Sri Lanka) | 15 user uploads | `/karya/dambulla-food/food-01..15.webp` (responsive 5×3 / 3×5 / 2-col grid + lightbox strip) |
| 05 Community | Studios & People at Work: Irushi Tennekoon | 9 user uploads | `/karya/irushi-studio/studio-01..09.webp` (responsive 3×3 / 2-col grid + lightbox strip) |
| 06 RCA & Ethics | NID · Royal College of Art (MA Digital Direction) | 4 user uploads | `/karya/digital-direction/` (Digital Direction MA poster, NID campus sign, White City Station, RCA crest) |
| 06 RCA & Ethics | Do ghosts feel jealous if you miss the living ones more than them? | `src/data/researchPortfolio.ts` + 7 user uploads | `/karya/ghosts/01..07-*.webp` (red wall, 80k grid, projection, floor writing, home viewing, responses, photo strip) |
| 06 RCA & Ethics | Graduate Project: Phase 01 Process Film | User YouTube link | Direct inline embed `https://youtu.be/YbYmdq30OKM` (real photos over AI-generated images) |
| 06 RCA & Ethics | Master’s Thesis: *Why did you cry?* (17 handwritten pages) | 17 user PDFs (`1.pdf`–`17.pdf`) | `/karya/thesis-why-did-you-cry/page-01..17.webp` (interactive 3D flipbook + drag + flip sound + zoom lightbox) |
| 06 RCA & Ethics | Autoethnography as Research Method (Analogue Wall + 4 Handwritten Prints) | 5 user uploads | `/karya/autoethnography-analogue-wall.webp`, `/karya/autoethnography/auto-01..04.webp` |
| 06 RCA & Ethics | Books, Prints & Analogue (Research Desk) | User upload | `/karya/books-prints-analogue.webp` (2000×1333) |
| 06 RCA & Ethics | All stories are about hands. (30-frame contact sheet) | 30 user uploads | `/karya/hands/hand-01..30.webp` (square monochrome grain, 10×3 rounded grid) |
| 06 RCA & Ethics | Personal Projects & Experiments (15 frames) | 15 user uploads | `/karya/personal-experiments/exp-01..15.webp` (responsive 5×3 / 3×5 / 2-col 3:2 grid) |
| 06 RCA & Ethics | Cries of an Unmarried Widow (Work in Progress) | `src/data/researchPortfolio.ts` + Cloudflare R2 + Supabase `blog` (`cries-of-an-unmarried-widow-book-excerpt`) | Uncropped `cries-cover.jpg` (1500×1500 contain), 6 monochrome forest stills (`_N5A1669`, `_N5A1658`, `_N5A1746`, `_N5A1789`, `_N5A1808`, `_N5A1821`), inline scrollable book excerpt |
| 06 RCA & Ethics | Rejection Re-Activates Unresolved Grief (BSA 2026) | `src/data/researchPortfolio.ts` | `rejection-responses.jpg`, `bsa-invitation.jpg`, wall-writing-02 |
| 06 RCA & Ethics | Outside Eyes on Odisha (`odisha1900`) | `src/pages/odisha1900.astro` | Link to live archival index |
| 06 RCA & Ethics | Royal College of Art: Process (01 to 07) | 7 user uploads | `/karya/rca/rca-01..07.webp` (numbered, awaiting captions/placement) |
| 07 Exhibitions | Documenting People Experiencing Art | 6 user uploads | `/karya/exhibition-design/ex-01..06.webp` (3×2 grid: safety checks, installations, testing, documentation) |
| 07 Exhibitions | Digital Meets Physical | 3 user uploads | `/karya/digital-physical/` (dual screens, guided VR, hand-cranked tactile archive) |
| 07 Exhibitions | Into the Flux (IBA London) | `photographyCloudflare.generated.json` | 1600px verified Cloudflare R2 stills |
| 07 Exhibitions | RCA Gradshow (White City & Digital Direction) | `photographyCloudflare.generated.json` | 1600px verified Cloudflare R2 stills |
| 07 Exhibitions | British Film Institute (BFI Southbank, £820 day rate) | 15 user uploads + generated cartoon | `/karya/bfi-london/bfi-01..15.webp`, `bfi-dayrate-cartoon.webp` |
| 07 Exhibitions | Outernet (London, with RCA) | 3 user uploads + `/photography/outernet-london-2025` | `/karya/outernet/outernet-01..03.webp` |
| 07 Exhibitions | Frameless London & Flat Time House | `photographyCloudflare.generated.json` | 1600px verified Cloudflare R2 stills |
| 07 Exhibitions | Chris Do & Adobe Firefly Launch (London) | 2 user uploads | `/karya/london-moments/chris-do.webp`, `adobe-firefly-london.webp` |
| 08 Systems | Cloud Memories & Algorithmic Recall (180k / 80k archive) | `src/data/researchPortfolio.ts` | Research cover + iCloud cluster + archival prints |
| 08 Systems | Cambridge Cultural Heritage Data School (2026) | 5 user uploads + `src/data/researchPortfolio.ts` | `/karya/cambridge-cdh/cdh-01..05.webp` (2+3 mosaic: oral heritage, vanishing dialect, song-to-drawing archive) |
| 08 Systems | Obsidian Living Vault | `src/data/labExperiments.ts` | `obsidian-timelapse.mp4` + `/obsidian-vault` |
| 08 Systems | Sequence Room · Punctum · Moodboard · Art in Every Corner | `src/data/labExperiments.ts` | Live links + video/image previews |
| 09 Teaching | Cambridge Digital Humanities (4 Mar 2027 guest module) | `src/pages/academic-portfolio.astro` | Programme URL |
| 09 Teaching | University of Delhi (50+ BA students) | `src/pages/academic-portfolio.astro` | `/du-workshop-responses` |
| 09 Teaching | NIFT Bhubaneswar (Fashion Communication) | `src/pages/academic-portfolio.astro` | `/nift-workshop-responses` |
| 09 Teaching | Utkal University (*Gajapati Narratives*) | `src/pages/academic-portfolio.astro` | Event report link |
| 09 Teaching | BSA 2026 Annual Conference (Presenter & Session Chair) | 3 user uploads + `src/pages/academic-portfolio.astro` | `/karya/bsa-2026/bsa-01..03.webp` (3-across trio) |
| 09 Teaching | Community Workshop with Children (11 photos) | 11 user uploads | `/karya/workshop-children/ws-01..11.webp` (lightbox + thumbnail strip) |
| 09 Teaching | Superprof (5.0 · 5 reviews · 10 students · Recommended) | `src/pages/superprof-video-editing-classes.astro` + user screenshots | `/karya/superprof-profile.webp`, `/karya/superprof-reviews.webp`, live profile URL |
| 11 Close | CV, Email, Phones | `src/lib/cv.ts`, `src/lib/seoData.js` | `Abodid-Sahoo-2026-CV.pdf`, `abodid@network.rca.ac.uk`, `hello@abodid.com`, `+91 94390 94370`, `+44 7522 258768` |

## Missing Assets Slots (Drop Into `public/karya/` & Update `src/data/karya/karyaDeck.ts`)

No stock photos or invented copy were added. These slots render clean, labeled editorial placeholders:

1. **ThinkPod** — No mention or asset found in repository.
2. **Grandmother’s Funeral Rituals & Oral Stories (Odisha)** — Referenced in `src/pages/atlasofpeopleandpictures.astro`, but no dedicated funeral ritual stills exist in the repo yet.
3. **India Travel Stills (Baripada / Nayagarh / Bhadrak / Kota / Jaipur / Mumbai / Northeast / Shillong / Varanasi / Kerala / Wedding Films)** — Mentioned in your personal notes; no dedicated photo sets in the repo yet.

## Notable Note on Voice-to-Text Clarification

- “Do post: feel jealous if you miss Living Once More” maps cleanly to the verified RCA MA Digital Direction project: ***Do ghosts feel jealous if you miss the living ones more than them?*** (`do-ghosts-feel-jealous`).
- “Sahoo” brand font was interpreted alongside the repo’s self-hosted **`Satoshi-Variable`** font (paired with Karya’s **`Noto Serif`** and **`DM Sans`**).
