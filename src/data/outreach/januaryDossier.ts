export type CohortId = "india" | "international";
export type RegionId = "india" | "uk" | "us";
export type FundingStage = "Series A" | "Series B";
export type EntryTrack =
  | "Founder's Office"
  | "Creative Director"
  | "30-Day Experiential Wedge";
export type ContactReadiness = "direct_email" | "verified_social" | "official_inbox";

export interface EmailContact {
  address: string;
  label: string;
  kind: "direct" | "press" | "partnerships" | "general" | "support" | "compliance";
  sourceNote?: string;
}

export interface SocialLink {
  label: string;
  handle?: string;
  url: string;
  isCompany?: boolean;
}

export interface TextLinkRef {
  text: string;
  url?: string;
}

export interface TopDossierContent {
  dossierRank: number;
  cohortLabel: "India Top 7" | "International Top 9";
  whyVerified: string;
  whyInference: string;
  conceptTitle: string;
  conceptBody: string;
  openerSignal: string;
  openerRefs: TextLinkRef[];
  hookText: string;
  fitNote?: string;
}

export interface OutreachCompany {
  id: string;
  cohort: CohortId;
  cohortRank: number;
  region: RegionId;
  name: string;
  city: string;
  locationDetail: string;
  websiteLabel: string;
  websiteUrl: string;
  altLabel: string;
  altUrl?: string;
  stage: FundingStage;
  stageDisplay: string;
  roundSummary: string;
  roundAmountShort: string;
  roundDate: string;
  investors: string;
  coreProduct: string;
  buyingSignal: string;
  entryTrack: EntryTrack;
  fitScore: number;
  tags: string[];
  primaryFounder: string;
  founderNote?: string;
  linkedinUrl?: string;
  companyLinkedinUrl?: string;
  xHandle?: string;
  xUrl?: string;
  companyXHandle?: string;
  companyXUrl?: string;
  emails: EmailContact[];
  emailDomainOnly?: string;
  latestSignal: string;
  warmAlternates: string;
  contactReadiness: ContactReadiness;
  dossier?: TopDossierContent;
}

export interface HubConcentrationRow {
  hub: string;
  hubDetail?: string;
  total: number;
  seriesB: number;
  seriesA: number;
  region: "India" | "UK" | "US";
}

export interface MatrixCompanyItem {
  name: string;
  companyId: string;
  badges?: string[];
}

export interface EntryMatrixRow {
  fitBand: string;
  foundersOffice: MatrixCompanyItem[];
  creativeDirector: MatrixCompanyItem[];
  wedge: MatrixCompanyItem[];
}

export interface PitchArchetype {
  title: string;
  count: number;
  description: string;
  targets: {
    name: string;
    companyId: string;
    meta: string;
  }[];
}

export interface CommunityEntry {
  rank: number;
  regionGroup: "India" | "UK" | "US";
  regionLabel: string;
  name: string;
  urlLabel: string;
  url: string;
  cadenceFormat: string;
  whyAndHow: string;
  targetOverlaps: { name: string; companyId: string }[];
}

export const DOSSIER_META = {
  title: "January Startup Brand Leadership Dossier",
  purpose:
    "A live, personal outreach and intelligence hub tracking 33 verified Series A & Series B startups across India (15) and International hubs (18), complete with founder contacts, buying signals, experiential pitch concepts, and in-person ecosystem entry points.",
  kpis: [
    {
      value: "33",
      label: "Verified Targets",
      detail: "15 India (Bengaluru & Mumbai) · 18 International (13 UK, 5 US)",
    },
    {
      value: "26 / 7",
      label: "Stage Split",
      detail: "26 Series B (78.8%) · 7 Series A (21.2%)",
    },
    {
      value: "28",
      label: "Rounds in 2026",
      detail: "84.8% Q1-27 active · 10 closed Oct–Dec 2026",
    },
    {
      value: "5 / 5",
      label: "UK Talent Leverage",
      detail: "5 confirmed UK Visa Sponsors · 5 UK Research / Cultural Spin-out Links",
    },
    {
      value: "$1.39B",
      label: "Top 16 Disclosed Capital",
      detail: "India Top 7 = $428.3M · International Top 9 = $958.0M",
    },
  ],
};

export const HUB_CONCENTRATION: HubConcentrationRow[] = [
  { hub: "Bengaluru", total: 11, seriesB: 10, seriesA: 1, region: "India" },
  { hub: "London", total: 7, seriesB: 5, seriesA: 2, region: "UK" },
  {
    hub: "Regional UK",
    hubDetail: "Cambridge, Edinburgh, Bristol, Oxford, Manchester",
    total: 6,
    seriesB: 5,
    seriesA: 1,
    region: "UK",
  },
  { hub: "Mumbai", total: 4, seriesB: 2, seriesA: 2, region: "India" },
  { hub: "San Francisco", total: 3, seriesB: 3, seriesA: 0, region: "US" },
  { hub: "New York City", total: 2, seriesB: 1, seriesA: 1, region: "US" },
];

export const ENTRY_MATRIX: EntryMatrixRow[] = [
  {
    fitBand: "10 / 10",
    foundersOffice: [
      { name: "CuspAI", companyId: "cuspai", badges: ["VISA", "UNI"] },
      { name: "Sarvam AI", companyId: "sarvam-ai" },
    ],
    creativeDirector: [
      { name: "Gamma", companyId: "gamma" },
      { name: "Higgsfield", companyId: "higgsfield" },
      { name: "Flam", companyId: "flam" },
    ],
    wedge: [
      { name: "Osmo", companyId: "osmo" },
      { name: "Phasecraft", companyId: "phasecraft", badges: ["VISA", "UNI"] },
    ],
  },
  {
    fitBand: "9 / 10",
    foundersOffice: [
      { name: "Attio", companyId: "attio", badges: ["VISA"] },
      { name: "Wordsmith AI", companyId: "wordsmith-ai", badges: ["VISA"] },
      { name: "Zo Computer", companyId: "zo-computer" },
      { name: "Flow Engineering", companyId: "flow-engineering" },
    ],
    creativeDirector: [
      { name: "Stability AI", companyId: "stability-ai" },
      { name: "Subdial", companyId: "subdial" },
      { name: "Humanoid", companyId: "humanoid" },
      { name: "Comet", companyId: "comet" },
    ],
    wedge: [
      { name: "Bioliberty", companyId: "bioliberty", badges: ["UNI"] },
      { name: "OXCCU", companyId: "oxccu", badges: ["UNI"] },
      { name: "Conveo", companyId: "conveo" },
      { name: "Greyparrot", companyId: "greyparrot" },
    ],
  },
  {
    fitBand: "8 / 10",
    foundersOffice: [
      { name: "Oolka", companyId: "oolka" },
      { name: "FirstClub", companyId: "firstclub" },
      { name: "Summize", companyId: "summize" },
      { name: "Wint Wealth", companyId: "wint-wealth" },
    ],
    creativeDirector: [
      { name: "Seekho", companyId: "seekho" },
      { name: "Secret Alchemist", companyId: "secret-alchemist" },
      { name: "Basil", companyId: "basil" },
    ],
    wedge: [
      { name: "Forest", companyId: "forest" },
      { name: "Beyond Appliances", companyId: "beyond-appliances" },
      { name: "Sugar.fit", companyId: "sugarfit" },
    ],
  },
  {
    fitBand: "7 / 10",
    foundersOffice: [{ name: "Amaha", companyId: "amaha" }],
    creativeDirector: [
      { name: "The Pant Project", companyId: "the-pant-project" },
      { name: "Boldfit", companyId: "boldfit" },
    ],
    wedge: [{ name: "ZILO", companyId: "zilo" }],
  },
];

export const STRUCTURAL_PATTERNS = [
  {
    title: "Capital Recency Favors Q1 2027 Hiring",
    body: "28 of the 33 companies (84.8%) announced their rounds in 2026 — including 10 rounds closed in October–December 2026 alone (Basil, Oolka, Sugar.fit, Secret Alchemist, Beyond Appliances, Amaha, The Pant Project, Boldfit, Subdial, and Zo Computer). Brand, experiential, and Founder's Office budgets are actively being deployed rather than locked into incumbent retainers.",
  },
  {
    title: "Entry Tracks Split Cleanly by Org Maturity",
    items: [
      {
        label: "Founder's Office",
        detail:
          "Companies with existing Founder's Office functions or deep-tech commercial mandates (Sarvam AI, Basil, Oolka, CuspAI, Humanoid, Attio, Wordsmith AI, Flow Engineering).",
      },
      {
        label: "Creative Director / Head of Brand & Experience",
        detail:
          "Product-craft and culture-led scale-ups (Conveo, Gamma, Stability AI, Subdial, Comet, Beyond Appliances, Amaha).",
      },
      {
        label: "30-Day Experiential Wedge",
        detail:
          "Companies facing acute sensory, onboarding, or public-trust friction (Flam, Osmo, Zo Computer, Greyparrot, FirstClub, Forest, Phasecraft, OXCCU).",
      },
    ],
  },
];

export const TOP_16_READINESS_SUMMARY = [
  {
    label: "Direct Verified Email (2)",
    companies: ["Basil", "Attio"],
  },
  {
    label: "Verified LinkedIn / X (7)",
    companies: [
      "Sarvam AI",
      "Flam",
      "Humanoid",
      "Stability AI",
      "Gamma",
      "Zo Computer",
      "Subdial",
    ],
  },
  {
    label: "Official Inbox / Warm Alt (7)",
    companies: [
      "Oolka",
      "Amaha",
      "Comet",
      "Beyond Appliances",
      "CuspAI",
      "Osmo",
      "Conveo",
    ],
  },
];

export const PITCH_ARCHETYPES: PitchArchetype[] = [
  {
    title: "Spatial & Exhibition",
    count: 5,
    description:
      "Interactive installations, hardware pop-ups, sensory & MR showcases",
    targets: [
      { name: "Humanoid", companyId: "humanoid", meta: "$152M · Verified LI/X" },
      { name: "Flam", companyId: "flam", meta: "$40M · Verified LI" },
      { name: "Osmo", companyId: "osmo", meta: "$70M · Official/Alt" },
      { name: "Comet", companyId: "comet", meta: "$11.5M · Official/Alt" },
      {
        name: "Beyond Appliances",
        companyId: "beyond-appliances",
        meta: "$11.4M · Official/Alt",
      },
    ],
  },
  {
    title: "Ethnographic Lab & Workshop",
    count: 4,
    description:
      "Practitioner workshops, user-research labs & workflow co-creation",
    targets: [
      { name: "Basil", companyId: "basil", meta: "$6.8M · Direct Email" },
      { name: "Gamma", companyId: "gamma", meta: "$68M · Verified X/LI" },
      { name: "Zo Computer", companyId: "zo-computer", meta: "$20M · Verified LI" },
      { name: "Conveo", companyId: "conveo", meta: "$50M · Official/Alt" },
    ],
  },
  {
    title: "Documentary & Editorial Film",
    count: 3,
    description:
      "Human-interest documentary, editorial photography & cultural essays",
    targets: [
      { name: "Sarvam AI", companyId: "sarvam-ai", meta: "$300M · Verified X" },
      {
        name: "Stability AI",
        companyId: "stability-ai",
        meta: "$76M · Verified LI",
      },
      { name: "Amaha", companyId: "amaha", meta: "$13.6M · Official/Alt" },
    ],
  },
  {
    title: "Executive Salon & Research",
    count: 4,
    description:
      "Curated leadership salons, collector clubhouses & GTM roundtables",
    targets: [
      { name: "Attio", companyId: "attio", meta: "$52M · Direct Email" },
      { name: "Subdial", companyId: "subdial", meta: "$20M · Verified LI" },
      { name: "CuspAI", companyId: "cuspai", meta: "$450M · Official/Alt" },
      { name: "Oolka", companyId: "oolka", meta: "$45M · Official/Alt" },
    ],
  },
];

export const OUTREACH_COMPANIES: OutreachCompany[] = [
  // ===================== COHORT A: INDIA (15) =====================
  {
    id: "flam",
    cohort: "india",
    cohortRank: 1,
    region: "india",
    name: "Flam",
    city: "Bengaluru",
    locationDetail: "Bengaluru (HSR Layout Sector 6)",
    websiteLabel: "flamapp.ai",
    websiteUrl: "https://flamapp.ai",
    altLabel: "CB Insights",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$40M · Sep 14, 2026",
    roundAmountShort: "$40M",
    roundDate: "Sep 14, 2026",
    investors: "Lead: QED Investors (Claypond Capital, SRK Family Office, RTP Global)",
    coreProduct:
      "Full-stack generative AI interactive content suite (Flicks interactive video, Airboards app-less 3D/MR, Visual Agents in 60+ languages) for enterprise brands & agencies (Google, Grab, KFC, Samsung, Hyundai, Emirates, Diageo).",
    buyingSignal:
      "Sep 28, 2026: CEO Shourya Agarwal noted brands need help deciding where to start with interactive formats; 20+ always-on deployments in Indonesia; mid-Dec 2026 DMS by LUMA talk; SXSW 2026.",
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 10,
    tags: [],
    primaryFounder: "Shourya Agarwal, Co-Founder & CEO",
    linkedinUrl: "https://linkedin.com/in/shourya-agarwal-015947b59",
    emails: [
      {
        address: "press@flamapp.ai",
        label: "Press",
        kind: "press",
        sourceNote: "via GlobeNewswire",
      },
    ],
    latestSignal:
      "Mid-Dec 2026 DMS by LUMA video interview on dynamic content bottlenecks",
    warmAlternates: "Malhar Patil (Co-Founder & COO); Amit Gaiki (Co-Founder)",
    contactReadiness: "verified_social",
    dossier: {
      dossierRank: 1,
      cohortLabel: "India Top 7",
      whyVerified:
        'In his Sep 28, 2026 Q&A, CEO Shourya Agarwal noted that because interactive AI opens up so many possibilities, "brands sometimes need help deciding where to start," and pointed to building local creative capability alongside 20+ always-on enterprise deployments in Indonesia\'s first year.',
      whyInference:
        "Flam's five proprietary models and 300 ms app-less 3D streaming solve the technical infrastructure layer, leaving creative direction and audience psychology as the primary Series B bottleneck — demonstrating to CMOs why viewers physically linger inside interactive surfaces rather than swiping past static video.",
      conceptTitle: "The Living Print & Spatial Media Lab (30-Day Wedge)",
      conceptBody:
        "Design and direct an interactive micro-exhibition and filmed case-study showcase in Bengaluru and Mumbai where physical photography prints, retail packaging, and outdoor posters come alive via Flam Codes and Airboards, paired with an ethnographic attention-behavior study measuring dwell time and emotional recall for enterprise CMO walkthroughs.",
      openerSignal:
        "Sep 28, 2026 TNGlobal Q&A (technode.global) on brands needing creative partners beyond initial novelty, followed by mid-Dec 2026 DMS by LUMA talk on AI's real content bottleneck.",
      openerRefs: [
        { text: "technode.global", url: "https://technode.global" },
        {
          text: "youtube.com/watch?v=gBf2aY96LTs",
          url: "https://youtube.com/watch?v=gBf2aY96LTs",
        },
      ],
      hookText:
        "Your TNGlobal point that brands struggle to decide where to start with interactive media once novelty wears off is an audience-psychology gap, not a model gap. I led spatial XR installations at the Royal College of Art in London and directed films for Wieden+Kennedy and Outernet London, bridging mechanical engineering and visual ethnography. I'd like to propose a 30-day Bengaluru experiential prototype—turning physical print and retail surfaces into a live CMO demo lab with documented viewer-behavior metrics—to accelerate always-on Airboards deals.",
    },
  },
  {
    id: "sarvam-ai",
    cohort: "india",
    cohortRank: 2,
    region: "india",
    name: "Sarvam AI",
    city: "Bengaluru",
    locationDetail: "Bengaluru (Neighborhood Unverified)",
    websiteLabel: "sarvam.ai",
    websiteUrl: "https://sarvam.ai",
    altLabel: "GitHub",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "~$300M total ($234M Jun 15, 2026 + ~$74M Aug 2026) at $1.5B valuation",
    roundAmountShort: "~$300M",
    roundDate: "Jun–Aug 2026",
    investors: "Bessemer, Khosla, Peak XV, NVIDIA",
    coreProduct:
      "Sovereign Indian-language foundation models (Sarvam-30B/105B, Bulbul V3 TTS, Saaras V3 ASR, Sarvam Vision OCR), enterprise voice agents, and Sarvam Kaze smart glasses (UIDAI, Urban Company, NITI Aayog).",
    buyingSignal:
      "Feb 19, 2026: Co-founder Vivek Raghavan argued AI benchmarks must capture subjective realities; Feb 2026 PM Modi wore Sarvam Kaze glasses + $1M stake in Kaze AI; Mar 2026 Sarvam Startup Program & active Founder's Office.",
    entryTrack: "Founder's Office",
    fitScore: 9,
    tags: [],
    primaryFounder: "Dr. Pratyush Kumar, Co-Founder & CEO",
    companyLinkedinUrl: "https://linkedin.com/company/sarvamai",
    xHandle: "@pratykumar",
    xUrl: "https://x.com/pratykumar",
    companyXHandle: "@SarvamAI",
    companyXUrl: "https://x.com/SarvamAI",
    emails: [],
    emailDomainOnly: "@sarvam.ai",
    latestSignal:
      "Oct 9, 2026 Cypher Bengaluru keynote on sovereign Indian AI stack",
    warmAlternates: "Dr. Vivek Raghavan (Co-Founder, former Aadhaar architect)",
    contactReadiness: "verified_social",
    dossier: {
      dossierRank: 2,
      cohortLabel: "India Top 7",
      whyVerified:
        'Following its ~$300M Series B, co-founder Vivek Raghavan stated on Feb 19, 2026 that user experiences vary sharply across regions and cultures and that AI benchmarks must capture "subjective and contextual realities, such as voice, vocabulary and lived experience," while Sarvam expanded into physical consumer hardware via Sarvam Kaze smart glasses.',
      whyInference:
        "Competing against foreign frontier labs requires winning cultural trust across 22 Indian languages; an ethnographic researcher-filmmaker inside the Founder's Office can turn lived vernacular usage into both product design insight and documentary brand authority.",
      conceptTitle: '"Voices of Bharat" Traveling Field Lab & Documentary Anthology',
      conceptBody:
        "Run a 4-city ethnographic listening-and-testing installation (Bengaluru, Odisha/Bhubaneswar, Mumbai, Chennai) putting Sarvam Kaze smart glasses and Bulbul V3 voice agents into the hands of artisans, shopkeepers, and vernacular creators, capturing documentary films for government/enterprise keynotes alongside structured qualitative usability findings for the model team.",
      openerSignal:
        "Feb 19, 2026 Business Standard profile (business-standard.com) quoting Vivek Raghavan on subjective regional voice and lived experience, and Oct 9, 2026 Cypher Bengaluru keynote by Pratyush Kumar.",
      openerRefs: [
        { text: "business-standard.com", url: "https://business-standard.com" },
        {
          text: "cypher.analyticsindiamag.com",
          url: "https://cypher.analyticsindiamag.com",
        },
      ],
      hookText:
        "Vivek's observation that Indic AI must capture subjective realities—voice, vocabulary, and lived experience—mirrors the visual ethnography work I trained in at NID and the Royal College of Art and presented at Cambridge Digital Humanities and Manchester this year. As Sarvam scales from APIs into physical hardware like Kaze glasses, I can bridge field sociology, documentary filmmaking, and Founder's Office brand strategy. Open to a 15-minute conversation on building an ethnographic field lab and documentary narrative program across non-metro India?",
    },
  },
  {
    id: "amaha",
    cohort: "india",
    cohortRank: 3,
    region: "india",
    name: "Amaha",
    city: "Mumbai",
    locationDetail: "Mumbai (Andheri East HQ; Bandra West Centre)",
    websiteLabel: "amahahealth.com",
    websiteUrl: "https://amahahealth.com",
    altLabel: "Inc42 Profile",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "₹100 Cr (~$13.6M incl. $1.36M Alteria debt) · Oct 23–26, 2026",
    roundAmountShort: "₹100 Cr (~$13.6M)",
    roundDate: "Oct 23–26, 2026",
    investors: "Lightbox, Fireside, Rainmatter, Sandbox, Alteria",
    coreProduct:
      "Integrated mental healthcare ecosystem (450,000+ sessions, 100,000+ clients in 15+ languages, 270+ clinicians, 9 outpatient centres, Bengaluru hospital, 65,000+ peer-support members, 150+ institutional partnerships).",
    buyingSignal:
      "Oct 23, 2026: Raised ₹100 Cr to establish new clinics and expand hospital infrastructure; Sep 26, 2026: CEO Dr. Amit Malik discussed AI, mental health, and human care on Say Again podcast.",
    entryTrack: "Creative Director",
    fitScore: 9,
    tags: [],
    primaryFounder: "Dr. Amit Malik, Founder & CEO",
    emails: [
      {
        address: "support@amahahealth.com",
        label: "Support Inbox",
        kind: "support",
        sourceNote: "via contact-us",
      },
    ],
    latestSignal:
      "Sep 26, 2026 Say Again podcast on AI, mental health, and future of work",
    warmAlternates: "Neha Kirpal (Co-Founder)",
    contactReadiness: "official_inbox",
    dossier: {
      dossierRank: 3,
      cohortLabel: "India Top 7",
      whyVerified:
        "Amaha raised ₹100 Cr in Oct 2026 to establish new outpatient clinics and a second mental health hospital while running 65,000+ peer-support community members and flagship video podcast programming.",
      whyInference:
        "Scaling specialist mental healthcare in India confronts deep cultural stigma and high first-visit anxiety; redesigning Amaha's physical Bandra and Bengaluru clinics and editorial storytelling from clinical interiors into emotionally resonant, stigma-free cultural spaces directly lowers patient acquisition friction.",
      conceptTitle:
        '"Rooms for Unspoken Things" Interactive Phototherapy & Film Exhibition Series',
      conceptBody:
        "Convert Amaha's Bandra West and Bengaluru centres into quarterly evening community salons combining intimate documentary shorts, anonymous audio-journaling booths, and clinician-moderated group dialogues on grief, burnout, and emotional memory (extending autoethnographic phototherapy practice from Why Did You Cry).",
      openerSignal:
        "Oct 23, 2026 ₹100 Cr clinic-and-hospital expansion announcement (fortuneindia.com) and Dr. Amit Malik's Sep 26, 2026 Say Again podcast conversation (healthcollective.in).",
      openerRefs: [
        { text: "fortuneindia.com", url: "https://fortuneindia.com" },
        { text: "healthcollective.in", url: "https://healthcollective.in" },
      ],
      hookText:
        'Your Say Again conversation on keeping mental health deeply human as AI scales—right as Amaha deploys ₹100 Cr into new clinics—hits the exact intersection of my practice. I am an RCA London (Apple Scholar) filmmaker and researcher whose autoethnographic phototherapy work ("Why Did You Cry") explores grief, memory, and emotional safety across India and the UK. I\'d love to discuss leading Amaha\'s brand experience—turning your physical centres and documentary media into stigma-breaking cultural spaces for first-time therapy seekers.',
    },
  },
  {
    id: "beyond-appliances",
    cohort: "india",
    cohortRank: 4,
    region: "india",
    name: "Beyond Appliances",
    city: "Bengaluru",
    locationDetail: "Bengaluru (Bommanahalli / Electronic City Corridor)",
    websiteLabel: "beyondappliances.in",
    websiteUrl: "https://beyondappliances.in",
    altLabel: "Tracxn Profile",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "₹110 Cr (~$10.4M–$11.4M) · Oct 6, 2026",
    roundAmountShort: "₹110 Cr (~$10.4M–$11.4M)",
    roundDate: "Oct 6, 2026",
    investors: "Lead: Fireside Ventures (Dharana Capital)",
    coreProduct:
      "Connected smart kitchen hardware for Indian cooking (Android-display smart chimneys, no-wall-cut Cube Chimney, smart gas hobs with timers & flame-failure safety; ₹40 Cr FY26 net revenue).",
    buyingSignal:
      'Oct 6, 2026: Scaling from 3 exclusive stores to 15–20+ planned experience centres across Bengaluru, Mumbai, Delhi, Hyderabad; Fynd Out podcast revealed CEO visited 250–300 homes and tests via "Beyond Insider" community.',
    entryTrack: "Creative Director",
    fitScore: 9,
    tags: [],
    primaryFounder: "Eshwar K Vikas, Co-Founder & CEO",
    emails: [
      {
        address: "support@beyondappliances.in",
        label: "Support Inbox",
        kind: "support",
      },
      {
        address: "escalation@beyondappliances.in",
        label: "Escalation Inbox",
        kind: "support",
      },
    ],
    latestSignal:
      "2026 Fynd Out podcast on visiting 300 Indian homes and scaling ₹110 Cr Series B",
    warmAlternates: "Rakesh Patil (Co-Founder); Sudeep Sabat (Co-Founder)",
    contactReadiness: "official_inbox",
    dossier: {
      dossierRank: 4,
      cohortLabel: "India Top 7",
      whyVerified:
        "Across its Oct 2026 Series B (₹110 Cr) announcement and Fynd Out podcast, CEO Eshwar K Vikas explained that visiting 250–300 Indian homes uncovered hidden behavioral barriers (such as landlord wall-cutting vetoes and milk-overboiling anxiety), and confirmed plans to scale from 3 exclusive stores to 15–20+ experience centres while entering the oven category.",
      whyInference:
        "Selling an unfamiliar Android-screen chimney or automated sensor hob requires tactile, live physical demonstration; turning 20 new stores from generic appliance showrooms into sensory cooking labs will decide whether Beyond hits its company-stated ₹500 Cr ARR goal.",
      conceptTitle: '"Live Indian Kitchen Theatre" & Beyond Insider Pop-Up Labs',
      conceptBody:
        'Redesign the 15–20 upcoming Bengaluru, Mumbai, Delhi, and Hyderabad stores around live tactile micro-installations (live sensor demos and no-drill rental kitchen mockups) paired with an ethnographic documentary series profiling multi-generational Indian kitchens and monthly "Beyond Insider" co-design workshops.',
      openerSignal:
        "Fynd Out podcast with Eshwar K Vikas (fynd.com/podcast) on visiting 300 homes and validating the Android chimney via the Beyond Insider community, alongside the Oct 6, 2026 ₹110 Cr Series B (investorsync.in).",
      openerRefs: [
        { text: "fynd.com/podcast", url: "https://fynd.com/podcast" },
        { text: "investorsync.in", url: "https://investorsync.in" },
      ],
      hookText:
        "Your point on Fynd Out that visiting 300 Indian homes—not copying Western appliances—revealed the landlord chimney veto and milk-overboil loop is textbook design ethnography. As a mechanical engineer (NIT Rourkela, Mechatronics) trained in film and spatial exhibition design at NID and the Royal College of Art in London, I specialize in translating hardware utility into sensory retail spaces and documentary stories. As you scale from 3 to 20 experience centres post-Series B, I'd like to pitch a unified store-experience and Beyond Insider research-film blueprint.",
    },
  },
  {
    id: "comet",
    cohort: "india",
    cohortRank: 5,
    region: "india",
    name: "Comet",
    city: "Bengaluru",
    locationDetail: "Bengaluru (Koramangala 4th Block HQ; Indiranagar 100ft Rd Flagship)",
    websiteLabel: "wearcomet.com",
    websiteUrl: "https://wearcomet.com",
    altLabel: "Tracxn Profile",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "₹100 Cr (₹98.75 Cr filing) · Aug 28 / Sep 4, 2026",
    roundAmountShort: "₹100 Cr",
    roundDate: "Aug 28 / Sep 4, 2026",
    investors: "Lead: Verlinvest (Elevation Capital, Nexus Venture Partners)",
    coreProduct:
      'Culture-led homegrown D2C sneaker brand ("Comet Design Lab", "The Vault", limited narrative drops like Mango, Pataka, Skribble) with 14 retail stores targeting 18–35 Gen Z & millennials.',
    buyingSignal:
      "Sep 4, 2026: Raised ₹100 Cr for offline expansion and cultural collabs following Feb 6, 2026 Myntra debut; Utkarsh Gupta stated stores are designed to immerse buyers in Comet's culture.",
    entryTrack: "Creative Director",
    fitScore: 9,
    tags: [],
    primaryFounder: "Utkarsh Gupta, Co-Founder",
    emails: [
      {
        address: "partnerships@wearcomet.com",
        label: "Partnerships",
        kind: "partnerships",
      },
      {
        address: "hello@wearcomet.com",
        label: "General",
        kind: "general",
      },
    ],
    latestSignal:
      "Z47 Moments podcast on 4-pillar brand strategy & store-first sneaker culture",
    warmAlternates: "Dishant Daryani (Co-Founder)",
    contactReadiness: "official_inbox",
    dossier: {
      dossierRank: 5,
      cohortLabel: "India Top 7",
      whyVerified:
        'After raising ₹100 Cr in Series B (Sep 2026) and expanding to 14 retail stores across India (including Indiranagar and Khar West), co-founder Utkarsh Gupta stated in Indian Retailer that "Gen Z and millennials crave experiences, so our stores are designed not just to sell, but to immerse them in Comet\'s culture and lifestyle," adding in a separate profile that "people do not want to wear logos, they want to wear meaning."',
      whyInference:
        "Scaling beyond drop hype into Myntra and multi-city retail risks diluting subcultural edge; Comet needs a Creative Director / Head of Experience to systematize spatial retail exhibitions, cultural collaborations, and editorial filmmaking across cities.",
      conceptTitle: '"Comet Culture Labs" Rotating Exhibition & Drop-Documentary Engine',
      conceptBody:
        "Transform the Indiranagar 100ft Rd and Khar West flagships into rotating bi-monthly gallery-style launch installations for every limited colorway (combining sculptural spatial displays, local street photography zines, and 3-minute mini-documentaries on the Indian craft and nostalgia behind each drop).",
      openerSignal:
        "Sep 4, 2026 ₹100 Cr Series B led by Verlinvest (indianretailer.com), Feb 6, 2026 Myntra debut (aninews.in), and Utkarsh Gupta's Indian Retailer interview on experiential retail.",
      openerRefs: [
        { text: "indianretailer.com", url: "https://indianretailer.com" },
        { text: "aninews.in", url: "https://aninews.in" },
      ],
      hookText:
        "Your framing that Comet's stores exist to immerse 18–35 buyers in Indian sneaker culture—not just move inventory—becomes much harder to sustain across 14 stores and Myntra post-Series B. I led large-scale exhibition production at the Royal College of Art in London and directed culture-first films for Budweiser (Wieden+Kennedy, Animal) and Jawa Motorcycles. I'd love to explore owning spatial store storytelling and drop documentaries as Comet scales offline nationally.",
    },
  },
  {
    id: "basil",
    cohort: "india",
    cohortRank: 6,
    region: "india",
    name: "Basil",
    city: "Bengaluru",
    locationDetail: "Bengaluru (Bommanahalli / Hongasandra)",
    websiteLabel: "yourbasil.com",
    websiteUrl: "https://yourbasil.com",
    altLabel: "Tracxn Profile",
    stage: "Series A",
    stageDisplay: "Series A",
    roundSummary: "₹60 Cr (~$6.5M–$7M) · Dec 9, 2026",
    roundAmountShort: "₹60 Cr (~$6.5M–$7M)",
    roundDate: "Dec 9, 2026",
    investors: "Lead: Vertex Ventures SEA & India (Prime Venture Partners)",
    coreProduct:
      "Design-led children's lifestyle essentials (304-grade stainless steel Bento OG lunchboxes, insulated jars, water bottles, school bags; 5 patents + 20+ pending; 300,000+ families, ₹80 Cr ARR, 5x YoY).",
    buyingSignal:
      "~Nov 2026: CEO Harini Rajagopalan publicly hired Chief of Staff alongside Founder's Office (Creative Director & Brand) roles; Dec 9–10, 2026 highlighted in-house Consumer Lab (900+ parents researched) and dual-user psychology.",
    entryTrack: "Founder's Office",
    fitScore: 9,
    tags: [],
    primaryFounder: "Harini Rajagopalan, Co-Founder & CEO",
    emails: [
      {
        address: "harini@yourbasil.com",
        label: "Direct Email",
        kind: "direct",
        sourceNote: "Verified via public Chief of Staff job post: jobsinthewild.tal.af/j/1701",
      },
    ],
    latestSignal:
      "~Nov 2026 Chief of Staff hiring call asking applicants to pitch one fix; Dec 9, 2026 Series A interview",
    warmAlternates:
      "Mahesh Muraleedharan (Co-Founder); Sanjana Vijayshankar (Head of Creative Strategy)",
    contactReadiness: "direct_email",
    dossier: {
      dossierRank: 6,
      cohortLabel: "India Top 7",
      whyVerified:
        "Basil raised ₹60 Cr in Series A on Dec 9, 2026 after reaching a company-reported ₹80 Cr ARR (5x YoY), runs an in-house Consumer Lab built from research with 900+ parents, already structures senior creative talent inside Founder's Office (Brand/Creative Director), and CEO Harini Rajagopalan publicly recruited a Chief of Staff around Nov 2026 asking applicants to pitch one fix at Basil.",
      whyInference:
        "Expanding from Bento OG stainless steel lunchboxes into school bags, toddler ranges, and offline retail demands mastering dual-user psychology (delighting children while earning parental safety trust) across both product storytelling and tactile retail experiences.",
      conceptTitle: '"The Basil Play & Pack Lab" Weekend Family Testing Workshops',
      conceptBody:
        "Turn Basil's 900-parent Consumer Lab into a visible, recurring Saturday experiential pop-up across Bengaluru and Mumbai schools and community spaces where children co-design bag and tiffin ergonomics on camera while parents inspect material safety, feeding both R&D patents and high-conversion organic documentary reels.",
      openerSignal:
        'Dec 9–10, 2026 Series A interview quoting Harini Rajagopalan ("Every kids\' product has two users, the child who uses it and the parent who buys it") (incbusiness.in) and her ~Nov 2026 Chief of Staff hiring post (jobsinthewild.tal.af/j/1701).',
      openerRefs: [
        { text: "incbusiness.in", url: "https://incbusiness.in" },
        {
          text: "jobsinthewild.tal.af/j/1701",
          url: "https://jobsinthewild.tal.af/j/1701",
        },
      ],
      hookText:
        "One fix I'd ship at Basil post-Series A: turn your 900-parent Consumer Lab from a hidden R&D process into a visible weekend co-design workshop and mini-documentary engine where kids test prototypes on camera—because parents trust unscripted child delight far more than performance ads. I combine a Mechanical Engineering background (NIT), NID/RCA London design-ethnography training, and years of running international visual research workshops (and genuinely love interviewing kids). Writing directly in response to your Chief of Staff / Founder's Office call—would love 15 minutes to share a 30-day Consumer Lab experiential blueprint.",
    },
  },
  {
    id: "oolka",
    cohort: "india",
    cohortRank: 7,
    region: "india",
    name: "Oolka",
    city: "Bengaluru",
    locationDetail: "Bengaluru (Bellandur / HSR Layout)",
    websiteLabel: "oolka.in",
    websiteUrl: "https://oolka.in",
    altLabel: "Google Play Store",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$45M · Dec 10, 2026",
    roundAmountShort: "$45M",
    roundDate: "Dec 10, 2026",
    investors: "Lead: Bessemer Venture Partners (Prosus, Accel, Lightspeed, Z47)",
    coreProduct:
      'Personal finance AI agent ("Dhruva") tracking credit reports, resolving disputes, optimizing borrowing across 30+ banks/NBFCs (15M+ registered users, 60M messages in Nov 2026).',
    buyingSignal:
      'Dec 10–15, 2026: Viral LinkedIn appeal ("If you\'re building AI abroad, come home") by founder Utkrishta Kumar; lean team (44 employees as of May 2026) with Chief of Staff & Creative Strategist roles facing a consumer-trust brand gap.',
    entryTrack: "Founder's Office",
    fitScore: 8,
    tags: [],
    primaryFounder: "Utkrishta Kumar, Founder & CEO",
    emails: [
      {
        address: "grievances@oolka.in",
        label: "Compliance Inbox",
        kind: "compliance",
      },
    ],
    emailDomainOnly: "@oolka.in",
    latestSignal:
      'Dec 10–15, 2026 viral LinkedIn post ("If you\'re building AI abroad, come home")',
    warmAlternates:
      "Jatin Premanand Mazalcar (Director); Head of Growth / Creative Strategist",
    contactReadiness: "official_inbox",
    dossier: {
      dossierRank: 7,
      cohortLabel: "India Top 7",
      whyVerified:
        'Oolka closed a $45M Series B on Dec 10, 2026 (reporting 15M+ registered users and 60M messages in Nov 2026 via its AI money agent Dhruva), and CEO Utkrishta Kumar immediately published a viral LinkedIn post urging Indian AI builders abroad to "come home" while operating a lean team (44 employees as of May 2026 per Tracxn) with Chief of Staff and Creative Strategist roles.',
      whyInference:
        "Persuading Indian households to grant an autonomous AI agent consent to inspect credit histories and negotiate with 30+ banks and NBFCs is fundamentally a behavioral trust and financial-anxiety problem; Oolka's technical token-cost efficiency ($0.05 per million tokens per founder statements) now needs a human-centered narrative and ethnographic research layer to earn mass household confidence.",
      conceptTitle:
        '"Money Confessions" Ethnographic Research & Documentary Trust Campaign',
      conceptBody:
        'Conduct an anonymized visual-ethnography study and intimate short-film series with 30 real borrowers across Tier-1 and Tier-2 India unpacking unspoken anxiety around credit-report errors and hidden bank fees, paired with live "Credit Clinic" financial-literacy workshops in Bengaluru and Mumbai co-hosted with NBFC partners.',
      openerSignal:
        'Dec 10–15, 2026 LinkedIn post by Utkrishta Kumar ("If you\'re building AI abroad, come home") following the $45M Bessemer-led Series B (hindustantimes.com).',
      openerRefs: [
        { text: "hindustantimes.com", url: "https://hindustantimes.com" },
      ],
      hookText:
        "Your post asking overseas Indian builders to come home caught my eye—I completed my MA in Digital Direction at the Royal College of Art in London (Apple Scholar) after NIT engineering and NID, and now work across the UK and India on audience psychology, ethnographic research, and documentary storytelling. Getting 15M+ Indians to let Dhruva negotiate directly with banks is as much an emotional-trust challenge as an AI inference problem. Open to a quick call on joining your Founder's Office to build Oolka's user-psychology research and narrative engine post-Series B?",
    },
  },
  {
    id: "the-pant-project",
    cohort: "india",
    cohortRank: 8,
    region: "india",
    name: "The Pant Project",
    city: "Mumbai",
    locationDetail: "Mumbai (Kalbadevi HQ; Linking Rd Bandra Store)",
    websiteLabel: "pantproject.com",
    websiteUrl: "https://pantproject.com",
    altLabel: "Tracxn Profile",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "₹109 Cr (~$11.5M) · Oct 16–19, 2026",
    roundAmountShort: "₹109 Cr (~$11.5M)",
    roundDate: "Oct 16–19, 2026",
    investors: "Lead: Mirae Asset Venture Investments (Sorin Investments)",
    coreProduct:
      "Tech-enabled custom-made and ready-to-wear bottomwear built on Indian body-fit data; 25 profitable physical stores expanding into athleisure, casualwear, and jeans for Indian urban men.",
    buyingSignal:
      "Oct 19, 2026: Earmarked ₹109 Cr Series B for scaling from 25 to 150 physical retail stores and brand-building to offset digital CAC; Jul 22, 2026 appointed Confiance Communications as PR partner alongside art-school co-founder Udit Toshniwal.",
    entryTrack: "Creative Director",
    fitScore: 8,
    tags: [],
    primaryFounder: "Dhruv Toshniwal, Co-Founder & CEO",
    emails: [
      {
        address: "dhruv@pantproject.com",
        label: "Direct Email",
        kind: "direct",
        sourceNote: "Verified via public ROC listing",
      },
      {
        address: "contact@pantproject.com",
        label: "General",
        kind: "general",
      },
    ],
    latestSignal:
      "Oct 19–21, 2026 CNBC-TV18/ET interviews on ₹109 Cr Series B and 150-store roadmap",
    warmAlternates: "Udit Toshniwal (Co-Founder & Creative Director, SAIC alum)",
    contactReadiness: "direct_email",
  },
  {
    id: "firstclub",
    cohort: "india",
    cohortRank: 9,
    region: "india",
    name: "FirstClub",
    city: "Bengaluru",
    locationDetail: "Bengaluru (Bellandur, Sarjapur Main Rd)",
    websiteLabel: "firstclub.co.in",
    websiteUrl: "https://firstclub.co.in",
    altLabel: "Google Play Store",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$55M (~$255M val) · Jun 4, 2026",
    roundAmountShort: "$55M",
    roundDate: "Jun 4, 2026",
    investors: "Leads: Peak XV Partners & Sofina (Accel, RTP Global, Paramark)",
    coreProduct:
      "Quality-first quick commerce (~4,000 curated SKUs banning 200+ food & 100+ beauty ingredients; 21 Bengaluru + 3 Hyderabad stores; 1M+ first-year orders; FY26 ₹64 Cr rev, ₹97.5 Cr loss).",
    buyingSignal:
      'Nov 6, 2026: Expanded into clean Beauty & Personal Care banning 100+ ingredients; Dec 16, 2026 Play Store reviews show onboarding trust friction ("intrusive" sign-up wall before browsing).',
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 8,
    tags: [],
    primaryFounder: "Ayyappan Rajagopal (Ayyappan R), Founder & CEO",
    emails: [
      {
        address: "support@firstclub.co.in",
        label: "Support Inbox",
        kind: "support",
        sourceNote: "via support page",
      },
    ],
    latestSignal:
      "Nov 6, 2026 clean beauty launch banning 100+ ingredients",
    warmAlternates: "Kumar Tushar (Grievance / Nodal Officer)",
    contactReadiness: "official_inbox",
  },
  {
    id: "sugarfit",
    cohort: "india",
    cohortRank: 10,
    region: "india",
    name: "Sugar.fit",
    city: "Bengaluru",
    locationDetail: "Bengaluru (HSR Layout Sector 3)",
    websiteLabel: "sugarfit.com",
    websiteUrl: "https://sugarfit.com",
    altLabel: "App Store",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$17M (~₹156.8 Cr) · Dec 18, 2026",
    roundAmountShort: "$17M (~₹156.8 Cr)",
    roundDate: "Dec 18, 2026",
    investors: "Lead: Bertelsmann India Investments (Tanglin, B Capital, Cult.fit)",
    coreProduct:
      "Precision metabolic health, Type-2 diabetes reversal, and GLP-1 obesity care pairing CGM sensors, clinical coaching, and daily live community app (170,000+ customers; FY25 ₹66.5 Cr rev).",
    buyingSignal:
      "Dec 18, 2026: Fresh $17M Series B expanding into GLP-1 habit-consistency programs; runs daily expert-led live sessions and reports 90+ scientific research contributions — needing human-centered habit psychology storytelling.",
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 8,
    tags: [],
    primaryFounder: "Madan Somasundaram, Co-Founder & CEO",
    emails: [
      {
        address: "hello@sugarfit.com",
        label: "General",
        kind: "general",
        sourceNote: "via sugarfit.com",
      },
    ],
    latestSignal:
      "Dec 18, 2026 $17M Series B announcement expanding diabetes & GLP-1 metabolic care",
    warmAlternates: "Shivtosh Kumar (Co-Founder & Chief Product Officer)",
    contactReadiness: "official_inbox",
  },
  {
    id: "secret-alchemist",
    cohort: "india",
    cohortRank: 11,
    region: "india",
    name: "Secret Alchemist",
    city: "Mumbai",
    locationDetail: "Mumbai (Andheri West / Khar West)",
    websiteLabel: "secretalchemist.com",
    websiteUrl: "https://secretalchemist.com",
    altLabel: "Tracxn Profile",
    stage: "Series A",
    stageDisplay: "Series A",
    roundSummary: "$6M · Dec 1–2, 2026",
    roundAmountShort: "$6M",
    roundDate: "Dec 1–2, 2026",
    investors: "Leads: Unilever Ventures & DSG Consumer Partners",
    coreProduct:
      "Clean perfumery and clinical aromatherapy D2C brand (IFRA-compliant, phthalate-free fragrances & wellness blends co-founded with Samantha Ruth Prabhu; ₹10–50 Cr FY26 rev band, 620% 1-yr CAGR).",
    buyingSignal:
      "Dec 2, 2026: Fresh $6M raise to enter new fragrance categories, expand distribution, and explore international markets; active Founder's Office (Brand), Head of Brand Strategy, and Head of Creative seats in Mumbai.",
    entryTrack: "Creative Director",
    fitScore: 8,
    tags: [],
    primaryFounder: "Ankita Thadani, Co-Founder",
    emails: [
      {
        address: "care@secretalchemist.com",
        label: "Care Inbox",
        kind: "support",
        sourceNote: "via contact page",
      },
    ],
    latestSignal:
      "Dec 2, 2026 $6M Series A press coverage with Unilever Ventures & DSG",
    warmAlternates:
      "Akash Valia (Co-Founder); Kirti Kabra (Head of Brand Strategy); Drisya Nambiar (Head of Creative)",
    contactReadiness: "official_inbox",
  },
  {
    id: "wint-wealth",
    cohort: "india",
    cohortRank: 12,
    region: "india",
    name: "Wint Wealth",
    city: "Bengaluru",
    locationDetail: "Bengaluru (JP Nagar, Phase 4)",
    websiteLabel: "wintwealth.com",
    websiteUrl: "https://wintwealth.com",
    altLabel: "App Store",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "₹250 Cr (~$27M) · Jan 14–15, 2026",
    roundAmountShort: "₹250 Cr (~$27M)",
    roundDate: "Jan 14–15, 2026",
    investors:
      "Lead: Vertex Ventures SEA & India (3one4, Eight Roads, Arkam, Rainmatter)",
    coreProduct:
      "SEBI-registered retail corporate bond & fixed-income platform (85,000+ investors, ₹3,000 Cr+ bonds subscribed; FY25 ~₹44.5 Cr rev, net loss narrowed ~60% to ~₹8.2 Cr).",
    buyingSignal:
      'Mar 4, 2026: CEO Ajinkya Kulkarni told Entrepreneur India "The real work is making bonds familiar to Indian households"; relies on financial-literacy education while rebuilding retail trust after 2025 payout/support UX complaints.',
    entryTrack: "Founder's Office",
    fitScore: 8,
    tags: [],
    primaryFounder: "Ajinkya Kulkarni, Co-Founder & CEO",
    linkedinUrl: "https://linkedin.com/in/ajinkyamkulkarni",
    emails: [
      {
        address: "ajinkya@wintwealth.com",
        label: "Direct Email",
        kind: "direct",
        sourceNote: "Verified via NSE EBP official filing",
      },
      {
        address: "hello@wintwealth.com",
        label: "General",
        kind: "general",
      },
    ],
    latestSignal:
      "Mar 4, 2026 Entrepreneur India profile on making bonds familiar to households",
    warmAlternates: "Anshul Gupta (Co-Founder); Abhik Patel (Co-Founder)",
    contactReadiness: "direct_email",
  },
  {
    id: "seekho",
    cohort: "india",
    cohortRank: 13,
    region: "india",
    name: "Seekho",
    city: "Bengaluru",
    locationDetail: "Bengaluru (Neighborhood Unverified)",
    websiteLabel: "seekho.in",
    websiteUrl: "https://seekho.in",
    altLabel: "Google Play Store",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$28M (~₹246 Cr) · Aug 29 / Sep 3, 2025",
    roundAmountShort: "$28M (~₹246 Cr)",
    roundDate: "Aug 29 / Sep 3, 2025",
    investors: "Lead: Bessemer Venture Partners (Goodwater, Lightspeed, Elevation)",
    coreProduct:
      'Subscription short-form video "Edutainment OTT" platform (10,000+ regional-language learning videos; 100M+ downloads, 4M+ paid subscribers, ₹100–500 Cr FY25 rev band).',
    buyingSignal:
      "Aug 24, 2026: Crossed 100M downloads expanding into Kannada, Bangla, and English AI-personalized formats (even as web visits dipped 44% in Sep–Nov 2026); established Founder's Office and Content IPs roles in Bengaluru.",
    entryTrack: "Founder's Office",
    fitScore: 8,
    tags: [],
    primaryFounder: "Rohit Choudhary, Co-Founder & CEO",
    emails: [
      {
        address: "support@seekhoapp.com",
        label: "Support Inbox",
        kind: "support",
        sourceNote: "via seekho.in/team",
      },
    ],
    latestSignal: "Aug 24, 2026 announcement crossing 100M downloads",
    warmAlternates:
      "Keertay Agarwal (Co-Founder & COO, owns content); Yash Banwani (Co-Founder & CTO)",
    contactReadiness: "official_inbox",
  },
  {
    id: "zilo",
    cohort: "india",
    cohortRank: 14,
    region: "india",
    name: "ZILO",
    city: "Mumbai",
    locationDetail: "Mumbai (Andheri West, Lotus Link Square)",
    websiteLabel: "zilo.one",
    websiteUrl: "https://zilo.one",
    altLabel: "App Store",
    stage: "Series A",
    stageDisplay: "Series A",
    roundSummary: "$15.3M · Feb 5, 2026",
    roundAmountShort: "$15.3M",
    roundDate: "Feb 5, 2026",
    investors: "Lead: Peak XV Partners (Chiratae Ventures, Stride Ventures)",
    coreProduct:
      "60-minute fashion quick-commerce and free 30-minute doorstep home-trial app curating 200+ fashion brands across Mumbai & Navi Mumbai.",
    buyingSignal:
      'Aug–Nov 2026: Partnered with celebrity stylist Anaita Shroff Adajania for curated app edits; shipped "Shop the Look" (Nov 2, 2026) and in-app "Founder\'s Connect" (Nov 30, 2026) while expanding Mumbai dark stores.',
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 8,
    tags: [],
    primaryFounder: "Padmakumar Pal, Co-Founder & CEO",
    companyLinkedinUrl: "https://linkedin.com/company/zilo-one",
    emails: [
      {
        address: "contactus@zilo.one",
        label: "General Inbox",
        kind: "general",
        sourceNote: "via about-us",
      },
      {
        address: "nimit.s@zilo.one",
        label: "Team Inbox",
        kind: "general",
        sourceNote: "via about-us",
      },
    ],
    latestSignal:
      'Nov 30, 2026 launched in-app "Founder\'s Connect" feature on iOS',
    warmAlternates: "Bhavik Jhaveri (Co-Founder)",
    contactReadiness: "official_inbox",
  },
  {
    id: "boldfit",
    cohort: "india",
    cohortRank: 15,
    region: "india",
    name: "Boldfit",
    city: "Bengaluru",
    locationDetail: "Bengaluru (Bannerghatta Main Rd)",
    websiteLabel: "boldfit.com",
    websiteUrl: "https://boldfit.com",
    altLabel: "Tracxn Profile",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "₹400+ Cr (~$41.8M–$42M) · Oct 12, 2026",
    roundAmountShort: "₹400+ Cr (~$41.8M–$42M)",
    roundDate: "Oct 12, 2026",
    investors: "Lead: Bharat Value Fund (Bessemer Venture Partners)",
    coreProduct:
      "Profitable homegrown D2C sports, fitness gear, footwear, and athleisure brand (400+ SKUs, 20M+ annual customers; FY25 ₹304 Cr rev, ₹35 Cr profit) aiming to rival Decathlon in India.",
    buyingSignal:
      "Oct 12, 2026: Deploying ₹400+ Cr into nationwide physical stores, manufacturing, and product innovation (pop-ups & activations across Bengaluru, Delhi, Hyderabad); Founder's Office, Art Director, and Head of Brand Marketing seats.",
    entryTrack: "Creative Director",
    fitScore: 7,
    tags: [],
    primaryFounder: "Pallav Bihani, Founder & CEO",
    companyXHandle: "@Boldfit_India",
    companyXUrl: "https://x.com/Boldfit_India",
    emails: [
      {
        address: "support@boldfit.in",
        label: "Support Inbox",
        kind: "support",
        sourceNote: "via QuietCom report",
      },
    ],
    latestSignal:
      "Oct 12, 2026 ₹400+ Cr Series B announcement for retail & manufacturing",
    warmAlternates:
      "Aasshna Guptaa (Co-Founder); Siya Wadhawan (Head of Brand Marketing); Atharva Jorapur (Founder's Office)",
    contactReadiness: "official_inbox",
  },

  // ===================== COHORT B: INTERNATIONAL (18) =====================
  {
    id: "conveo",
    cohort: "international",
    cohortRank: 1,
    region: "uk",
    name: "Conveo",
    city: "London",
    locationDetail: "London, UK (HQ + Antwerp, NYC & SF offices)",
    websiteLabel: "conveo.ai",
    websiteUrl: "https://conveo.ai",
    altLabel: "YC Directory",
    stage: "Series A",
    stageDisplay: "Series A",
    roundSummary: "$50M · Sep 2, 2026",
    roundAmountShort: "$50M",
    roundDate: "Sep 2, 2026",
    investors:
      "Lead: DST Global Partners (Balderton, Visionaries, 6 Degrees, YC)",
    coreProduct:
      'AI-moderated 1:1 qualitative video & voice consumer research platform ("Consumer Understanding Infrastructure") in 50+ languages for 400+ enterprise teams (Google, Unilever, Canva, Danone, Instacart).',
    buyingSignal:
      "Nov 12, 2026: Actively hiring Brand Design / Creative Lead (NYC/hybrid), Design Lead, Principal Research Strategist, and London roles; Sep 22, 2026 featured at AI Tinkerers London; published video ethnography guides.",
    entryTrack: "Creative Director",
    fitScore: 10,
    tags: [],
    primaryFounder: "Dieter De Mesmaeker, Co-Founder & CEO",
    xHandle: "@ddmskr",
    xUrl: "https://x.com/ddmskr",
    companyXHandle: "@ConveoAI",
    companyXUrl: "https://x.com/ConveoAI",
    emails: [],
    emailDomainOnly: "@conveo.ai",
    latestSignal:
      "Sep 2, 2026 $50M Series A & Nov 12, 2026 Brand Design / Creative Lead hiring",
    warmAlternates:
      "Hendrik Van Hove (Co-Founder & CRO, @vh_hendrik); Tom Husson (CMO); Niels Schillewaert (Head of Research)",
    contactReadiness: "verified_social",
    dossier: {
      dossierRank: 8,
      cohortLabel: "International Top 9",
      whyVerified:
        "Following its $50M Series A (Sep 2, 2026) and expansion to a company-reported 400+ enterprise clients (Google, Unilever, Canva), Conveo is actively hiring a Brand Design, Creative Lead (Nov 12, 2026, listed as New York/hybrid), Design Lead, and Principal Research Strategist while publishing methodological essays on qualitative video ethnography and evidence traceability.",
      whyInference:
        "Traditional consumer-insights buyers remain skeptical that AI-moderated interviews can match human ethnographic nuance; bringing on a London-based Creative Director who is also a practicing sociological ethnographer and documentary filmmaker directly neutralizes buyer skepticism and elevates Conveo's global brand above generic B2B AI SaaS.",
      conceptTitle:
        '"The Human Signal" Live Ethnographic Salon & Video-Evidence Exhibition (London & NYC)',
      conceptBody:
        "Host invite-only evening exhibitions for CMI and Insights VPs from Unilever, Google, and Canva featuring multi-screen spatial documentary installations synthesized from live Conveo video studies, alongside a practitioner workshop series examining human vs. AI follow-up probing ethics.",
      openerSignal:
        "Sep 2, 2026 $50M Series A led by DST Global (tech.eu), Nov 12, 2026 Brand Design / Creative Lead opening (lmty.com/companies/conveo), and Conveo's Video in Qualitative Research guide.",
      openerRefs: [
        { text: "tech.eu", url: "https://tech.eu" },
        {
          text: "lmty.com/companies/conveo",
          url: "https://lmty.com/companies/conveo",
        },
        {
          text: "conveo.ai/insights/video-in-qualitative-research",
          url: "https://conveo.ai/insights/video-in-qualitative-research",
        },
      ],
      hookText:
        'Your guide on methodological traceability in qualitative video research nailed why CMI teams still hesitate to trust AI summaries—and why your Brand Design / Creative Lead seat needs someone who actually practices visual ethnography, not just SaaS marketing. I\'m an RCA London alumnus (Apple Scholar), British Sociological Association 2026 presenter, and documentary filmmaker who has run international visual-research workshops across the UK, US, and Europe. Would love to share a 1-page concept for a London/NYC "Human Signal" insights exhibition and discuss leading Conveo\'s creative direction.',
    },
  },
  {
    id: "osmo",
    cohort: "international",
    cohortRank: 2,
    region: "us",
    name: "Osmo",
    city: "New York City",
    locationDetail: "New York City, NY (HQ + Elizabeth, NJ Manufacturing Lab)",
    websiteLabel: "osmo.ai",
    websiteUrl: "https://osmo.ai",
    altLabel: "Sensory Lab",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$70M · Feb 4, 2026",
    roundAmountShort: "$70M",
    roundDate: "Feb 4, 2026",
    investors:
      "Lead: Two Sigma Ventures (Lux, GV, Valor, Atreides, Patrick Collison)",
    coreProduct:
      'AI olfactory intelligence & digital scent design house ("Scent Teleportation", "Generation") mapping 3B+ molecules and 5M human smell annotations (Museum of Pop Culture, Coty, Loucil).',
    buyingSignal:
      "Nov 17–22, 2026: Major MIT Technology Review & The Spoon coverage on AI olfaction; May 12, 2026 opened 60,000 sq ft olfactory HQ & factory in NJ alongside AI fragrance auction & MoPOP collab.",
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 10,
    tags: [],
    primaryFounder: "Dr. Alex Wiltschko, Founder & CEO",
    emails: [],
    emailDomainOnly: "@osmo.ai",
    latestSignal:
      "Nov 22, 2026 MIT Technology Review profile on AI olfaction matching human noses",
    warmAlternates:
      "Mike Rytokoski (CCO, ex-Unilever/Amyris); Rich Whitcomb (CTO)",
    contactReadiness: "official_inbox",
    dossier: {
      dossierRank: 9,
      cohortLabel: "International Top 9",
      whyVerified:
        "Osmo raised a $70M Series B in Feb 2026, opened a 60,000 sq ft olfactory HQ and factory in Elizabeth, New Jersey in May 2026, hired veteran CPG/fragrance executives, collaborated with the Museum of Pop Culture, and drew major Nov 2026 press in MIT Technology Review and The Spoon on AI olfaction matching human noses.",
      whyInference:
        'Scent is invisible on a laptop screen; as Osmo scales beyond plum teleportation demos to win global CPGs, indie fragrance founders, and future healthcare/diagnostics partners, it needs multisensory physical installations and cinematic visual-metaphor storytelling that make "scent as data" viscerally tangible.',
      conceptTitle:
        '"Scent Teleportation" Traveling Multisensory Gallery Installation & Micro-Documentary (NYC / London)',
      conceptBody:
        "Co-curate a 30-day interactive exhibition (building on Osmo's Museum of Pop Culture collaboration) where visitors smell a real botanical object in Room A, watch live molecular-mapping visualizations, and experience the AI-printed twin in Room B, documented as a flagship brand film linking neuroscience, psychophysics, and human memory.",
      openerSignal:
        "Nov 22, 2026 MIT Technology Review feature on Osmo's AI nose (equityzen.com/company/osmof3d4) and Feb 4, 2026 $70M Series B / Museum of Pop Culture client disclosure (businesswire.com).",
      openerRefs: [
        {
          text: "equityzen.com/company/osmof3d4",
          url: "https://equityzen.com/company/osmof3d4",
        },
        { text: "businesswire.com", url: "https://businesswire.com" },
      ],
      hookText:
        'Reading your MIT Tech Review coverage alongside your Museum of Pop Culture collaboration, it\'s clear Osmo\'s biggest creative challenge is translating invisible molecular data into emotional human experience. I trained in Mechanical Engineering (NIT) and Digital Direction at the Royal College of Art in London (Apple Scholar), where I led spatial exhibition production and researched memory, perception, and sensory storytelling across London and New York. I\'d like to pitch a 30-day NYC interactive "Scent Teleportation" installation and short film designed to turn CPG buyers and press into believers.',
    },
  },
  {
    id: "gamma",
    cohort: "international",
    cohortRank: 3,
    region: "us",
    name: "Gamma",
    city: "San Francisco",
    locationDetail: "San Francisco, CA (Market St; opening London & NYC in 2026)",
    websiteLabel: "gamma.app",
    websiteUrl: "https://gamma.app",
    altLabel: "Product Hunt (6 launches; 4.5★, 3.9K followers)",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary:
      "$68M (incl. $20M employee secondary) at $2.1B valuation · Nov 10, 2025",
    roundAmountShort: "$68M",
    roundDate: "Nov 10, 2025",
    investors: "Lead: Andreessen Horowitz (Accel, Uncork, South Park Commons)",
    coreProduct:
      "AI visual storytelling platform turning notes/prompts into presentations, websites, docs, and Brand Systems (Gamma 5); 100M+ users, $100M+ profitable ARR, 80% international paying base.",
    buyingSignal:
      "Aug 2026: Acquired design startup Lica to launch a Design Research Lab; Oct 6 & Dec 15, 2026 launched Gamma 5 and Brand Systems & Skills while opening London & NYC offices; 32% of signups driven by creators.",
    entryTrack: "Creative Director",
    fitScore: 10,
    tags: [],
    primaryFounder: "Grant Lee, Co-Founder & CEO",
    founderNote: "Asks people to DM him on X (open DMs)",
    linkedinUrl: "https://linkedin.com/in/grantslee",
    xHandle: "@thisisgrantlee",
    xUrl: "https://x.com/thisisgrantlee",
    emails: [
      {
        address: "press@gamma.app",
        label: "Press",
        kind: "press",
        sourceNote: "via LeadWave",
      },
    ],
    latestSignal:
      "Dec 15, 2026 Brand Systems & Skills; Oct 6, 2026 Gamma 5 (@thisisgrantlee · 43K followers)",
    warmAlternates:
      "Jon Noronha (Co-Founder & CPO, @thatsjonsense); James Fox (Co-Founder & CTO)",
    contactReadiness: "verified_social",
    dossier: {
      dossierRank: 10,
      cohortLabel: "International Top 9",
      whyVerified:
        "After raising $68M at a $2.1B valuation (Nov 2025) and surpassing $100M profitable ARR and 100M+ users, Gamma acquired design startup Lica in Aug 2026 specifically to launch a Design Research Lab, shipped Gamma 5 (Oct 6, 2026) and Brand Systems & Skills (Dec 15, 2026), and is opening offices in London and New York (with 80% of paying users outside the US).",
      whyInference:
        "Product Hunt reviewers still flag repetitive templates and limited brand customization as Gamma's top weakness; moving upmarket into enterprise Brand Systems and international hubs requires a Design Research Lab / London Creative Director who fuses editorial taste, persuasion psychology, and international workshop facilitation.",
      conceptTitle: '"Visual Thinking Salons" & London Design Research Lab Kickoff',
      conceptBody:
        'Launch a curated series of practitioner workshops in London and NYC on "Visual Research & Non-Linear Storytelling in the AI Era," feeding live user ethnography straight into Gamma\'s new Design Research Lab while generating high-craft flagship Brand System templates and films.',
      openerSignal:
        "Aug 2026 acquisition of Lica to form a Design Research Lab, Oct 6, 2026 Gamma 5 launch, Dec 15, 2026 Brand Systems launch, and London office expansion.",
      openerRefs: [
        {
          text: "getleadwave.io/dossier/gamma",
          url: "https://getleadwave.io/dossier/gamma",
        },
        {
          text: "producthunt.com/products/gamma-3",
          url: "https://producthunt.com/products/gamma-3",
        },
      ],
      hookText:
        "Saw that Gamma acquired Lica to build a Design Research Lab and is opening a London office right as you launch Brand Systems—while Product Hunt reviewers still ask how to break out of repetitive AI deck layouts. I'm a fellow mechanical engineer turned visual storyteller (MA Digital Direction, Royal College of Art London; Apple Scholar) who runs international workshops on visual research and knowledge systems across the UK, US, Germany, and India. Taking you up on your open X DMs: would love to talk about helping anchor Gamma's London creative and Design Research Lab effort.",
    },
  },
  {
    id: "zo-computer",
    cohort: "international",
    cohortRank: 4,
    region: "us",
    name: "Zo Computer",
    city: "New York City",
    locationDetail: "Brooklyn, New York City (Bushwick, 13 Grattan St; SF hub)",
    websiteLabel: "zo.computer",
    websiteUrl: "https://zo.computer",
    altLabel: "Product Hunt (Zo Cloud Dec 2026; 5.0★)",
    stage: "Series A",
    stageDisplay: "Series A",
    roundSummary: "$20M · Dec 7–8, 2026",
    roundAmountShort: "$20M",
    roundDate: "Dec 7–8, 2026",
    investors:
      "Lead: Decibel (Lightspeed, Lorimer, SPC, Collison brothers, G. Rauch, C. Delangue)",
    coreProduct:
      'Programmable personal cloud computer and shared AI-agent workspace ("a Pegasus for the mind", Zo Cloud) letting individuals and teams own files, databases, personal APIs, and autonomous workflows.',
    buyingSignal:
      'Dec 7, 2026: Launched Zo Cloud on Product Hunt alongside $20M Series A; May 21, 2026 Ben Guo published "Escaping Techno-Feudalism" and cited Christopher Alexander\'s architecture theory on "furnishing" Zo.',
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 10,
    tags: [],
    primaryFounder: "Ben Guo, Co-Founder",
    linkedinUrl: "https://linkedin.com/in/0thernet",
    xHandle: "@0thernet",
    xUrl: "https://x.com/0thernet",
    emails: [],
    emailDomainOnly: "@zo.computer",
    latestSignal:
      "Dec 7, 2026 Zo Cloud & $20M Series A; Ben Guo essay May 21, 2026",
    warmAlternates:
      "Rob Cheung (Co-Founder & CEO, @kousun12; Product Hunt maker for Zo Cloud)",
    contactReadiness: "verified_social",
    dossier: {
      dossierRank: 11,
      cohortLabel: "International Top 9",
      whyVerified:
        'Zo Computer raised a $20M Series A on Dec 7, 2026 alongside launching Zo Cloud on Product Hunt; co-founder Ben Guo authored "Escaping Techno-Feudalism" (May 21, 2026) championing a "handmade, personal, and wild" internet and told Cerebral Valley that Zo is "like buying a house—you have to furnish it," while a 2026 independent review noted pricing confusion and documentation gaps.',
      whyInference:
        'Zo\'s retention bottleneck is conceptual onboarding psychology — non-technical creatives, researchers, and knowledge workers lack a vivid mental model for owning a living cloud server; guided experiential workshops and visual "house-tour" films will convert curious signups into daily active builders faster than API docs.',
      conceptTitle:
        '"Furnish Your Personal Cloud" International Practitioner Workshop Series & Living-Web Showcase',
      conceptBody:
        'Run a 30-day cohort of live Brooklyn, London, and online hands-on workshops showing researchers, designers, and Obsidian/Notion power users how to build a "living personal research archive" on Zo Cloud, paired with a mini-documentary anthology ("People Who Own Their Corner of the Internet").',
      openerSignal:
        "Dec 7, 2026 $20M Series A and Zo Cloud Product Hunt launch and Ben Guo's Apr 1, 2026 podcast referencing Christopher Alexander's The Timeless Way of Building (causeofakind.com).",
      openerRefs: [
        {
          text: "producthunt.com/products/zo-computer",
          url: "https://producthunt.com/products/zo-computer",
        },
        { text: "zo.computer/blog", url: "https://zo.computer/blog" },
        { text: "causeofakind.com", url: "https://causeofakind.com" },
      ],
      hookText:
        'Your "Escaping Techno-Feudalism" essay and Christopher Alexander reference hit on why Zo\'s hardest growth problem isn\'t infrastructure—it\'s helping non-technical builders picture how to "furnish" a personal server. I\'m an RCA London alumnus and creative coder (Obsidian, Claude, Supabase, Webflow) who runs paid international workshops on personal knowledge systems and visual research across the UK, US, Germany, and India. I\'d love to pitch a 30-day "Furnish Your Personal Cloud" workshop sprint and short-film showcase to turn creative researchers into power Zo Cloud users.',
    },
  },
  {
    id: "cuspai",
    cohort: "international",
    cohortRank: 5,
    region: "uk",
    name: "CuspAI",
    city: "Cambridge",
    locationDetail: "Cambridge, UK (Station Rd, CB1 + London site)",
    websiteLabel: "cusp.ai",
    websiteUrl: "https://cusp.ai",
    altLabel: "GitHub",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$450M (£338M) at $2.6B valuation · Jul 20, 2026",
    roundAmountShort: "$450M (£338M)",
    roundDate: "Jul 20, 2026",
    investors:
      "Leads: Kleiner Perkins & NEA (Bezos Expeditions, UK Sovereign AI Fund, Lux, AMD, Temasek)",
    coreProduct:
      "Generative AI materials-discovery platform & global AI Materials Foundry (45+ partners incl. Meta, NVIDIA, Hyundai, Kemira; open-sourced kUPS simulation engine) for chips, clean energy, carbon capture.",
    buyingSignal:
      "Nov 11–17, 2026: Actively hiring Events Lead (London), Product Marketing Lead (closes Jan 8, 2027), Ecosystem Manager; Nov 19–23, 2026 Nobel Laureate Susumu Kitagawa joined board.",
    entryTrack: "Founder's Office",
    fitScore: 9,
    tags: ["UK Visa Sponsor", "UK Research Link"],
    primaryFounder: "Dr. Chad Edwards, Co-Founder & CEO",
    emails: [],
    emailDomainOnly: "@cusp.ai",
    latestSignal:
      "Nov 23, 2026 AI Materials Foundry & Nov 19, 2026 Nobel Laureate Susumu Kitagawa appointment",
    warmAlternates:
      "Prof. Max Welling (Co-Founder & CTO); Jon Fildes (VP Comms, Creative & Marketing); Debbie Toms (Chief of Staff)",
    contactReadiness: "official_inbox",
    dossier: {
      dossierRank: 12,
      cohortLabel: "International Top 9",
      whyVerified:
        "After closing a $450M Series B in Jul 2026 ($2.6B valuation, backed by Bezos Expeditions, UK Sovereign AI Fund, Kleiner Perkins, and NEA) and onboarding Nobel Laureate Susumu Kitagawa (Nov 19, 2026), CuspAI is actively hiring an Events Lead (London), a Product Marketing Lead (London/Cambridge, closing Jan 8, 2027) backed by its active UK Skilled Worker sponsor licence, and an AI Materials Foundry Ecosystem Manager.",
      whyInference:
        "Bridging 300-trillion-molecule generative simulations to conservative semiconductor, automotive, and climate boards requires turning abstract atomic discovery into tangible physical exhibitions, documentary films, and Cambridge/London executive roundtables.",
      conceptTitle:
        '"Atoms to Objects" Tactile Materials Foundry Exhibition & Film Suite (Cambridge & London)',
      conceptBody:
        "Curate an interactive physical-digital installation for CuspAI's London and Cambridge partner summits pairing macro-photographed physical material samples (carbon-capture sorbents, next-gen chip substrates) with interactive WebGL/Blender molecular visualizations of kUPS simulations, plus a documentary portrait series of the scientists inside the Foundry.",
      openerSignal:
        "Nov 11–17, 2026 open London/Cambridge roles for Events Lead and visa-sponsored Product Marketing Lead and Nov 23, 2026 AI Materials Foundry update (cusp.ai/blog).",
      openerRefs: [
        {
          text: "jobs.nonlinearproject.com/companies/cuspai",
          url: "https://jobs.nonlinearproject.com/companies/cuspai",
        },
        { text: "tarve.co.uk", url: "https://tarve.co.uk" },
        { text: "cusp.ai/blog", url: "https://cusp.ai/blog" },
      ],
      hookText:
        "As CuspAI scales the AI Materials Foundry past 45 global partners and hires an Events Lead and Product Marketing Lead across Cambridge and London, making 300-trillion-molecule breakthroughs viscerally legible to industrial boards is a spatial and narrative craft problem. I hold a Mechanical Engineering degree (NIT) and an MA in Digital Direction from the Royal College of Art in London (Apple Scholar), plus a 2026 Cambridge Digital Humanities bursary, with hands-on experience directing science/culture exhibitions and documentary films. Would welcome a conversation with your Founder's Office or VP Creative (Jon Fildes) on translating CuspAI's Foundry into tactile executive showcases.",
    },
  },
  {
    id: "humanoid",
    cohort: "international",
    cohortRank: 6,
    region: "uk",
    name: "Humanoid",
    city: "London",
    locationDetail: "London, UK (Regent's Place / Euston, 1 Triton Square NW1)",
    websiteLabel: "thehumanoid.ai",
    websiteUrl: "https://thehumanoid.ai",
    altLabel: "Humanoids Daily",
    stage: "Series A",
    stageDisplay: "Series A",
    roundSummary: "$152M at $1.35B valuation · Jul 18–21, 2026",
    roundAmountShort: "$152M",
    roundDate: "Jul 18–21, 2026",
    investors: "Lead: Prime Movers Lab (Aglaé Ventures)",
    coreProduct:
      "Commercially scalable wheeled & bipedal industrial humanoid robots (HMND 01 Alpha) powered by KinetIQ AI; pilots with Siemens, Schaeffler, Bosch, SAP; Riyadh showroom; Q4 2026 customer beta.",
    buyingSignal:
      "Oct 23 – Dec 2026: Actively hiring Personal Brand Lead (London, on-site), PR Manager; Art Director appointed Oct 2026 alongside Lead HRI Designer; Nov 25, 2026 hosted Humanoid AI Meetup in London.",
    entryTrack: "Founder's Office",
    fitScore: 9,
    tags: [],
    primaryFounder: "Artem Sokolov, Founder & CEO",
    linkedinUrl: "https://linkedin.com/in/artem-sokolov-s",
    xHandle: "@ArtSokolov",
    xUrl: "https://x.com/ArtSokolov",
    companyXHandle: "@TheHumanoidAI",
    companyXUrl: "https://x.com/TheHumanoidAI",
    emails: [
      {
        address: "og@thehumanoid.ai",
        label: "Media Inbox",
        kind: "press",
        sourceNote: "via thehumanoid.ai",
      },
    ],
    latestSignal:
      "Dec 23, 2026 Reuters feature & Nov 25, 2026 London AI Meetup",
    warmAlternates:
      "Sotirios Stasinopoulos (CPO); Daniella Shabarina (Interim CHRO)",
    contactReadiness: "verified_social",
    dossier: {
      dossierRank: 13,
      cohortLabel: "International Top 9",
      whyVerified:
        "Europe's first humanoid robotics unicorn ($152M Series A at $1.35B in Jul 2026) is moving from prototypes to Q4 2026 factory beta deployments with Siemens, Schaeffler, and Bosch, hosted its Humanoid AI Meetup & office tour in London (Nov 25, 2026), and is actively hiring a Personal Brand Lead (London, on-site) and PR Manager alongside a Lead HRI Designer and newly appointed Art Director.",
      whyInference:
        "Humanoid robots trigger intense public curiosity alongside factory-floor psychological anxiety; someone fluent in both mechatronics engineering and human-robot interaction sociology/documentary cinema can turn real industrial trials into credible, hype-free category authority.",
      conceptTitle:
        '"First Shift" Factory-Floor Documentary & London Human-Robot Interaction (HRI) Salon',
      conceptBody:
        "Direct an unvarnished cinema-verité documentary series filmed inside Siemens and Schaeffler pilot floors centering on the human technicians working alongside HMND 01 Alpha (dissolving workplace anxiety through grounded ethnography), premiered at quarterly HRI salons at 1 Triton Square, London.",
      openerSignal:
        "Oct 23 – Dec 2026 London on-site Personal Brand Lead vacancy (thehumanoid.ai/careers, bebee.com) and Nov 25, 2026 Humanoid AI Meetup in London (oazis.app).",
      openerRefs: [
        {
          text: "thehumanoid.ai/careers",
          url: "https://thehumanoid.ai/careers",
        },
        { text: "bebee.com", url: "https://bebee.com" },
        { text: "oazis.app", url: "https://oazis.app" },
      ],
      hookText:
        "Saw Humanoid's London Personal Brand Lead opening alongside your November 1 Triton Square AI Meetup and Q4 factory beta push—where the real narrative battle shifts from glossy humanoid teasers to human-floor trust. I combine an M.Tech in Mechatronics & Automation (NIT) with an MA in Digital Direction from the Royal College of Art in London (Apple Scholar), documentary filmmaking, and sociological research presented at the British Sociological Association 2026. I'd like to discuss joining your London team to build Humanoid's founder narrative, factory-floor documentary series, and live HRI showcases.",
    },
  },
  {
    id: "subdial",
    cohort: "international",
    cohortRank: 7,
    region: "uk",
    name: "Subdial",
    city: "London",
    locationDetail: "London, UK (Farringdon / Clerkenwell, 51 Farringdon Rd EC1M)",
    websiteLabel: "subdial.com",
    websiteUrl: "https://subdial.com",
    altLabel: "Trustpilot",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary:
      "Up to $20M (~£15M equity + pending debt) · Nov 16–17, 2026",
    roundAmountShort: "Up to $20M",
    roundDate: "Nov 16–17, 2026",
    investors: "Lead: Gresham House Ventures (Active Partners, Stuart Hennell)",
    coreProduct:
      "Data-driven pre-owned luxury watch trading platform, Bloomberg Subdial Watch Index (28,000+ models, 100,000+ collectors, ~$100M annualized trading rate, £21.6M rev up 66%), and Farringdon Clubhouse.",
    buyingSignal:
      "Nov 11–19, 2026: Opened Farringdon Clubhouse salon in 2026, produces collector video episodes (Nov 19 Studio Underdog drop), raised Series B to launch NYC Meatpacking District Clubhouse in Sep 2027.",
    entryTrack: "Creative Director",
    fitScore: 9,
    tags: [],
    primaryFounder: "Ross Crane, Co-Founder & CEO",
    linkedinUrl: "https://linkedin.com/in/ross-crane-3b079618/",
    emails: [
      {
        address: "support@subdial.com",
        label: "Support Inbox",
        kind: "support",
        sourceNote: "via Trustpilot",
      },
    ],
    latestSignal:
      "Nov 16–19, 2026 $20M Series B & Studio Underdog video episode",
    warmAlternates: "Christy Davis (Co-Founder)",
    contactReadiness: "verified_social",
    dossier: {
      dossierRank: 14,
      cohortLabel: "International Top 9",
      whyVerified:
        "Subdial announced a Series B package of up to $20M on Nov 16–17, 2026 (approaching $100M annualized watch trading, +74% YoY) specifically to grow UK operations and open a New York Meatpacking District Clubhouse targeted for Sep 2027, building on the physical Farringdon Clubhouse opened in 2026 and its collector video series (including its Nov 19 Studio Underdog drop).",
      whyInference:
        "Luxury watch collecting runs on obsession with mechanical craft, provenance, and tribal belonging rather than sterile e-commerce filters; replicating the intimacy of the Farringdon Clubhouse into Manhattan requires a Creative Director who unites mechanical literacy, macro editorial photography/film, and spatial salon curation.",
      conceptTitle:
        '"Anatomy of Time" Clubhouse Exhibition & Collector Portrait Documentary Series (London to NYC Bridge)',
      conceptBody:
        "Design quarterly museum-grade mechanical watch exhibitions inside the Farringdon Clubhouse (macro-photography of calibers, tactile collector listening tables) and direct an editorial documentary series profiling the emotional provenance behind collector pieces to seed the Sep 2027 Meatpacking District launch.",
      openerSignal:
        "Nov 11–19, 2026 Esquire UK feature on the Farringdon Clubhouse and US expansion (esquire.com/uk) and Nov 16–17, 2026 $20M Series B & Meatpacking District target (pomegra.io).",
      openerRefs: [
        { text: "esquire.com/uk", url: "https://esquire.com/uk" },
        { text: "pomegra.io", url: "https://pomegra.io" },
      ],
      hookText:
        "Esquire's piece on the Farringdon Clubhouse and your plan to open in New York's Meatpacking District in 2027 stood out—scaling physical collector intimacy across the Atlantic without turning sterile is a spatial and editorial craft challenge. I'm a mechanical engineer by training turned RCA London exhibition designer, fine-art photographer, and documentary filmmaker who has produced installations across London galleries and edited editorial campaigns in New York. Would love 15 minutes in Farringdon to share a blueprint for Subdial's Clubhouse exhibition program and transatlantic collector film series.",
    },
  },
  {
    id: "stability-ai",
    cohort: "international",
    cohortRank: 8,
    region: "uk",
    name: "Stability AI",
    city: "London",
    locationDetail: "London, UK (Global HQ; LA exec presence)",
    websiteLabel: "stability.ai",
    websiteUrl: "https://stability.ai",
    altLabel: "GitHub (13.8K followers)",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$76M · Aug 25, 2026",
    roundAmountShort: "$76M",
    roundDate: "Aug 25, 2026",
    investors:
      "Strategic Syndicate: Universal Music Group, Sony Music Group, Warner Music Group, Electronic Arts, AMD Ventures, Pacific Alliance Ventures",
    coreProduct:
      "Purpose-built generative AI models for image, video, 3D, and licensed audio (Stable Diffusion 3.5, Stable Audio 3.0, Stable Virtual Camera, Stable Video 3; 350M+ downloads) for film, music, gaming, WPP.",
    buyingSignal:
      "Aug 25, 2026: CEO Prem Akkaraju (ex-Weta Digital; James Cameron on board) emphasized direct artist relationships and shipped licensed Signature Models for Stable Audio 3 (late 2026).",
    entryTrack: "Creative Director",
    fitScore: 9,
    tags: ["UK Visa Sponsor"],
    primaryFounder: "Prem Akkaraju, CEO",
    linkedinUrl: "https://linkedin.com/in/prem-akkaraju-7b10a265/",
    companyXHandle: "@StabilityAI",
    companyXUrl: "https://x.com/StabilityAI",
    emails: [
      {
        address: "press@stability.ai",
        label: "Press",
        kind: "press",
        sourceNote: "via board-of-directors page",
      },
    ],
    latestSignal:
      "Late 2026 Signature Models for Stable Audio 3 & Aug 25, 2026 $76M Series B",
    warmAlternates:
      "Sean Parker (Executive Chairman); James Cameron (Board Director)",
    contactReadiness: "verified_social",
    dossier: {
      dossierRank: 15,
      cohortLabel: "International Top 9",
      whyVerified:
        'Stability AI raised a $76M Series B on Aug 25, 2026 backed by Universal Music Group, Sony Music Group, Warner Music Group, and Electronic Arts, with CEO Prem Akkaraju (ex-Weta Digital; James Cameron on board) stating these investors bring "credibility, and direct connection to artists" while launching fully licensed Signature Models for Stable Audio 3 and Stable Virtual Camera.',
      whyInference:
        'After prior copyright disputes and creator skepticism, Stability AI\'s commercial turnaround hinges on winning artist psychology and ethical creative legitimacy — showing working directors, musicians, and spatial designers how licensed models act as "smarter paintbrushes" rather than replacements.',
      conceptTitle:
        '"Artist-in-the-Loop" London Spatial Residency & Licensed-Craft Documentary Showcase',
      conceptBody:
        'Co-produce a flagship London creative residency (bridging RCA, BFI London, and Outernet/Frameless-style spatial venues) pairing independent musicians, filmmakers, and 3D sculptors with Stable Audio 3 and Stable Virtual Camera to stage a public gallery showcase and transparent "making-of" craft film.',
      openerSignal:
        "Aug 25, 2026 $76M Series B announcement quoting Prem Akkaraju on direct artist connection (tech.eu) and late-2026 Signature Models for Stable Audio 3 launch (stability.ai).",
      openerRefs: [
        { text: "tech.eu", url: "https://tech.eu" },
        { text: "stability.ai", url: "https://stability.ai" },
      ],
      hookText:
        "Your quote around the Series B—that Warner, Sony, UMG, and EA give Stability AI credibility and direct connection to artists—highlights that your real battleground now is creative-community trust, not just model weights. As an RCA London MA Digital Direction alumnus (Apple Scholar) who has produced exhibitions and film work with BFI London, Outernet London, and Frameless, I sit directly inside the filmmaker and artist community you're rebuilding bridges with. Open to discussing a Creative Director / Experiential Partnerships role—or a 30-day London spatial residency showcase—around Stable Audio 3 and Virtual Camera?",
    },
  },
  {
    id: "attio",
    cohort: "international",
    cohortRank: 9,
    region: "uk",
    name: "Attio",
    city: "London",
    locationDetail: "London, UK (Clerkenwell, 42 St John's Square EC1M)",
    websiteLabel: "attio.com",
    websiteUrl: "https://attio.com",
    altLabel: "Product Hunt (3 launches; 5.0★)",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$52M · Aug 26, 2025",
    roundAmountShort: "$52M",
    roundDate: "Aug 26, 2025",
    investors: "Lead: GV (Google Ventures) (Redpoint, Balderton, Point Nine, 01A)",
    coreProduct:
      'Design-led AI-native CRM ("agentic revenue") trusted by 30,000+ customers including Granola, Lovable, Modal, and Replicate.',
    buyingSignal:
      'Nov 24, 2026: Repositioned homepage around "agentic revenue" backed by B2B creator partner program; Dec 2026 actively hiring 11 London/UK roles incl. Senior Design Engineer & PR/GTM.',
    entryTrack: "Founder's Office",
    fitScore: 9,
    tags: ["UK Visa Sponsor (A-Rated)"],
    primaryFounder: "Nicolas Sharp, Co-Founder & CEO",
    emails: [
      {
        address: "nicolas@attio.com",
        label: "Direct Email",
        kind: "direct",
        sourceNote: "Verified via official docs CSV guide",
      },
      {
        address: "press@attio.com",
        label: "Press",
        kind: "press",
      },
    ],
    latestSignal:
      'Nov 24, 2026 "agentic revenue" homepage launch & 30,000+ customer milestone',
    warmAlternates: "Alexander Christie (Co-Founder & CTO)",
    contactReadiness: "direct_email",
    dossier: {
      dossierRank: 16,
      cohortLabel: "International Top 9",
      whyVerified:
        'Following its $52M Series B led by GV, Attio reached a company-reported 30,000+ customers (including Granola, Lovable, Modal, Replicate), repositioned its homepage around "agentic revenue" (Nov 24, 2026), runs a B2B creator partner program, holds an active A-rated UK Skilled Worker visa sponsor licence (verified Dec 15, 2026), and is actively hiring 11 roles including Senior Design Engineer and PR/GTM profiles in Clerkenwell, London.',
      whyInference:
        "As legacy CRMs adopt AI-agent messaging, Attio's strongest moat is product taste and community identity — preserving its high-craft cultural aura while scaling upmarket through tactile offline builder salons and documentary-grade operator storytelling.",
      conceptTitle:
        '"Craft of GTM" Clerkenwell Quarterly Founder Salons & Interactive Customer Micro-Docs',
      conceptBody:
        'Transform Attio\'s crisp homepage case studies (such as Granola\'s "83% faster lead triage") into an editorial short-film series profiling how AI-native operators actually work, paired with quarterly 40-person Clerkenwell design-and-GTM salons uniting Attio\'s creator partners and London AI founders.',
      openerSignal:
        'Nov 24, 2026 homepage teardown documenting Attio\'s repositioning around "agentic revenue" and 30,000+ customers and Dec 15, 2026 confirmed London hiring & A-rated visa sponsor status (sponsorfinder.io).',
      openerRefs: [
        {
          text: "dgitl.co.uk/teardowns/attio",
          url: "https://dgitl.co.uk/teardowns/attio",
        },
        { text: "sponsorfinder.io", url: "https://sponsorfinder.io" },
      ],
      hookText:
        'Attio\'s November repositioning around "agentic revenue" already beats legacy CRMs on web craft, which means the next moat as you scale past 30,000 customers is turning that digital taste into offline cultural authority and documentary-grade customer storytelling. I\'m an RCA London alumnus (Apple Scholar), filmmaker, and interactive web prototyper with a mechanical engineering background who has led spatial exhibitions and international builder workshops. Sending this directly to nicolas@attio.com—would love 15 minutes in Clerkenwell to pitch a Founder\'s Office brand-experience roadmap and quarterly GTM craft salons.',
    },
  },
  {
    id: "bioliberty",
    cohort: "international",
    cohortRank: 10,
    region: "uk",
    name: "Bioliberty",
    city: "Edinburgh",
    locationDetail: "Edinburgh, UK (The National Robotarium, Heriot-Watt EH14)",
    websiteLabel: "bioliberty.com",
    websiteUrl: "https://bioliberty.com",
    altLabel: "Edinburgh Innovations",
    stage: "Series A",
    stageDisplay: "Series A",
    roundSummary: "£7.7M (~$10M–$13.5M across Mar 19 & Nov 2026 tranches)",
    roundAmountShort: "£7.7M (~$10M–$13.5M)",
    roundDate: "Mar & Nov 2026",
    investors:
      "Lead: Scottish National Investment Bank (Archangels, Old College Capital)",
    coreProduct:
      "AI-powered soft-robotic wearable glove (Lifeglov) and gamified therapy control hub (Lifehub) for stroke & neurological hand rehab; FDA-registered, live in US clinics (Mount Sinai study).",
    buyingSignal:
      'Mar–Aug 2026: Deploying Series A to scale US clinical adoption and launch virtual at-home therapy product ("Life Club"), demanding motivational patient psychology & gamified interaction design.',
    entryTrack: "Creative Director",
    fitScore: 9,
    tags: ["UK Research Link"],
    primaryFounder: "Rowan Armstrong, Co-Founder & CEO",
    emails: [],
    emailDomainOnly: "@bioliberty.com",
    latestSignal:
      "Nov 2026 $3M Series A follow-on & Mar 2026 £7.7M Series A press coverage",
    warmAlternates:
      "Conan Bradley (Co-Founder & CCO, Product Design Eng); Ross O'Hanlon (Co-Founder & CTO)",
    contactReadiness: "official_inbox",
  },
  {
    id: "greyparrot",
    cohort: "international",
    cohortRank: 11,
    region: "uk",
    name: "Greyparrot",
    city: "London",
    locationDetail: "London, UK (Bermondsey / Southbank, 100 Drummond Rd SE16)",
    websiteLabel: "greyparrot.ai",
    websiteUrl: "https://greyparrot.ai",
    altLabel: "Impact Page",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$27M · Jul 28, 2026",
    roundAmountShort: "$27M",
    roundDate: "Jul 28, 2026",
    investors: "Lead: Omar Mir (prior strategic investor Bollegraaf Group)",
    coreProduct:
      'AI computer-vision waste intelligence hardware ("Analyzer") tracking 52B+ waste objects/year (passed 1 trillion detections Jul 2026) across 20+ countries for recycling plants, CPGs, policymakers.',
    buyingSignal:
      "Sep 2026: Chaired RWM 2026 panel & published Climate Week NYC 2026 essay; Jul 28, 2026 Co-founder Ambarish Mitra framed narrative shift to make circular materials investable; Open Application in London.",
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 9,
    tags: ["UK Research Link"],
    primaryFounder: "Mikela Druckman, Co-Founder & CEO",
    emails: [
      {
        address: "contact@greyparrot.ai",
        label: "General",
        kind: "general",
        sourceNote: "via careers page",
      },
    ],
    latestSignal:
      "Sep 15, 2026 OEE recovery facility launch & Climate Week NYC 2026 piece",
    warmAlternates:
      "Ambarish Mitra (Co-Founder & CPO, ex-Blippar); Nikola Sivacki (Co-Founder)",
    contactReadiness: "official_inbox",
  },
  {
    id: "higgsfield",
    cohort: "international",
    cohortRank: 12,
    region: "us",
    name: "Higgsfield",
    city: "San Francisco",
    locationDetail: "San Francisco, CA (535 Mission St; Almaty R&D hub)",
    websiteLabel: "higgsfield.ai",
    websiteUrl: "https://higgsfield.ai",
    altLabel: "Product Hunt (19 launches; 5.0★, 2K followers)",
    stage: "Series B",
    stageDisplay: "Series B + Ext",
    roundSummary:
      "$400M at $5.4B val (Aug 17, 2026) + TCV & NVIDIA ext (Oct 23, 2026)",
    roundAmountShort: "$400M + Ext",
    roundDate: "Aug & Oct 2026",
    investors: "Lead: DST Global, Goldman, Accel, Menlo; ext: TCV & NVIDIA",
    coreProduct:
      "AI cinema, camera-control, and generative video/image platform (Cinema Studio 3.5, Anime Studio, Miracle); reported $1B–$1.35B annualized run rate for creators, filmmakers, brands, agencies.",
    buyingSignal:
      "Dec 2026: Shipped Anime Studio, Property Studio (Dec 5), and Happy Wan (Dec 21) on Product Hunt; CSO Mahi de Silva spoke at DMS by LUMA 2026; hired Head of B2B Marketing; PH reviews flag paywall/creator-trust tension.",
    entryTrack: "Creative Director",
    fitScore: 9,
    tags: [],
    primaryFounder: "Alex Mashrabov, Co-Founder & CEO",
    founderNote: "Prefers thoughtful LinkedIn DMs",
    linkedinUrl: "https://linkedin.com/in/amashrabov",
    xHandle: "@alexmashrabov",
    xUrl: "https://x.com/alexmashrabov",
    emails: [
      {
        address: "press@higgsfield.ai",
        label: "Press",
        kind: "press",
        sourceNote: "via LeadWave",
      },
    ],
    latestSignal:
      "Nov 2026 milestone updates; Dec 21, 2026 Happy Wan & Anime Studio PH launches (@alexmashrabov · 20.9K followers)",
    warmAlternates:
      "Mahi de Silva (Co-Founder & CSO); Mariam Asmar (Head of B2B Marketing)",
    contactReadiness: "verified_social",
  },
  {
    id: "flow-engineering",
    cohort: "international",
    cohortRank: 13,
    region: "us",
    name: "Flow Engineering",
    city: "San Francisco",
    locationDetail: "San Francisco, CA (Seedcamp UK roots)",
    websiteLabel: "flowengineering.com",
    websiteUrl: "https://flowengineering.com",
    altLabel: "Contrary Research",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$50M at $750M val · Sep 30, 2026",
    roundAmountShort: "$50M",
    roundDate: "Sep 30, 2026",
    investors: "Leads: Valor Equity & Atreides (Sequoia, EQT, Seedcamp)",
    coreProduct:
      "Agentic systems-engineering and hardware-verification OS managing 100M+ requirements for Rivian (40 to 1,500 users), Anduril, Joby, Stoke Space, Intuitive Machines, GM PPU, Pacific Fusion.",
    buyingSignal:
      'Sep 30, 2026: CEO Pari Singh\'s Series B X post (249K views) framed mechanical engineers trapped in 90% execution overhead vs. invention; Jun–Oct 2026: 37 open roles valuing "non-linear career paths over traditional credentials."',
    entryTrack: "Founder's Office",
    fitScore: 9,
    tags: [],
    primaryFounder: "Pari Singh, Founder & CEO",
    linkedinUrl: "https://linkedin.com/in/parisingh/",
    xHandle: "@parisingh",
    xUrl: "https://x.com/parisingh",
    emails: [],
    emailDomainOnly: "@flowengineering.com",
    latestSignal:
      "Sep 30, 2026 $50M Series B launch thread (249K views) on mechanical engineering invention vs. execution",
    warmAlternates:
      "Seedcamp UK investor/network bridge (early backers for nearly a decade)",
    contactReadiness: "verified_social",
  },
  {
    id: "wordsmith-ai",
    cohort: "international",
    cohortRank: 14,
    region: "uk",
    name: "Wordsmith AI",
    city: "Edinburgh",
    locationDetail: "Edinburgh, UK (Canongate EH8; London & NYC offices)",
    websiteLabel: "wordsmith.ai",
    websiteUrl: "https://wordsmith.ai",
    altLabel: "Forge Global",
    stage: "Series B",
    stageDisplay: "Series B + Ext",
    roundSummary: "$84M total ($70M Jun 3 + $14M Aug 5, 2026)",
    roundAmountShort: "$84M total",
    roundDate: "Jun & Aug 2026",
    investors:
      "Leads: Highland Europe, Index, Intact Private Capital (FT Ventures, Scottish Enterprise)",
    coreProduct:
      "Autonomous AI legal agents and knowledge workspace helping 500+ in-house corporate legal teams (FT, Canva, BT, Starling Bank, Sage; 14x YoY growth) replace external law-firm spend.",
    buyingSignal:
      "Jun–Aug 2026: Scaling across 34 open roles while investing in executive editorial video dialogues (CEO Ross McNairn with Airbnb's Ron Klain & Prof. Richard Susskind) to shift GC outsourcing psychology.",
    entryTrack: "Founder's Office",
    fitScore: 8,
    tags: ["UK Visa Sponsor"],
    primaryFounder: "Ross McNairn, Co-Founder & CEO",
    emails: [],
    emailDomainOnly: "@wordsmith.ai",
    latestSignal:
      "Mid-2026 The New Legal Stack video dialogue with Ron Klain & Aug 5, 2026 Series B extension",
    warmAlternates:
      "Robbie Falkenthal (Co-Founder); Volodymyr Giginiak (Co-Founder & CTO)",
    contactReadiness: "official_inbox",
  },
  {
    id: "phasecraft",
    cohort: "international",
    cohortRank: 15,
    region: "uk",
    name: "Phasecraft",
    city: "Bristol",
    locationDetail: "Bristol, UK (1 Cathedral Sq BS1; London W1T & Washington DC)",
    websiteLabel: "phasecraft.io",
    websiteUrl: "https://phasecraft.io",
    altLabel: "GitHub",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$34M (£25.2M) · Sep 5, 2025",
    roundAmountShort: "$34M (£25.2M)",
    roundDate: "Sep 5, 2025",
    investors: "Co-leads: Plural, Playground Global, Novo Holdings (LocalGlobe)",
    coreProduct:
      "Near-term quantum algorithms software accelerating materials science, biochemistry, and network optimization on NISQ hardware with Google, IBM, Quantinuum, QuEra, Roche, Johnson Matthey.",
    buyingSignal:
      "Oct–Nov 2026: Actively hiring Content Marketing Manager (Bristol & London) and Visiting Fellows to translate quantum algorithm advantage into enterprise and public comprehension.",
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 8,
    tags: ["UK Visa Sponsor (A-Rated)", "UK Research Link"],
    primaryFounder: "Prof. Ashley Montanaro, Co-Founder & CEO",
    emails: [
      {
        address: "hello@phasecraft.io",
        label: "General",
        kind: "general",
        sourceNote: "via phasecraft.io",
      },
    ],
    latestSignal:
      "Oct–Nov 2026 Content Marketing Manager openings in Bristol & London",
    warmAlternates:
      "Prof. Toby Cubitt (Co-Founder, CTO & CSciO); Prof. John Morton (Co-Founder)",
    contactReadiness: "official_inbox",
  },
  {
    id: "oxccu",
    cohort: "international",
    cohortRank: 16,
    region: "uk",
    name: "OXCCU",
    city: "Oxford",
    locationDetail:
      "Oxford, UK (Oxford Univ. Science Park, Begbroke & London Oxford Airport)",
    websiteLabel: "oxccu.com",
    websiteUrl: "https://oxccu.com",
    altLabel: "Tech Page",
    stage: "Series B",
    stageDisplay: "Series B",
    roundSummary: "$28M (£20.75M) · Sep 2025",
    roundAmountShort: "$28M (£20.75M)",
    roundDate: "Sep 2025",
    investors:
      "IAGi Ventures, Safran, Orlen VC, IP Group / Kiko, Clean Energy Ventures",
    coreProduct:
      "Direct CO2-to-sustainable-aviation-fuel (SAF) iron-catalyst and reactor technology lowering synthetic jet fuel cost for global airlines and energy majors.",
    buyingSignal:
      "Sep 28, 2026: CEO Andrew Symes addressed SAF cost perception barriers at Energy Tech Summit; 2026 Global Cleantech 100, Unreasonable Impact fellow, hosted King Charles III visit — high visibility with industrial brand gap.",
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 8,
    tags: ["UK Research Link"],
    primaryFounder: "Andrew Symes, Co-Founder & CEO",
    emails: [
      {
        address: "lili@shift6studios.com",
        label: "UK Press",
        kind: "press",
        sourceNote: "via oxccu.com",
      },
    ],
    latestSignal:
      "Sep 28, 2026 Energy Tech Summit keynote on solving SAF cost barriers",
    warmAlternates: "Dr. Jane Jin (Co-Founder & Head of Innovation/IP Strategy)",
    contactReadiness: "official_inbox",
  },
  {
    id: "forest",
    cohort: "international",
    cohortRank: 17,
    region: "uk",
    name: "Forest",
    city: "London",
    locationDetail: "London, UK (Southwark / Southbank, 207–209 Southwark Bridge Rd SE1)",
    websiteLabel: "forest.bike",
    websiteUrl: "https://forest.bike",
    altLabel: "App Store",
    stage: "Series B",
    stageDisplay: "Series B Extension",
    roundSummary: "£27M (~$34M) · Apr 2026",
    roundAmountShort: "£27M (~$34M)",
    roundDate: "Apr 2026",
    investors: "Fintex Capital, Güil Mobility Ventures",
    coreProduct:
      "London's homegrown B-Corp dockless shared e-bike network powered by renewable energy and ad-funded free minutes (1.5M+ riders, 2M+ monthly journeys across 18 London boroughs).",
    buyingSignal:
      "Sep 3–14, 2026: CEO Agustin Guilisasti authored public op-ed on London e-bike parking behavior amid council seizures; Nov 23, 2026 Play Store reviews flag ad-popup friction — acute civic behavior-change bottleneck.",
    entryTrack: "30-Day Experiential Wedge",
    fitScore: 8,
    tags: [],
    primaryFounder: "Agustin Guilisasti, Founder & CEO",
    emails: [
      {
        address: "cs@humanforest.co.uk",
        label: "Support",
        kind: "support",
        sourceNote: "via Forest Help",
      },
    ],
    latestSignal:
      "Sep 3, 2026 op-ed on London e-bike parking behavior & urban policy",
    warmAlternates:
      "Michael Ackermann (Co-Founder & CMO); Caroline Seton (Co-Founder & Director)",
    contactReadiness: "official_inbox",
  },
  {
    id: "summize",
    cohort: "international",
    cohortRank: 18,
    region: "uk",
    name: "Summize",
    city: "Manchester",
    locationDetail: "Manchester, UK (HQ + Boston & San Diego US offices)",
    websiteLabel: "summize.com",
    websiteUrl: "https://summize.com",
    altLabel: "Product Page",
    stage: "Series B",
    stageDisplay: "Series B / Growth",
    roundSummary: "£40M ($50M) · Jan 27–29, 2026",
    roundAmountShort: "£40M ($50M)",
    roundDate: "Jan 27–29, 2026",
    investors:
      "Maven Capital, YFM Equity, Kennet Partners, Federated Hermes PE",
    coreProduct:
      'AI-powered Contract Lifecycle Management (CLM) embedded directly inside Slack, Teams, Word, Outlook, Salesforce, HubSpot ("Ask SIA"); 75% ARR growth, ~70% US revenue (Revolut, Huel, SeatGeek, Miami Heat, Groq).',
    buyingSignal:
      "Jan–Nov 2026: Manchester's largest 2026 equity round; #39 Deloitte UK Fast 50 (Nov 2026) & Best SaaS Platform at Prolific North Tech Awards (Oct 2026); appointed US CRO & GC while CMO Laura Proctor scales transatlantic brand.",
    entryTrack: "Founder's Office",
    fitScore: 7,
    tags: [],
    primaryFounder: "Tom Dunlop, Co-Founder & CEO",
    companyLinkedinUrl: "https://linkedin.com/company/summizeltd",
    emails: [],
    emailDomainOnly: "@summize.com",
    latestSignal:
      "Nov 2026 Deloitte UK Fast 50 #39 & Oct 2026 BusinessCloud Northern Leader",
    warmAlternates: "Laura Proctor (CMO); David Smith (Co-Founder & CISO)",
    contactReadiness: "official_inbox",
  },
];

export const COMMUNITIES: CommunityEntry[] = [
  {
    rank: 1,
    regionGroup: "India",
    regionLabel: "Bengaluru / Mumbai",
    name: "AI Tinkerers Bengaluru Chapter",
    urlLabel: "bengaluru.aitinkerers.org",
    url: "https://bengaluru.aitinkerers.org",
    cadenceFormat:
      "Monthly screened, builder-only 3-hour evening meetups featuring strictly live working demos and technical Q&A (no sales decks); sponsored by Lightspeed India, Accel, Cashfree.",
    whyAndHow:
      "High density of Series A/B AI founders across Lightspeed & Accel portfolios (overlapping Flam, Sarvam AI, Oolka); demoing a live interactive creative-coding or visual-ethnography prototype puts you on stage in front of hiring founders.",
    targetOverlaps: [
      { name: "Flam", companyId: "flam" },
      { name: "Sarvam AI", companyId: "sarvam-ai" },
      { name: "Oolka", companyId: "oolka" },
    ],
  },
  {
    rank: 2,
    regionGroup: "India",
    regionLabel: "Bengaluru / Mumbai",
    name: "The Fifth Elephant by Hasgeek",
    urlLabel: "hasgeek.com/fifthelephant",
    url: "https://hasgeek.com/fifthelephant",
    cadenceFormat:
      "Recurring year-round technical roundtables, workshops, and flagship seasonal editions (e.g., Enterprise AI in Production Mumbai at IIT Bombay Oct 31, 2026; Winter Edition at TERI & Lossfunk Bengaluru Jan 2027).",
    whyAndHow:
      "One of India's most established practitioner-led AI and data communities across Bengaluru and Mumbai; suited to facilitating an AI-ethics, model-evaluation, or qualitative-research roundtable.",
    targetOverlaps: [],
  },
  {
    rank: 3,
    regionGroup: "India",
    regionLabel: "Bengaluru / Mumbai",
    name: "The Product Folks Leadership Dinners & Builder Mixers",
    urlLabel: "theproductfolks.com",
    url: "https://theproductfolks.com",
    cadenceFormat:
      "Monthly invite-only leadership dinners for founders and senior product leaders, plus quarterly curated offline mixers across Bengaluru and Mumbai (also NYC & Berlin).",
    whyAndHow:
      "Direct room access to consumer-tech, fintech, and D2C founders and product heads across Cohort A (FirstClub, Wint Wealth, Seekho, Sugar.fit, ZILO, Amaha) without cold-inbox friction.",
    targetOverlaps: [
      { name: "FirstClub", companyId: "firstclub" },
      { name: "Wint Wealth", companyId: "wint-wealth" },
      { name: "Seekho", companyId: "seekho" },
      { name: "Sugar.fit", companyId: "sugarfit" },
      { name: "ZILO", companyId: "zilo" },
      { name: "Amaha", companyId: "amaha" },
    ],
  },
  {
    rank: 4,
    regionGroup: "UK",
    regionLabel: "UK — London",
    name: "AI Tinkerers London Chapter",
    urlLabel: "london.aitinkerers.org",
    url: "https://london.aitinkerers.org",
    cadenceFormat:
      "High-cadence monthly screened builder meetups, founder firesides, and hackathons (17 London events in the past 12 months), directly featuring Cohort B targets (Sep 22, 2026 with Conveo & tldraw; Nov 19, 2026 fireside with Granola's CTO).",
    whyAndHow:
      "Confirmed overlap with exact London shortlist targets and European AI VCs; strong venue to demo an interactive research or creative-AI prototype in front of London Series A/B founders.",
    targetOverlaps: [{ name: "Conveo", companyId: "conveo" }],
  },
  {
    rank: 5,
    regionGroup: "UK",
    regionLabel: "UK — London",
    name: "Creative AI Symposium & Interdisciplinary Network, UCL East",
    urlLabel: "creativeai.org.uk",
    url: "https://creativeai.org.uk",
    cadenceFormat:
      "International two-day symposium (hosted Nov 13–14, 2026 at UCL East, London) uniting artists, technologists, cultural-memory researchers, and creative-AI practitioners.",
    whyAndHow:
      "Direct institutional match for an RCA London and Cambridge Digital Humanities alumnus — anchoring you inside London's cultural-tech corridor frequented by creative-AI labs, UCL spin-outs (Phasecraft), and museum/media collaborators.",
    targetOverlaps: [{ name: "Phasecraft", companyId: "phasecraft" }],
  },
  {
    rank: 6,
    regionGroup: "UK",
    regionLabel: "UK — Regional (Cambridge)",
    name: "Cambridge Tech Week",
    urlLabel: "cambridgetechweek.co.uk",
    url: "https://cambridgetechweek.co.uk",
    cadenceFormat:
      "Annual 5-day flagship Silicon Fen gathering (Sep 14–18, 2026) convening Cambridge deep-tech founders, university spin-out leaders, investors, and policy voices across AI, materials, and quantum.",
    whyAndHow:
      "Direct physical entry point into Cambridge's Series A/B deep-tech cluster (home to CuspAI and Cambridge Enterprise spin-outs), compounding a 2026 Cambridge Digital Humanities bursary footprint.",
    targetOverlaps: [{ name: "CuspAI", companyId: "cuspai" }],
  },
  {
    rank: 7,
    regionGroup: "US",
    regionLabel: "US — New York City",
    name: "Betaworks AI Camp Demo Days & Builder Events",
    urlLabel: "betaworks.com",
    url: "https://betaworks.com",
    cadenceFormat:
      "Recurring NYC demo days, builder events, and thematic AI Camp cohorts (Interfaces, Agent Systems, Agentic Economy, App Layer) backed by early-stage creative-tech and consumer-AI investors.",
    whyAndHow:
      "Core NYC gathering point for human-computer interaction, creative tools, and consumer-AI builders — directly adjacent to the cultural ecosystem around Zo Computer, Osmo, and Subdial's planned New York expansion.",
    targetOverlaps: [
      { name: "Zo Computer", companyId: "zo-computer" },
      { name: "Osmo", companyId: "osmo" },
      { name: "Subdial", companyId: "subdial" },
    ],
  },
  {
    rank: 8,
    regionGroup: "US",
    regionLabel: "US — San Francisco",
    name: "Cerebral Valley Hackathons, Build Days & Founder Deep Dives",
    urlLabel: "cerebralvalley.ai",
    url: "https://cerebralvalley.ai",
    cadenceFormat:
      "High-density SF and global AI builder network (192,464 builders across 19 hubs) producing flagship hackathons, enterprise build days, workshops, and founder deep dives (having profiled Zo Computer's co-founders).",
    whyAndHow:
      "High-leverage entry into San Francisco's Series A/B consumer-AI and design-tool founder circles (Gamma, Higgsfield, Flow Engineering) by shipping a demo-day prototype or facilitating a live creative-AI workshop.",
    targetOverlaps: [
      { name: "Gamma", companyId: "gamma" },
      { name: "Higgsfield", companyId: "higgsfield" },
      { name: "Flow Engineering", companyId: "flow-engineering" },
      { name: "Zo Computer", companyId: "zo-computer" },
    ],
  },
];
