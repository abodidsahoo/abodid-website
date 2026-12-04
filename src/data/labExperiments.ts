import { supabase } from "../lib/supabaseClient";
import {
  PUNCTUM_WALKTHROUGH_VIDEO_URL,
  OBSIDIAN_VAULT_THUMBNAIL_VIDEO_URL,
} from "../lib/mediaAssets";

export type LabExperiment = {
  id: string;
  index: string;
  title: string;
  description: string;
  discipline: string;
  role?: string;
  outcome?: string;
  status: string;
  year: string;
  href: string;
  destinationLabel: string;
  thumbnail: string;
  thumbnailPoster?: string;
  video?: string;
  thumbnailAlt: string;
  surface: "pink" | "blue" | "yellow" | "cream" | "lime";
  cardVariant: "media" | "vault-tags";
  publishedAt?: string;
  updatedAt?: string;
  previewHeading?: string;
  previewCta?: string;
};

type LabCatalogueRow = {
  created_at?: string;
  updated_at?: string;
  entry_key: string;
  title: string;
  description: string;
  discipline: string;
  role: string | null;
  outcome: string | null;
  status_label: string;
  year_label: string;
  destination_path: string;
  destination_label: string;
  thumbnail_url: string;
  video_url: string | null;
  thumbnail_alt: string;
  surface: LabExperiment["surface"];
  card_variant: LabExperiment["cardVariant"];
  preview_heading: string | null;
  preview_cta: string | null;
};

const obsidianVaultExperiment: Omit<LabExperiment, "index"> = {
  id: "obsidian-vault",
  title: "Obsidian Vault",
  description:
    "A public, interactive interface for my local Obsidian vault, synced through GitHub with tag filtering, SEO-friendly shareable notes, and an AI-powered RAG pipeline for semantic search across my knowledge base.",
  discipline: "Knowledge systems · Creative technology",
  role: "Information Architecture · RAG Pipeline",
  outcome: "Living synced digital garden",
  status: "Live system",
  year: "2026",
  href: "/obsidian-vault",
  destinationLabel: "Open experiment",
  thumbnail: OBSIDIAN_VAULT_THUMBNAIL_VIDEO_URL,
  video: OBSIDIAN_VAULT_THUMBNAIL_VIDEO_URL,
  thumbnailAlt: "Obsidian Vault notes and knowledge system preview",
  surface: "yellow",
  cardVariant: "media",
};

const moodboardCaptureExperiment: Omit<LabExperiment, "index"> = {
  id: "moodboard-capture-pipeline",
  title: "Moodboard Capture",
  description:
    "A lightweight browser tool that lets me collect images from anywhere on the web and build a live, organised moodboard in seconds.",
  discipline: "Creative tooling · Visual research",
  role: "Product Design · UX · Creative Coding",
  outcome: "Browser extension + live moodboard workflow",
  status: "Live system",
  year: "2026",
  href: "/lab/moodboard-capture-pipeline",
  destinationLabel: "Explore the Tool",
  thumbnail: "/images/lab/moodboard-capture-pipeline.webp",
  thumbnailAlt:
    "Moodboard Capture frosted browser window preview showing curated photography, colour swatches, and a floating capture button being clicked",
  surface: "pink",
  cardVariant: "media",
};

const artistGlobeExperiment: Omit<LabExperiment, "index"> = {
  id: "art-in-every-corner",
  title: "Art in Every Corner",
  description:
    "An urge to discover artists beyond the familiar art-world routes, turned into a playful globe. Wander, roll the die, and follow a new practice into the world.",
  discipline: "Artist atlas · Spatial discovery",
  role: "Concept · Spatial Data · Full-stack",
  outcome: "Live interactive global atlas",
  status: "Interactive experiment",
  year: "2026",
  href: "/lab/art-in-every-corner",
  destinationLabel: "Explore the globe",
  thumbnail: "/images/lab/art-in-every-corner/discovery-loop.gif",
  thumbnailPoster: "/images/lab/art-in-every-corner/globe-quito.webp",
  thumbnailAlt:
    "Four views of the working globe, discovering artists across Ecuador, Uzbekistan, South Africa and Australia",
  surface: "cream",
  cardVariant: "media",
};

const fallbackLabExperiments: Omit<LabExperiment, "index">[] = [
  {
    id: "punctum",
    title: "Punctum",
    description:
      "A participatory study of the detail in a photograph that catches, moves, or stays with each viewer.",
    discipline: "Visual attention · Participatory AI",
    role: "Research · Experience Design · AI Prototyping",
    outcome: "Live interactive app",
    status: "Live",
    year: "2026",
    href: "/lab/punctum",
    destinationLabel: "Open experiment",
    thumbnail: PUNCTUM_WALKTHROUGH_VIDEO_URL,
    video: PUNCTUM_WALKTHROUGH_VIDEO_URL,
    thumbnailAlt:
      "Interactive walkthrough animation of the Punctum visual-attention experiment",
    surface: "pink",
    cardVariant: "media",
  },
  {
    id: "image-flick",
    title: "Image Flick",
    description:
      "A physics-led photo stack controlled by cursor movement, hand gestures, and an optional voice trigger.",
    discipline: "Gesture interface · Photography",
    role: "Concept · Interaction Design · Prototyping",
    outcome: "Live gesture-controlled app",
    status: "Prototype",
    year: "2026",
    href: "/lab/image-flick",
    destinationLabel: "Open experiment",
    thumbnail:
      "https://jwipqbjxpmgyevfzpjjx.supabase.co/storage/v1/object/public/misc/gif/gesture-control-abodid-thumbnail-gif.gif",
    thumbnailAlt: "A hand gesture controlling a stack of digital photographs",
    surface: "yellow",
    cardVariant: "media",
  },
  {
    id: "glyph-loom",
    title: "Glyph Loom",
    description:
      "A generative typography instrument that reconstructs live letterforms from modular bars, dots, crosses, and woven structures.",
    discipline: "Generative typography · Creative coding",
    role: "Concept · Generative Systems · Canvas",
    outcome: "Live generative typography tool",
    status: "Live",
    year: "2026",
    href: "/lab/glyph-loom",
    destinationLabel: "Open experiment",
    thumbnail: "/images/research/glyph-loom-cover.png",
    thumbnailAlt: "Generative typography outlines in the Glyph Loom instrument",
    surface: "lime",
    cardVariant: "media",
  },
  {
    id: "sequence-room",
    title: "Sequence Room",
    description:
      "An immersive table for scattering, rearranging, and discovering new relationships between photographs.",
    discipline: "Photo archive · Spatial interaction",
    role: "Concept · Interaction Design · Full-stack",
    outcome: "Live interactive workspace",
    status: "Prototype",
    year: "2026",
    href: "/lab/sequence-room",
    destinationLabel: "Open experiment",
    thumbnail:
      "https://assets.abodid.com/videos/landing-page/sequence-room.mp4",
    video: "https://assets.abodid.com/videos/landing-page/sequence-room.mp4",
    thumbnailAlt: "Interactive Sequence Room photo workspace preview",
    surface: "cream",
    cardVariant: "media",
  },
  obsidianVaultExperiment,
  {
    id: "obsidian-tags-interactive-explorer",
    title: "Obsidian Tags Interactive Explorer",
    description:
      "A living, cursor-led window into my Obsidian knowledge system, where movement reveals the ideas and connections shaping my work.",
    discipline: "Knowledge systems · Creative technology",
    role: "Creative Coding · Interface Design",
    outcome: "Live cursor-led tag explorer",
    status: "Live system",
    year: "2026",
    href: "/lab/obsidian-tags-interactive-explorer",
    destinationLabel: "Open experiment",
    thumbnail: OBSIDIAN_VAULT_THUMBNAIL_VIDEO_URL,
    video: OBSIDIAN_VAULT_THUMBNAIL_VIDEO_URL,
    thumbnailAlt: "Obsidian Vault notes and knowledge system preview",
    surface: "blue",
    cardVariant: "vault-tags",
    previewHeading: "A glimpse into my second brain.",
    previewCta: "Open the interactive explorer ↗",
  },
  {
    id: "audio-visualiser",
    title: "Audio Visualiser",
    description:
      "A live sound-to-image instrument that turns local tracks or Chrome-tab audio into responsive waveforms and magnetic fields you can tune in real time.",
    discipline: "Sound visualisation · Creative coding",
    role: "Creative Coding · Web Audio · Visuals",
    outcome: "Live browser audio instrument",
    status: "Live experiment",
    year: "2026",
    href: "/lab/audio-visualiser",
    destinationLabel: "Launch instrument",
    thumbnail:
      "https://assets.abodid.com/videos/landing-page/audio-spectrum.mp4",
    video: "https://assets.abodid.com/videos/landing-page/audio-spectrum.mp4",
    thumbnailAlt:
      "Audio Visualiser showing a glowing magnetic waveform responding to sound beside live tuning controls",
    surface: "blue",
    cardVariant: "media",
  },
  moodboardCaptureExperiment,
  artistGlobeExperiment,
];

const numberExperiments = (
  experiments: Omit<LabExperiment, "index">[],
): LabExperiment[] =>
  experiments.map((experiment, position) => ({
    ...experiment,
    index: String(position + 1).padStart(2, "0"),
  }));

const restoreRequiredLocalExperiments = (
  experiments: Omit<LabExperiment, "index">[],
): Omit<LabExperiment, "index">[] => {
  const restored = [...experiments];
  if (
    !restored.some((experiment) => experiment.id === obsidianVaultExperiment.id)
  ) {
    const explorerIndex = restored.findIndex(
      (experiment) => experiment.id === "obsidian-tags-interactive-explorer",
    );
    restored.splice(
      explorerIndex >= 0 ? explorerIndex : restored.length,
      0,
      obsidianVaultExperiment,
    );
  }
  if (
    !restored.some(
      (experiment) => experiment.id === moodboardCaptureExperiment.id,
    )
  ) {
    restored.push(moodboardCaptureExperiment);
  }
  if (
    !restored.some((experiment) => experiment.id === artistGlobeExperiment.id)
  ) {
    restored.push(artistGlobeExperiment);
  } else {
    // The still alternative is local media; published catalogue copy stays editable.
    const index = restored.findIndex(
      (experiment) => experiment.id === artistGlobeExperiment.id,
    );
    restored[index] = {
      ...restored[index],
      ...(import.meta.env.DEV ? artistGlobeExperiment : {}),
      role: restored[index].role || artistGlobeExperiment.role,
      outcome: restored[index].outcome || artistGlobeExperiment.outcome,
      thumbnailPoster: artistGlobeExperiment.thumbnailPoster,
    };
  }
  return restored;
};

const mapCatalogueRow = (
  row: LabCatalogueRow,
): Omit<LabExperiment, "index"> => ({
  id: row.entry_key,
  publishedAt: row.created_at,
  updatedAt: row.updated_at,
  title: row.title,
  description: row.description,
  discipline: row.discipline,
  role: row.role || undefined,
  outcome: row.outcome || row.status_label || undefined,
  status: row.status_label,
  year: row.year_label,
  href: row.destination_path,
  destinationLabel: row.destination_label,
  thumbnail: row.thumbnail_url,
  video: row.video_url || undefined,
  thumbnailAlt: row.thumbnail_alt,
  surface: row.surface,
  cardVariant: row.card_variant,
  previewHeading: row.preview_heading || undefined,
  previewCta: row.preview_cta || undefined,
});

export async function getLabExperiments({ strict = false } = {}): Promise<LabExperiment[]> {
  try {
    const { data, error } = await supabase
      .from("lab_catalogue_entries")
      .select(
        "entry_key,title,description,discipline,role,outcome,status_label,year_label,destination_path,destination_label,thumbnail_url,video_url,thumbnail_alt,surface,card_variant,preview_heading,preview_cta,sort_order,created_at,updated_at",
      )
      .eq("visible", true)
      .order("sort_order", { ascending: true });

    if (error) throw error;
    if (!data?.length) return [];

    return numberExperiments(
      restoreRequiredLocalExperiments(
        (data as LabCatalogueRow[]).map(mapCatalogueRow),
      ),
    );
  } catch (error) {
    if (strict) throw error;
    console.warn(
      "Lab catalogue could not be loaded; using the local fallback:",
      error,
    );
    return numberExperiments(fallbackLabExperiments);
  }
}
