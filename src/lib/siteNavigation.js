// Each destination belongs to one section. Headers, menus and page search use the same labels.
export const socialProfiles = [
  { id: "instagram", label: "Instagram", href: "https://www.instagram.com/abodid.sahoo" },
  { id: "linkedin", label: "LinkedIn", href: "https://uk.linkedin.com/in/abodidsahoo" },
];

export const pages = {
  work: { label: "All projects", href: "/work", terms: "portfolio projects commissions selected work" },
  photography: { label: "Photography", href: "/photography", terms: "photos pictures galleries exhibitions" },
  portfolios: { label: "Photography portfolios", href: "/photography-portfolio", terms: "photographs collections albums" },
  films: { label: "Films", href: "/films", terms: "film video filmmaking cinematography music videos" },
  research: { label: "Research projects", href: "/research", terms: "artistic research projects visual culture archives" },
  lab: { label: "Interactive experiments", href: "/lab", terms: "media lab interactive experiments prototypes creative technology" },
  papers: { label: "Curated papers", href: "/research-papers", terms: "publications academic papers library" },
  academic: { label: "Academic portfolio", href: "/academic-portfolio", terms: "scholarship academia" },
  vault: { label: "Journal (Obsidian Vault)", href: "/obsidian-vault", terms: "journal notes second brain knowledge systems obsidian vault" },
  toolkit: { label: "Creative Tech Toolkit", href: "/creative-tech-toolkit", terms: "technology learning design interaction storytelling" },
  writing: { label: "Blog", href: "/blog", terms: "blog writing essays articles stories" },
  digest: { label: "Morning Digest", href: "/reading", terms: "reading curated links digest" },
  resources: { label: "Curated resources", href: "/resources", terms: "curation bookmarks library resources" },
  moodboard: { label: "Moodboard", href: "/moodboard", terms: "images visual inspiration references moodboard" },
  tools: { label: "Tools", href: "/tools", terms: "software toolkit utilities" },
  videos: { label: "Must-Watch Videos", href: "/curated-videos", terms: "curated video playlist talks films" },
  xr: { label: "XR Showcase", href: "/xr-showcase", terms: "virtual reality immersive augmented reality xr" },
  newsletter: { label: "Newsletter", href: "/newsletter", terms: "email subscribe digest newsletter" },
  services: { label: "Services", href: "/services", terms: "hire commissions creative direction production" },
  studio: { label: "Abodid & Co. studio", href: "/studio", terms: "agency production studio" },
  workshops: { label: "Workshops & fees", href: "/workshops", terms: "learning teaching classes courses training tutoring pricing" },
  tutoring: { label: "Obsidian tutoring", href: "/obsidian-tutoring", terms: "notes mentoring workshop obsidian second brain" },
  videoMentor: { label: "Video editing mentor", href: "/video-editing-mentor", terms: "video editing tutor mentor premiere pro storytelling superprof" },
  photoWorkshop: { label: "Photography workshop", href: "/photography-workshop", terms: "photography class workshop mentoring sequencing" },
  filmWorkshop: { label: "Filmmaking workshop", href: "/filmmaking-workshop", terms: "filmmaking class workshop treatment production" },
  testimonials: { label: "Testimonials", href: "/testimonials", terms: "reviews feedback clients students" },
  licensing: { label: "Photo licensing", href: "/licensing", terms: "image rights usage credit permission photographer" },
  contact: { label: "Start a project", href: "/contact", terms: "email enquiry collaboration get in touch hire book" },
  about: { label: "About", href: "/about", terms: "artist biography bio" },
  experience: { label: "Experience", href: "/experience", terms: "career employment background" },
  cv: { label: "CV", href: "/cv", terms: "résumé resume curriculum vitae" },
  awards: { label: "Awards", href: "/awards", terms: "recognition achievements" },
  press: { label: "Press", href: "/press", terms: "media coverage interviews" },
  mediaKit: { label: "Media kit", href: "/media-kit", terms: "press kit portraits biographies speaker" },
  manifesto: { label: "Manifesto", href: "/manifesto", terms: "principles beliefs" },
};

export const aboutLinks = ["about", "experience", "cv", "awards", "press", "mediaKit", "manifesto"];

const photoBase = "https://assets.abodid.com/photos/variants";
export const thumbnails = {
  photography: `${photoBase}/exhibition-photos/800/into-the-flux-iba-london103-baac9bdf57.webp`,
  films: "https://jwipqbjxpmgyevfzpjjx.supabase.co/storage/v1/object/public/misc/video-thumbnails/show-me-the-way-vh1-india.webp",
  lab: "/images/lab/art-in-every-corner/globe-quito.webp",
};

// Page artwork takes priority. Pages without a cover use the small, existing
// Cloudflare exhibition variants, with a distinct photograph per destination.
const exhibitionBase = `${photoBase}/exhibition-photos/800`;
export const pageImages = {
  work: `${exhibitionBase}/into-the-flux-iba-london103-baac9bdf57.webp`,
  photography: `${exhibitionBase}/into-the-flux-iba-london88-28d7f7c01f.webp`,
  films: thumbnails.films,
  portfolios: `${exhibitionBase}/rca-grad-show-truman-brewery-abodid-97-3853dd699c.webp`,
  research: "/images/research-portfolio/ghosts-cover.jpg",
  lab: thumbnails.lab,
  papers: `${exhibitionBase}/rca-2023-mres-exhibition-13-92f20e736a.webp`,
  academic: "/images/research-portfolio/photogrammetry-poster.jpg",
  vault: "/images/obsidian-timelapse/frame-1.webp",
  toolkit: `${exhibitionBase}/rca-digital-direction-2024-gradshow-abodid-110-9e7cf71fec.webp`,
  writing: "/images/research-portfolio/cloud-installation.jpg",
  digest: `${exhibitionBase}/rca-2023-ma-print-exhibition-7-31a8897a8a.webp`,
  resources: `${exhibitionBase}/hidden-exhibition-rca-abodid-17-72de495288.webp`,
  moodboard: `${exhibitionBase}/breathe-variations-rca-2023-abodid-sahoo-12-d06e2bea64.webp`,
  tools: `${exhibitionBase}/rca-digital-direction-2024-gradshow-abodid-128-fb47103468.webp`,
  videos: `${exhibitionBase}/rca-outernet-digital-direction-2024-gradshow-abodid-31-db2a6e5cd2.webp`,
  xr: `${exhibitionBase}/rca-outernet-digital-direction-2024-gradshow-abodid-18-5f1b5ce734.webp`,
  newsletter: "/images/friday-evenings-digest.webp",
  contact: `${exhibitionBase}/rca-2023-ting-photoshoot-collab-9-29517ab5fa.webp`,
  services: `${exhibitionBase}/into-the-flux-iba-london25-c63d120285.webp`,
  workshops: "/images/workshops/nift-2026/retail-window-960.webp",
  studio: `${exhibitionBase}/rca-2023-ting-photoshoot-collab-14-d25824f9d5.webp`,
  tutoring: "/images/obsidian-timelapse/frame-3.webp",
  videoMentor: thumbnails.films,
  photoWorkshop: `${exhibitionBase}/into-the-flux-iba-london88-28d7f7c01f.webp`,
  filmWorkshop: `${exhibitionBase}/rca-2023-ting-photoshoot-collab-9-29517ab5fa.webp`,
  testimonials: `${exhibitionBase}/rca-grad-show-truman-brewery-abodid-118-f263e66352.webp`,
  licensing: `${exhibitionBase}/into-the-flux-iba-london64-b2eb638e38.webp`,
  about: `${photoBase}/landing-page-01/800/35-img-0652-edited-comp-0200b8a693.webp`,
  experience: `${exhibitionBase}/rca-grad-show-truman-brewery-abodid-105-858f08c691.webp`,
  cv: `${exhibitionBase}/rca-2023-mres-exhibition-5-d120ac9560.webp`,
  awards: `${exhibitionBase}/rca-grad-show-truman-brewery-abodid-118-f263e66352.webp`,
  press: `${exhibitionBase}/rca-digital-direction-2024-gradshow-abodid-146-71558b1e9e.webp`,
  mediaKit: `${exhibitionBase}/rca-2023-ting-photoshoot-collab-22-d4ca79b9b1.webp`,
  manifesto: `${exhibitionBase}/hidden-exhibition-rca-abodid-35-736387d606.webp`,
};

export const sections = [
  {
    id: "work",
    name: "Work",
    short: "Work",
    examples: ["photography", "films"],
    links: ["work", "photography", "films", "licensing"],
    feature: { image: thumbnails.photography, title: "Into the Flux, London", href: "/work/into-the-flux" },
  },
  {
    id: "lab",
    name: "Lab & Research",
    short: "Lab",
    examples: ["lab", "research"],
    links: ["lab", "research", "papers", "academic"],
    feature: { image: thumbnails.lab, title: "Art in Every Corner", href: "/lab/art-in-every-corner" },
  },
  {
    id: "writing",
    name: "Writing",
    short: "Writing",
    examples: ["writing", "vault"],
    links: ["writing", "vault", "newsletter"],
    feature: {
      image: "/images/research-portfolio/cloud-installation.jpg",
      title: "My iCloud archive, exhibited in London",
      href: "/blog/i-transformed-over-80000-images-of-my-icloud-archive-into-an-exhibition-in-london",
    },
  },
  {
    id: "curation",
    name: "Curation",
    short: "Curation",
    examples: ["moodboard", "digest"],
    links: ["moodboard", "digest", "videos", "resources", "xr", "tools"],
    feature: {
      image: `${exhibitionBase}/breathe-variations-rca-2023-abodid-sahoo-12-d06e2bea64.webp`,
      title: "Moodboard",
      href: "/moodboard",
    },
  },
  {
    id: "collaborate",
    name: "Hire & Learn",
    short: "Hire & Learn",
    examples: ["services", "workshops"],
    links: ["services", "studio", "testimonials", "contact", "workshops", "tutoring", "videoMentor", "photoWorkshop", "filmWorkshop"],
    groups: [
      { label: "Hire", links: ["services", "studio", "testimonials", "contact"] },
      { label: "Learn", links: ["workshops", "tutoring", "videoMentor", "photoWorkshop", "filmWorkshop"] },
    ],
    feature: { image: "/images/workshops/nift-2026/retail-window-960.webp", title: "Workshops & tutoring", href: "/workshops" },
  },
];
