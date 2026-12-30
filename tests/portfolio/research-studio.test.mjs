import test from "node:test";
import assert from "node:assert/strict";
import { researchRowToDraft, toPublicResearchProject, validateResearchDraft } from "../../src/lib/research/studioModel.js";

const row = {
  id: "research-id", title: "The inquiry", description: "A research proposition", slug: "the-inquiry",
  created_at: "2025-06-01T00:00:00Z", cover_image: "/cover.jpg", role: "Artist-researcher", genre: "Photography",
  tags: ["Memory", "Archives"], featured: true, accent: "orange", outcome: "A photographic series",
  experiment_url: "/lab/experiment", blocks: [{ id: "text", blockType: "body_text", content: { text: "Existing narrative" } }],
};

test("opening a legacy research project retains its content, tags and placements", () => {
  const original = structuredClone(row);
  const draft = researchRowToDraft(row, { showOnHome: true });
  assert.deepEqual(row, original);
  assert.equal(draft.blocks[0].content.text, "Existing narrative");
  assert.deepEqual(draft.taxonomies.filter((term) => term.groupType === "theme").map((term) => term.label), row.tags);
  assert.equal(draft.yearStart, 2025);
  assert.deepEqual(draft.research, { featured: true, showOnHome: true, accent: "orange", experimentUrl: "/lab/experiment" });
  assert.deepEqual(validateResearchDraft(draft), []);
});

test("published layout and SEO settings survive the research row adapter", () => {
  const draft = researchRowToDraft({ ...row, editor_settings: {
    context: "A longer inquiry", specificContribution: "My contribution", yearStart: 2024,
    seoTitle: "Research SEO title", searchVisible: false,
    caseStudyConfig: { layout: "pop", showSubtitle: false },
  } });
  const project = toPublicResearchProject(draft);
  assert.equal(project.context, "A longer inquiry");
  assert.equal(project.seoTitle, "Research SEO title");
  assert.equal(project.searchVisible, false);
  assert.equal(project.caseStudyConfig.layout, "pop");
  assert.equal(project.yearStart, 2024);
  assert.equal(project.backHref, "/research");
  assert.equal(project.isResearch, true);
});

test("research preview omits hidden blocks and private publishing fields", () => {
  const draft = researchRowToDraft(row);
  draft.legacyMarkdown = "Private source";
  draft.blocks.push({ id: "hidden", blockType: "body_text", visible: false, content: { text: "Private writing" } });
  const projected = toPublicResearchProject(draft);
  assert.equal(projected.blocks.length, 1);
  for (const field of ["research", "lockVersion", "legacyMarkdown"]) assert.equal(field in projected, false);
  assert.equal(projected.experimentUrl, "/lab/experiment");
  assert.equal(projected.accent, "orange");
});

test("preview lifts an authored outcome once without changing the saved sequence", () => {
  const draft = researchRowToDraft(row);
  draft.blocks.push(
    { id: "label", blockType: "heading", content: { text: "Outcome" } },
    { id: "result", blockType: "highlight", content: { text: "**Accepted poster** Presented at the conference." } },
  );
  const projected = toPublicResearchProject(draft);
  assert.equal(projected.blocks.length, 1);
  assert.equal(draft.blocks.length, 3);
  assert.equal(projected.outcomeStatus, "Accepted poster");
  assert.equal(projected.outcomeText, "Presented at the conference.");
});

test("limited research previews do not restore hidden outcomes from legacy blocks", () => {
  const draft = researchRowToDraft(row);
  draft.blocks.push(
    { id: "label", blockType: "heading", content: { text: "Outcome" } },
    { id: "result", blockType: "highlight", content: { text: "**Private result** Private outcome details." } },
  );
  draft.workInProgress = true;
  draft.limitedPublic = true;
  const projected = toPublicResearchProject(draft);
  assert.equal(projected.context, "");
  assert.equal(projected.outcomeText, "");
  assert.equal(projected.outcomeStatus, null);
});
