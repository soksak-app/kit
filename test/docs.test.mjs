import { after } from "node:test";
import assert from "node:assert/strict";
import test from "node:test";
import { checklistViolations, commitMessageErrors, docKind, repositoryDocViolations, docViolations, termChecked, termViolations } from "../docs.js";
import { execSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import "./git-env.mjs";
import { removeTemporaryFolders, temporaryFolder } from "./temporary-folder.mjs";

after(removeTemporaryFolders);

test("a checklist that states one identifier on two lines is refused, in any identifier form", () => {
  assert.deepEqual(checklistViolations("- [o] F218-2.4 — P2: a\n- [ ] F218-2.4 — P2: b\n", "docs/features.md"), ["docs/features.md:2: duplicate checklist identifier F218-2.4 (first stated on line 1)"]);
  assert.deepEqual(checklistViolations("- [o] F212.7b-1 — P0: a\n  - [o] F212.7b-1 — P0: b\n", "docs/features.ko.md"), ["docs/features.ko.md:2: duplicate checklist identifier F212.7b-1 (first stated on line 1)"]);
  assert.deepEqual(checklistViolations("- [o] F1-1 — P0: a\n- [o] F1-2 — P0: b\n", "docs/features.md"), []);
  for (const id of ["F238-c-11", "F212.10-core-3", "F239-77-files", "F212.12-1-10-6g"]) {
    assert.deepEqual(checklistViolations(`- [o] ${id} — P2: a\n- [ ] ${id} — P2: b\n`, "docs/features.md"),
      [`docs/features.md:2: duplicate checklist identifier ${id} (first stated on line 1)`], id);
  }
});

test("record checks report each statement that is not a fact about the repository", () => {
  const cases = [
    ["Fixed in (3a57f77).", "commit reference"],
    ["See commit 3a57f77b for the change.", "commit reference"],
    ["Changes in 3a57f77..9f8e7d6 were reverted.", "commit reference"],
    ["Merged as PR #2.", "pull request number"],
    ["The pull request 12 adds entries.", "pull request number"],
    ["CI run 37439493900 failed.", "CI run number"],
    ["The log is /Users/somebody/log.txt.", "personal path"],
    ["Kept in ~/backup/logs.", "personal path"],
    ["Found on 2026-10-05 by the window check.", "account of who found or requested"],
    ["Found while the release was checked.", "account of who found or requested"],
    ["Requested by the user on 2026-10-07.", "account of who found or requested"],
    ["2026-10-05 R1-5-4에서 발견: 실패를 보고하지 않았다.", "account of who found or requested"],
    ["2026-10-07에 F95를 확인하다가 발견했다.", "account of who found or requested"],
    ["사용자 요청으로 추가한다.", "account of who found or requested"],
    ["Reported by the user on 2026-10-02: the bar stayed dark.", "account of who found or requested"],
    ["Withdrawn on 2026-10-05 by the user's decision for R2-4-5.", "account of who found or requested"],
    ["2026-10-05 사용자 결정에 따라 철회한다.", "account of who found or requested"],
    ["사용자가 보고한 스크롤바를 관측했다.", "account of who found or requested"],
    ["2026-10-03 core G1.4-100이 발견했다: 연결은 계속 썼다.", "account of who found or requested"],
    ["2026-10-04 사용자가 631 point 터미널에서 오류를 보고했다.", "account of who found or requested"],
    ["`@soksak/plugin-api` is pinned to core `75709f2a`.", "commit reference"],
    ["`drawList` (core F67, pin 5b0107ec) keeps the elements.", "commit reference"],
    ["It passes on this Mac.", "local environment"],
    ["이 머신에서 통과한다.", "local environment"],
  ];
  for (const [line, category] of cases) {
    assert.deepEqual(docViolations(`# Title\n\n${line}\n`, "doc.md").map((error) => error.split(": ")[1]), [category], line);
    assert.match(docViolations(`# Title\n\n${line}\n`, "doc.md")[0], /^doc\.md:3: /, line);
  }
});

test("record checks distinguish diagnostics from leading discovery accounts", () => {
  for (const fact of [
    "The callback failed with invalid pointer found on stack.",
    "The runtime reports `invalid pointer found on stack` while copying a callback stack.",
    "파일 위치 오류는 not found on disk를 반환한다.",
    "The fixture file was found on disk.",
  ]) assert.deepEqual(docViolations(fact, "doc.md"), [], fact);
  for (const account of [
    "Found on 2026-11-07 during a build.",
    "The defect was found on 2026-11-07 during a build.",
    "The defect was found on the release build.",
    "- Found on the release build.",
    "## Found on the release build.",
    "> Found on the release build.",
    "The check failed; Found on the release build.",
    "The defect was found while the release was checked.",
    "The release failed. Found while the host was checked.",
    "- [~] KR26 — Found on 2026-11-07 during a build.",
  ]) assert.ok(docViolations(account, "doc.md").some((error) => error.includes("account of who found or requested")), account);
});

// KR41: a passive sentence whose agent is a part of the program is a fact; a clause that starts with the verb and by, or an agent that is
// a person, is an account.
test("record checks accept a passive sentence whose agent is a program part and refuse an account of a person", () => {
  for (const fact of [
    "a mouse result for an input that a disposed view sent is reported by the view that replaces it",
    "The error is reported by the display path.",
    "The size is requested by the host at each frame.",
    "The order is decided by the compositor.",
  ]) assert.deepEqual(docViolations(fact, "doc.md"), [], fact);
  for (const account of [
    "Reported by the view on 2026-10-02.",
    "- Requested by the host team.",
    "The defect was reported by the user.",
    "The change is requested by a reviewer.",
    "The order was decided by the maintainers.",
    "The check failed; Decided by the owner.",
  ]) assert.ok(docViolations(account, "doc.md").some((error) => error.includes("account of who found or requested")), account);
});

test("record checks accept facts that contain hexadecimal values and the rule's own words", () => {
  for (const line of [
    "The session id is 4dc4a40a-1b2c-4d5e-8f90-123456789abc.",
    "The background is #8f98a080 and the accent (#4a90e2) follows the theme.",
    "The archive sha256 is 6e13c454c01f0261e99b6bb8b8d5cc493ad67ee5fd631cc538c810f2ad2004ee.",
    "A record does not name who requested, decided or found something.",
    "기록은 누가 요청·결정·발견했는지 적지 않는다.",
    "Plugin 발견/소유 규칙.",
    "The user's settings are kept.",
    "The build-machine rehearsal이 macOS에서 통과했다.",
    "The rehearsal of this macOS runner passed.",
  ]) assert.deepEqual(docViolations(line, "doc.md"), [], line);
  assert.deepEqual(docViolations("```\nFound on 2026-10-05\n```\n", "doc.md"), [], "a code block is not a record statement");
});

test("configuration files are checked in their comments only", () => {
  assert.equal(docKind(".github/workflows/release.yml"), "config");
  assert.equal(docKind("Makefile"), "config");
  assert.equal(docKind("native/darwin/Makefile"), "config");
  assert.equal(docKind("docs/spec/plugins.md"), "document");
  assert.equal(docKind("scripts/records.mjs"), null);
  assert.deepEqual(docViolations("# Found on 2026-10-05\nrun: echo 'Found on 2026-10-05'\n", "Makefile", "config"),
    ["Makefile:1: account of who found or requested: Found on"]);
});

test("commit messages use the subject form with a checklist ID, a body and no footer", () => {
  const body = "\n\nThe body states what changed and why.\n";
  assert.deepEqual(commitMessageErrors(`fix(vt): Run PTY shells in a UTF-8 locale (#S26)${body}`), []);
  assert.deepEqual(commitMessageErrors(`docs(features): Record the release (#F101.2)${body}`), []);
  assert.deepEqual(commitMessageErrors(`chore(release): Declare 0.0.6 (#G1.4-87-1)${body}`), []);
  assert.match(commitMessageErrors(`fix(vt): Run PTY shells${body}`)[0], /subject must be/);
  assert.match(commitMessageErrors(`fix: Run PTY shells (#S26)${body}`)[0], /subject must be/);
  assert.match(commitMessageErrors(`ship(vt): Run PTY shells (#S26)${body}`)[0], /type must be/);
  assert.match(commitMessageErrors(`build(vt): Run PTY shells (#S26)${body}`)[0], /type must be/);
  assert.match(commitMessageErrors(`fix(vt): run PTY shells (#S26)${body}`)[0], /capital letter/);
  assert.match(commitMessageErrors(`fix(vt): Run PTY shells. (#S26)${body}`)[0], /period/);
  // The whole subject line counts, at most 60 characters (KR82): "fix(vt): " and " (#S26)" take 16 of them.
  assert.deepEqual(commitMessageErrors(`fix(vt): ${"A".repeat(44)} (#S26)${body}`), []);
  assert.match(commitMessageErrors(`fix(vt): ${"A".repeat(45)} (#S26)${body}`)[0], /subject line is 61 characters, above 60/);
  assert.match(commitMessageErrors(`fix(commits): ${"A".repeat(40)} (#KR82)${body}`)[0], /above 60/);
  assert.match(commitMessageErrors("fix(vt): Run PTY shells (#S26)\n")[0], /non-empty body/);
  assert.match(commitMessageErrors(`fix(vt): Run PTY shells (#S26)\n\n${"word ".repeat(15)}\n`)[0], /above 72/);
  for (const footer of ["Refs: S26", "Co-Authored-By: Someone <someone@example.com>", "Signed-off-by: Someone <someone@example.com>"]) {
    assert.match(commitMessageErrors(`fix(vt): Run PTY shells (#S26)${body}\n${footer}\n`).join("\n"), /is a footer/, footer);
  }
  assert.match(commitMessageErrors(`fix(vt): Run PTY shells (#S26)\n\nFixed after PR #3 was merged.\n`).join("\n"), /pull request number/);
});

test("a rejected synonym is reported with the term to use, also in identifiers", () => {
  assert.deepEqual(termViolations("The plugin package holds pages.\nconst pluginPackage = 1;\nfn plugin_package() {}", "a.md"), [
    'a.md:1: rejected term "plugin package", use "plugin": plugin package',
    'a.md:2: rejected term "plugin package", use "plugin": pluginPackage',
    'a.md:3: rejected term "plugin package", use "plugin": plugin_package',
  ]);
});

test("a rejected synonym joined inside an identifier is reported", () => {
  assert.deepEqual(termViolations("func isSidecarPackage(text string) bool {", "a.go"),
    ['a.go:1: rejected term "sidecar package", use "sidecar": SidecarPackage']);
  assert.deepEqual(termViolations("import \"archive/tar\"; let reader = tar::Archive::new(data);", "a.rs"), []);
});

// Claude Code names a record type of its transcripts session-owner, so a reader of those transcripts holds the name without
// using the rejected synonym of owner (KR74).
test("the transcript record type session-owner of Claude Code is an allowed name, and the synonym session owner is refused (KR74)", () => {
  assert.deepEqual(termViolations('const SILENT = new Set(["atis-latch", "session-owner", "last-prompt"]);', "a.js"), []);
  assert.deepEqual(termViolations("The session owner resizes the session.", "a.md"),
    ['a.md:1: rejected term "session owner", use "owner": session owner']);
});

// The zip crate of Rust names its reader of a zip file ZipArchive, so a reader of a release holds the type name without using
// the rejected synonym of release (KR79).
test("the type zip::ZipArchive of the zip crate is an allowed name, and the synonym archive is refused (KR79)", () => {
  assert.deepEqual(termViolations("let mut entries = zip::ZipArchive::new(reader)?;", "a.rs"), []);
  assert.deepEqual(termViolations("let mut archive = zip::ZipArchive::new(reader)?;", "a.rs"),
    ['a.rs:1: rejected term "archive", use "release": archive']);
});

test("a longer rejected synonym is reported once and a file name is not a use", () => {
  assert.deepEqual(termViolations("Writes a plugin package archive.", "a.md"),
    ['a.md:1: rejected term "plugin package archive", use "release": plugin package archive']);
  assert.deepEqual(termViolations("Reads the plugin package.json and the plugin folder.", "a.md"), []);
  assert.deepEqual(termViolations("installed.sidecars.leave-out-plugin-packages", "a.md"),
    ['a.md:1: rejected term "plugin package", use "plugin": plugin-packages']);
});

test("the verb of presentation is not a synonym of drawing", () => {
  assert.deepEqual(termViolations("The image layer stops presenting the surface.", "a.md"), []);
  assert.deepEqual(termViolations("The presenting state of the region follows its window.", "a.md"),
    ['a.md:1: rejected term "presenting state", use "drawing": presenting state']);
});

test("a bare capability is no rejected synonym of plugin category, and plugin capability is", () => {
  assert.deepEqual(termViolations("The MCP capabilities field and the Tauri capabilities/ folder are wire and tool names.", "a.md"), []);
  assert.deepEqual(termViolations("A plugin capability reads the clipboard.", "a.md"),
    ['a.md:1: rejected term "plugin capability", use "plugin category": plugin capability']);
});

test("the term list, the changelogs and the checklists are not checked for rejected terms", () => {
  assert.equal(termChecked("packages/plugin-api/terms.json"), false);
  assert.equal(termChecked("CHANGELOG.ko.md"), false);
  assert.equal(termChecked("packages/plugin-api/test/docs.test.mjs"), false);
  assert.equal(termChecked("docs/features.md"), false);
  assert.equal(termChecked("docs/spec/plugins.md"), true);
  assert.equal(termChecked("src/install.rs"), true);
  assert.equal(termChecked("Makefile"), true);
  assert.equal(termChecked("ui/vendor/image.png"), false);
});

test("a commit message that uses a rejected synonym is refused", () => {
  const message = "docs(spec): Rename the plugin package (#R5.2)\n\nThe plugin package is a plugin.\n";
  assert.ok(commitMessageErrors(message).some((error) => error.includes('rejected term "plugin package", use "plugin"')),
    commitMessageErrors(message).join("\n"));
});

test("a file the event source declaration excludes is not a record of the repository", () => {
  const repository = temporaryFolder("records-exclude-");
  execSync("git init -q .", { cwd: repository });
  writeFileSync(join(repository, "event-sources.json"), JSON.stringify({ exclude: "^ui/vendor/" }));
  mkdirSync(join(repository, "ui", "vendor"), { recursive: true });
  writeFileSync(join(repository, "ui/vendor/bundle.js"), "// The plugin package holds pages.\n");
  writeFileSync(join(repository, "own.md"), "The plugin package holds pages.\n");
  execSync("git add .", { cwd: repository });
  const { errors } = repositoryDocViolations(repository);
  assert.deepEqual(errors.map((error) => error.split(":")[0]), ["own.md"]);
});

test("a event source declaration without an exclude checks every tracked record", () => {
  const repository = temporaryFolder("records-no-exclude-");
  execSync("git init -q .", { cwd: repository });
  writeFileSync(join(repository, "event-sources.json"), JSON.stringify({}));
  writeFileSync(join(repository, "own.md"), "The plugin package holds pages.\n");
  execSync("git add .", { cwd: repository });
  const { files, errors } = repositoryDocViolations(repository);
  assert.ok(files.includes("own.md"));
  assert.deepEqual(errors.map((error) => error.split(":")[0]), ["own.md"]);
});

test("a event source declaration rejects a non-string exclude with its file and value", () => {
  const repository = temporaryFolder("records-invalid-exclude-");
  execSync("git init -q .", { cwd: repository });
  writeFileSync(join(repository, "event-sources.json"), JSON.stringify({ exclude: 3 }));
  writeFileSync(join(repository, "own.md"), "Repository facts.\n");
  execSync("git add .", { cwd: repository });
  assert.throws(() => repositoryDocViolations(repository), /event-sources\.json.*exclude.*number.*3/);
});

test("a event source declaration rejects null and array roots with its file and value", (t) => {
  for (const declaration of [null, []]) {
    const repository = temporaryFolder("invalid-event-sources-");
    t.after(() => rmSync(repository, { recursive: true, force: true }));
    execSync("git init -q .", { cwd: repository });
    writeFileSync(join(repository, "event-sources.json"), JSON.stringify(declaration));
    writeFileSync(join(repository, "own.md"), "Repository facts.\n");
    execSync("git add .", { cwd: repository });
    assert.throws(() => repositoryDocViolations(repository), /event-sources\.json.*declaration.*object.*found/);
  }
});

test("a event source declaration reports an invalid exclude pattern with its file and value", () => {
  const repository = temporaryFolder("records-invalid-pattern-");
  execSync("git init -q .", { cwd: repository });
  writeFileSync(join(repository, "event-sources.json"), JSON.stringify({ exclude: "[" }));
  writeFileSync(join(repository, "own.md"), "Repository facts.\n");
  execSync("git add .", { cwd: repository });
  assert.throws(() => repositoryDocViolations(repository), /event-sources\.json.*exclude pattern.*\[.*invalid/);
});

/** A git repository in a new temporary folder that tracks files, a map from a path in the repository to its text. */
function trackedRepository(prefix, files) {
  const repository = temporaryFolder(prefix);
  execSync("git init -q .", { cwd: repository });
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(repository, dirname(path)), { recursive: true });
    writeFileSync(join(repository, path), text);
  }
  execSync("git add .", { cwd: repository });
  return repository;
}

test("a link to a heading that its target document does not have is reported with the file, the line and the anchor", () => {
  const repository = trackedRepository("records-anchor-", {
    "docs/features.md": "# Features\n\n- [ ] S1-1 — P0: The frame follows [the core](spec/core.md#gpu-frame).\n",
    "docs/spec/core.md": "# Core\n\n## Strip frame\n\nThe strip holds the frame.\n",
  });
  assert.deepEqual(repositoryDocViolations(repository).errors, ["docs/features.md:3: missing heading spec/core.md#gpu-frame"]);
});

test("a link to a heading that its target has passes, also a repeated heading, a heading of the same document and an encoded fragment", () => {
  const repository = trackedRepository("records-anchor-valid-", {
    "docs/features.md": [
      "# Features", "", "## Items", "",
      "- [the frame](spec/core.md#strip-frame)",
      "- [the second frame](spec/core.md#strip-frame-1)",
      "- [the items](#items)",
      "- [the Korean heading](spec/core.md#그림-frame)",
      "- [the encoded heading](spec/core.md#%EA%B7%B8%EB%A6%BC-frame)",
      "- [the bracketed target](<spec/core.md#strip-frame>)",
      "- [the folder](spec/) and [the document](spec/core.md)",
      "- [an address](https://example.com/core.md#gpu-frame)",
      "- `[a code span](spec/core.md#gpu-frame)`",
      "", "```", "[a code block](spec/core.md#gpu-frame)", "```", "",
    ].join("\n"),
    "docs/spec/core.md": "# Core\n\n## Strip frame\n\n## Strip frame\n\n## 그림 frame\n",
  });
  assert.deepEqual(repositoryDocViolations(repository).errors, []);
});

test("a link to a third repeated heading, a missing heading of the same document, a fenced heading and a missing document is reported", () => {
  const repository = trackedRepository("records-anchor-missing-", {
    "docs/features.md": [
      "# Features", "",
      "- [the third frame](spec/core.md#strip-frame-2)",
      "- [the items](#items)",
      "- [the fenced heading](spec/core.md#fenced-heading)",
      "- [the removed document](spec/gone.md#strip-frame)", "",
    ].join("\n"),
    "docs/spec/core.md": "# Core\n\n## Strip frame\n\n## Strip frame\n\n```md\n## Fenced heading\n```\n",
  });
  assert.deepEqual(repositoryDocViolations(repository).errors, [
    "docs/features.md:3: missing heading spec/core.md#strip-frame-2",
    "docs/features.md:4: missing heading #items",
    "docs/features.md:5: missing heading spec/core.md#fenced-heading",
    "docs/features.md:6: missing link target spec/gone.md#strip-frame",
  ]);
});

test("a section reference in plain text or a code span is checked like a link, and an explicit anchor of its target passes", () => {
  const repository = trackedRepository("records-section-reference-", {
    "docs/features.md": [
      "# Features", "",
      "- The frame follows docs/spec/core.md#gpu-frame.",
      "- The strip is `docs/spec/core.md#strip-frame`, and `docs/spec/core.md#그림-frame`가 있다.",
      "- The vacated place is docs/spec/core.md#vacated-slot.",
      "- The removed file docs/spec/gone.md#strip-frame.", "",
      "```", "docs/spec/core.md#gpu-frame", "```", "",
    ].join("\n"),
    "docs/spec/core.md": "# Core\n\n## Strip frame\n\n## 그림 frame\n\n<a id=\"vacated-slot\"></a>The vacated place.\n",
  });
  assert.deepEqual(repositoryDocViolations(repository).errors, [
    "docs/features.md:3: missing heading docs/spec/core.md#gpu-frame",
    "docs/features.md:6: missing link target docs/spec/gone.md#strip-frame",
  ]);
});

test("a Korean particle after a section reference in plain text is part of its anchor, so the reference names a missing heading", () => {
  const repository = trackedRepository("records-section-particle-", {
    "docs/features.md": "# Features\n\n- The frame follows docs/spec/core.md#gpu-frame는 여기.\n- The frame is `docs/spec/core.md#gpu-frame`는 여기.\n",
    "docs/spec/core.md": "# Core\n\n## Gpu frame\n",
  });
  assert.deepEqual(repositoryDocViolations(repository).errors, [
    "docs/features.md:3: missing heading docs/spec/core.md#gpu-frame는",
  ]);
});

test("the package exports the anchor rule of the record check for the documentation checks of other repositories", async () => {
  const { headingAnchors, markdownLinks } = await import("@soksak/kit/docs");
  assert.equal(typeof headingAnchors, "function", "the package exports headingAnchors");
  assert.equal(typeof markdownLinks, "function", "the package exports markdownLinks");
  assert.deepEqual([...headingAnchors("# A b\n\n## A b\n\n```\n## Fenced\n```\n\n### 그림, frame!\n#### snake_case  two\n")],
    ["a-b", "a-b-1", "그림-frame", "snake_case--two"]);
  assert.deepEqual(markdownLinks("See [a](b.md#c).\n`[d](e.md)`\n"), [{ start: 8, end: 14, target: "b.md#c" }]);
});

test("a link target that is not URI-encoded is an error with its file and line", () => {
  const repository = trackedRepository("records-anchor-encoding-", {
    "docs/features.md": "# Features\n\n[the frame](spec/core.md#strip%E0frame)\n",
    "docs/spec/core.md": "# Core\n",
  });
  assert.throws(() => repositoryDocViolations(repository), /^Error: docs\/features\.md:3: link target spec\/core\.md#strip%E0frame is not URI-encoded/);
});

test("dock order and edge order are rejected for sidebar order, also in their plurals and in identifiers", () => {
  assert.deepEqual(termViolations("The dock order of the window.\nTwo edge orders differ.\nconst dockOrder = readEdgeOrder();\n", "a.md"), [
    'a.md:1: rejected term "dock order", use "sidebar order": dock order',
    'a.md:2: rejected term "edge order", use "sidebar order": edge orders',
    'a.md:3: rejected term "dock order", use "sidebar order": dockOrder',
    'a.md:3: rejected term "edge order", use "sidebar order": EdgeOrder',
  ]);
  assert.deepEqual(termViolations("The sidebar order of the window and the order of its edge cards.", "a.md"), []);
});

test("dom entry and dom name are rejected for element entry and element name, also in their plurals and in identifiers", () => {
  assert.deepEqual(termViolations("A dom entry names an element.\nEach dom name is declared.\nThe DOM entries and dom names of a view.\nconst domName = exposeDomEntry();\n", "a.md"), [
    'a.md:1: rejected term "dom entry", use "element entry": dom entry',
    'a.md:2: rejected term "dom name", use "element name": dom name',
    'a.md:3: rejected term "dom entry", use "element entry": DOM entries',
    'a.md:3: rejected term "dom name", use "element name": dom names',
    'a.md:4: rejected term "dom entry", use "element entry": DomEntry',
    'a.md:4: rejected term "dom name", use "element name": domName',
  ]);
  assert.deepEqual(termViolations('The region input `input: "dom"` keeps its name, and a random entry names the DOM of a view page.', "a.md"), []);
});

test("a rejected phrase with a regular expression character matches only its own words, also in identifiers", async () => {
  // A copy of the check with a term list whose rejected phrase holds `.`, which a pattern must match literally.
  const kit = temporaryFolder("records-escape-");
  for (const file of ["docs.js", "checklist.js", "commit-pins.js", "kept-commits.js"]) copyFileSync(new URL(`../${file}`, import.meta.url), join(kit, file));
  writeFileSync(join(kit, "terms.json"), JSON.stringify({ terms: [{ term: "dotted term", definition: "A term.", rejected: ["a.b entry"], allowed: [] }] }));
  const { termViolations: check } = await import(pathToFileURL(join(kit, "docs.js")).href);
  assert.deepEqual(check("const value = makeAxbEntry();\nThe a.b entry is used.\nconst value = makeA.bEntry();", "a.js"), [
    'a.js:2: rejected term "a.b entry", use "dotted term": a.b entry',
    'a.js:3: rejected term "a.b entry", use "dotted term": A.bEntry',
  ]);
});

test("a record does not cite a log of the local build folder", () => {
  const violations = docViolations("Red: the test failed (`build/logs/F1/red.log`).\n", "docs/features.md");
  assert.equal(violations.length, 1);
  assert.match(violations[0], /local build log/);
});

test("a record does not cite a log of the temporary folder", () => {
  const violations = docViolations("Red: the test failed (`/tmp/F1-red.log`).\n", "docs/features.md");
  assert.equal(violations.length, 1);
  assert.match(violations[0], /temporary log/);
});

test("a repository has no untracked file", () => {
  const repository = temporaryFolder("kit-untracked-");
  execSync("git init -q", { cwd: repository });
  writeFileSync(join(repository, ".gitignore"), "/ignored/\n");
  writeFileSync(join(repository, "tracked.md"), "A record.\n");
  execSync("git add .gitignore tracked.md", { cwd: repository });
  mkdirSync(join(repository, "ignored"));
  writeFileSync(join(repository, "ignored", "output.log"), "output\n");
  assert.deepEqual(repositoryDocViolations(repository).errors, []);
  writeFileSync(join(repository, "stray.log"), "output\n");
  assert.deepEqual(repositoryDocViolations(repository).errors, ["stray.log: untracked file: commit it, ignore it or remove it"]);
});

// The markers are built from their characters, so that this file holds none at the start of a line.
const ours = `${"<".repeat(7)} HEAD`;
const base = `${"|".repeat(7)} base`;
const middle = "=".repeat(7);
const theirs = `${">".repeat(7)} fa48e56 (fix(input): Hold input)`;

test("the document check refuses each line of a conflict in a record, a code block and any tracked text file, with its file and line", () => {
  const repository = temporaryFolder("records-conflict-");
  execSync("git init -q .", { cwd: repository });
  mkdirSync(join(repository, "docs"));
  writeFileSync(join(repository, "docs/features.md"), `# Features\n\n${ours}\n- [o] P2 — P1: Two.\n${middle}\n- [o] P1 — P1: One.\n${theirs}\n`);
  writeFileSync(join(repository, "README.md"), `# Read\n\n\`\`\`\n${ours}\n${base}\n${middle}\n${theirs}\n\`\`\`\n`);
  writeFileSync(join(repository, "index.js"), `export const a = 1;\n${ours}\n${middle}\n${theirs}\n`);
  writeFileSync(join(repository, "build.py"), `${ours}\n`);
  writeFileSync(join(repository, "image.bin"), Buffer.from([0, 1, 2, 10, ...Buffer.from(`${ours}\n`)]));
  execSync("git add .", { cwd: repository });
  assert.deepEqual(repositoryDocViolations(repository).errors.filter((error) => error.includes("conflict marker")).sort(), [
    "README.md:4: conflict marker",
    "README.md:5: conflict marker",
    "README.md:6: conflict marker",
    "README.md:7: conflict marker",
    "build.py:1: conflict marker",
    "docs/features.md:3: conflict marker",
    "docs/features.md:5: conflict marker",
    "docs/features.md:7: conflict marker",
    "index.js:2: conflict marker",
    "index.js:3: conflict marker",
    "index.js:4: conflict marker",
  ]);
});

test("the document check passes a heading underline, a longer rule and a marker inside a line", () => {
  const repository = temporaryFolder("records-no-conflict-");
  execSync("git init -q .", { cwd: repository });
  writeFileSync(join(repository, "README.md"), `Title\n${"=".repeat(8)}\n\nA line that quotes ${ours} inside it.\n\n${"=".repeat(5)}\n`);
  execSync("git add .", { cwd: repository });
  assert.deepEqual(repositoryDocViolations(repository).errors, []);
});

test("the summary of a check counts an untracked file under its own label and no record line", () => {
  const repository = temporaryFolder("kit-summary-");
  execSync("git init -q", { cwd: repository });
  writeFileSync(join(repository, "tracked.md"), "A record.\n");
  execSync("git add tracked.md", { cwd: repository });
  writeFileSync(join(repository, "stray.log"), "output\n");
  const module = pathToFileURL(fileURLToPath(new URL("../docs.js", import.meta.url))).href;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", `process.exitCode = (await import(${JSON.stringify(module)})).checkDocs(${JSON.stringify(repository)});`], { encoding: "utf8" });
  assert.equal(run.status, 1);
  const summary = run.stderr.split("\n").filter((line) => line.includes("untracked") && !line.startsWith("stray.log:"));
  assert.deepEqual(summary, ["1 untracked file: commit each, ignore it or remove it"]);
  assert.equal(run.stderr.includes("record lines"), false, run.stderr);
});

test("each record line of the summary names the path and line of its finding", () => {
  const repository = temporaryFolder("kit-record-line-");
  execSync("git init -q", { cwd: repository });
  writeFileSync(join(repository, "note.md"), "# Title\n\nThe plugin capability is wrong here.\n");
  execSync("git add note.md", { cwd: repository });
  writeFileSync(join(repository, "stray.log"), "output\n");
  const module = pathToFileURL(fileURLToPath(new URL("../docs.js", import.meta.url))).href;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", `process.exitCode = (await import(${JSON.stringify(module)})).checkDocs(${JSON.stringify(repository)});`], { encoding: "utf8" });
  assert.equal(run.status, 1);
  const lines = run.stderr.split("\n").filter(Boolean);
  const records = lines.filter((line) => line.includes("rejected term"));
  assert.deepEqual(records, ['note.md:3: rejected term "plugin capability", use "plugin category": plugin capability'], run.stderr);
  assert.ok(lines.includes("1 record lines state something other than facts about this repository"), run.stderr);
});
