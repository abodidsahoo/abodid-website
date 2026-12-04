begin;

alter table public.research
  add column if not exists genre text not null default 'Research project',
  add column if not exists outcome text not null default '';

with research_metadata(slug, genre, role, outcome) as (
  values
    (
      'cries-of-an-unmarried-widow',
      'Conceptual Photography & Writing',
      'Artist-researcher · Photographer · Writer',
      'Photographic series & upcoming memoir'
    ),
    (
      'invisible-punctum',
      'Participatory AI Research',
      'Researcher · Experience Design · AI Prototyping',
      'Live interactive app & study'
    ),
    (
      'rejection-reactivates-unresolved-grief',
      'Autoethnography & Sociology',
      'Researcher · Autoethnographer',
      'BSA 2026 roundtable · Families & Relationships'
    ),
    (
      'photogrammetry-physical-evidence',
      'Spatial & Photogrammetric Study',
      'Researcher · Technical Experimenter',
      'Engineering-era workflow poster'
    ),
    (
      'llm-chatbot',
      'AI Knowledge Systems',
      'Researcher · AI Prototyping',
      'Internal research assistant prototype'
    ),
    (
      'tensorflow-gesture-controls',
      'Interaction Prototype',
      'Creative Technologist · Prototyping',
      'Live TensorFlow.js hand-tracking study'
    ),
    (
      'gesture-image-preview',
      'Interaction Prototype',
      'Concept · Interaction Design · Prototyping',
      'Live interactive app'
    ),
    (
      'cambridge-cultural-heritage-data-school',
      'Cultural Heritage Data',
      'Bursary Participant · Researcher',
      'Full bursary · 2026 cohort'
    ),
    (
      'do-ghosts-feel-jealous',
      'Visual Autoethnography',
      'Artist-researcher · Photographer · Writer',
      'Ongoing exhibition, film & BSA 2026 study'
    ),
    (
      'second-brain',
      'Knowledge Architecture',
      'Information Architecture · Curation',
      'Living Obsidian digital garden'
    ),
    (
      'cloud-memories-algorithmic-recall',
      'Digital Archives & AI Ethics',
      'Researcher · Visual Autoethnographer',
      'BSA 2026 poster · Science, Technology & Digital Studies'
    ),
    (
      'polaroid-hub',
      'Spatial Narrative Tool',
      'Concept · Interaction Design',
      'Interactive sequencing prototype'
    ),
    (
      'visual-tag-cloud',
      'Interactive Knowledge Graph',
      'Creative Coding · Information Design',
      'Live Obsidian tag-cloud experiment'
    ),
    (
      'tensorflow-hidden-composition',
      'Embodied Photography Experiment',
      'Creative Technologist · Visual Research',
      'Live TensorFlow.js study'
    )
)
update public.research as target
set
  genre = case
    when nullif(btrim(target.genre), '') is null or target.genre = 'Research project'
      then meta.genre
    else target.genre
  end,
  role = case
    when nullif(btrim(target.role), '') is null or target.role = 'Research project'
      then meta.role
    else replace(target.role, ' / ', ' · ')
  end,
  outcome = case
    when nullif(btrim(target.outcome), '') is null
      then meta.outcome
    else target.outcome
  end
from research_metadata as meta
where target.slug = meta.slug;

notify pgrst, 'reload schema';

commit;
