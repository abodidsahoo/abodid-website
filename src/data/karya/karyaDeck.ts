export type KaryaSurface =
  | 'backdrop-1'
  | 'backdrop-2'
  | 'backdrop-3'
  | 'grid-ivory'
  | 'charcoal'
  | 'vivid-yellow'
  | 'soft-chalk'
  | 'soft-sage'
  | 'soft-blush'
  | 'soft-sky'
  | 'soft-sand';

// Curated presentation order: purpose first, then medium. Project continuations
// stay adjacent even when their source entries live in different collections.
export const KARYA_SECTIONS = [
  {
    id: 'overview', number: '01', title: 'Overview', shortLabel: 'Overview',
    description: 'A practice spanning image-making, research, spaces, and learning.',
    slideIds: ['cover', 'my-world-hands', 'shape-those-stories', 'by-the-numbers'],
  },
  {
    id: 'still-photography', number: '02', title: 'Documentary & Cultural Photography', shortLabel: 'Photography',
    description: 'Regional rituals, kitchens, craft, film sets, studios, and personal photo essays.',
    slideIds: [
      'funeral-rituals-odisha',
      'dambulla-food-culture',
      'bhaguni-kalahandi',
      'bhaguni-on-set',
      'irushi-tennekoon-studio',
      'personal-experiments',
    ],
  },
  {
    id: 'documentary-films', number: '03', title: 'Documentary Films', shortLabel: 'Documentary Films',
    description: 'Showreel and non-fiction editing shaped around dignity, identity, and testimony.',
    slideIds: ['filmmaking', 'educate-girls', 'living-room-tour'],
  },
  {
    id: 'commercial-films', number: '04', title: 'Commercial Films & Campaigns', shortLabel: 'Commercial Films',
    description: 'Brand storytelling, from treatment and budgeting to edit, colour, sound, and camera craft.',
    slideIds: [
      'hermosa',
      'hermosa-ppm',
      'budweiser-wk',
      'odisha-tourism',
      'show-me-the-way',
      'cinematographer-skillset',
    ],
  },
  {
    id: 'commissioned-photography', number: '05', title: 'Commissioned Stills', shortLabel: 'Commissions',
    description: 'Assigned coverage of screening audiences, commissions, and live creative events.',
    slideIds: ['outernet-london', 'bfi-london', 'bfi-dayrate-dream', 'chris-do-adobe-firefly'],
  },
  {
    id: 'exhibitions', number: '06', title: 'Exhibitions, Print & Spaces', shortLabel: 'Exhibitions & Print',
    description: 'Spatial design, immersive installations, technical delivery, and physical prints.',
    slideIds: [
      'people-experiencing-art',
      'into-the-flux',
      'rca-bts',
      'books-prints-analogue',
    ],
  },
  {
    id: 'memory-research', number: '07', title: 'Research, Archives & Writing', shortLabel: 'Research & Archives',
    description: 'Education, grief inquiry, photobooks, thesis writing, and cultural heritage preservation.',
    slideIds: [
      'nid-rca-digital-direction',
      'do-ghosts-feel-jealous',
      'thesis-why-did-you-cry',
      'autoethnography-analogue',
      'cries-unmarried-widow',
      'cries-unmarried-widow-excerpt',
      'cloud-memories',
      'cambridge-cdh',
      'fhf-preservation',
    ],
  },
  {
    id: 'systems-teaching', number: '08', title: 'Systems, Tools & Teaching', shortLabel: 'Systems & Teaching',
    description: 'Living archives, custom web tools, conferences, university lectures, mentoring, and workshops.',
    slideIds: [
      'obsidian-vault',
      'interactive-lab',
      'bsa-2026-conference',
      'cambridge-du-nift',
      'ethnographic-filmmaking-workshop',
      'superprof',
      'children-community-workshop',
    ],
  },
  {
    id: 'working-together', number: '09', title: 'Working with Karya', shortLabel: 'Working Together',
    description: 'The capabilities, motivation, and next conversation.',
    slideIds: ['what-i-bring', 'why-fits-karya', 'in-their-words', 'by-the-numbers-reprise', 'close', 'for-love'],
  },
] as const;

export type KaryaSection = (typeof KARYA_SECTIONS)[number];
export type KaryaSectionId = KaryaSection['id'];

export const KARYA_KEY_METRICS = [
  { value: '6+', label: 'years in Creative\nDirection & Exhibition Design', tone: 'muted' },
  { value: '180k+', label: 'photographs\narchived', tone: 'muted' },
  { value: '346', label: 'connected notes\nin Obsidian', tone: 'muted' },
  { value: '£820', label: 'one-day BFI\ncommission', tone: 'bright' },
] as const;

const slideSequence = KARYA_SECTIONS.flatMap((section) =>
  section.slideIds.map((id) => ({ id, section })),
);
const slidePosition = new Map<string, { section: KaryaSection; index: number }>(slideSequence.map(({ id, section }, index) =>
  [id, { section, index }],
));

export function getSectionForSlide(slideId: string): KaryaSection {
  const position = slidePosition.get(slideId);
  if (!position) throw new Error(`Karya slide has no curated section: ${slideId}`);
  return position.section;
}

export function getOrderForSlide(slideId: string): number {
  const position = slidePosition.get(slideId);
  if (!position) throw new Error(`Karya slide has no curated order: ${slideId}`);
  return position.index;
}

// Cohesive soft-palette continuity map:
// Consecutive slides within the same project or thematic cluster share one calm background,
// then alternate softly so viewers instantly recognize project continuations vs. new chapters.
const SLIDE_SURFACE_MAP: Record<string, KaryaSurface> = {
  // Research and project surface continuity
  cover: 'soft-chalk',
  'my-world-hands': 'charcoal',
  'shape-those-stories': 'soft-chalk',
  'by-the-numbers': 'charcoal',
  filmmaking: 'charcoal',
  'nid-rca-digital-direction': 'soft-sand',
  'do-ghosts-feel-jealous': 'soft-blush',
  'thesis-why-did-you-cry': 'soft-blush',
  'autoethnography-analogue': 'soft-sage',
  'cries-unmarried-widow': 'soft-sage',
  'cries-unmarried-widow-excerpt': 'soft-sage',

  // Exhibitions and systems
  'right-hand': 'charcoal',
  'people-experiencing-art': 'soft-sky',
  'into-the-flux': 'soft-sky',
  'outernet-london': 'soft-sand',
  'cloud-memories': 'soft-chalk',
  'cambridge-cdh': 'soft-chalk',
  'obsidian-vault': 'soft-sage',
  'interactive-lab': 'soft-sage',
  'bsa-2026-conference': 'soft-sage',

  // Production, photography, and teaching
  hermosa: 'soft-blush',
  'hermosa-ppm': 'soft-blush',
  'fhf-preservation': 'soft-sand',
  'irushi-tennekoon-studio': 'soft-chalk',
  'books-prints-analogue': 'soft-chalk',
  'personal-experiments': 'soft-blush',
  'rca-bts': 'soft-sage',
  'chris-do-adobe-firefly': 'soft-sage',
  'cambridge-du-nift': 'soft-sand',
  'ethnographic-filmmaking-workshop': 'soft-sand',
  'teaching-notes': 'soft-sand',
  superprof: 'soft-sand',
  'children-community-workshop': 'soft-sky',

  // Field and moving-image projects
  'odisha-tourism': 'soft-sand',
  'budweiser-wk': 'soft-blush',
  'show-me-the-way': 'soft-sky',
  akelapan: 'soft-sage',
  'cinematographer-skillset': 'soft-sage',
  'bhaguni-kalahandi': 'soft-sand',
  'bhaguni-on-set': 'soft-sand',
  'funeral-rituals-odisha': 'soft-blush',
  'educate-girls': 'soft-blush',
  'living-room-tour': 'soft-blush',
  'dambulla-food-culture': 'soft-blush',
  'bfi-london': 'soft-sky',
  'bfi-dayrate-dream': 'soft-sky',
  'what-i-bring': 'vivid-yellow',
  'why-fits-karya': 'soft-chalk',
  'in-their-words': 'charcoal',
  'by-the-numbers-reprise': 'charcoal',
  'for-love': 'soft-chalk',
  close: 'charcoal',
};

export function getSurfaceForSlide(slideId: string, fallback: KaryaSurface): KaryaSurface {
  return SLIDE_SURFACE_MAP[slideId] || fallback;
}

export interface KaryaMediaItem {
  src?: string;
  video?: string;
  alt: string;
  caption?: string;
  credit?: string;
  details?: string;
  href?: string;
  provider?: 'youtube' | 'vimeo' | 'internal' | 'external' | 'mp4';
  missingLabel?: string;
  aspect?: 'landscape' | 'portrait' | 'square' | 'wide';
  magnifier?: boolean;
  fullSrc?: string;
  contain?: boolean;
  embedDirect?: boolean;
  previewHref?: string;
}

export interface KaryaEntry {
  id: string;
  aliases?: string[];
  title: string;
  meta: string;
  roleLabel?: string;
  role?: string;
  note?: string;
  fit?: string;
  keywords?: string[];
  link?: { label: string; href: string; external?: boolean };
  media: KaryaMediaItem[];
  pdfGallery?: {
    folder: string;
    count: number;
    cover: string;
    label: string;
  };
  flipbook?: {
    folder: string;
    count: number;
    title: string;
  };
  layout?: 'photo-gallery' | 'hero' | 'duo' | 'duo-mixed' | 'trio' | 'single' | 'strip' | 'case-study' | 'deck-scroll' | 'vault-split' | 'flipbook' | 'cries-wip' | 'cries-cover' | 'cries-spread' | 'cine-split' | 'photo-reader' | 'bfi-invoice-split' | 'photo-note' | 'writing-strip' | 'auto-4' | 'auto-5' | 'feature-left' | 'feature-left-4' | 'gallery-5' | 'gallery-6' | 'gallery-7' | 'grid-3x2' | 'grid-9' | 'food-15' | 'landscape-15' | 'bhaguni-15' | 'bhaguni-19' | 'bhaguni-set-15' | 'bhaguni-set-17' | 'contact-15' | 'contact-30' | 'workshop-11' | 'grid-4' | 'grid-7';
  surface?: KaryaSurface;
}

export interface KaryaJourneyStop {
  id: string;
  place: string;
  keywords: string[];
  href?: string;
  linkLabel?: string;
  image?: string;
  imageAlt?: string;
  missingLabel?: string;
}

export interface KaryaPillar {
  index: string;
  title: string;
  keywords: string[];
}

export interface KaryaChapter {
  id: string;
  number: string;
  title: string;
  surface: KaryaSurface;
  kind: 'cover' | 'pillars' | 'metrics' | 'journey' | 'films' | 'collection' | 'capability-wall' | 'alignments' | 'testimonials' | 'statement' | 'close';
  subtitle?: string;
  pillars?: KaryaPillar[];
  stops?: KaryaJourneyStop[];
  entries?: KaryaEntry[];
  press?: { label: string; href: string }[];
  reel?: { src: string; label: string; link: string };
  capabilities?: { word: string; weight: 'bold' | 'thin' | 'serif' }[];
  alignments?: string[];
}

const r2 = (path: string) => `https://assets.abodid.com/${path}`;
const sb = (path: string) =>
  `https://jwipqbjxpmgyevfzpjjx.supabase.co/storage/v1/object/public/${path}`;

export const KARYA_CONTACT = {
  name: 'Abodid Sahoo',
  emailRca: 'abodid@network.rca.ac.uk',
  emailMain: 'hello@abodid.com',
  phoneIndia: '+91 94390 94370',
  phoneUk: '+44 7522 258768',
  website: 'https://abodid.com',
  showreel: 'https://assets.abodid.com/videos/landing-page/showreel-2025.mp4',
  cvUrl: 'https://assets.abodid.com/documents/cv/Abodid-Sahoo-2026-CV.pdf',
  superprofUrl:
    'https://www.superprof.co.uk/highly-experienced-video-production-professional-teaching-video-editing-and-colour-grading-all-levels-across-all-age-groups.html',
};

export const KARYA_CHAPTERS: KaryaChapter[] = [
  {
    id: 'cover',
    number: '01',
    title: 'Abodid Sahoo',
    surface: 'grid-ivory',
    kind: 'cover',
    subtitle: 'Photographer, Filmmaker, Researcher & Educator',
    entries: [
      {
        id: 'cover-identity',
        title: 'Prepared for Karya',
        meta: '',
        keywords: ['Storytelling Team', 'Field + Strategy', 'Scroll or Deck'],
        media: [
          {
            src: r2('photos/variants/landing-page-01/800/35-img-0652-edited-comp-0200b8a693.webp'),
            alt: 'Portrait of Abodid Sahoo',
            aspect: 'portrait',
          },
        ],
      },
    ],
  },
  {
    id: 'right-hand',
    number: '02',
    title: 'My World',
    surface: 'charcoal',
    kind: 'pillars',
    pillars: [
      {
        index: '01',
        title: 'Photography & Filmmaking',
        keywords: ['Solo shoots', 'Documentary & brand films', 'Edit & colour grade'],
      },
      {
        index: '02',
        title: 'Exhibitions & Print',
        keywords: ['Spatial installations', 'Safety checks', 'Photo books & zines', 'Live documentation'],
      },
      {
        index: '03',
        title: 'Research & Ethics',
        keywords: ['Visual ethnography', 'Informed consent', 'Sensitive interviews', 'Archival systems'],
      },
      {
        index: '04',
        title: 'Workshops & Teaching',
        keywords: ['Community workshops', 'Working with children', '1:1 mentoring', 'Facilitation'],
      },
    ],
  },
  {
    id: 'filmmaking',
    number: '04',
    title: 'Video Showreel',
    surface: 'backdrop-1',
    kind: 'films',
    reel: {
      src: r2('videos/landing-page/showreel-2025.mp4'),
      label: 'Showreel: Director · DOP · Editor · Colourist · Sound',
      link: '/films',
    },
    entries: [
      {
        id: 'odisha-tourism',
        title: 'Travel & Tourism Films',
        meta: 'Odisha Tourism · Guatemala Tourism',
        note: 'Odisha Tourism, Guatemala Tourism',
        role: 'Director, Producer, Editor, Colourist, Sound',
        fit: 'Narrative travel films showcasing culture.',
        layout: 'duo',
        surface: 'soft-sand',
        media: [
          {
            src: sb('misc/video-thumbnails/odisha-tourism.webp'),
            alt: 'Odisha Tourism film thumbnail',
            caption: 'Odisha Tourism',
            href: 'https://vimeo.com/265220711',
            provider: 'vimeo',
            aspect: 'landscape',
          },
          {
            src: sb('misc/video-thumbnails/guatemala-tourism.webp'),
            alt: 'Guatemala Tourism film thumbnail',
            caption: 'Guatemala Tourism',
            href: 'https://www.youtube.com/watch?v=M2qFEgO-qoc',
            provider: 'youtube',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'budweiser-wk',
        aliases: ['bloombai', 'budweiser-streetwear'],
        title: 'Fashion Films',
        meta: 'Budweiser Streetwear · Bloombai · Animal × Pursuit of Portraits',
        note: 'Budweiser Streetwear, Bloombai (Animal × Pursuit of Portraits)',
        role: 'Director, Cinematographer, Editor, Colourist & Sound',
        fit: 'Pulling off films with extremely lean crews (1–3 members).',
        layout: 'duo',
        surface: 'soft-blush',
        media: [
          {
            src: sb('misc/video-thumbnails/budweiser-streetwear.webp'),
            alt: 'Budweiser Streetwear campaign film thumbnail',
            caption: 'Budweiser Streetwear',
            href: 'https://vimeo.com/451507630?fl=pl&fe=vl',
            provider: 'vimeo',
            aspect: 'landscape',
          },
          {
            src: sb('misc/video-thumbnails/bloombai.webp'),
            alt: 'Bloombai fashion film thumbnail',
            caption: 'Bloombai',
            href: 'https://vimeo.com/411314960',
            provider: 'vimeo',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'show-me-the-way',
        aliases: ['akelapan'],
        title: 'Music Videos',
        meta: 'Akelapan · Show Me the Way · Mumbai & remote locations',
        note: 'Akelapan, Show Me the Way',
        role: 'Direction · Cinematography · Post-production',
        fit: 'Music-led visual storytelling.',
        layout: 'duo',
        surface: 'backdrop-1',
        media: [
          {
            src: sb('misc/video-thumbnails/akelapan.webp'),
            alt: 'Akelapan music video thumbnail',
            href: 'https://www.youtube.com/watch?v=ugOlw3Z4sbk',
            provider: 'youtube',
            aspect: 'landscape',
            caption: 'Akelapan',
            credit: 'Co-Director · DOP · VFX',
            details: '2026 · Near the Pakistan border',
          },
          {
            src: sb('misc/video-thumbnails/show-me-the-way-vh1-india.webp'),
            alt: 'Show Me the Way VH1 India music video still',
            href: 'https://www.youtube.com/watch?v=fooE0W_mFSY',
            provider: 'youtube',
            aspect: 'landscape',
            caption: 'Show Me the Way',
            credit: 'Director · DOP · Editor · Colourist · VFX',
            details: 'Mumbai · Broadcast on VH1 India',
          },
        ],
      },
      {
        id: 'hermosa',
        title: 'Brand Film Production',
        meta: 'Hindi & English · Brand film · Furnmill · ₹9,68,000 working budget',
        role: 'Director · Producer · Casting · Budgeting · Editor',
        note: 'Client: Hermosa Design Studio',
        fit: 'Bilingual films, full production.',
        layout: 'duo',
        surface: 'backdrop-2',
        link: {
          label: 'Budget PDF',
          href: '/karya/hermosa-brand-film-budget.pdf',
          external: true,
        },
        media: [
          {
            src: sb('misc/video-thumbnails/hermosa-design-studio-hindi-version.webp'),
            alt: 'Hermosa Design Studio Hindi version film still',
            href: 'https://www.youtube.com/watch?v=EMsZT9PCFms',
            provider: 'youtube',
            caption: 'Hindi',
            aspect: 'landscape',
          },
          {
            src: sb('misc/video-thumbnails/hermosa-design-studio-english-version.webp'),
            alt: 'Hermosa Design Studio English version film still',
            href: 'https://vimeo.com/1081726500',
            provider: 'vimeo',
            caption: 'English',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'hermosa-ppm',
        title: 'Brand Film Pre-Production',
        meta: 'Furnmill Brand Film · 65 pages · Treatment, Script & Working Budget',
        role: 'Moodboarding · Pre-Production Meeting (PPM) Deck Design · Budgeting',
        note: 'Client: Hermosa Design Studio',
        fit: 'Efficient planning for shoots in unexplored locations.',
        keywords: ['Brand Guidelines', 'Moodboard', 'Scripts', 'References', 'Factory Photos'],
        layout: 'deck-scroll',
        surface: 'backdrop-1',
        link: {
          label: 'Budget PDF',
          href: '/karya/hermosa-brand-film-budget.pdf',
          external: true,
        },
        media: [
          {
            src: '/karya/hermosa-budget-p1.webp',
            fullSrc: '/karya/hermosa-budget-spread.webp',
            alt: 'Hermosa Design Studio: Furnmill Brand Film Working Budget Sheet, top section (₹9,68,000 INR)',
            caption: 'Working Budget Sheet (₹9,68,000 INR)',
            aspect: 'portrait',
          },
          {
            src: '/karya/hermosa-budget-p2.webp',
            fullSrc: '/karya/hermosa-budget-spread.webp',
            alt: 'Hermosa Design Studio: Furnmill Brand Film Working Budget Sheet, totals and contact',
            caption: 'Working Budget Sheet (₹9,68,000 INR)',
            aspect: 'landscape',
          },
        ],
        pdfGallery: {
          folder: '/karya/furnmill-ppm',
          count: 65,
          cover: '/karya/furnmill-ppm-cover.webp',
          label: 'Scroll deck',
        },
      },
      {
        id: 'cinematographer-skillset',
        title: 'Recognition',
        meta: 'Featured in Rolling Stone, Homegrown, Edex Live',
        note: 'Sometimes these kind words from strangers help you go through the tough times.',
        fit: 'Because I understand how to make the work reach the right people and the media.',
        layout: 'cine-split',
        media: [
          {
            src: '/karya/cinematographer/abodid-gimbal.webp',
            alt: 'Abodid Sahoo calibrating a cinema camera on a gimbal in warm golden-hour light',
            aspect: 'portrait',
          },
          {
            alt: 'Rolling Stone India',
            caption: 'Rolling Stone',
            href: 'https://rollingstoneindia.com/watch-electronic-pop-duo-xys-cinematic-video-for-debut-single-show-me-the-way/',
            provider: 'external',
          },
          {
            alt: 'Homegrown',
            caption: 'Homegrown',
            href: 'https://homegrown.co.in/homegrown-explore/when-creative-minds-collide-xys-show-me-the-way-music-video-is-visual-pleasure',
            provider: 'external',
          },
          {
            alt: 'Edex Live',
            caption: 'Edex Live',
            href: 'https://www.edexlive.com/breaking/2021/Jan/05/four-roommates-shot-a-music-video-in-their-mumbai-flat-and-it-received-a-premiere-on-vh1-17053.html',
            provider: 'external',
          },
        ],
      },
    ],
    press: [
      {
        label: 'Rolling Stone India',
        href: 'https://rollingstoneindia.com/watch-electronic-pop-duo-xys-cinematic-video-for-debut-single-show-me-the-way/',
      },
      {
        label: 'Homegrown',
        href: 'https://homegrown.co.in/homegrown-explore/when-creative-minds-collide-xys-show-me-the-way-music-video-is-visual-pleasure',
      },
      {
        label: 'Edex Live · The New Indian Express',
        href: 'https://www.edexlive.com/breaking/2021/Jan/05/four-roommates-shot-a-music-video-in-their-mumbai-flat-and-it-received-a-premiere-on-vh1-17053.html',
      },
    ],
  },
  {
    id: 'community',
    number: '05',
    title: 'Community & Field',
    surface: 'backdrop-2',
    kind: 'collection',
    entries: [
      {
        id: 'bhaguni-kalahandi',
        title: 'Rural Location Recce',
        meta: 'Rural Locations in Odisha · Kalahandi District · 13 Frames',
        role: 'Unit Still Photographer · Rural Field Documentation',
        fit: 'Quiet rural field observation.',
        keywords: ['Feature Film', 'Rural Odisha', 'Kalahandi', 'Unit Stills', 'Respectful Distance'],
        layout: 'food-15',
        surface: 'backdrop-1',
        media: [
          {
            src: '/karya/bhaguni-kalahandi/bh-01.webp',
            alt: 'Aerial view over lush green agricultural plains and villages of rural Odisha',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-02.webp',
            alt: 'View inside a small regional aircraft cockpit en route to Kalahandi',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-03.webp',
            alt: 'Aerial view of winding roads, rivers, and forested hills in Odisha',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-04.webp',
            alt: 'Aerial frame of a village clustered beside a large pond and emerald paddy fields',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-05.webp',
            alt: 'Clear rocky stream flowing between cultivated terraces and dense greenery',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-06.webp',
            alt: 'Animal skull tied with twigs against a palm tree trunk in a rural hamlet',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-07.webp',
            alt: 'Two barefoot children walking along a bund beside green paddy fields carrying steel vessels',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-08.webp',
            alt: 'Portrait of a village resident smiling softly in dappled sunlight wearing a blue and red jersey',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-09.webp',
            alt: 'Odia stone plaque marking a rural panchayat road in Thuamul Rampur, Kalahandi district',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-10.webp',
            alt: 'Quiet portrait of a boy sitting with his red backpack before a carved green wooden doorway',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-11.webp',
            alt: 'Green village handpump overgrown with foliage beside a mud house',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-12.webp',
            alt: 'Glass bangles and blue butterfly-pea flower arranged inside folded green leaves on stone',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-13.webp',
            alt: 'Rural homestead nestled between terraced paddy fields and misty forested hills',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'bhaguni-on-set',
        title: 'Film Set (Unit Stills)',
        meta: 'Feature Film · Rural Locations in Odisha · Dance Like a Tiger · 13 Frames',
        role: 'Unit Still Photographer · Behind the Scenes',
        fit: 'Unobtrusive unit stills.',
        keywords: ['Feature Film', 'Unit Stills', 'On Set', 'Rural Odisha', 'Kalahandi'],
        layout: 'food-15',
        surface: 'backdrop-2',
        media: [
          {
            src: '/karya/bhaguni-kalahandi/set-17.webp',
            alt: 'Clapboard reading Baghuni: Dance Like a Tiger held in front of the tiger-painted performer beneath a thatched hut',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-16.webp',
            alt: 'Tiger-painted performer rehearsing beneath a thatched shelter with camera, boom mic, reflector, and crew',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-01.webp',
            alt: 'Young actress smiling on a handmade bamboo swing beneath mango branches on set',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-02.webp',
            alt: 'Warm portrait of a smiling woman in a crimson patterned sari with a delicate arm tattoo',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-03.webp',
            alt: 'Baghuni film crew gathered around camera rigs beneath thatched roofs and misty hills',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-04.webp',
            alt: 'Director wearing cap and headphones laughing warmly during the evening shoot',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-05.webp',
            alt: 'Night scene framed beneath a golden doorway as two characters face each other outside the mud home',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-06.webp',
            alt: 'Smiling actors framed together in glowing amber light inside the thatched doorway',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-07.webp',
            alt: 'Wide night view of the full Baghuni film unit lighting and shooting against the rural homestead',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-08.webp',
            alt: 'Young actress and elder filming a daylight scene beside a stone grinding block under tree shade',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-09.webp',
            alt: 'Performer smiling with eyes closed while artists brush vivid yellow body paint across his chest',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-10.webp',
            alt: 'Mirror reflection of the painted performer being prepared beside a sunlit barred window',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-11.webp',
            alt: 'Close-up detail of warm body paint being brushed above an embroidered blue and gold costume',
            aspect: 'portrait',
          },
        ],
      },
      {
        id: 'funeral-rituals-odisha',
        title: 'Funeral Documentation',
        meta: 'Odisha · Family & Community Rituals · 13 Frames · Producer: Ganesh Prasad (Ex-Google)',
        role: 'Photographer · Filmmaker · Interviewer · Researcher',
        fit: 'Trust-led ritual documentation.',
        layout: 'food-15',
        media: [
          {
            src: '/karya/funeral-rituals/fn-01.webp',
            alt: 'Elder family member seated cross-legged in white dhoti beside a leaf-plate meal during evening rituals',
            aspect: 'portrait',
          },
          {
            src: '/karya/funeral-rituals/fn-02.webp',
            alt: 'Weathered hand adorned with red and glass bangles resting in marigold petals beside a framed Odia memorial portrait',
            aspect: 'landscape',
          },
          {
            src: '/karya/funeral-rituals/fn-03.webp',
            alt: 'Woman bending gently indoors to sort bright ritual saris in warm doorway light',
            aspect: 'landscape',
          },
          {
            src: '/karya/funeral-rituals/fn-04.webp',
            alt: 'Man standing ankle-deep on a stone in the village pond holding a saffron cloth during purification rites',
            aspect: 'portrait',
          },
          {
            src: '/karya/funeral-rituals/fn-05.webp',
            alt: 'Hand arranging ritual rice offerings with kusha grass blades across a green banana leaf',
            aspect: 'landscape',
          },
          {
            src: '/karya/funeral-rituals/fn-06.webp',
            alt: 'Group of village schoolchildren in white and green uniforms smiling and giving thumbs up together',
            aspect: 'landscape',
          },
          {
            src: '/karya/funeral-rituals/fn-07.webp',
            alt: 'Portrait of a family member performing morning lakeside offerings with flowers and incense',
            aspect: 'portrait',
          },
          {
            src: '/karya/funeral-rituals/fn-08.webp',
            alt: 'Close-up of a turmeric-dusted sand altar with marigold and pink ixora blossoms beside an earthen pot',
            aspect: 'portrait',
          },
          {
            src: '/karya/funeral-rituals/fn-09.webp',
            alt: 'Family and villagers raising the white Odia memorial banner for dasaha and dwadashaha outside the courtyard at night',
            aspect: 'landscape',
          },
          {
            src: '/karya/funeral-rituals/fn-10.webp',
            alt: 'White cotton dhoti billowing up into sunlight at the edge of the village pond after bathing rituals',
            aspect: 'portrait',
          },
          {
            src: '/karya/funeral-rituals/fn-11.webp',
            alt: 'Lit clay oil lamp glowing softly inside concentric sand rings drawn on the floor',
            aspect: 'landscape',
          },
          {
            src: '/karya/funeral-rituals/fn-12.webp',
            alt: 'Elders and women gathered inside a blue-walled room during prayers with folded hands',
            aspect: 'landscape',
          },
          {
            src: '/karya/funeral-rituals/fn-13.webp',
            alt: 'Community members seated along the village lane for the daytime memorial feast under the white pandal',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'educate-girls',
        title: 'Documentary Filmmaking',
        meta: 'Educate Girls · Rajasthan · NGO Documentary · Sovni & Monica',
        note: 'Client: Educate Girls',
        role: 'Editor · Colourist · Sound Designer',
        fit: 'Dignity-led documentary editing.',
        layout: 'duo',
        media: [
          {
            src: sb('misc/video-thumbnails/educate-girls-sovni.webp'),
            alt: 'Educate Girls: Sovni documentary thumbnail',
            href: 'https://www.youtube.com/watch?v=rgi6gSZiWqE',
            provider: 'youtube',
            caption: 'Sovni',
            aspect: 'landscape',
          },
          {
            src: sb('misc/video-thumbnails/educate-girls-monica.webp'),
            alt: 'Educate Girls: Monica documentary thumbnail',
            href: 'https://www.youtube.com/watch?v=LwUfhr4hB5Y',
            provider: 'youtube',
            caption: 'Monica',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'living-room-tour',
        title: 'Nonfiction Storytelling',
        meta: 'The Pursuit of Portraits, New York · Pride & Love Editions',
        note: 'Client: The Pursuit of Portraits, New York',
        role: 'Editor · Colourist · Motion · Sound',
        fit: 'Intimate documentary edits.',
        layout: 'duo',
        media: [
          {
            src: sb('misc/video-thumbnails/pride-edition-the-living-room-tour.webp'),
            alt: 'The Living Room Tour Pride Edition thumbnail',
            href: 'https://www.youtube.com/watch?v=tSVvI_nMZD8',
            provider: 'youtube',
            caption: 'Pride Edition',
            aspect: 'landscape',
          },
          {
            src: sb('misc/video-thumbnails/love-edition-the-living-room-tour.webp'),
            alt: 'The Living Room Tour Love Edition thumbnail',
            href: 'https://www.youtube.com/watch?v=DcAOTVnof6I',
            provider: 'youtube',
            caption: 'Love Edition',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'fhf-preservation',
        title: 'Long-form Writing',
        meta: 'Essays, Memoirs & Book Excerpts · abodid.com',
        role: 'Writer · Essayist · AV Facilitation Expert',
        fit: 'Long-form essays and lived memoirs.',
        layout: 'photo-reader',
        link: { label: 'Read all essays', href: '/blog' },
        media: [
          {
            src: sb('blog/covers/1768387489315_yhwphx6kr.webp'),
            alt: 'Film Heritage Foundation preservation workshop in Bhubaneswar',
            caption: 'Film Heritage Foundation',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'dambulla-food-culture',
        title: 'Food & Local Culture',
        meta: 'Baappa’s Tasty Roti · Dambulla, Sri Lanka · 5-Star Kitchen · 13 Photographs',
        role: 'Photographer · Field Storyteller · Researcher',
        fit: 'Trust-led food stories.',
        keywords: ['Food Culture', 'Permission First', 'Intimate Process', 'Sri Lanka', 'Conversation'],
        layout: 'food-15',
        surface: 'backdrop-3',
        media: [
          {
            src: '/karya/dambulla-food/food-01.webp',
            alt: 'Wooden kitchen rack stacked with blenders, lids, mugs, and utensils inside Baappa’s Tasty Roti in Dambulla',
            aspect: 'landscape',
          },
          {
            src: '/karya/dambulla-food/food-02.webp',
            alt: 'Gas stove, seasoned woks, spice rack, and marble wall inside the family kitchen',
            aspect: 'landscape',
          },
          {
            src: '/karya/dambulla-food/food-03.webp',
            alt: 'Hand holding a coconut as a curved kitchen blade splits it open with dust bursting mid-air',
            aspect: 'portrait',
          },
          {
            src: '/karya/dambulla-food/food-04.webp',
            alt: 'Hand-cranking a mounted metal coconut scraper over a steel bowl',
            aspect: 'portrait',
          },
          {
            src: '/karya/dambulla-food/food-05.webp',
            alt: 'Cook moving barefoot across the lived-in kitchen floor beside wooden prep tables and blue gas cylinder',
            aspect: 'landscape',
          },
          {
            src: '/karya/dambulla-food/food-06.webp',
            alt: 'Cook holding a steel bowl of freshly cut marinated fish',
            aspect: 'landscape',
          },
          {
            src: '/karya/dambulla-food/food-07.webp',
            alt: 'Cook pounding ingredients in a wooden mortar and pestle beneath a bare bulb',
            aspect: 'portrait',
          },
          {
            src: '/karya/dambulla-food/food-08.webp',
            alt: 'Hands squeezing fresh lime juice into a dark clay bowl alongside green mango and grater',
            aspect: 'landscape',
          },
          {
            src: '/karya/dambulla-food/food-09.webp',
            alt: 'Fingers gently mixing coconut sambal with onion and chilli inside a clay dish',
            aspect: 'landscape',
          },
          {
            src: '/karya/dambulla-food/food-10.webp',
            alt: 'Host smiling warmly while carrying a wooden tray with dinner plates and sambal bowls',
            aspect: 'portrait',
          },
          {
            src: '/karya/dambulla-food/food-11.webp',
            alt: 'Family living room framed with portraits, clocks, wooden chairs, and colourful cushions',
            aspect: 'landscape',
          },
          {
            src: '/karya/dambulla-food/food-12.webp',
            alt: 'Cook lifting a steel lid smiling beside the wood-fired clay stove as dinner is served behind her',
            aspect: 'landscape',
          },
          {
            src: '/karya/dambulla-food/food-13.webp',
            alt: 'Freshly charred Sri Lankan coconut pol roti cooking on an iron griddle',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'irushi-tennekoon-studio',
        title: 'Studio Documentation',
        meta: 'Irushi Tennekoon · Animation Studio · Chevening Scholar · 8 Photographs',
        role: 'Photographer · Field Documenter',
        fit: 'Creative lives up close.',
        keywords: ['Art Spaces', 'Design Studios', 'People at Work', 'Animation', 'Chevening Scholar'],
        layout: 'food-15',
        surface: 'backdrop-2',
        media: [
          {
            src: '/karya/irushi-studio/studio-09.webp',
            alt: 'Irushi Tennekoon and Abodid Sahoo smiling together in front of her studio bookshelves',
            aspect: 'landscape',
          },
          {
            src: '/karya/irushi-studio/studio-07.webp',
            alt: 'Wide view of Irushi Tennekoon’s animation studio shelves filled with books, puppets, and objects',
            aspect: 'landscape',
          },
          {
            src: '/karya/irushi-studio/studio-03.webp',
            alt: 'Framed Royal College of Art Master of Arts degree resting inside the studio',
            aspect: 'landscape',
          },
          {
            src: '/karya/irushi-studio/studio-01.webp',
            alt: 'Colourful woven textiles and framed portrait artwork hung on the studio wall',
            aspect: 'portrait',
          },
          {
            src: '/karya/irushi-studio/studio-02.webp',
            alt: 'Lived-in studio coffee and water station framed by folk art, calendar, and cushions',
            aspect: 'portrait',
          },
          {
            src: '/karya/irushi-studio/studio-04.webp',
            alt: 'Corkboard pinned with children’s drawings, animation storyboard frames, and schedule notes',
            aspect: 'portrait',
          },
          {
            src: '/karya/irushi-studio/studio-05.webp',
            alt: 'Handmade character puppet perched on a shelf of art and animation books beside family photos',
            aspect: 'landscape',
          },
          {
            src: '/karya/irushi-studio/studio-06.webp',
            alt: 'Close view of animation reference books, oil pastels, framed photographs, and puppet on the studio shelf',
            aspect: 'portrait',
          },
        ],
      },
    ],
  },
  {
    id: 'rca-ethics',
    number: '06',
    title: 'RCA, Ethics & Print',
    surface: 'backdrop-1',
    kind: 'collection',
    entries: [
      {
        id: 'nid-rca-digital-direction',
        aliases: ['nid-ahmedabad'],
        title: 'Education',
        meta: 'Royal College of Art, London (2023) · National Institute of Design, Ahmedabad (2021, Discontinued) · National Institute of Technology, Rourkela (2017)',
        roleLabel: 'Education',
        role: 'MA Digital Direction (2023) · M.Des (2021, Discontinued)',
        note: 'Royal College of Art · National Institute of Design · National Institute of Technology',
        fit: 'Foundations in design, film, storytelling, and research.',
        keywords: ['Royal College of Art', 'Digital Direction MA', 'National Institute of Design', 'White City', 'Ahmedabad'],
        layout: 'feature-left-4',
        surface: 'backdrop-1',
        media: [
          {
            src: '/karya/digital-direction/rca-london-portrait.webp',
            alt: 'Abodid Sahoo seated on the steps outside the Royal College of Art in London in 2023',
            aspect: 'portrait',
          },          {
            src: '/karya/digital-direction/nit-rourkela.webp',
            alt: 'Abodid Sahoo wearing a red jacket outside the National Institute of Technology, Rourkela entrance',
            aspect: 'landscape',
          },
          {
            src: '/karya/digital-direction/rca-dyson-building.webp',
            alt: 'Royal College of Art Dyson Building in London at blue hour with a plane flying overhead',
            aspect: 'portrait',
          },
          {
            src: '/karya/digital-direction/nid-campus.webp',
            alt: 'Abodid Sahoo smiling in front of the red-brick National Institute of Design (NID) sign wall holding books',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'do-ghosts-feel-jealous',
        aliases: ['ghosts-process-film'],
        title: 'RCA Graduate Show',
        meta: 'RCA MA Digital Direction · Apple Scholarship (£28,000) · Process Film',
        role: 'Artist-Researcher · Interviewer · Photographer · Writer',
        note: 'Project: Do ghosts feel jealous if you miss the living ones more than them?',
        fit: 'Sensitive, ethical interviews.',
        keywords: ['Consent forms', 'Signed ethics', 'Deep interviews', 'What not to include'],
        layout: 'gallery-5',
        link: { label: 'Open research', href: '/research/do-ghosts-feel-jealous' },
        media: [
          {
            src: '/karya/ghosts/05-abodid-wall.webp',
            alt: 'Abodid Sahoo standing before the painted red graduate show wall: Do ghosts feel jealous if you miss the living ones more than them?',
            aspect: 'landscape',
          },
          {
            src: '/karya/ghosts/03-projection.webp',
            alt: 'Two visitors wearing headphones watching the projected handwritten photographs at RCA',
            aspect: 'landscape',
          },
          {
            src: '/karya/ghosts/04-visitor-writing.webp',
            alt: 'Gallery visitor sitting on the floor writing a response onto the printed research sheet',
            aspect: 'landscape',
          },
          {
            src: '/karya/ghosts/07-home-experience.webp',
            alt: 'Guest at Abodid’s home reading through the printed stacks, rolled archive, and handwritten sheets on the floor',
            aspect: 'landscape',
          },
          {
            src: '/karya/ghosts/02-rca-responses.webp',
            alt: 'Collection of handwritten multilingual visitor responses during the RCA Graduation Show',
            contain: true,
            aspect: 'landscape',
          },
          {
            href: 'https://www.youtube.com/embed/YbYmdq30OKM?rel=0&modestbranding=1&playsinline=1',
            alt: 'Graduate project Phase 01 process film: choosing real photographs over AI-generated images',
            provider: 'youtube',
            embedDirect: true,
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'thesis-why-did-you-cry',
        title: 'Research Paper Writing',
        meta: 'Why did you cry? · Master’s Thesis · 17 Pages',
        role: 'Author · Photographer · Researcher',
        fit: 'Research-driven writing from lived experiences.',
        keywords: ['Master’s Thesis', 'Handwritten Notes', 'Photography', 'Psychology', 'Storytelling'],
        layout: 'flipbook',
        surface: 'backdrop-1',
        flipbook: {
          folder: '/karya/thesis-why-did-you-cry',
          count: 17,
          title: 'Why did you cry?',
        },
        media: [],
      },
      {
        id: 'autoethnography-analogue',
        title: 'Research Methods',
        meta: 'Analogue Prints · Family Archive · Handwritten Inquiry · 5 Frames',
        role: 'Artist-Researcher · Archivist · Writer',
        note: 'Methodology: Autoethnography & Phototherapy',
        fit: 'Archives as visual inquiry.',
        keywords: ['Analogue Photography', 'Autoethnography', 'Handwritten Notes', 'Family Archives'],
        layout: 'auto-4',
        surface: 'backdrop-2',
        media: [
          {
            src: '/karya/autoethnography/auto-01.webp',
            alt: 'Handwritten archival family photograph reading: I think Mummy cried the most after you left.',
            contain: true,
            aspect: 'landscape',
          },
          {
            src: '/karya/autoethnography/auto-02.webp',
            alt: 'Handwritten archival family photograph reading: Do ghosts feel jealous if you miss the living ones more than them?',
            contain: true,
            aspect: 'landscape',
          },
          {
            src: '/karya/autoethnography/auto-03.webp',
            alt: 'Handwritten archival family photograph reading: The happiest photograph in the world. Keep it to yourself.',
            contain: true,
            aspect: 'landscape',
          },
          {
            src: '/karya/autoethnography/auto-04.webp',
            alt: 'Handwritten vertical diptych reading: I fell in love with photography a lil too much after I fell in love with her. Will she ever understand this connection?',
            contain: true,
            aspect: 'portrait',
          },
          {
            src: '/karya/ghosts/06-photo-strip.webp',
            alt: 'Five handwritten family photographs mounted on the gallery wall',
            aspect: 'wide',
          },
        ],
      },
      {
        id: 'books-prints-analogue',
        title: 'Books, Prints & Analogue',
        meta: 'Reading · Photo Printing · Physical Zines & Research Desks',
        role: 'Reader · Maker · Archivist',
        fit: 'Future plans for exhibitions, photo books, etc.',
        keywords: ['Books', 'Prints', 'Analogue', 'Photo Therapy', 'Sensory Ethnography'],
        layout: 'hero',
        surface: 'backdrop-3',
        media: [
          {
            src: '/karya/books-prints-analogue.webp',
            alt: 'Working desk lined with photography and ethnography books, pinned prints, handwritten notes, photo printer, and projector',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'personal-experiments',
        title: 'Creative Collaborations',
        meta: 'Photography Portfolio · Experimental Collaborations · 15 Frames',
        role: 'Photographer · Visual Artist · Collaborator',
        fit: 'Visual experimentation.',
        keywords: ['Personal Work', 'Experiments', 'Collaborations', 'India Scope', 'Play'],
        layout: 'landscape-15',
        surface: 'backdrop-3',
        media: [
          {
            src: '/karya/personal-experiments/exp-01.webp',
            alt: 'Monochrome grain photograph of two legs raised upright against a daisy-spotted field',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-02.webp',
            alt: 'Layered pink-graffiti street wall with Photobook Cafe and London poster collage',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-03.webp',
            alt: 'High-contrast monochrome photograph of scattered white petals along a dark kerb',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-04.webp',
            alt: 'Monochrome close-up of handwritten Grenfell Tower memorial messages and chalk hearts',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-05.webp',
            alt: 'Monochrome film portrait with blonde hair swept across the face in wind',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-06.webp',
            alt: 'Textured red velvet cord tangled across dark volcanic-toned soil',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-07.webp',
            alt: 'Tight monochrome grain portrait of a woman looking directly into the lens',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-08.webp',
            alt: 'Experimental portrait on a London train with handwritten calligraphy slips over both eyes',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-09.webp',
            alt: 'Monochrome performance art photograph of two robed figures moving under a brutalist canopy',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-10.webp',
            alt: 'Smiling child lying on a wooden floor playing beneath colourful painted wings',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-11.webp',
            alt: 'Overhead train-floor portrait with handwritten calligraphy paper resting on each palm',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-12.webp',
            alt: 'Slow-shutter light-trail photograph of two performers in motion on a blue-lit stage',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-13.webp',
            alt: 'Train platform figure standing with a handwritten calligraphy sheet across the back of the head',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-14.webp',
            alt: 'Extreme close-up portrait of calligraphy paper pressed against skin in warm light',
            aspect: 'landscape',
          },
          {
            src: '/karya/personal-experiments/exp-15.webp',
            alt: 'Minimal high-contrast monochrome photograph of pruned tree branches against pitch-black night sky',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'cries-unmarried-widow',
        title: 'Book Writing (WIP)',
        meta: 'Photo Book in Progress · Memoir · South Asian Grief',
        role: 'Author · Photographer · Book Maker',
        note: 'Book: Cries of an Unmarried Widow',
        fit: 'Lived research into photobooks.',
        layout: 'cries-cover',
        link: { label: 'Read full prelude', href: '/blog/cries-of-an-unmarried-widow-book-excerpt' },
        media: [
          {
            src: '/images/research-portfolio/cries-cover.jpg',
            alt: 'Cries of an Unmarried Widow book cover beside lavender flowers and a cup of coffee',
            aspect: 'square',
          },
        ],
      },
      {
        id: 'cries-unmarried-widow-excerpt',
        title: 'Experimental Photography',
        meta: 'Work in Progress · Conceptual Photographs · 13 Frames',
        role: 'Author · Photographer · Book Maker',
        fit: 'Experimental Photoshoots',
        layout: 'landscape-15',
        link: { label: 'Read full prelude', href: '/blog/cries-of-an-unmarried-widow-book-excerpt' },
        media: [
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1687-ab8572aee8.webp'),
            alt: 'Vertical study from Cries of an Unmarried Widow',
            aspect: 'portrait',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1669-dd03e060a3.webp'),
            alt: 'Woman resting her cheek sideways against tree bark in dappled woodland light',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1658-85c3fe42cc.webp'),
            alt: 'Overhead monochrome flash study of a figure on the forest floor',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1746-f6237e2f8e.webp'),
            alt: 'Symmetrical monochrome frame beneath a fallen log with arms outstretched in leaves',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1789-06b7c233bb.webp'),
            alt: 'Hand reaching forward through dark hair and forest leaves',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1808-5356adc64c.webp'),
            alt: 'Quiet full-length figure lying on a narrow slab in dark woods',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1821-3645b42603.webp'),
            alt: 'Portrait with eyes closed embracing a tree branch in soft light',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1635-543d6bc52d.webp'),
            alt: 'Conceptual study from Cries of an Unmarried Widow',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1638-d2ab2569a1.webp'),
            alt: 'Conceptual woodland frame from Cries of an Unmarried Widow',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1665-2e42244459.webp'),
            alt: 'Conceptual photograph from Cries of an Unmarried Widow',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1675-b5273872ed.webp'),
            alt: 'Light and stillness study from Cries of an Unmarried Widow',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1763-8115b21530.webp'),
            alt: 'Figure and texture study from Cries of an Unmarried Widow',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/cries-of-an-unmarried-widow/1600/_N5A1786-7d5aee1ba7.webp'),
            alt: 'Movement and shadow study from Cries of an Unmarried Widow',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'rca-bts',
        aliases: ['rca-gradshow'],
        title: 'RCA Graduate Shows & Process',
        meta: '10+ spaces · 100,000+ visitors · White City & Battersea · 6 Frames',
        role: 'Media Delivery · Spatial Planning · Print · Darkroom · Talks',
        fit: 'Large-scale exhibition ops, print, and making.',
        layout: 'grid-7',
        surface: 'backdrop-2',
        link: { label: 'View gallery', href: '/photography/digital-direction-rca-gradshow-in-white-city' },
        media: [
          {
            src: '/karya/rca/rca-01.webp',
            alt: 'RCA photograph 01',
            caption: '01',
            aspect: 'portrait',
          },
          {
            src: '/karya/rca/rca-02.webp',
            alt: 'RCA photograph 02',
            caption: '02',
            aspect: 'portrait',
          },
          {
            src: '/karya/rca/rca-03.webp',
            alt: 'RCA photograph 03',
            caption: '03',
            aspect: 'landscape',
          },
          {
            src: '/karya/rca/rca-04.webp',
            alt: 'RCA photograph 04',
            caption: '04',
            aspect: 'landscape',
          },
          {
            src: '/karya/rca/rca-06.webp',
            alt: 'RCA photograph 06',
            caption: '05',
            aspect: 'portrait',
          },
          {
            src: '/karya/rca/rca-05.webp',
            alt: 'Generative AI meets Voice talk session inside a Royal College of Art studio space',
            caption: '06',
            aspect: 'portrait',
          },
        ],
      },
    ],
  },
  {
    id: 'exhibitions',
    number: '07',
    title: 'Exhibitions in London',
    surface: 'backdrop-3',
    kind: 'collection',
    entries: [
      {
        id: 'people-experiencing-art',
        aliases: ['digital-meets-physical'],
        title: 'Art Exhibitions',
        meta: 'Exhibition Design Team · Hybrid Installations · Screens · VR · Tactile Machines · 13 Frames',
        role: 'Exhibition Design · Safety Checks · Installations · Testing · Documentation',
        fit: 'Testing, screens, sound, touch, and audience care.',
        keywords: ['Installations', 'Testing', 'Safety Checks', 'Digital + Physical', 'Tactile Media'],
        layout: 'landscape-15',
        surface: 'backdrop-3',
        media: [
          {
            src: '/karya/exhibition-design/ex-06.webp',
            alt: 'Abodid Sahoo wearing a VR headset and holding controllers while helping with installation and testing at the exhibition',
            aspect: 'landscape',
          },
          {
            src: '/karya/exhibition-design/ex-03.webp',
            alt: 'Visitor seated in blue projection light beneath prayer flags watching a documentary film at the exhibition',
            aspect: 'landscape',
          },
          {
            src: '/karya/exhibition-design/ex-05.webp',
            alt: 'Two visitors smiling and laughing while experiencing an interactive controller installation',
            aspect: 'landscape',
          },
          {
            src: '/karya/exhibition-design/ex-01.webp',
            alt: 'Two visitors sitting on a rug with headphones watching dual-screen video work mounted on concrete blocks',
            aspect: 'landscape',
          },
          {
            src: '/karya/exhibition-design/ex-02.webp',
            alt: 'Visitor wearing a VR headset with onlookers smiling in the gallery space',
            aspect: 'landscape',
          },
          {
            src: '/karya/exhibition-design/ex-04.webp',
            alt: 'Visitor holding a smartphone to experience an augmented reality artwork in the exhibition',
            aspect: 'landscape',
          },
          {
            src: '/karya/digital-physical/dual-screen-listening.webp',
            alt: 'Two visitors wearing headphones watching dual screens mounted on concrete blocks beneath a colourful mural',
            aspect: 'landscape',
          },
          {
            src: '/karya/digital-physical/vr-guided-experience.webp',
            alt: 'Facilitator guiding a visitor wearing a VR headset with live video cast on the screen behind them',
            aspect: 'landscape',
          },
          {
            src: '/karya/digital-physical/tactile-flip-archive.webp',
            alt: 'Hand turning a laser-cut wooden mechanical flip-card machine holding monochrome architectural prints',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/breathe-variations-rca-2023-abodid-sahoo-12-d06e2bea64.webp'),
            alt: 'Breathe Variations exhibition documentation at the Royal College of Art, 2023',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/breathe-variations-rca-2023-abodid-sahoo-7-e349cb9d57.webp'),
            alt: 'Gallery installation view from Breathe Variations at RCA, 2023',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/hidden-exhibition-rca-abodid-17-72de495288.webp'),
            alt: 'Hidden Exhibition at the Royal College of Art, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/hidden-exhibition-rca-abodid-35-736387d606.webp'),
            alt: 'Visitors experiencing installations at Hidden Exhibition, RCA',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'into-the-flux',
        title: 'Into the Flux',
        meta: 'International Body of Art · 10,000+ visitors · 48 hours · 13 Frames',
        role: 'Space Design · Lighting · H&S · Documentation',
        fit: 'Exhibition delivery under pressure.',
        layout: 'landscape-15',
        link: { label: 'Open exhibition', href: '/work/into-the-flux' },
        media: [
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london103-baac9bdf57.webp'),
            alt: 'A seated person surrounded by illuminated mechanical objects — Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london25-c63d120285.webp'),
            alt: 'An intricate illuminated installation of found objects — Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london3-b6f687d4a1.webp'),
            alt: 'A wall of projected text in a dark exhibition room — Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london32-9358ff9710.webp'),
            alt: 'A translucent sculptural installation illuminated in blue — Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london64-b2eb638e38.webp'),
            alt: 'A monochrome projection of a gathering in an exhibition space — Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london7-bd8c4f9201.webp'),
            alt: 'An orange-lit detail of an immersive installation — Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london88-28d7f7c01f.webp'),
            alt: 'A visitor moving through a blue-lit immersive installation — Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/into-the-flux/1600/S07B2595-71490e60e8.webp'),
            alt: 'Into the Flux exhibition documentation frame, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/into-the-flux/1600/S07B2650-06cfc442a2.webp'),
            alt: 'Into the Flux installation view, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/into-the-flux/1600/S07B2666-591161e35d.webp'),
            alt: 'Into the Flux exhibition atmosphere and lighting, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/into-the-flux/1600/S07B2768-ab24f71619.webp'),
            alt: 'Into the Flux gallery space documentation, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/into-the-flux/1600/S07B2792-8d1014711f.webp'),
            alt: 'Into the Flux spatial design and visitors, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/into-the-flux/1600/S07B2840-5ea961611f.webp'),
            alt: 'Into the Flux exhibition light study, London',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'bfi-london',
        title: 'Film Screening Documentation',
        meta: 'Commissioned · £820 One-Day Shoot · BFI Southbank · 15 Frames',
        role: 'Commissioned Photographer · Visual Storyteller',
        fit: 'Commissioned event storytelling.',
        keywords: ['BFI Southbank', 'Commissioned', '£820 Day Rate', 'Branding + Human Touch'],
        layout: 'landscape-15',
        surface: 'backdrop-3',
        link: { label: 'Open project', href: '/work/bfi' },
        media: [
          {
            src: '/karya/bfi-london/bfi-01.webp',
            alt: 'Packed BFI screening room with audience seated in red velvet chairs beneath the projector beam',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-02.webp',
            alt: 'Film screening illuminating the BFI Southbank cinema hall',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-03.webp',
            alt: 'Smiling RCA filmmaker holding flowers in the BFI foyer with an instant camera around her neck',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-04.webp',
            alt: 'Smiling graduate wearing a small crown holding three bouquets in front of the BFI library glass wall',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-05.webp',
            alt: 'RCA 2025 School of Communication Screenings title card projected inside BFI NFT2',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-06.webp',
            alt: 'Crowds mingling inside the BFI Southbank lobby beside the neon NFT3 sign',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-07.webp',
            alt: 'Audience members applauding enthusiastically inside the BFI screening auditorium',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-08.webp',
            alt: 'Group of filmmakers posing playfully outside the BFI Bar and Kitchen glass facade',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-09.webp',
            alt: 'Friends reading screening programmes and holding flowers outside BFI Southbank',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-10.webp',
            alt: 'Warm evening conversations across the BFI lounge after the screenings',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-11.webp',
            alt: 'Guest checking an event wristband beneath framed BFI film posters',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-12.webp',
            alt: 'Two smiling graduates wearing RCA lanyards beneath the glowing NFT3 neon sign',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-13.webp',
            alt: 'Three friends hugging and laughing warmly in front of BFI cinema posters',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-14.webp',
            alt: 'Illuminated BFI Southbank Riverfront exterior beneath Waterloo Bridge at dusk',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-15.webp',
            alt: 'Guests gathering on the sunlit walkway outside BFI Southbank with the BFI IMAX in the background',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'bfi-dayrate-dream',
        title: 'What was your previous CTC?',
        meta: 'BFI Day Rate · £820 × 30 Days',
        layout: 'bfi-invoice-split',
        surface: 'backdrop-2',
        media: [
          {
            src: '/karya/bfi-london/bfi-invoice.webp',
            alt: 'RCA Invoice ASLDN25-0013 for BFI London Film Screenings photoshoot (£820.00)',
            aspect: 'portrait',
            contain: true,
          },
        ],
      },
      {
        id: 'outernet-london',
        title: 'Media Space Documentation',
        meta: 'London · Royal College of Art · 2023–2025 · 15 Frames',
        role: 'Photographer · Documentation',
        fit: 'Immersive-space photography.',
        keywords: ['Outernet London', 'RCA', 'Immersive Space', 'Documentation'],
        layout: 'landscape-15',
        surface: 'backdrop-1',
        link: { label: 'View Outernet', href: '/photography/outernet-london-2025' },
        media: [
          {
            src: '/karya/outernet/outernet-01.webp',
            alt: 'Speaker presenting beneath wraparound LED screens displaying RCA artworks at Outernet London',
            aspect: 'landscape',
          },
          {
            src: '/karya/outernet/outernet-02.webp',
            alt: 'Visitor looking upward inside a towering forest projection at Outernet London',
            aspect: 'landscape',
          },
          {
            src: '/karya/outernet/outernet-03.webp',
            alt: 'Visitor standing before vibrant illustrated murals projected across Outernet London screens',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-2025/1600/Outernet-RCA-Abodid-Sahoo-GAL_2309-ae9067fd4d.webp'),
            alt: 'Outernet London 2025 RCA showcase documentation frame',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-2025/1600/Outernet-RCA-Abodid-Sahoo-GAL_2381-2f4b703d60.webp'),
            alt: 'Outernet London 2025 immersive LED screens and visitors',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-2025/1600/Outernet-RCA-Abodid-Sahoo-GAL_2554-6a8d882ad1.webp'),
            alt: 'Outernet London 2025 spatial installation view',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-2025/1600/Outernet-RCA-Abodid-Sahoo-GAL_2781-d70ae15ebc.webp'),
            alt: 'Outernet London 2025 exhibition atmosphere',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-2024/1600/8N7A0221-8461847289.webp'),
            alt: 'Outernet London 2024 RCA Digital Direction showcase',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-2024/1600/8N7A0296-66f87d439e.webp'),
            alt: 'Outernet London 2024 immersive screen projection',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-2024/1600/8N7A0354-7705f41149.webp'),
            alt: 'Outernet London 2024 visitors inside the exhibition space',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-2025/1600/Outernet-RCA-Abodid-Sahoo-GAL_2653-97aec3278e.webp'),
            alt: 'Wide architectural view of visitors gathered beneath towering wraparound LED screens at Outernet London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-rca-2023/1600/369A1103-80cebd769f.webp'),
            alt: 'Outernet London RCA 2023 showcase documentation',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-rca-2023/1600/369A1353-e9650e786b.webp'),
            alt: 'Outernet London RCA 2023 immersive exhibition view',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-2024/1600/8N7A0357-5fc59af50c.webp'),
            alt: 'Wide view of Outernet London digital screens reflecting the surrounding street',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/outernet-london-rca-2023/1600/369A1846-8c2cca8d5d.webp'),
            alt: 'Monochrome silhouettes of visitors standing before cloud projections at Outernet London',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'chris-do-adobe-firefly',
        title: 'Eklavya-Dronacharya',
        meta: 'London · Moments in Life',
        layout: 'photo-note',
        surface: 'backdrop-1',
        media: [
          {
            src: '/karya/london-moments/chris-do.webp',
            alt: 'Abodid Sahoo with Chris Do in London',
            caption: 'Chris Do',
            details: '(Pinch me!!!)',
            aspect: 'portrait',
          },
        ],
      },
    ],
  },
  {
    id: 'archives-systems',
    number: '08',
    title: 'Data, Archives & Systems',
    surface: 'backdrop-2',
    kind: 'collection',
    entries: [
      {
        id: 'cloud-memories',
        title: 'Exhibition in London',
        meta: '180,000+ archive · 80,000 printed · Union Theatre, London · 8 Frames',
        role: 'Artist, Researcher & Designer',
        note: 'Project: I Thought I Would Forget You That Night',
        fit: 'Ethical photo archiving.',
        layout: 'photo-gallery',
        link: { label: 'Open study', href: '/research/cloud-memories-algorithmic-recall' },
        media: [
          {
            src: '/karya/cloud-memories/cm-02.webp',
            alt: 'Exhibition poster outside Union Theatre in London for I thought I will forget you that night, a microphotographic exhibition by Abodid Sahoo, 27 September 2025',
            aspect: 'portrait',
          },
          {
            src: r2('photos/variants/my-life/1600/abodid-rca-project-icloud-image-cluster-05153ef77c.webp'),
            alt: 'Cluster of images from Abodid personal iCloud archive',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/my-life/1600/abodid-rca-project-icloud-images-01-bd5533f069.webp'),
            alt: 'Materialised archival prints from 80,000+ photographs',
            aspect: 'landscape',
          },
          {
            src: '/karya/cloud-memories/cm-03.webp',
            alt: 'Printed exhibition handout for I thought I will forget you that night describing how over 60,000 photographs and screenshots were compressed into a one-meter square grid',
            aspect: 'landscape',
          },
          {
            src: '/karya/cloud-memories/cm-04.webp',
            alt: 'Close-up of the curved glossy printed iCloud archive roll showing dense horizontal rows of personal photographs and screenshots',
            aspect: 'landscape',
          },
          {
            src: '/karya/cloud-memories/cm-05.webp',
            alt: 'Abodid Sahoo holding the rolled exhibition poster beside the printed iCloud archive sheet on the courtyard table at Union Theatre, London',
            aspect: 'landscape',
          },
          {
            src: '/karya/cloud-memories/cm-06.webp',
            alt: 'Visitors smiling and greeting each other in front of the exhibition poster mounted on the brick wall outside Union Theatre, London',
            aspect: 'landscape',
          },
          {
            src: '/karya/cloud-memories/cm-07.webp',
            alt: 'Abodid Sahoo smiling inside Union Theatre beside the See You Soon window sign during the exhibition',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'cambridge-cdh',
        title: 'Global Cohort',
        meta: 'University of Cambridge · Cultural Heritage Data School · 2026 · Full Bursary · 8 Frames',
        role: 'Bursary Recipient, Oral Heritage Researcher',
        note: 'University of Cambridge · Cultural Heritage Data School',
        fit: 'Oral heritage through drawing.',
        keywords: ['Intangible Heritage', 'Oral History', 'Vanishing Dialect', 'Songs to Drawings'],
        layout: 'photo-gallery',
        surface: 'backdrop-1',
        link: { label: 'Read UK 2026 memoir', href: '/uk2026' },
        media: [
          {
            src: '/karya/cambridge-cdh/cdh-04.webp',
            alt: 'Abodid Sahoo presenting a painted traditional scroll to scholars at the Cambridge Cultural Heritage Data School',
            aspect: 'landscape',
          },
          {
            src: '/karya/cambridge-cdh/cdh-03.webp',
            alt: 'Full 2026 Cambridge Cultural Heritage Data School cohort standing outside the faculty building',
            aspect: 'landscape',
          },
          {
            src: '/karya/cambridge-cdh/cdh-01.webp',
            alt: 'Six participatory sketches mapping oral tradition rhythms, Morung and Tsuki institutions, sketch complexity, and time taken',
            aspect: 'landscape',
          },
          {
            src: '/karya/cambridge-cdh/cdh-02.webp',
            alt: 'Abodid Sahoo discussing heritage preservation methods around a workshop table with Cambridge fellows',
            aspect: 'landscape',
          },
          {
            src: '/karya/cambridge-cdh/cdh-05.webp',
            alt: 'Torn yellow theme prompt slips reading Head Hunting, Season, Woman, Man, and Love beside blank drawing paper and a pen',
            aspect: 'landscape',
          },
          {
            src: '/karya/cambridge-cdh/cdh-06.webp',
            alt: 'Abodid Sahoo and collaborators presenting Format and Prompts workshop slides at the Cambridge Cultural Heritage Data School',
            aspect: 'portrait',
          },
          {
            src: '/karya/cambridge-cdh/cdh-07.webp',
            alt: 'Abodid Sahoo standing on a wooden bridge outside the Cambridge Digital Humanities building with notes and tablet',
            aspect: 'landscape',
          },
          {
            src: '/karya/cambridge-cdh/cdh-08.webp',
            alt: 'Abodid Sahoo and Eleanor from the Cambridge Digital Humanities team standing beside the Cambridge Data Schools banner',
            aspect: 'portrait',
          },
        ],
      },
      {
        id: 'obsidian-vault',
        title: 'Smart Note-Taking',
        meta: 'Knowledge System · Atomic Notes · Zettelkasten · Obsidian · RAG',
        role: 'Architect · Builder · Educator',
        note: 'Built around atomic notes and Zettelkasten methods, using Obsidian as a tool.',
        fit: 'Designing content and archival systems.',
        layout: 'vault-split',
        link: { label: 'Open live vault', href: '/obsidian-vault' },
        media: [
          {
            video: r2('videos/landing-page/obsidian-timelapse.mp4'),
            alt: 'Timelapse preview of connected Obsidian Vault knowledge system',
            provider: 'mp4',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'interactive-lab',
        title: 'Storytelling Applications',
        meta: 'Web Tools Built In-House · Sequence Room · Moodboard',
        note: 'Moodboard and Sequencer',
        role: 'AI-Assisted Coding · Concept · UX · Full-stack (Astro, Supabase, R2)',
        fit: 'Using AI to build storytelling tools and put existing archives to work.',
        layout: 'duo',
        link: { label: 'Explore Lab', href: '/lab' },
        media: [
          {
            previewHref: '/karya/moodboard-preview',
            alt: 'Moodboard interface with color spectrum search and lightbox',
            href: '/lab/moodboard',
            caption: 'Moodboard',
            aspect: 'landscape',
          },
          {
            video: r2('videos/landing-page/sequence-room.mp4'),
            alt: 'Sequence Room interactive photo sequencing canvas',
            href: '/lab/sequence-room',
            caption: 'Sequence Room',
            provider: 'mp4',
            aspect: 'landscape',
          },
        ],
      },
    ],
  },
  {
    id: 'teaching',
    number: '09',
    title: 'Workshops & Dialogue',
    surface: 'backdrop-1',
    kind: 'collection',
    entries: [
      {
        id: 'bsa-2026-conference',
        title: 'Conference Presentations',
        meta: 'British Sociological Association (BSA) 2026 · University of Manchester · 75th Annual Conference',
        roleLabel: 'Conference',
        role: 'Presenter & Session Chair',
        fit: 'Research talks and chairing.',
        keywords: ['BSA 2026', 'Presenter', 'Session Chair', 'Cloud Memories', 'Manchester'],
        layout: 'photo-gallery',
        surface: 'backdrop-2',
        link: { label: 'Academic portfolio', href: '/academic-portfolio' },
        media: [
          {
            src: '/karya/bsa-2026/bsa-01.webp',
            alt: 'Abodid Sahoo presenting his Cloud Memories and Algorithmic Recall poster to delegates at BSA 2026',
            aspect: 'landscape',
          },
          {
            src: '/karya/bsa-2026/bsa-05.webp',
            alt: 'Abodid Sahoo and Yashaswinee Sahoo standing beside the BSA 75 Years of Sociology banner at the 2026 annual conference',
            aspect: 'landscape',
          },
          {
            src: '/karya/bsa-2026/bsa-02.webp',
            alt: 'Delegates gathered inside the main Gothic hall during the BSA 2026 75th Annual Conference social in Manchester',
            aspect: 'landscape',
          },
          {
            src: '/karya/bsa-2026/bsa-03.webp',
            alt: 'Abodid Sahoo chairing a session and speaking with delegates at the University of Manchester during BSA 2026',
            aspect: 'landscape',
          },
          {
            src: '/karya/bsa-2026/bsa-04.webp',
            alt: 'Abodid Sahoo standing on a wooden campus bridge with notes and tablet during the conference',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'cambridge-du-nift',
        title: 'Expert Lectures',
        meta: 'Cambridge · Delhi University · NIFT · Utkal University',
        role: 'Visiting Lecturer · Workshop Lead · Moderator',
        fit: 'Participatory storytelling workshops.',
        keywords: ['CDH 2027 module', 'DU 50+ students', 'NIFT Bhubaneswar', 'Utkal University panel'],
        layout: 'photo-gallery',
        link: { label: 'Academic portfolio', href: '/academic-portfolio' },
        media: [
          {
            src: '/karya/workshops-teaching/nift-retail-window.webp',
            contain: true,
            alt: 'Title slide from NIFT lecture: The Retail Window — Material, Memory, Prop Design, Regional Craft, Budgeting',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshops-teaching/nift-02.webp',
            alt: 'Abodid Sahoo teaching design students at NIFT Bhubaneswar on 3 November 2026 in front of a projected portfolio screen',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshops-teaching/nift-01.webp',
            alt: 'Abodid Sahoo speaking to students during a design workshop at NIFT Bhubaneswar',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/my-life/1600/abodid-bsa-2026-conference-01-a67a42ea76.webp'),
            alt: 'Abodid Sahoo speaking to delegates at BSA Annual Conference 2026',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'ethnographic-filmmaking-workshop',
        title: 'Filmmaking Workshops',
        meta: 'Sociology Department, University of Delhi · 57 pages',
        role: 'Workshop Lead · Guest Lecturer · Curriculum Designer',
        note: 'Ethnographic filmmaking · 57-slide workshop deck',
        fit: 'Visual ethnography and hands-on field filmmaking.',
        keywords: ['Delhi University', 'Sociology', 'Ethnographic Filmmaking', '57-Slide Deck'],
        layout: 'deck-scroll',
        surface: 'backdrop-2',
        link: {
          label: 'Open PDF',
          href: 'https://assets.abodid.com/documents/Ethnographic-Filmmaking-Workshop-by-Abodid-Sahoo-for-Delhi-University-Send-to-Students.pdf',
          external: true,
        },
        media: [],
        pdfGallery: {
          folder: '/karya/ethnographic-filmmaking-workshop',
          count: 57,
        },
      },
      {
        id: 'superprof',
        title: 'Video Editing Workshops',
        meta: 'Superprof · 5.0 rating · 5 reviews · 10 students · Premiere, Colour, Story',
        role: 'Tutor · Editing Mentor',
        fit: 'Practical editing mentorship.',
        layout: 'duo',
        link: { label: 'Superprof profile', href: KARYA_CONTACT.superprofUrl, external: true },
        media: [
          {
            src: '/karya/superprof-profile.webp',
            alt: 'Superprof tutor profile showing 5.0 rating, 5 reviews, 10 students taught, Recommended badge, and 1h response time',
            contain: true,
            aspect: 'landscape',
          },
          {
            src: '/karya/superprof-reviews.webp',
            alt: 'Student reviews on Superprof from Michael, Vivek, Yashaswinee, Andy, and Ali',
            contain: true,
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'children-community-workshop',
        title: 'Community Workshop with Children',
        meta: 'London · Cross-Cultural Participatory Workshop · 11 Photographs',
        role: 'Facilitator · Activity Designer · Documenter',
        fit: 'Tactile stories with children.',
        keywords: ['Facilitation', 'Documentation', 'Activity Design', 'Children', 'Multi-cultural'],
        layout: 'workshop-11',
        surface: 'backdrop-2',
        media: [
          {
            src: '/karya/workshop-children/ws-01.webp',
            alt: 'Abodid Sahoo facilitating children seated with colourful paper strips during the community workshop',
            aspect: 'portrait',
          },
          {
            src: '/karya/workshop-children/ws-02.webp',
            alt: 'Abodid crouching on the floor preparing clay activity materials',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshop-children/ws-03.webp',
            alt: 'Child sculpting miniature clay figures on green and blue paper',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshop-children/ws-04.webp',
            alt: 'Wide view of children and facilitators gathered around a giant white floor canvas',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshop-children/ws-05.webp',
            alt: 'Group circle activity led by Abodid and co-facilitators on the floor canvas',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshop-children/ws-06.webp',
            alt: 'Two children collaborating closely while drawing with purple markers',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshop-children/ws-07.webp',
            alt: 'Abodid engaging children in conversation around their collective floor mural',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshop-children/ws-08.webp',
            alt: 'Cardboard tray holding finished clay and paper garden artworks created by the children',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshop-children/ws-09.webp',
            alt: 'Facilitator holding four cups of sensory materials including rose petals, mint, and lavender',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshop-children/ws-10.webp',
            alt: 'Overhead angle of children and adults drawing together across the floor mural',
            aspect: 'landscape',
          },
          {
            src: '/karya/workshop-children/ws-11.webp',
            alt: 'Close-up detail of the collaborative expressive drawings created during the workshop',
            aspect: 'landscape',
          },
        ],
      },
    ],
  },
  {
    id: 'teaching-notes',
    number: '09',
    title: 'Workshop Testimonials',
    surface: 'soft-sand',
    kind: 'testimonials',
  },
  {
    id: 'what-i-bring',
    number: '10',
    title: 'Swiss Army Knife',
    surface: 'vivid-yellow',
    kind: 'capability-wall',
    capabilities: [
      // Row 1 (3 — gently narrower)
      { word: 'Editing', weight: 'thin' },
      { word: 'Soft Skills', weight: 'bold' },
      { word: 'Content Systems', weight: 'serif' },
      // Row 2 (3 — wider)
      { word: 'Ethical Research', weight: 'bold' },
      { word: 'Field Photography', weight: 'thin' },
      { word: 'Digital Archiving', weight: 'serif' },
      // Row 3 (3 — widest centerpiece)
      { word: 'Documentary Filmmaking', weight: 'bold' },
      { word: 'Participatory Storytelling', weight: 'serif' },
      { word: 'Exhibition Curation', weight: 'thin' },
      // Row 4 (3 — wider)
      { word: 'Brand Guidelines', weight: 'serif' },
      { word: 'Visual Branding', weight: 'bold' },
      { word: 'Website & Backend', weight: 'thin' },
      // Row 5 (3 — gently narrower)
      { word: 'Team Building', weight: 'bold' },
      { word: 'Conversations', weight: 'thin' },
      { word: 'Inspiring People', weight: 'serif' },
    ],
  },
  {
    id: 'why-fits-karya',
    number: '11',
    title: 'How would I be able to contribute to Karya?',
    surface: 'soft-chalk',
    kind: 'alignments',
    alignments: [
      'Trust-led field observation and ethical interviews.',
      'End-to-end documentary and brand films with lean crews.',
      'Exhibition design, print, and physical photobooks.',
      'Ethical archives and AI-assisted storytelling tools.',
      'Participatory workshops, teaching, and mentoring.',
    ],
  },
  {
    id: 'in-their-words',
    number: '11',
    title: 'Client Testimonials',
    surface: 'charcoal',
    kind: 'testimonials',
  },
  {
    id: 'by-the-numbers-reprise',
    number: '12',
    title: 'One person.',
    subtitle: 'From the field to final archives.',
    surface: 'charcoal',
    kind: 'metrics',
  },
  {
    id: 'close',
    number: '13',
    title: 'Ready to build with Karya.',
    surface: 'charcoal',
    kind: 'close',
    subtitle: 'Listen. Travel. Document. Archive. Build.',
  },
  {
    id: 'for-love',
    number: '14',
    title: 'The things we do for love.',
    surface: 'soft-chalk',
    kind: 'statement',
  },
];
