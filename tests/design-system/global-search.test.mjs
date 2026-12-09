import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { searchSiteItems } from "../../src/lib/globalSiteSearchClient.js";

test("global search ranks exact title matches ahead of partial title and incidental content hits", () => {
  const items = [
    {
      title: "Evening reflections on walking",
      type: "Note",
      href: "/obsidian-vault/walking",
      excerpt: "Remembering photography exercises photography workshops and photography books.",
      tags: ["photography", "walking"],
    },
    {
      title: "Typography & visual systems",
      type: "Page",
      href: "/system-manual",
      excerpt: "Design rules for the site.",
      tags: ["typography"],
    },
    {
      title: "Experimental photography archive notes",
      type: "Writing",
      href: "/blog/experimental-photography",
      excerpt: "Long-form essay on analog darkrooms.",
      tags: ["essay"],
    },
    {
      title: "Photography series & darkroom study",
      type: "Work",
      href: "/work/photo-study",
      excerpt: "Prefix match for photography.",
      tags: ["work"],
    },
    {
      title: "Photography",
      type: "Page",
      href: "/photography",
      excerpt: "Curated visual archive",
      tags: ["visual"],
    },
  ];

  const results = searchSiteItems(items, "photography");
  assert.deepEqual(
    results.map((item) => item.title),
    [
      "Photography",
      "Photography series & darkroom study",
      "Experimental photography archive notes",
      "Evening reflections on walking",
    ],
  );
});

test("global search handles punctuation-normalized exact titles and word boundaries cleanly", () => {
  const items = [
    {
      title: "Earth & climate archive",
      type: "Note",
      href: "/obsidian-vault/earth",
      excerpt: "Article on climate systems.",
      tags: [],
    },
    {
      title: "Starting a visual journal",
      type: "Writing",
      href: "/blog/journal",
      excerpt: "Notes about beginning.",
      tags: [],
    },
    {
      title: "Art & Memory",
      type: "Project",
      href: "/work/art-memory",
      excerpt: "Exhibition study.",
      tags: ["exhibition"],
    },
    {
      title: "Atlas of People & Pictures",
      type: "Page",
      href: "/atlasofpeopleandpictures",
      excerpt: "Community archive.",
      tags: ["archive"],
    },
  ];

  const artResults = searchSiteItems(items, "art");
  assert.equal(artResults[0].title, "Art & Memory");

  const atlasResults = searchSiteItems(items, "Atlas of People and Pictures");
  assert.equal(atlasResults[0].title, "Atlas of People & Pictures");
});

test("global search overlay keeps one clear button, separate close control, borderless field, and right-arrow results", async () => {
  const headerSource = await readFile(new URL("../../src/components/JournalHeader.astro", import.meta.url), "utf8");
  const headerCss = await readFile(new URL("../../src/styles/journal-header.css", import.meta.url), "utf8");

  assert.equal((headerSource.match(/data-global-search-clear/g) || []).length, 2); // attribute in markup + querySelector
  assert.equal((headerSource.match(/data-global-search-close/g) || []).length, 1);
  assert.doesNotMatch(headerSource, /Clear search<\/button>/); // no redundant clear button in results bar
  assert.match(headerSource, /gs-result-content/);
  assert.match(headerSource, /gs-result-meta/);
  assert.match(headerSource, /gs-result-arrow/);
  assert.match(headerCss, /\.nav-study \.gs-form\s*\{[\s\S]*?border:\s*0;/);
  assert.match(headerCss, /\.nav-study \.gs-form \.gs-input:focus-visible\s*\{[\s\S]*?outline:\s*none;/);
  assert.match(headerCss, /\.gs-result-row\s*\{[\s\S]*?border:\s*0;/);

  const uiIconAstro = await readFile(new URL("../../src/components/ui/UiIcon.astro", import.meta.url), "utf8");
  const uiIconJsx = await readFile(new URL("../../src/components/ui/UiIcon.jsx", import.meta.url), "utf8");
  assert.match(uiIconAstro, /item\.tag === "circle"/);
  assert.match(uiIconJsx, /item\.tag === "circle"/);
});
