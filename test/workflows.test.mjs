import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

// A release starts only when a person runs release.yml (gh workflow run release.yml --ref main), and it runs the checks of
// ci.yml. ci.yml runs only when the release calls it or a person starts it, and checks the commits since the previous release
// tag; a push or a pull request starts nothing (core docs/spec/installation.md#release-checks).
test("a person starts the release, and the release runs the checks", () => {
  const release = read(".github/workflows/release.yml");
  assert.match(release, /^on:\n {2}workflow_dispatch:\n(?! )/m, "release.yml must start only on workflow_dispatch");
  assert.doesNotMatch(release, /^ {2}push:/m, "release.yml must not start on a push");
  assert.match(release, /checks:\n\s+uses: \.\/\.github\/workflows\/ci\.yml/, "release.yml must run ci.yml as its checks");
});

test("ci.yml runs only when the release calls it or a person starts it, on the commits since the previous release tag (KR71)", () => {
  const ci = read(".github/workflows/ci.yml");
  assert.match(ci, /^on:\n {2}workflow_call:\n {2}workflow_dispatch:\n(?! )/m, "ci.yml must start only when release.yml calls it or a person starts it");
  assert.doesNotMatch(ci, /github\.event/, "no step of ci.yml may depend on the event that started it");
  assert.match(ci, /^ +run: make check-range RANGE="\$\(git describe --tags --abbrev=0\)\.\.HEAD"$/m, "ci.yml must check the commits since the previous release tag");
});

test("make check-range checks only the commit messages and the checklist history of RANGE (KR25, KR71)", () => {
  const target = /^check-range:([^\n]*)\n((?:\t[^\n]*\n)+)/m.exec(read("Makefile"));
  assert.ok(target, "the Makefile has no check-range target");
  assert.equal(target[1].trim(), "", `check-range depends on ${target[1].trim()}`);
  assert.deepEqual(target[2].trim().split("\n").map((line) => line.trim()), [
    '@test -n "$(RANGE)" || { echo "make check-range RANGE=<revision range>" >&2; exit 2; }',
    'node check.js commits "$(RANGE)"',
    'node check.js docs --range "$(RANGE)"',
  ]);
});

test("no git hook runs at a push (KR71)", () => {
  assert.equal(existsSync(new URL(".githooks/pre-push", root)), false, "a pre-push hook runs checks at a push");
});
