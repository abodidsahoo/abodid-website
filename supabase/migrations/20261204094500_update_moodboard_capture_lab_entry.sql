begin;

update public.lab_catalogue_entries
set
  title = 'Moodboard Capture',
  description = 'A lightweight browser tool that lets me collect images from anywhere on the web and build a live, organised moodboard in seconds.',
  discipline = 'Creative tooling · Visual research',
  role = 'Product Design · UX · Creative Coding',
  outcome = 'Browser extension + live moodboard workflow',
  destination_label = 'Explore the Tool',
  thumbnail_url = '/images/lab/moodboard-capture-pipeline.webp',
  thumbnail_alt = 'Moodboard Capture frosted browser window preview showing curated photography, colour swatches, and a floating capture button being clicked'
where entry_key = 'moodboard-capture-pipeline';

notify pgrst, 'reload schema';

commit;
