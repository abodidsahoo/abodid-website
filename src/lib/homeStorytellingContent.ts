import { supabase } from "./supabase";
import { punctumImages } from "../data/punctumImages";
import { researchProjects } from "../data/researchPortfolio";
import {
  GESTURE_CONTROL_HERO_GIF_URL,
  GESTURE_CONTROL_VIDEO_URL,
  PUNCTUM_WALKTHROUGH_VIDEO_URL,
} from "./mediaAssets";

export const cloudflareExhibitionFallbacks = punctumImages
  .map((image) => image.url)
  .filter(Boolean);

export type ProjectSection = "work" | "research" | "lab";

export type StorytellingProject = {
  id: string;
  title: string;
  category: string;
  summary: string;
  role: string;
  outcome: string;
  href: string;
  image?: string;
  heroImage?: string;
  video?: string;
  alt: string;
  themes?: string[];
  accent?: "lime" | "pink" | "yellow" | "cyan" | "orange" | "purple";
  section?: ProjectSection;
  showOnHome?: boolean;
};

export const storytellingProjects: StorytellingProject[] = [
  {
    id: "sequence-room",
    accent: "lime",
    section: "lab",
    showOnHome: true,
    themes: ["Visual Narratives", "Interaction Design", "Digital Curation"],
    title: "Sequence Room",
    category: "Spatial Narrative Interactive Tool",
    summary: "An interactive workspace for sequencing, curating, and editing visual narratives in space.",
    role: "Concept · Interaction Design · Full-stack Development",
    outcome: "Live interactive app",
    href: "/lab/sequence-room/about",
    video: "https://assets.abodid.com/videos/landing-page/sequence-room.mp4",
    image: "https://assets.abodid.com/videos/landing-page/sequence-room.mp4",
    alt: "Animated preview of the Sequence Room visual storytelling canvas",
  },
  {
    id: "into-the-flux",
    accent: "yellow",
    section: "work",
    showOnHome: true,
    themes: ["Exhibitions", "Creative Direction", "Spatial Planning"],
    title: "Into the Flux",
    category: "Exhibition experience",
    summary: "An abandoned London garage transformed into a public exhibition in two days.",
    role: "Exhibition Production · Photographic Documentation",
    outcome: "10,000+ visitors",
    href: "/work/into-the-flux",
    image: "https://assets.abodid.com/photos/variants/exhibition-photos/1600/into-the-flux-iba-london103-baac9bdf57.webp",
    alt: "Visitors inside the Into the Flux exhibition in London",
  },
  {
    id: "obsidian-vault",
    accent: "cyan",
    section: "lab",
    showOnHome: true,
    themes: ["Knowledge Systems", "Notes and Research", "Information Architecture"],
    title: "Obsidian Vault",
    category: "AI Knowledge Ecosystem",
    summary: "A public, searchable space for notes, questions, ideas and research.",
    role: "Information Architecture · Interface",
    outcome: "A living research ecosystem",
    href: "/obsidian-vault",
    video: "https://assets.abodid.com/videos/landing-page/obsidian-timelapse.mp4",
    alt: "Timelapse video preview of the connected Obsidian knowledge vault",
  },
  {
    id: "image-flick",
    accent: "orange",
    section: "lab",
    showOnHome: false,
    themes: ["Gesture Interaction", "Photography", "Prototyping"],
    title: "Image Flick",
    category: "Interaction Prototype",
    summary: "A touch-free interface for browsing photographs as though they were physical cards.",
    role: "Concept · Interaction Design · Prototyping",
    outcome: "Live Interactive App",
    href: "/lab/image-flick/about",
    video: GESTURE_CONTROL_VIDEO_URL,
    image: GESTURE_CONTROL_HERO_GIF_URL,
    alt: "Animated preview of hand interacting with a gesture-controlled digital interface",
  },
  {
    id: "punctum",
    accent: "pink",
    section: "lab",
    showOnHome: true,
    themes: ["Photography", "Human Attention", "Memory"],
    title: "Punctum",
    category: "Participatory Research",
    summary: "An interactive study of the details in photographs that move us, stay with us and shape memory.",
    role: "Research · Experience Design · AI Prototyping",
    outcome: "Live interactive app",
    href: "/lab/punctum/about",
    video: PUNCTUM_WALKTHROUGH_VIDEO_URL,
    image: PUNCTUM_WALKTHROUGH_VIDEO_URL,
    alt: "Interactive walkthrough animation of the Punctum visual-attention experiment",
  },
  {
    id: "bfi",
    accent: "yellow",
    section: "work",
    showOnHome: true,
    themes: ["Cultural Documentation", "Photography", "Expanded Cinema"],
    title: "British Film Institute",
    category: "Cultural Documentation",
    summary: "Human-centred photography for a four-day programme of immersive and expanded cinema.",
    role: "Photography · Visual Storytelling",
    outcome: "20,000+ visitors across four days",
    href: "/work/bfi",
    image: "https://assets.abodid.com/photos/variants/british-film-institute-london/1600/1769335964323_qjq8j2g9q-da588df8ed.webp",
    alt: "Audience members experiencing an immersive programme at the British Film Institute",
  },
  {
    id: "show-me-the-way",
    accent: "pink",
    section: "work",
    showOnHome: false,
    themes: ["Music video", "Cinematography", "Visual effects"],
    title: "Show Me the Way",
    category: "Film and visual storytelling",
    summary: "A music video shaped through cinematography, visual effects and a tactile narrative language.",
    role: "Director · DOP · Editor · VFX",
    outcome: "Television broadcast in South Asia on VH1",
    href: "/work/show-me-the-way",
    video: "https://www.youtube.com/watch?v=fooE0W_mFSY",
    image: "https://jwipqbjxpmgyevfzpjjx.supabase.co/storage/v1/object/public/misc/video-thumbnails/show-me-the-way-vh1-india.webp",
    alt: "Show Me the Way music video still broadcast on VH1",
  },
];

// Reuse the research page's approved copy, covers and destinations.
const featuredResearchOrder = [
  "rejection-reactivates-unresolved-grief",
  "cambridge-cultural-heritage-data-school",
  "do-ghosts-feel-jealous",
];

for (const slug of featuredResearchOrder) {
  const project = researchProjects.find((project) => project.slug === slug);
  if (!project) continue;
  storytellingProjects.push({
    id: project.slug,
    accent: project.accent,
    section: "research",
    showOnHome: project.slug === "rejection-reactivates-unresolved-grief",
    themes: project.themes,
    title: project.title,
    category: "Artistic and sociological research",
    summary: project.premise,
    role: project.role,
    outcome: project.slug === "cambridge-cultural-heritage-data-school"
      ? "Full bursary · 2026 cohort"
      : project.outcomeBadge || project.metaValue,
    href: `/research/${project.slug}`,
    image: project.images[0].src,
    alt: project.images[0].alt,
  });
}

export const storytellingCapabilities = [
  {
    number: "01",
    title: "Creative Direction",
    summary: "Shaping research, narrative, space and interaction into one coherent experience.",
    details: ["Exhibitions and installations", "Early-stage concepts", "Participatory experiences"],
    projects: [
      { name: "Into the Flux", href: "/blog/from-an-abandoned-garage-into-the-hottest-exhibition-spot-in-london-in-just-two-days" },
    ],
  },
  {
    number: "02",
    title: "Digital Prototyping",
    summary: "Turning complex ideas into intuitive digital experiences people can explore and contribute to.",
    details: ["Interactive storytelling", "Creative technology", "Knowledge systems"],
    projects: [
      { name: "Punctum", href: "/lab/punctum" },
    ],
  },
  {
    number: "03",
    title: "Visual Documentation",
    summary: "Creating photography and film that preserves atmosphere while helping organisations communicate.",
    details: ["Cultural documentation", "Films and campaigns", "Editorial storytelling"],
    projects: [
      { name: "British Film Institute", href: "/photography/british-film-institute-london" },
      { name: "Outernet London", href: "/photography/outernet-london-2025" },
    ],
  },
  {
    number: "04",
    title: "Creative Leadership & Systems",
    summary: "Building the teams, production workflows and reusable systems that help ambitious creative work scale.",
    details: ["Creative team direction", "Cross-disciplinary workflows", "Scalable production systems"],
    projects: [
      { name: "RCA Exhibition Production", href: "/experience" },
    ],
  },
];

export const storytellingProcess = [
  { number: "01", title: "Research", text: "Understand the people, context and question beneath the brief." },
  { number: "02", title: "Concept", text: "Find the story and choose the medium it genuinely needs." },
  { number: "03", title: "Experience", text: "Shape the space, interface, image or film around participation." },
  { number: "04", title: "Connection", text: "Create a memorable encounter that starts conversations and builds community." },
];

export const communityDoorways = [
  {
    title: "Memoirs and essays",
    text: "Memoirs and essays on lived experience, culture, art and technology for emerging creatives.",
    href: "/blog",
    cta: "Read the writing",
  },
  {
    title: "Talk sessions & workshops",
    text: "Talks and hands-on filmmaking workshops focused on ethics, research and documentation.",
    href: "/workshops",
    cta: "Explore workshops",
  },
  {
    title: "Inside my thinking",
    text: "Ask an AI-powered Obsidian Vault built from notes, ideas, questions and unfinished thoughts.",
    href: "/obsidian-vault",
    cta: "Ask the vault",
  },
];

const fallbackBrands = [
  { id: "4ad97ac4-81ac-47cb-aa5c-862eac97c96f", name: "Apple", role: "Scholarship & Creative Technology", category: "Experience" },
  { id: "2cfb65ab-aba4-47a4-b324-0b1dfff20c8f", name: "Outernet", role: "Immersive Venue", category: "Experience" },
  { id: "623074f0-d1e4-4092-a8a8-b56cd22b1796", name: "RCA", role: "Spatial Media & Exhibitions", category: "Education" },
  { id: "256683bf-bccc-4acd-8031-de1ddcc5e71f", name: "IBA", role: "Spatial & Exhibition Design", category: "Client" },
  { id: "921e5d7c-c434-402c-af9b-d17e38ad79d7", name: "NID", role: "Design Research", category: "Education" },
  { id: "e85322f2-9755-446a-a070-48b5d31af7ef", name: "VH1", role: "Broadcast Music Video", category: "Experience" },
  { id: "55444bed-9f8b-4869-a35a-a328da03d845", name: "BFI", role: "Cultural Documentation", category: "Client" },
  { id: "add9a123-b535-4ae6-9d8a-d68520b0098e", name: "WK", role: "Creative Direction", category: "Experience" },
  { id: "28a8ca99-d826-46e8-a00e-619be4b17f37", name: "Hermosa", role: "Brand Film", category: "Client" },
  { id: "a9a7330d-46ff-4c63-b7d4-b23bd976dee6", name: "Furnmill", role: "Executive Producer & Director", category: "Client" },
  { id: "b126ee27-4283-46e1-bf32-8cc6bc88904a", name: "Pursuit Of Portraits", role: "Visual Storytelling", category: "Experience" },
  { id: "36cf6f47-cf82-402f-9ccc-4b5b6a6d4055", name: "Uniqlo", role: "Brand Campaign", category: "Client" },
  { id: "c60b2587-f250-4fa0-9cf5-1ef296f3cb43", name: "Frameless", role: "Immersive Venue", category: "Experience" },
  { id: "43ed3449-a348-4fd9-9c78-4a981e0c44f9", name: "Budweiser", role: "Film & Visual Direction", category: "Client" },
  { id: "72c368a4-36f1-4918-b7e0-77b723c34940", name: "Rolling Stone", role: "Editorial Feature", category: "other" },
  { id: "d386926a-55ce-4858-88d6-5c3d1581b0db", name: "Odisha Tourism", role: "Visual Storytelling", category: "Client" },
  { id: "94eaf4e6-5d42-4e56-93ba-ccfd00370601", name: "Unilever", role: "Creative Consultant", category: "Client" },
  { id: "088b3a03-640c-4cc3-866c-4fbbe43f81d6", name: "Grand Hyatt", role: "Video Production & Editing", category: "Client" },
  // Backup / auxiliary brands from Supabase
  { id: "b5b60903-0fe3-46ed-9c12-6f62cb733cb7", name: "Homegrown", role: "Press Mention", category: "other" },
  { id: "fe49641f-4bcf-44c2-88db-7c6983150559", name: "Educate Girls", role: "Video Editor", category: "Client" },
  { id: "3af2110e-b318-422a-8458-72513c2175ec", name: "Flat Time House", role: "Videographer", category: "Client" },
  { id: "5ee01d81-ae20-4810-9333-8d5b16db4288", name: "Platoon", role: "Location Manager", category: "Experience" },
  { id: "a0b198ec-cd7a-42a8-9ecc-6b144b7b27f2", name: "Animal", role: "Director and Editor", category: "Experience" },
  { id: "60013eae-1be3-4321-b737-31e3d1be43c1", name: "Nirupama", role: "Director and Editor", category: "Client" },
  { id: "c7dd4f0b-ef8a-40be-ab38-eb53a573cffd", name: "Ricelight", role: "Video Editor & Cinematographer", category: "Experience" },
  { id: "241e2fd2-30c1-461f-98fb-d27f338bcdf6", name: "Alonzo", role: "Creative Director", category: "Client" },
  { id: "b25a41b2-2175-4c2a-a8cd-9aa5e022ee0a", name: "Jawa", role: "Video Editor", category: "Client" },
  { id: "60e86af3-36d5-4961-8e0c-b9aac74be529", name: "Curves And Color", role: "Documentary Filmmaker", category: "Volunteering" },
  { id: "5d028b82-cf2c-4c51-a5d7-b5a0fecdfac3", name: "Crazy Few Films", role: "Director's Assistant Trainee", category: "Experience" },
  { id: "3f0231be-951e-4993-9fe8-214aeed0a588", name: "Edex", role: "Press Mention", category: "other" },
];

const curatedTestimonialHighlights: Record<string, string> = {
  "saunak shah": "If there is a hunch about direction, great aesthetic, and delivery time crunch, Abodid gets it.",
  "pranjal agrawal": "Abodid made sure the visual storytelling of the film was aptly aligned to the brand's voice.",
  "alonzo": "Abodid and his team have literally been a breath of fresh air to work with.",
  "michael": "His patience, kindness, and attention to detail have made a real difference to my progress.",
  "mitch longe": "He helped me think differently about how to actually build a story.",
};

function attachTestimonialHighlight(testimonial: any) {
  const normalizedName = String(testimonial?.name || "").trim().toLowerCase();
  const matchedHighlight = Object.entries(curatedTestimonialHighlights)
    .find(([name]) => normalizedName.includes(name) || name.includes(normalizedName))?.[1];
  const content = String(testimonial?.content || "").trim();
  const firstSentence = content.split(/(?<=[.!?])\s+/)[0] || content;

  return {
    ...testimonial,
    highlightQuote: matchedHighlight || firstSentence,
  };
}

const fallbackTestimonials = [
  {
    id: "saunak-shah",
    name: "Saunak Shah",
    role: "Creative Director",
    company: "Pursuit of Portraits, NYC",
    content: "I've had the pleasure of working with Abodid on various commissioned and collaborative video projects. His work is meticulous, thorough and thoughtful; a quality that I highly appreciate. We've worked closely on several video projects for Pursuit of Portraits. Abodid has not only created stellar videos but has always elevated the brand voice, visual storytelling and overall look and feel! If there's a hunch about direction, great aesthetic and delivery time-crunch, Abodid gets it!",
  },
  {
    id: "pranjal-agrawal",
    name: "Pranjal Agrawal",
    role: "Founder & CEO",
    company: "Hermosa Design Studio",
    content: "Abodid's thoughtful and innovative approach towards producing the brand film for Hermosa was highly professional. From creating the perfect visual references to helping the entire team envision the intricacies of the project to leading a skilled and proactive film crew; Abodid made sure the visual storytelling of the film was aptly aligned to the brand's voice. I look forward to working with him again and recommend him to anyone seeking a dedicated and creative mind on board.",
  },
  {
    id: "alonzo",
    name: "Alonzo",
    role: "Singer-Songwriter",
    company: "Independent Singer in LA",
    content: "Abodid and his team have literally been a breath of fresh air to work with. From the very beginning, Abodid sent a personal video of him breaking down the budget options and rates. This made it so easy to decide on the style of the video I wanted. He and his team were so professional and they stayed in communication giving me updates. My lyric video turned out to be so awesome and I am so happy with it. I will definitely be working with Abodid again.",
  },
  {
    id: "michael",
    name: "Michael",
    role: "Filmmaker",
    company: "London",
    content: "Abodid has been a highly supportive and dedicated tutor. Each session is carefully prepared and adapted to suit my learning needs, making the lessons both focused and effective. He explains key principles and concepts clearly, using practical examples that help me understand and apply what I am learning.\n\nHis patience, kindness, and attention to detail have made a real difference to my progress. I have already gained a great deal from his classes and look forward to continuing to develop my editing skills with his guidance.",
  },
  {
    id: "mitch-longe",
    name: "Mitch Longe",
    role: "Travel Filmmaker",
    company: "Australia",
    content: "I had a great session with Abodid — Before we even met, he’d taken the time to go through a huge amount of my footage and had picked out some absolute gems that I hadn’t even recognised myself. He also picked up on themes running through my footage that I hadn’t consciously considered, and showed me how they could become part of the story.\n\nWhat I found most valuable was that he didn’t just focus on the technical side of editing. He helped me think differently about how to actually build a story — how shots can work together, where to make cuts, how to create transitions and how to use pacing to give the video more impact.\n\nI came away from the session with a much clearer idea of how to approach my edit, but more importantly, a different way of looking at my own footage and thinking about storytelling. It was a really valuable session and I’m already looking forward to the next one. I’d definitely recommend him to anyone looking to take their editing and filmmaking to the next level.",
  },
].map(attachTestimonialHighlight);

export async function getHomeStorytellingContent() {
  const [brandResult, testimonialResult, projectsResult, researchResult, labResult] = await Promise.allSettled([
    supabase.from("brands").select("id,name,logo_url,role,category,display_order").order("display_order", { ascending: true }).limit(100),
    supabase.from("testimonials").select("id,name,role,company,content,service_context,created_at").eq("is_approved", true).order("created_at", { ascending: false }),
    supabase.from("featured_projects").select("*").eq("visible", true).order("sort_order", { ascending: true }),
    supabase.from("research").select("slug,title,description,genre,role,outcome,cover_image,accent,tags").eq("published", true),
    supabase.from("lab_catalogue_entries").select("entry_key,title,description,discipline,role,outcome,thumbnail_url,video_url,thumbnail_alt"),
  ]);

  const brands = brandResult.status === "fulfilled" && !brandResult.value.error && brandResult.value.data?.length
    ? brandResult.value.data
    : fallbackBrands;

  const placeholderNames = new Set(["sarah jenkins", "michael chen", "emily davis", "david kim", "jessica lee"]);
  const fetchedTestimonials = testimonialResult.status === "fulfilled" && !testimonialResult.value.error
    ? (testimonialResult.value.data || []).filter((testimonial: any) => !placeholderNames.has(String(testimonial?.name || "").trim().toLowerCase()))
    : [];

  const testimonials = (fetchedTestimonials.length ? fetchedTestimonials : fallbackTestimonials)
    .map(attachTestimonialHighlight);

  const researchBySlug = new Map<string, any>(
    researchResult.status === "fulfilled" && !researchResult.value.error
      ? (researchResult.value.data || []).map((row: any) => [String(row.slug), row])
      : [],
  );
  const labByKey = new Map<string, any>(
    labResult.status === "fulfilled" && !labResult.value.error
      ? (labResult.value.data || []).map((row: any) => [String(row.entry_key), row])
      : [],
  );

  // Hydrate featured projects from Supabase; keep Research & Lab cards in sync
  // with their primary tables so Admin -> Research / Lab edits reflect on Home automatically.
  const dbProjects =
    projectsResult.status === "fulfilled" &&
    !projectsResult.value.error &&
    projectsResult.value.data?.length
      ? (projectsResult.value.data as any[]).map((row) => {
          const id = (row.slug ?? row.card_id) as string;
          const section = (row.section ?? "work") as ProjectSection;
          const base: StorytellingProject = {
            id,
            title: row.title as string,
            category: row.category as string,
            summary: row.summary as string,
            role: row.role as string,
            outcome: row.outcome as string,
            href: row.href as string,
            alt: row.alt as string,
            image: (row.image_url as string | undefined) ?? undefined,
            video: (row.video_url as string | undefined) ?? undefined,
            accent: row.accent as StorytellingProject["accent"],
            themes: (row.themes ?? []) as string[],
            section,
            showOnHome: Boolean(row.show_on_home),
          };

          if (section === "research") {
            const live = researchBySlug.get(id);
            if (live) {
              return {
                ...base,
                title: live.title || base.title,
                summary: live.description || base.summary,
                role: live.role || base.role,
                outcome: live.outcome || base.outcome,
                image: live.cover_image || base.image,
                video: live.cover_image ? undefined : base.video,
                accent: (live.accent as StorytellingProject["accent"]) || base.accent,
                themes: Array.isArray(live.tags) && live.tags.length ? live.tags : base.themes,
              };
            }
          }

          if (section === "lab") {
            const live = labByKey.get(id);
            if (live) {
              return {
                ...base,
                title: live.title || base.title,
                summary: live.description || base.summary,
                role: live.role || base.role,
                outcome: live.outcome || base.outcome,
                image: live.thumbnail_url || base.image,
                video: live.video_url || (/\.(mp4|webm|mov|ogg)(?:[?#]|$)/i.test(String(live.thumbnail_url || "")) ? live.thumbnail_url : undefined),
                alt: live.thumbnail_alt || base.alt,
              };
            }
          }

          return base;
        })
      : null;

  const projects: StorytellingProject[] = dbProjects ?? storytellingProjects;
  const homeProjects = projects.filter((project) => project.showOnHome);
  const workProjects = projects.filter((project) => (project.section ?? "work") === "work");

  return {
    hero: {
      name: "Abodid Sahoo",
      location: "London · Bhubaneswar",
      heading: "Creative Director, Artist and Researcher.",
      statement: "I turn ambitious ideas and stories into intuitive and accessible participatory experiences.",
      lede: "Having worked on over 300+ exhibitions, installations, films, photo-stories, and digital experiences in the last 8 years, I have created research-driven works designed to spark conversations and help people connect.",
    },
    projects,
    homeProjects: homeProjects.length ? homeProjects : projects.slice(0, 4),
    workProjects: workProjects.length ? workProjects : projects,
    capabilities: storytellingCapabilities,
    process: storytellingProcess,
    community: communityDoorways,
    brands,
    testimonials,
  };
}

export type HomeStorytellingContent = Awaited<ReturnType<typeof getHomeStorytellingContent>>;
