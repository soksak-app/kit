import assert from "node:assert/strict";
import test from "node:test";
import { commitPinViolations } from "../commit-pins.js";

const HASH = "0123456789abcdef0123456789abcdef01234567";

test("a package.json dependency whose source names a commit is refused with the file, the dependency and the commit", () => {
  const manifest = JSON.stringify({ dependencies: { a: `git+https://github.com/o/a.git#${HASH}`, b: "^1.0.0" },
    devDependencies: { c: `github:o/c#${HASH.slice(0, 7)}`, d: "https://github.com/o/d/releases/download/v0.0.1/d-0.0.1.tgz", e: "git+https://github.com/o/e.git#v0.0.1" } });
  assert.deepEqual(commitPinViolations(manifest, "packages/x/package.json"), [
    `packages/x/package.json: dependency a names the commit ${HASH}; name a release artifact of a tag`,
    `packages/x/package.json: dependency c names the commit ${HASH.slice(0, 7)}; name a release artifact of a tag`,
  ]);
});

test("a Cargo.toml git dependency with a rev and a go.mod pseudo-version are refused", () => {
  assert.deepEqual(commitPinViolations(`[dependencies]\nx = { git = "https://github.com/o/x", rev = "${HASH.slice(0, 12)}" }\ny = { git = "https://github.com/o/y", tag = "v1.0.0" }\n`, "Cargo.toml"),
    [`Cargo.toml:2: dependency x names the commit ${HASH.slice(0, 12)}; name a release tag`]);
  assert.deepEqual(commitPinViolations("module m\n\nrequire (\n\tgithub.com/o/a v0.0.0-20261127144131-662c78c5c22f\n\tgithub.com/o/b v1.2.3\n)\n\nreplace github.com/o/c => github.com/o/d v1.10.1-0.20261127100643-abf10e7717d2\n", "go/go.mod"), [
    "go/go.mod:4: dependency github.com/o/a names the commit 662c78c5c22f; name a release tag",
    "go/go.mod:8: dependency github.com/o/d names the commit abf10e7717d2; name a release tag",
  ]);
});

test("a manifest that is not JSON is refused with its file", () => {
  assert.match(commitPinViolations("{", "package.json").join(), /package\.json: not JSON/);
});
