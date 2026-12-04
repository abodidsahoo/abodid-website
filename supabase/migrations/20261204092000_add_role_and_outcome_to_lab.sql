begin;

alter table public.lab_catalogue_entries
  add column if not exists role text not null default '',
  add column if not exists outcome text not null default '';

with lab_metadata(entry_key, role, outcome) as (
  values
    (
      'punctum',
      'Research · Experience Design · AI Prototyping',
      'Live interactive app'
    ),
    (
      'image-flick',
      'Concept · Interaction Design · Prototyping',
      'Live gesture-controlled app'
    ),
    (
      'glyph-loom',
      'Concept · Generative Systems · Canvas',
      'Live generative typography tool'
    ),
    (
      'sequence-room',
      'Concept · Interaction Design · Full-stack',
      'Live interactive workspace'
    ),
    (
      'obsidian-vault',
      'Information Architecture · RAG Pipeline',
      'Living synced digital garden'
    ),
    (
      'obsidian-tags-interactive-explorer',
      'Creative Coding · Interface Design',
      'Live cursor-led tag explorer'
    ),
    (
      'audio-visualiser',
      'Creative Coding · Web Audio · Visuals',
      'Live browser audio instrument'
    ),
    (
      'moodboard-capture-pipeline',
      'Chrome Extension · Cloud Media Pipeline',
      'Live cross-device capture workflow'
    ),
    (
      'art-in-every-corner',
      'Concept · Spatial Data · Full-stack',
      'Live interactive global atlas'
    )
)
update public.lab_catalogue_entries as target
set
  role = case
    when nullif(btrim(target.role), '') is null then meta.role
    else target.role
  end,
  outcome = case
    when nullif(btrim(target.outcome), '') is null then meta.outcome
    else target.outcome
  end
from lab_metadata as meta
where target.entry_key = meta.entry_key;

notify pgrst, 'reload schema';

commit;
