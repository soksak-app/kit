import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test, { after } from "node:test";
import { moveEndedItems, checklistFiles, findChecklistItem } from "../checklist-release.js";
import { removeTemporaryFolders, temporaryFolder } from "./temporary-folder.mjs";

after(removeTemporaryFolders);

const EN = "# Features\n\n[한국어](features.ko.md)\n\n- [ ] F3 — waiting\n- [o] F2 — done\n  - [o] F2-1 — done child\n- [~] F1 — active\n  - [o] F1-1 — done child of an open root\n- [-] F0 — Closed: reason\n";
const KO = "# 기능\n\n[English](features.md)\n\n- [ ] F3 — 대기\n- [o] F2 — 완료\n  - [o] F2-1 — 완료된 자식\n- [~] F1 — 진행\n  - [o] F1-1 — 열린 최상위의 완료된 자식\n- [-] F0 — Closed: 이유\n";

function repository(en = EN, ko = KO) {
  const folder = temporaryFolder("kit-release-checklist-");
  mkdirSync(join(folder, "docs"));
  writeFileSync(join(folder, "docs/features.md"), en);
  writeFileSync(join(folder, "docs/features.ko.md"), ko);
  return folder;
}

test("a move of the ended items moves each tree whose items all ended to the checklist of the release in both languages, and a second run changes nothing", () => {
  const folder = repository();
  assert.deepEqual(moveEndedItems(folder, "v0.0.61"), ["F2", "F0"]);
  const read = (file) => readFileSync(join(folder, file), "utf8");
  assert.equal(read("docs/features.md"), "# Features\n\n[한국어](features.ko.md)\n\n- [ ] F3 — waiting\n- [~] F1 — active\n  - [o] F1-1 — done child of an open root\n");
  assert.equal(read("docs/features/v0.0.61/features.md"), "# Features of v0.0.61\n\n[한국어](features.ko.md)\n\nThe items that ended before the release v0.0.61.\n\n- [o] F2 — done\n  - [o] F2-1 — done child\n- [-] F0 — Closed: reason\n");
  assert.match(read("docs/features/v0.0.61/features.ko.md"), /- \[o\] F2 — 완료\n {2}- \[o\] F2-1 — 완료된 자식\n- \[-\] F0 — Closed: 이유\n$/);
  const before = ["docs/features.md", "docs/features.ko.md", "docs/features/v0.0.61/features.md", "docs/features/v0.0.61/features.ko.md"].map(read);
  assert.deepEqual(moveEndedItems(folder, "v0.0.61"), []);
  assert.deepEqual(["docs/features.md", "docs/features.ko.md", "docs/features/v0.0.61/features.md", "docs/features/v0.0.61/features.ko.md"].map(read), before);
});

test("a move of the ended items refuses a tree whose translation holds other items, and moves nothing", () => {
  const folder = repository(EN, KO.replace("  - [o] F2-1 — 완료된 자식\n", ""));
  assert.throws(() => moveEndedItems(folder, "v0.0.61"), /docs\/features\.ko\.md: the tree of F2 does not hold the items F2, F2-1/);
  assert.equal(readFileSync(join(folder, "docs/features.md"), "utf8"), EN);
});

test("a move of the ended items refuses a release name that is not a version tag", () => {
  assert.throws(() => moveEndedItems(repository(), "0.0.61"), /release "0\.0\.61" is not of the form v<major>\.<minor>\.<patch>/);
});

test("an item is found in the checklist of the repository or of its release, by file and line in both languages", () => {
  const folder = repository();
  moveEndedItems(folder, "v0.0.61");
  assert.deepEqual(checklistFiles(folder).en, ["docs/features.md", "docs/features/v0.0.61/features.md"]);
  assert.deepEqual(findChecklistItem(folder, "F2-1"), ["docs/features/v0.0.61/features.md:8", "docs/features/v0.0.61/features.ko.md:8"]);
  assert.deepEqual(findChecklistItem(folder, "F1-1"), ["docs/features.md:7", "docs/features.ko.md:7"]);
  assert.deepEqual(findChecklistItem(folder, "F9"), []);
});

test("a moved item keeps its relative links: each link from docs/features.md names its target from the folder of the release checklist", () => {
  const folder = repository("# Features\n\n[한국어](features.ko.md)\n\n- [o] F2 — see [box](spec/a.md#box), [up](../README.md), [web](https://example.com/x), [here](#f2) and `[code](spec/b.md)`\n",
    "# 기능\n\n[English](features.md)\n\n- [o] F2 — [box](spec/a.md#box) 참조\n");
  moveEndedItems(folder, "v0.0.61");
  assert.match(readFileSync(join(folder, "docs/features/v0.0.61/features.md"), "utf8"),
    /- \[o\] F2 — see \[box\]\(\.\.\/\.\.\/spec\/a\.md#box\), \[up\]\(\.\.\/\.\.\/\.\.\/README\.md\), \[web\]\(https:\/\/example\.com\/x\), \[here\]\(#f2\) and `\[code\]\(spec\/b\.md\)`\n$/);
  assert.match(readFileSync(join(folder, "docs/features/v0.0.61/features.ko.md"), "utf8"), /\[box\]\(\.\.\/\.\.\/spec\/a\.md#box\) 참조\n$/);
});
