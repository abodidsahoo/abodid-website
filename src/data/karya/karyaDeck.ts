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

export type KaryaSectionId = 'prime' | 'karya-fit' | 'storytelling' | 'field';

export interface KaryaSection {
  id: KaryaSectionId;
  number: string;
  title: string;
  shortLabel: string;
}

export const KARYA_SECTIONS: KaryaSection[] = [
  { id: 'prime', number: '01', title: 'Core Work', shortLabel: 'Core Work' },
  { id: 'karya-fit', number: '02', title: 'Karya Fit', shortLabel: 'Karya Fit' },
  { id: 'storytelling', number: '03', title: 'Storytelling', shortLabel: 'Storytelling' },
  { id: 'field', number: '04', title: 'Field & Video', shortLabel: 'Field & Video' },
];

export const KARYA_KEY_METRICS = [
  { value: '6+', label: 'years in Creative\nDirection & Exhibition Design', tone: 'muted' },
  { value: '180k+', label: 'photographs\narchived', tone: 'muted' },
  { value: '346', label: 'connected notes\nin Obsidian', tone: 'muted' },
  { value: '£820', label: 'one-day BFI\ncommission', tone: 'bright' },
] as const;

const SLIDE_SECTION_MAP: Record<string, KaryaSectionId> = {
  // 01 · Major Prime
  cover: 'prime',
  'right-hand': 'prime',
  'by-the-numbers': 'prime',
  filmmaking: 'prime',
  'nid-rca-digital-direction': 'prime',
  'do-ghosts-feel-jealous': 'prime',
  'ghosts-process-film': 'prime',
  'thesis-why-did-you-cry': 'prime',
  'autoethnography-analogue': 'prime',
  'cries-unmarried-widow': 'prime',
  'cries-unmarried-widow-excerpt': 'prime',

  // 02 · Karya Job Fit
  'cambridge-cdh': 'karya-fit',
  'bsa-2026-conference': 'karya-fit',
  'cloud-memories': 'karya-fit',
  'obsidian-vault': 'karya-fit',
  'interactive-lab': 'karya-fit',
  'people-experiencing-art': 'karya-fit',
  'digital-meets-physical': 'karya-fit',
  'into-the-flux': 'karya-fit',
  'rca-gradshow': 'karya-fit',
  'outernet-london': 'karya-fit',
  'outernet-frameless': 'karya-fit',

  // 03 · Storytelling Team
  hermosa: 'storytelling',
  'hermosa-ppm': 'storytelling',
  'children-community-workshop': 'storytelling',
  'cambridge-du-nift': 'storytelling',
  superprof: 'storytelling',
  'books-prints-analogue': 'storytelling',
  'all-stories-about-hands': 'storytelling',
  'personal-experiments': 'storytelling',
  'irushi-tennekoon-studio': 'storytelling',
  'chris-do-adobe-firefly': 'storytelling',
  'rca-bts': 'storytelling',
  'odia-craft-abroad': 'storytelling',
  'fhf-preservation': 'storytelling',

  // 04 · Field Photo & Video
  'roots-and-routes': 'field',
  'bhaguni-kalahandi': 'field',
  'bhaguni-on-set': 'field',
  'funeral-rituals-odisha': 'field',
  'dambulla-food-culture': 'field',
  'educate-girls': 'field',
  'bfi-london': 'field',
  'bfi-dayrate-dream': 'field',
  'odisha-tourism': 'field',
  'guatemala-tourism': 'field',
  'budweiser-wk': 'field',
  'budweiser-streetwear': 'field',
  bloombai: 'field',
  'show-me-the-way': 'field',
  'living-room-tour': 'field',
  'jawa-rajasthan': 'field',
  akelapan: 'field',
  'cinematographer-skillset': 'field',
  'what-i-bring': 'field',
  close: 'field',
};

export function getSectionForSlide(slideId: string): KaryaSection {
  const id = SLIDE_SECTION_MAP[slideId] || 'storytelling';
  return KARYA_SECTIONS.find((s) => s.id === id) || KARYA_SECTIONS[0];
}

// Cohesive soft-palette continuity map:
// Consecutive slides within the same project or thematic cluster share one calm background,
// then alternate softly so viewers instantly recognize project continuations vs. new chapters.
const SLIDE_SURFACE_MAP: Record<string, KaryaSurface> = {
  // 01 · Core Work (9 slides)
  cover: 'soft-chalk',
  'by-the-numbers': 'charcoal',
  filmmaking: 'charcoal',
  'nid-rca-digital-direction': 'soft-sand',
  'do-ghosts-feel-jealous': 'soft-blush',
  'ghosts-process-film': 'soft-blush',
  'thesis-why-did-you-cry': 'soft-blush',
  'autoethnography-analogue': 'soft-sage',
  'cries-unmarried-widow': 'soft-sage',
  'cries-unmarried-widow-excerpt': 'soft-sage',

  // 02 · Karya Fit (12 slides)
  'right-hand': 'charcoal',
  'people-experiencing-art': 'soft-sky',
  'digital-meets-physical': 'soft-sky',
  'into-the-flux': 'soft-sky',
  'rca-gradshow': 'soft-sand',
  'outernet-london': 'soft-sand',
  'outernet-frameless': 'soft-sand',
  'cloud-memories': 'soft-chalk',
  'cambridge-cdh': 'soft-chalk',
  'obsidian-vault': 'soft-sage',
  'interactive-lab': 'soft-sage',
  'bsa-2026-conference': 'soft-sage',

  // 03 · Storytelling (15 slides)
  hermosa: 'soft-blush',
  'hermosa-ppm': 'soft-blush',
  'odia-craft-abroad': 'soft-sand',
  'fhf-preservation': 'soft-sand',
  'irushi-tennekoon-studio': 'soft-chalk',
  'books-prints-analogue': 'soft-chalk',
  'all-stories-about-hands': 'soft-blush',
  'personal-experiments': 'soft-blush',
  'rca-bts': 'soft-sage',
  'chris-do-adobe-firefly': 'soft-sage',
  'cambridge-du-nift': 'soft-sand',
  superprof: 'soft-sand',
  'children-community-workshop': 'soft-sky',

  // 04 · Field & Video (18 slides)
  'roots-and-routes': 'soft-chalk',
  'odisha-tourism': 'soft-sand',
  'guatemala-tourism': 'soft-sand',
  'budweiser-wk': 'soft-blush',
  'budweiser-streetwear': 'soft-blush',
  bloombai: 'soft-sky',
  'show-me-the-way': 'soft-sky',
  'jawa-rajasthan': 'soft-sage',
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
  href?: string;
  provider?: 'youtube' | 'vimeo' | 'internal' | 'external' | 'mp4';
  missingLabel?: string;
  aspect?: 'landscape' | 'portrait' | 'square' | 'wide';
  magnifier?: boolean;
  fullSrc?: string;
  contain?: boolean;
  embedDirect?: boolean;
}

export interface KaryaEntry {
  id: string;
  title: string;
  meta: string;
  role?: string;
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
  layout?: 'hero' | 'duo' | 'duo-mixed' | 'trio' | 'single' | 'strip' | 'case-study' | 'deck-scroll' | 'vault-split' | 'flipbook' | 'cries-wip' | 'cries-cover' | 'cries-spread' | 'cine-split' | 'auto-5' | 'feature-left' | 'feature-left-4' | 'gallery-5' | 'gallery-6' | 'gallery-7' | 'grid-3x2' | 'grid-9' | 'food-15' | 'landscape-15' | 'bhaguni-15' | 'bhaguni-19' | 'bhaguni-set-15' | 'bhaguni-set-17' | 'contact-15' | 'contact-30' | 'workshop-11' | 'grid-4' | 'grid-7';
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
  kind: 'cover' | 'pillars' | 'journey' | 'films' | 'collection' | 'capability-wall' | 'close';
  subtitle?: string;
  pillars?: KaryaPillar[];
  stops?: KaryaJourneyStop[];
  entries?: KaryaEntry[];
  press?: { label: string; href: string }[];
  reel?: { src: string; label: string; link: string };
  capabilities?: { word: string; weight: 'bold' | 'thin' | 'serif' }[];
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
        meta: 'India & UK · 6+ Years in Creative Direction & Exhibition Design · RCA Apple Scholar · Cambridge CDH · BSA 2026',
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
        keywords: ['Solo shoots', 'Documentary & brand films', 'Edit & colour grade', 'Analogue & digital'],
      },
      {
        index: '02',
        title: 'Exhibitions & Print',
        keywords: ['Spatial installations', 'Safety & tech delivery', 'Photo books & zines', 'Live documentation'],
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
    id: 'roots-and-routes',
    number: '03',
    title: 'Roots & Routes',
    surface: 'backdrop-3',
    kind: 'journey',
    subtitle: 'Dissolving assumptions. Cross-cultural fluency. Pathways out of small towns.',
    stops: [
      {
        id: 'odisha-roots',
        place: 'Baripada · Nayagarh · Bhadrak',
        keywords: ['Small-town roots', 'Village home', 'Father’s push for education'],
      },
      {
        id: 'nit-rourkela',
        place: 'NIT Rourkela',
        keywords: ['Mechanical + Mechatronics', 'Photogrammetry', 'Filmmaking club president'],
        image: '/images/research-portfolio/photogrammetry-poster.jpg',
        imageAlt: 'Photogrammetry research poster using drone imagery from NIT Rourkela',
        href: '/research/photogrammetry-physical-evidence',
        linkLabel: 'View study',
      },
      {
        id: 'rajasthan',
        place: 'Kota · Jaipur · Rajasthan',
        keywords: ['Early roots', 'Educate Girls', 'Jawa on the ground'],
        image: sb('misc/video-thumbnails/educate-girls-sovni.webp'),
        imageAlt: 'Educate Girls: Sovni documentary still in Rajasthan',
        href: 'https://www.youtube.com/watch?v=rgi6gSZiWqE',
        linkLabel: 'Watch Sovni',
      },
      {
        id: 'mumbai',
        place: 'Mumbai',
        keywords: ['Film school', 'One-man crew', 'VH1 broadcast'],
        image: sb('misc/video-thumbnails/show-me-the-way-vh1-india.webp'),
        imageAlt: 'Show Me the Way music video shot in Mumbai',
        href: 'https://www.youtube.com/watch?v=fooE0W_mFSY',
        linkLabel: 'Watch film',
      },
      {
        id: 'india-travels',
        place: 'Northeast · Shillong · Varanasi · Kerala',
        keywords: ['Real people', 'Love stories', 'Wedding films'],
      },
      {
        id: 'grandmother-rituals',
        place: 'Odisha · Last Month',
        keywords: ['Grandmother’s funeral rituals', 'Conversations on death', 'Oral histories'],
        image: r2('photos/variants/my-life/1600/abodid-project-photo-writing-fukun-01-e296f2206e.webp'),
        imageAlt: 'Handwritten reflections layered over family photographs',
      },
    ],
  },
  {
    id: 'filmmaking',
    number: '04',
    title: 'Showreel',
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
        title: 'Odisha Tourism',
        meta: 'First career project · Odisha · Commercial',
        role: 'Director · Producer · Editor · Colourist',
        fit: 'Early solo ownership across regional landscapes and culture.',
        layout: 'hero',
        media: [
          {
            src: sb('misc/video-thumbnails/odisha-tourism.webp'),
            alt: 'Odisha Tourism film thumbnail',
            href: 'https://vimeo.com/265220711',
            provider: 'vimeo',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'guatemala-tourism',
        title: 'Guatemala Tourism',
        meta: 'International travel · Pursuit of Portraits',
        role: 'Editor · Colourist · Sound Designer',
        fit: 'Cultural travel pacing shaped across continents.',
        layout: 'single',
        surface: 'backdrop-2',
        media: [
          {
            src: sb('misc/video-thumbnails/guatemala-tourism.webp'),
            alt: 'Guatemala Tourism film thumbnail',
            href: 'https://www.youtube.com/watch?v=M2qFEgO-qoc',
            provider: 'youtube',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'budweiser-wk',
        title: 'Budweiser: Bud Banter Club',
        meta: 'Wieden+Kennedy · Commercial trailer',
        role: 'Editor',
        fit: 'Long-form narrative distilled with global agency discipline.',
        layout: 'single',
        surface: 'backdrop-3',
        media: [
          {
            src: sb('misc/video-thumbnails/budweiser-bud-banter-club.webp'),
            alt: 'Budweiser Bud Banter Club thumbnail',
            href: 'https://vimeo.com/1081716668',
            provider: 'vimeo',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'budweiser-streetwear',
        title: 'Budweiser Streetwear',
        meta: 'Animal · Micro crew (3–5 people)',
        role: 'DOP · Editor · Colourist · Sound',
        fit: 'Full campaign executed single-handedly under tight constraints.',
        layout: 'single',
        surface: 'backdrop-1',
        media: [
          {
            src: sb('misc/video-thumbnails/budweiser-streetwear.webp'),
            alt: 'Budweiser Streetwear campaign film thumbnail',
            href: 'https://vimeo.com/451507630?fl=pl&fe=vl',
            provider: 'vimeo',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'bloombai',
        title: 'Bloombai',
        meta: 'Animal × Pursuit of Portraits · Fashion film',
        role: 'Director · Editor · Colourist',
        fit: 'Distinct visual voice and rhythm that travelled widely.',
        layout: 'single',
        surface: 'backdrop-3',
        media: [
          {
            src: sb('misc/video-thumbnails/bloombai.webp'),
            alt: 'Bloombai fashion film thumbnail',
            href: 'https://vimeo.com/411314960',
            provider: 'vimeo',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'show-me-the-way',
        title: 'Show Me the Way',
        meta: 'Mumbai · Broadcast on VH1 India',
        role: 'Director · DOP · Editor · Colourist · VFX',
        fit: 'One-man army craft across shoot, cut, grade, and press.',
        layout: 'single',
        surface: 'backdrop-1',
        media: [
          {
            src: sb('misc/video-thumbnails/show-me-the-way-vh1-india.webp'),
            alt: 'Show Me the Way VH1 India music video still',
            href: 'https://www.youtube.com/watch?v=fooE0W_mFSY',
            provider: 'youtube',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'hermosa',
        title: 'Hermosa Design Studio',
        meta: 'Hindi & English · Brand film · Furnmill · ₹9,68,000 working budget',
        role: 'Director · Producer · Casting · Budgeting · Editor',
        fit: 'Bilingual storytelling, crew hiring, and full budget ownership across Mumbai & Jaipur.',
        layout: 'case-study',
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
          {
            src: '/karya/hermosa-budget-spread.webp',
            fullSrc: '/karya/hermosa-budget-spread.webp',
            alt: 'Hermosa Design Studio: Furnmill Brand Film Working Budget Sheet (₹9,68,000 INR)',
            contain: true,
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'hermosa-ppm',
        title: 'Hermosa Design Studio: PPM Deck',
        meta: 'Furnmill Brand Film · 65 pages · Treatment, Script & Visual Research',
        role: 'Director · Producer · Writer',
        fit: 'Full pre-production architecture: brand guidelines, moodboard, scripts, references, and factory recce.',
        keywords: ['Brand Guidelines', 'Moodboard', 'Scripts', 'References', 'Factory Photos'],
        layout: 'deck-scroll',
        surface: 'backdrop-1',
        media: [],
        pdfGallery: {
          folder: '/karya/furnmill-ppm',
          count: 65,
          cover: '/karya/furnmill-ppm-cover.webp',
          label: 'Scroll deck',
        },
      },
      {
        id: 'jawa-rajasthan',
        title: 'The Jawa Experience, Rajasthan',
        meta: 'Campaign dir. Bharat Sikka · Rajasthan',
        role: 'Editor · Sound Designer · Colourist',
        fit: 'Field atmosphere and editorial pace from desert shoots.',
        layout: 'single',
        surface: 'backdrop-3',
        media: [
          {
            src: sb('misc/video-thumbnails/the-jawa-experience-rajasthan.webp'),
            alt: 'The Jawa Experience Rajasthan thumbnail',
            href: 'https://www.youtube.com/watch?v=SYUQyPzpwhA',
            provider: 'youtube',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'akelapan',
        title: 'Akelapan',
        meta: '2026 · Near the Pakistan border',
        role: 'Co-Director · DOP · VFX',
        fit: 'Remote location shoots and poetic visual tone.',
        layout: 'single',
        surface: 'backdrop-1',
        media: [
          {
            src: sb('misc/video-thumbnails/akelapan.webp'),
            alt: 'Akelapan music video thumbnail',
            href: 'https://www.youtube.com/watch?v=ugOlw3Z4sbk',
            provider: 'youtube',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'cinematographer-skillset',
        title: 'Cinematographer Skillset',
        meta: 'Music Videos · Gimbal & Camera Craft · Press',
        role: 'Director · DOP · Editor · Colourist · VFX',
        fit: 'Solo camera craft and music videos reaching broadcast and national press.',
        layout: 'cine-split',
        link: {
          label: 'EdexLive feature',
          href: 'https://www.edexlive.com/breaking/2021/Jan/05/four-roommates-shot-a-music-video-in-their-mumbai-flat-and-it-received-a-premiere-on-vh1-17053.html',
          external: true,
        },
        media: [
          {
            src: '/karya/cinematographer/abodid-gimbal.webp',
            alt: 'Abodid Sahoo calibrating a cinema camera on a gimbal in warm golden-hour light',
            aspect: 'portrait',
          },
          {
            src: sb('misc/video-thumbnails/show-me-the-way-vh1-india.webp'),
            alt: 'Show Me the Way music video premiered on VH1 India',
            href: 'https://www.youtube.com/watch?v=fooE0W_mFSY',
            provider: 'youtube',
            caption: 'Show Me the Way · VH1 India',
            aspect: 'landscape',
          },
          {
            src: sb('misc/video-thumbnails/akelapan.webp'),
            alt: 'Akelapan music video shot near the Pakistan border',
            href: 'https://www.youtube.com/watch?v=ugOlw3Z4sbk',
            provider: 'youtube',
            caption: 'Akelapan',
            aspect: 'landscape',
          },
          {
            src: '/karya/cinematographer/edexlive-vh1-thumb.webp',
            alt: 'Four roommates shot a music video in their Mumbai flat and it received a premiere on VH1',
            href: 'https://www.edexlive.com/breaking/2021/Jan/05/four-roommates-shot-a-music-video-in-their-mumbai-flat-and-it-received-a-premiere-on-vh1-17053.html',
            provider: 'external',
            caption: 'EdexLive · Four roommates shot a music video in their Mumbai flat and it received a premiere on VH1',
            aspect: 'landscape',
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
        title: 'Baghuni: Feature Film',
        meta: 'Rural Locations in Odisha · Kalahandi District · 19 Frames',
        role: 'Unit Still Photographer · Rural Field Documentation',
        fit: 'Feature film shot across rural locations in Odisha: documenting local communities in Kalahandi without disturbing their spaces.',
        keywords: ['Feature Film', 'Rural Odisha', 'Kalahandi', 'Unit Stills', 'Respectful Distance'],
        layout: 'bhaguni-19',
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
          {
            src: '/karya/bhaguni-kalahandi/bh-14.webp',
            alt: 'Brick and mud village home with tiled roof backed by banana trees',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-15.webp',
            alt: 'Bangle-clad hand gently holding a black goat’s hoof against a vivid red sari',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-16.webp',
            alt: 'Yellow and red Ghadi Detergent wall clock mounted on a bright blue village wall',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-17.webp',
            alt: 'Red mud village house with terracotta tiled roof and grain drying in a bamboo winnowing basket',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-18.webp',
            alt: 'Carved ancient stone temple surrounded by wild greenery with cows resting inside the shaded pavilion',
            aspect: 'landscape',
          },
          {
            src: '/karya/bhaguni-kalahandi/bh-19.webp',
            alt: 'View from behind an auto-rickshaw driver crossing a rural bridge framed by yellow and green roof patterns',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'bhaguni-on-set',
        title: 'Baghuni: On Set (Unit Stills)',
        meta: 'Feature Film · Rural Locations in Odisha · Dance Like a Tiger · 17 Frames',
        role: 'Unit Still Photographer · Behind the Scenes',
        fit: 'Feature film shot across rural locations in Odisha: working quietly beside cast, crew, and local families without interrupting the scene.',
        keywords: ['Feature Film', 'Unit Stills', 'On Set', 'Rural Odisha', 'Kalahandi'],
        layout: 'bhaguni-set-17',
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
          {
            src: '/karya/bhaguni-kalahandi/set-12.webp',
            alt: 'Painted performer holding two tall bamboo poles while makeup artists finish preparing his legs',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-13.webp',
            alt: 'Young actor in blue school uniform walking through dry straw past film lights',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-14.webp',
            alt: 'Mother holding a young child before a hand-painted mud wall and barred wooden window',
            aspect: 'portrait',
          },
          {
            src: '/karya/bhaguni-kalahandi/set-15.webp',
            alt: 'Mother cradling her sleeping baby in a colourful patterned sari beside stacked firewood',
            aspect: 'portrait',
          },
        ],
      },
      {
        id: 'funeral-rituals-odisha',
        title: 'Funeral Documentation in Village',
        meta: 'Odisha · Family & Community Rituals · 15 Frames',
        role: 'Photographer · Filmmaker · Interviewer · Researcher',
        fit: 'Photography, film, conversations, interviews, and oral research gathered with trust inside village rituals.',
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
          {
            src: '/karya/funeral-rituals/fn-14.webp',
            alt: 'Man in white dhoti offering cooked rice on a leaf plate beneath a wide tree at the riverbank',
            aspect: 'landscape',
          },
          {
            src: '/karya/funeral-rituals/fn-15.webp',
            alt: 'Woven bamboo basket weighted by a dark stone with burning incense sticks on sunlit earth',
            aspect: 'portrait',
          },
        ],
      },
      {
        id: 'educate-girls',
        title: 'Educate Girls',
        meta: 'Rajasthan · NGO Documentary · Sovni & Monica',
        role: 'Editor · Colourist · Sound Designer',
        fit: 'Dignity-first non-fiction: agency over charity.',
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
        title: 'The Living Room Tour',
        meta: 'Pursuit of Portraits, Brooklyn · Pride & Love Editions',
        role: 'Editor · Colourist · Motion · Sound',
        fit: 'Remote intimacy, queer love stories, cross-cultural trust.',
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
        id: 'odia-craft-abroad',
        title: 'Odia Textiles Abroad',
        meta: 'Sambalpuri · Kotpad · Pattachitra · UK 2026',
        role: 'Storyteller · Collaborator',
        fit: 'Bringing regional Indian craft into global spaces with respect.',
        layout: 'single',
        link: { label: 'Read story', href: '/blog/how-i-took-odia-culture-abroad-through-brand-collaborations' },
        media: [
          {
            src: r2('photos/variants/uk-2026/1600/239_UK-Trip-2026-ce55701865.webp'),
            alt: 'Odia textile craft collaboration documented during UK 2026 trip',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'fhf-preservation',
        title: 'Film Heritage Foundation',
        meta: 'Bhubaneswar · BFI · MET · Criterion',
        role: 'Participant · Archival preservation workshop',
        fit: 'Hands-on analogue film care and institutional preservation ethics.',
        layout: 'single',
        link: { label: 'Read reflection', href: '/blog/my-journey-inside-the-film-heritage-foundation-fhf-film-preservation-workshop' },
        media: [
          {
            src: sb('blog/covers/1768387489315_yhwphx6kr.webp'),
            alt: 'Film Heritage Foundation preservation workshop in Bhubaneswar',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'dambulla-food-culture',
        title: 'Food & Local Culture: Baappa’s Tasty Roti',
        meta: 'Dambulla, Sri Lanka · 5-Star Kitchen · 15 Photographs',
        role: 'Photographer · Field Storyteller · Researcher',
        fit: 'Searched out the only all 5-star kitchen in Dambulla, asked permission, built comfort through casual conversation, and documented the full making process.',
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
          {
            src: '/karya/dambulla-food/food-14.webp',
            alt: 'Hand gesturing above the glowing wood-fired hearth as smoke rises around the roti',
            aspect: 'landscape',
          },
          {
            src: '/karya/dambulla-food/food-15.webp',
            alt: 'Roadside signboard reading Welcome to Baappa’s Tasty Roti in Dambulla, Sri Lanka',
            caption: 'Baappa’s Tasty Roti, Dambulla',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'irushi-tennekoon-studio',
        title: 'Studios & People at Work: Irushi Tennekoon',
        meta: 'Animation Studio · Chevening Scholar · 9 Photographs',
        role: 'Photographer · Field Documenter',
        fit: 'Documenting art spaces, design studios, and people at work: inside award-winning animator and Chevening Scholar Irushi Tennekoon’s animation studio.',
        keywords: ['Art Spaces', 'Design Studios', 'People at Work', 'Animation', 'Chevening Scholar'],
        layout: 'grid-9',
        surface: 'backdrop-2',
        media: [
          {
            src: '/karya/irushi-studio/studio-09.webp',
            alt: 'Irushi Tennekoon and Abodid Sahoo smiling together in front of her studio bookshelves',
            caption: 'Irushi Tennekoon & Abodid',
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
          {
            src: '/karya/irushi-studio/studio-08.webp',
            alt: 'Framed Buddha sketch, wooden beads, brass bell, and British Antarctic Survey badge on a studio side table',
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
        title: 'NID · Royal College of Art',
        meta: 'MA Digital Direction · White City, London',
        role: 'MA Digital Direction · Research · Storytelling',
        fit: 'Connecting NID and RCA’s MA Digital Direction: inclusive storytelling across film, spatial media, and emerging technology.',
        keywords: ['NID', 'Royal College of Art', 'Digital Direction MA'],
        layout: 'feature-left-4',
        surface: 'backdrop-1',
        media: [
          {
            src: '/karya/digital-direction/digital-direction-ma.webp',
            alt: 'Digital Direction MA wall manifesto at the Royal College of Art: NOW. GATHER. CHANGE.',
            caption: 'Digital Direction MA, RCA White City',
            aspect: 'landscape',
          },
          {
            src: '/karya/digital-direction/nid-campus.webp',
            alt: 'Abodid Sahoo smiling in front of the red-brick National Institute of Design (NID) sign wall holding books',
            caption: 'National Institute of Design',
            aspect: 'landscape',
          },
          {
            src: '/karya/digital-direction/white-city-station.webp',
            alt: 'White City London Underground station outside the Royal College of Art campus',
            caption: 'White City Station, London',
            aspect: 'landscape',
          },
          {
            src: '/karya/digital-direction/rca-crest-screen.webp',
            alt: 'Royal College of Art crest displayed on an exhibition screen over blue projection light',
            caption: 'Royal College of Art, exhibition space',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'do-ghosts-feel-jealous',
        title: 'Do ghosts feel jealous if you miss the living ones more than them?',
        meta: 'RCA MA Digital Direction · Apple Scholarship (£28,000)',
        role: 'Artist-Researcher · Interviewer · Photographer · Writer',
        fit: 'Core ethics lab: signed consent, what to ask, when to stop, what to leave out.',
        keywords: ['Consent forms', 'Signed ethics', 'Deep interviews', 'What not to include'],
        layout: 'gallery-7',
        link: { label: 'Open research', href: '/research/do-ghosts-feel-jealous' },
        media: [
          {
            src: '/karya/ghosts/05-abodid-wall.webp',
            alt: 'Abodid Sahoo standing before the painted red graduate show wall: Do ghosts feel jealous if you miss the living ones more than them?',
            aspect: 'landscape',
          },
          {
            src: '/karya/ghosts/01-icloud-grid.webp',
            alt: 'Hand holding the printed 80,000+ iCloud archive grid up to window light',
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
            alt: 'Collection of handwritten visitor responses during the RCA Graduation Show',
            contain: true,
            aspect: 'landscape',
          },
          {
            src: '/karya/ghosts/06-photo-strip.webp',
            alt: 'Five handwritten family photographs mounted on the gallery wall',
            contain: true,
            aspect: 'wide',
          },
        ],
      },
      {
        id: 'ghosts-process-film',
        title: 'Graduate Project: Phase 01 Process Film',
        meta: 'RCA MA Digital Direction · Process Film · YouTube',
        role: 'Artist-Researcher · Filmmaker · Interviewer',
        fit: 'After observation, research, and conversations with people: real photographs over AI-generated images, any day.',
        keywords: ['Process Film', 'Real Photos > AI', 'Observation', 'Conversations'],
        layout: 'hero',
        surface: 'backdrop-3',
        link: { label: 'Watch on YouTube', href: 'https://youtu.be/YbYmdq30OKM', external: true },
        media: [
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
        title: 'Why did you cry?',
        meta: 'Master’s Thesis · Photography · Storytelling · Psychology · 17 Pages',
        role: 'Author · Photographer · Researcher',
        fit: 'Handwritten remarks, notes, and revision: 100 times more honest than AI-generated refinement. Flip or drag through the pages.',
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
        title: 'Autoethnography as Research Method',
        meta: 'Analogue Prints · Family Archive · Handwritten Inquiry · 5 Frames',
        role: 'Artist-Researcher · Archivist · Writer',
        fit: 'Analogue photography, memory work, and visual writing combined: directly aligned with Karya’s love for film, zines, and human archives.',
        keywords: ['Analogue Photography', 'Autoethnography', 'Handwritten Notes', 'Family Archives'],
        layout: 'auto-5',
        surface: 'backdrop-2',
        media: [
          {
            src: '/karya/autoethnography-analogue-wall.webp',
            alt: 'Wall of taped analogue family photographs with handwritten Do Ghosts Feel Jealous text layered on an archival print',
            aspect: 'landscape',
          },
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
        ],
      },
      {
        id: 'books-prints-analogue',
        title: 'Books, Prints & Analogue',
        meta: 'Reading · Photo Printing · Physical Zines & Research Desks',
        role: 'Reader · Maker · Archivist',
        fit: 'A lived love for books, prints, and analogue formats: bringing tactile editorial craft to Karya’s photo books, zines, and exhibitions.',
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
        id: 'all-stories-about-hands',
        title: 'All stories are about hands.',
        meta: 'Personal Series · 30 Frames · Monochrome Film Grain',
        role: 'Photographer · Visual Essayist',
        fit: 'Intimate visual listening: how touch, gesture, labour, and care carry human stories without a face.',
        layout: 'contact-30',
        surface: 'backdrop-1',
        media: Array.from({ length: 30 }, (_, i) => {
          const num = String(i + 1).padStart(2, '0');
          return {
            src: `/karya/hands/hand-${num}.webp`,
            alt: `All stories are about hands, frame ${num}`,
            aspect: 'square' as const,
          };
        }),
      },
      {
        id: 'personal-experiments',
        title: 'Personal Projects & Experiments',
        meta: 'Photography Portfolio · Experimental Collaborations · 15 Frames',
        role: 'Photographer · Visual Artist · Collaborator',
        fit: 'Where my heart lies: personal visual experiments I am eager to bring into India with a team that values independent storytelling.',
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
        title: 'Cries of an Unmarried Widow (Work in Progress)',
        meta: 'Photo Book in Progress · Memoir · South Asian Grief',
        role: 'Author · Photographer · Book Maker',
        fit: 'Analogue sensibility and long-form book/zine making from lived research.',
        layout: 'cries-cover',
        link: { label: 'Read full prelude', href: '/blog/cries-of-an-unmarried-widow-book-excerpt' },
        media: [
          {
            src: '/images/research-portfolio/cries-cover.jpg',
            alt: 'Cries of an Unmarried Widow book cover beside lavender flowers and a cup of coffee',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'cries-unmarried-widow-excerpt',
        title: 'Cries of an Unmarried Widow: Series & Excerpt',
        meta: 'Work in Progress · Conceptual Photographs & Reading Excerpt',
        role: 'Author · Photographer · Book Maker',
        fit: 'Intimate image-text memoir exploring grief, longing, and unrecognised loss.',
        layout: 'cries-spread',
        link: { label: 'Read full prelude', href: '/blog/cries-of-an-unmarried-widow-book-excerpt' },
        media: [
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
        ],
      },
      {
        id: 'rca-bts',
        title: 'Royal College of Art: Process',
        meta: 'London · 01 to 07 (Captions to be assigned)',
        role: 'Exhibition Delivery · Print · Darkroom · Talks',
        fit: 'Hands-on making, installing, printing, darkroom, and community life at RCA.',
        layout: 'grid-7',
        surface: 'backdrop-2',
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
            src: '/karya/rca/rca-05.webp',
            alt: 'RCA photograph 05',
            caption: '05',
            aspect: 'portrait',
          },
          {
            src: '/karya/rca/rca-06.webp',
            alt: 'RCA photograph 06',
            caption: '06',
            aspect: 'portrait',
          },
          {
            src: '/karya/rca/rca-07.webp',
            alt: 'RCA photograph 07',
            caption: '07',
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
        title: 'Documenting People Experiencing Art',
        meta: 'Exhibition Design Team · Safety Checks · Installations · Testing · Documentation',
        role: 'Exhibition Design · Safety Checks · Installations · Testing · Documentation',
        fit: 'Helping set up spaces, testing installations, talking with visitors around art, and documenting people experiencing work firsthand.',
        keywords: ['Installations', 'Testing', 'Safety Checks', 'Conversations', 'Documentation'],
        layout: 'grid-3x2',
        surface: 'backdrop-3',
        media: [
          {
            src: '/karya/exhibition-design/ex-06.webp',
            alt: 'Abodid Sahoo wearing a VR headset and holding controllers while helping with installation and testing at the exhibition',
            caption: 'Installation & testing',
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
        ],
      },
      {
        id: 'digital-meets-physical',
        title: 'Digital Meets Physical',
        meta: 'Hybrid Installations · Screens · VR · Tactile Machines',
        role: 'Documenter · Exhibition Design Team',
        fit: 'Where digital storytelling meets physical touch: moving between screens, VR headsets, and hand-cranked archival machines.',
        keywords: ['Digital + Physical', 'Tactile Media', 'Spatial Storytelling', 'Human Presence'],
        layout: 'trio',
        surface: 'backdrop-2',
        media: [
          {
            src: '/karya/digital-physical/dual-screen-listening.webp',
            alt: 'Two visitors wearing headphones watching dual screens mounted on concrete blocks beneath a colourful mural',
            caption: 'Screens & sound in physical space',
            aspect: 'landscape',
          },
          {
            src: '/karya/digital-physical/vr-guided-experience.webp',
            alt: 'Facilitator guiding a visitor wearing a VR headset with live video cast on the screen behind them',
            caption: 'Guided VR & live casting',
            aspect: 'landscape',
          },
          {
            src: '/karya/digital-physical/tactile-flip-archive.webp',
            alt: 'Hand turning a laser-cut wooden mechanical flip-card machine holding monochrome architectural prints',
            caption: 'Hand-cranked tactile print archive',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'into-the-flux',
        title: 'Into the Flux',
        meta: 'International Body of Art · 10,000+ visitors · 48 hours',
        role: 'Space Design · Lighting · H&S · Documentation',
        fit: 'Turning raw spaces into dignified public exhibitions under pressure.',
        layout: 'grid-3x2',
        link: { label: 'Open exhibition', href: '/work/into-the-flux' },
        media: [
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london103-baac9bdf57.webp'),
            alt: 'Visitors inside Into the Flux exhibition in London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london25-c63d120285.webp'),
            alt: 'Exhibition space lighting and installation at Into the Flux',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london3-b6f687d4a1.webp'),
            alt: 'Exhibition documentation frame from Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london32-9358ff9710.webp'),
            alt: 'Exhibition installation view from Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london64-b2eb638e38.webp'),
            alt: 'Gallery atmosphere and crowd at Into the Flux, London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/exhibition-photos/1600/into-the-flux-iba-london88-28d7f7c01f.webp'),
            alt: 'Wide documentation view of Into the Flux, IBA London',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'rca-gradshow',
        title: 'RCA Graduate Shows',
        meta: '10+ spaces · 100,000+ visitors · White City & Battersea',
        role: 'Media Delivery · Spatial Planning · Documentation',
        fit: 'Large-scale on-ground exhibition ops ready for Karya community shows.',
        layout: 'duo',
        link: { label: 'View gallery', href: '/photography/digital-direction-rca-gradshow-in-white-city' },
        media: [
          {
            src: r2('photos/variants/digital-direction-rca-gradshow-in-white-city/1600/_E3A0633-894a7c6a28.webp'),
            alt: 'RCA Digital Direction graduate show in White City',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/rca-gradshow-in-london/1600/rca-grad-show-truman-brewery-abodid-118-54f011e9c1.webp'),
            alt: 'RCA Graduate Show at Truman Brewery London',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'bfi-london',
        title: 'British Film Institute',
        meta: 'Commissioned · £820 One-Day Shoot · BFI Southbank · 15 Frames',
        role: 'Commissioned Photographer · Visual Storyteller',
        fit: 'Branding and a human touch inside BFI Southbank: one of my highest-paid one-day shoots to date (£820).',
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
            alt: 'Illuminated BFI Southbank Riverfront exterior under Waterloo Bridge at dusk',
            aspect: 'landscape',
          },
          {
            src: '/karya/bfi-london/bfi-15.webp',
            alt: 'Filmmakers relaxing along the Southbank terrace with the BFI IMAX dome behind them',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'bfi-dayrate-dream',
        title: 'The £25,000 / Month Daydream',
        meta: 'BFI Day Rate · £820 × 30 Days',
        role: 'Optimistic Filmmaker Doing Napkin Math',
        fit: 'If 30 days felt this effortless, that adds up to £24,600 (≈ £25,000/month): crazy, funny, and possible someday.',
        layout: 'hero',
        surface: 'backdrop-2',
        media: [
          {
            src: '/karya/bfi-london/bfi-dayrate-cartoon.webp',
            alt: 'Editorial cartoon illustration of a photographer with glasses and mustard shirt in a jaw-dropped wow expression beside a thought bubble reading £820 × 30 days = £24,600 (≈ £25,000 / month?!)',
            contain: true,
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'outernet-london',
        title: 'Outernet',
        meta: 'London · Royal College of Art · Immersive Spaces',
        role: 'Photographer · Documentation',
        fit: 'Frequently working with Outernet alongside RCA to document immersive spaces and public screenings.',
        keywords: ['Outernet London', 'RCA', 'Immersive Space', 'Documentation'],
        layout: 'trio',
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
        ],
      },
      {
        id: 'outernet-frameless',
        title: 'Frameless · Flat Time House',
        meta: 'London · Immersive Venues & Sound Art',
        role: 'Documentation · Spatial Media',
        fit: 'Translating moving image into physical public encounters.',
        layout: 'duo',
        link: { label: 'View Frameless', href: '/photography/frameless-london-rca-exhibition' },
        media: [
          {
            src: r2('photos/variants/frameless-london-rca-exhibition/1600/_E3A0015-9886ee6ee2.webp'),
            alt: 'Frameless London RCA exhibition',
            caption: 'Frameless London',
            aspect: 'landscape',
          },
          {
            src: r2('photos/variants/breathe-variations-london-exhibition/1600/breathe-variations-london-exhibition-938A1770_1-cafc6f2611.webp'),
            alt: 'Breathe Variations exhibition documentation at Flat Time House',
            caption: 'Flat Time House',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'chris-do-adobe-firefly',
        title: 'Chris Do & Adobe Firefly Launch',
        meta: 'London · Moments in Life',
        role: 'Attendee · Creative Community',
        fit: 'Staying close to creative leadership, design dialogue, and emerging AI tools.',
        layout: 'duo-mixed',
        surface: 'backdrop-1',
        media: [
          {
            src: '/karya/london-moments/chris-do.webp',
            alt: 'Abodid Sahoo with Chris Do in London',
            caption: 'Meeting Chris Do, London',
            aspect: 'portrait',
          },
          {
            src: '/karya/london-moments/adobe-firefly-london.webp',
            alt: 'Live stage demo at the Adobe Firefly launch event in London',
            caption: 'Adobe Firefly launch event, London',
            aspect: 'landscape',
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
        title: 'Cloud Memories & Algorithmic Recall',
        meta: '180,000+ archive · 80,000 printed · BSA 2026 Poster',
        role: 'Researcher · Visual Autoethnographer',
        fit: 'Stewardship, metadata, and consent across massive field archives.',
        layout: 'duo',
        link: { label: 'Open study', href: '/research/cloud-memories-algorithmic-recall' },
        media: [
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
        ],
      },
      {
        id: 'cambridge-cdh',
        title: 'Cambridge Cultural Heritage Data School',
        meta: 'University of Cambridge · 2026 · Full Bursary · 5 Frames',
        role: 'Bursary Participant · Oral Heritage Researcher',
        fit: 'Preserving intangible heritage and a vanishing dialect: children listen to a sung oral story, draw their interpretation around a theme, and the drawings are archived as living derivatives of the song.',
        keywords: ['Intangible Heritage', 'Oral History', 'Vanishing Dialect', 'Songs to Drawings'],
        layout: 'gallery-5',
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
        ],
      },
      {
        id: 'obsidian-vault',
        title: 'Obsidian Living Vault',
        meta: 'Knowledge System · Field Notes · Consent Logs · RAG',
        role: 'Architect · Builder · Educator',
        fit: 'Keeping multi-state footage, stories, and insights searchable for teams.',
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
        title: 'Web Tools Built In-House',
        meta: 'Sequence Room · Punctum · Moodboard · Art in Every Corner',
        role: 'Concept · UX · Full-stack (Astro, Supabase, R2)',
        fit: 'Ready to co-build scrollytelling stories and internal media systems.',
        layout: 'trio',
        link: { label: 'Explore Lab', href: '/lab' },
        media: [
          {
            video: r2('videos/landing-page/sequence-room.mp4'),
            alt: 'Sequence Room interactive photo sequencing canvas',
            href: '/lab/sequence-room',
            caption: 'Sequence Room',
            provider: 'mp4',
            aspect: 'landscape',
          },
          {
            src: '/images/lab/moodboard-capture-pipeline.webp',
            alt: 'Moodboard interface with color spectrum search and lightbox',
            href: '/lab/moodboard',
            caption: 'Moodboard',
            aspect: 'landscape',
          },
          {
            src: '/images/lab/art-in-every-corner/globe-quito.webp',
            alt: 'Art in Every Corner interactive global artist atlas',
            href: '/lab/art-in-every-corner',
            caption: 'Art in Every Corner',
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
        title: 'British Sociological Association 2026',
        meta: 'University of Manchester · 75th Annual Conference · Presenter & Session Chair',
        role: 'Research Presenter · Session Chair',
        fit: 'Presenting visual research to international sociologists and chairing live conference dialogue.',
        keywords: ['BSA 2026', 'Presenter', 'Session Chair', 'Cloud Memories', 'Manchester'],
        layout: 'trio',
        surface: 'backdrop-2',
        link: { label: 'Academic portfolio', href: '/academic-portfolio' },
        media: [
          {
            src: '/karya/bsa-2026/bsa-01.webp',
            alt: 'Abodid Sahoo presenting his Cloud Memories and Algorithmic Recall poster to delegates at BSA 2026',
            caption: 'Presenting research poster',
            aspect: 'landscape',
          },
          {
            src: '/karya/bsa-2026/bsa-02.webp',
            alt: 'Delegates gathered inside the main Gothic hall during the BSA 2026 75th Annual Conference social in Manchester',
            caption: '75th Annual Conference',
            aspect: 'landscape',
          },
          {
            src: '/karya/bsa-2026/bsa-03.webp',
            alt: 'Abodid Sahoo chairing a session and speaking with delegates at the University of Manchester during BSA 2026',
            caption: 'Chairing a session',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'cambridge-du-nift',
        title: 'Cambridge · Delhi University · NIFT',
        meta: 'Guest Teaching · Ethnographic Film · Autoethnography',
        role: 'Visiting Lecturer · Workshop Lead · Moderator',
        fit: 'Facilitating participatory storytelling with students and non-technical groups.',
        keywords: ['CDH 2027 module', 'DU 50+ students', 'NIFT Bhubaneswar', 'Utkal University panel'],
        layout: 'single',
        link: { label: 'Academic portfolio', href: '/academic-portfolio' },
        media: [
          {
            src: r2('photos/variants/my-life/1600/abodid-bsa-2026-conference-01-a67a42ea76.webp'),
            alt: 'Abodid Sahoo speaking to delegates at BSA Annual Conference 2026',
            caption: 'BSA 2026 Session Chair · 200+ delegates',
            aspect: 'landscape',
          },
        ],
      },
      {
        id: 'superprof',
        title: 'Superprof Mentoring',
        meta: '5.0 rating · 5 reviews · 10 students · Premiere, Colour, Story',
        role: 'Tutor · Editing Mentor',
        fit: 'Patient, clear coaching for beginners and emerging storytellers.',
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
        fit: 'Facilitating, documenting, and designing tactile storytelling activities with children from multiple countries.',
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
    id: 'what-i-bring',
    number: '10',
    title: 'What I can pull off',
    surface: 'vivid-yellow',
    kind: 'capability-wall',
    capabilities: [
      { word: 'Camera', weight: 'bold' },
      { word: 'Conversation', weight: 'serif' },
      { word: 'Soft Skills', weight: 'thin' },
      { word: 'Ethical Research', weight: 'bold' },
      { word: 'Editing', weight: 'thin' },
      { word: 'Team Building', weight: 'serif' },
      { word: 'Workshops', weight: 'bold' },
      { word: 'Inspiring People', weight: 'thin' },
      { word: 'Visual Guidelines', weight: 'serif' },
      { word: 'Content Systems', weight: 'bold' },
      { word: 'Website & Backend', weight: 'thin' },
      { word: 'Relentless Curiosity', weight: 'serif' },
    ],
  },
  {
    id: 'close',
    number: '11',
    title: 'Ready to build with Karya.',
    surface: 'charcoal',
    kind: 'close',
    subtitle: 'Listen. Travel. Document. Archive. Build.',
  },
];
