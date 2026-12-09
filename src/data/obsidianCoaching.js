export const coachingBooking = {
  // Existing discovery call used by /club/book. Availability and conflict
  // checking belong to Cal.com; this page never invents or reserves time slots.
  url: 'https://cal.com/abodid/30min',
  email: 'hello@abodid.com',
  durationMinutes: 30,
  timeZone: 'Asia/Kolkata',
  proposedStartHour: 9,
  proposedEndHour: 21,
};

export const coachingOutcomes = [
  {
    label: 'The problem',
    title: 'Context fragmentation',
    description: 'Strategic decisions, meeting threads, and research scatter across docs, chats, and browser tabs—slowing down recall when it matters.',
  },
  {
    label: 'What you gain',
    title: 'Clear, instant recall',
    description: 'A private, local-first Obsidian system built around how you lead, decide, and write—so key context stays connected.',
  },
  {
    label: 'How we work',
    title: 'Tailored 1-on-1 setup',
    description: 'No generic templates or plugin bloat. We design and configure a lightweight workflow around your actual projects.',
  },
];

export const coachingServices = [
  { number: '01', title: 'Built around your decisions.', name: 'Vault architecture', description: 'Replace scattered folders and tools with a structure tuned to active leadership, projects, and long-term thinking.' },
  { number: '02', title: 'Clarity without starting over.', name: 'Existing vault cleanup', description: 'Untangle an overgrown Obsidian vault, simplify tags and links, and keep only what actively supports your work.' },
  { number: '03', title: 'From fragments to output.', name: 'Synthesis & writing workflows', description: 'Turn meeting notes, reading highlights, and voice captures into clear briefs, memos, and long-form drafts.' },
  { number: '04', title: 'Search with clear sources.', name: 'Private AI integrations', description: 'Connect search and AI synthesis to your own notes with verifiable citations and strict privacy boundaries.' },
];

export const coachingFaqs = [
  {
    question: 'Do I need to know Obsidian already?',
    answer: 'No. We can start from scratch around your current workload, or refine a vault you have been using for years. You do not need to watch tutorials beforehand.',
  },
  {
    question: 'Can we organise an existing vault?',
    answer: 'Yes. Coaching often focuses on simplifying overgrown folders and tags, connecting active projects, and setting up a repeatable workflow without losing your archive.',
  },
  {
    question: 'What happens in the free session?',
    answer: 'We spend 30 minutes looking at how you currently work, where information gets lost, and what a useful system would look like for you—then decide whether working together makes sense.',
  },
  {
    question: 'Can we work together from different time zones?',
    answer: 'Yes, all 1-on-1 sessions are online. The booking calendar converts availability to your local time zone automatically; if no listed slot fits, email me to arrange an alternative.',
  },
];
