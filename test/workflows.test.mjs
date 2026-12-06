import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

// A release starts only when a person runs release.yml (gh workflow run release.yml --ref main); a push runs the checks of
// ci.yml and releases nothing.
test("a person starts the release, and a push to main runs only the checks", () => {
  const release = read(".github/workflows/release.yml");
  assert.match(release, /^on:\n {2}workflow_dispatch:\n(?! )/m, "release.yml must start only on workflow_dispatch");
  assert.doesNotMatch(release, /^ {2}push:/m, "release.yml must not start on a push");
  assert.match(release, /checks:\n\s+uses: \.\/\.github\/workflows\/ci\.yml/, "release.yml must run ci.yml as its checks");
  const ci = read(".github/workflows/ci.yml");
  assert.match(ci, /^on:\n {2}push:\n {4}branches: \[main\]\n/m, "ci.yml must run on a push to main");
  assert.match(ci, /^ {2}workflow_call:\n/m, "release.yml must be able to call ci.yml");
  assert.match(ci, /github\.event_name == 'push' && github\.event\.before/, "the pushed range step must run only on a push or a pull request");
});
