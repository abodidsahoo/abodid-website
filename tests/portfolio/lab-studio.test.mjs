import test from "node:test";
import assert from "node:assert/strict";
import { labAboutPath, labRowToDraft, toPublicLabAbout, validateLabDraft } from "../../src/lib/lab/studioModel.js";

const row = {
  id: "lab-id",
  entry_key: "sequence-room",
  title: "Sequence Room",
  description: "An interactive table for arranging photographs.",
  discipline: "Photo archive · Spatial interaction",
  role: "Concept · Interaction Design",
  outcome: "Live interactive workspace",
  status_label: "Prototype",
  year_label: "2026",
  destination_path: "/lab/sequence-room",
  destination_label: "Open experiment",
  thumbnail_url: "/sequence.jpg",
  video_url: null,
  thumbnail_alt: "Sequence Room canvas preview",
  surface: "cream",
  card_variant: "media",
  visible: true,
  about_published: true,
  blocks: [{ id: "b1", blockType: "body_text", content: { text: "About the experiment." } }],
};

test("labAboutPath always targets the /about route separately from the experiment route", () => {
  assert.equal(labAboutPath("sequence-room"), "/lab/sequence-room/about");
  assert.equal(labAboutPath("/punctum/"), "/lab/punctum/about");
  assert.equal(labAboutPath(""), "/lab");
});

test("opening a legacy lab entry retains card metadata, destination route, and blocks", () => {
  const original = structuredClone(row);
  const draft = labRowToDraft(row);
  assert.deepEqual(row, original);
  assert.equal(draft.yearStart, 2026);
  assert.equal(draft.outcomeText, "Live interactive workspace");
  assert.equal(draft.lab.destinationPath, "/lab/sequence-room");
  assert.equal(draft.lab.entryKey, "sequence-room");
  assert.deepEqual(draft.taxonomies.filter((t) => t.groupType === "discipline").map((t) => t.label), ["Photo archive", "Spatial interaction"]);
  assert.deepEqual(draft.taxonomies.filter((t) => t.groupType === "role").map((t) => t.label), ["Concept", "Interaction Design"]);
  assert.deepEqual(validateLabDraft(draft), []);
});

test("lab About preview projection preserves experiment link and strips private fields", () => {
  const draft = labRowToDraft({
    ...row,
    editor_settings: {
      seoTitle: "Sequence Room About SEO",
      caseStudyConfig: { layout: "pop" },
    },
  });
  draft.lockVersion = 3;
  draft.blocks.push({ id: "hidden", blockType: "body_text", visible: false, content: { text: "Private note" } });
  const projected = toPublicLabAbout(draft);
  assert.equal(projected.isLabAbout, true);
  assert.equal(projected.backHref, "/lab");
  assert.equal(projected.experimentUrl, "/lab/sequence-room");
  assert.equal(projected.liveLabel, "Open experiment");
  assert.equal(projected.outcomeStatus, "Prototype");
  assert.equal(projected.seoTitle, "Sequence Room About SEO");
  assert.equal(projected.caseStudyConfig.layout, "pop");
  assert.equal(projected.blocks.length, 1);
  assert.equal("lab" in projected, false);
  assert.equal("lockVersion" in projected, false);
});

test("validateLabDraft enforces safe internal destination paths and media requirements", () => {
  const externalDest = labRowToDraft({ ...row, destination_path: "https://evil.example" });
  assert.ok(validateLabDraft(externalDest).some((err) => err.includes("Live experiment route")));

  const vaultCardWithoutCover = labRowToDraft({ ...row, card_variant: "vault-tags", thumbnail_url: "" });
  assert.deepEqual(validateLabDraft(vaultCardWithoutCover), []);

  const mediaCardWithoutCover = labRowToDraft({ ...row, card_variant: "media", thumbnail_url: "" });
  assert.ok(validateLabDraft(mediaCardWithoutCover).some((err) => err.includes("Cover media is required")));
});

test("labRowToDraft keeps authoritative entry_key even if stale settings contain another key", () => {
  const draft = labRowToDraft({
    ...row,
    editor_settings: { lab: { entryKey: "old-key", destinationPath: "/obsidian-vault" } },
  });
  assert.equal(draft.lab.entryKey, "sequence-room");
  assert.equal(draft.lab.destinationPath, "/obsidian-vault");
});
