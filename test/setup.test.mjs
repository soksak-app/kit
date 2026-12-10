// sok-check setup prepares a checkout for its git hooks (KR82): when the checkout has no install it installs exactly pnpm-lock.yaml,
// and it sets the hook folder. A node_modules that is a symbolic link to the install of another checkout of the same lockfile, as
// core scripts/link-install.sh makes it (core F2151), is an install: setup keeps it and runs no pnpm, which would remove it.
import { after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import "./git-env.mjs";
import { removeTemporaryFolders, temporaryFolder } from "./temporary-folder.mjs";

after(removeTemporaryFolders);

const command = fileURLToPath(new URL("../check.js", import.meta.url));
const setup = (root) => spawnSync(process.execPath, [command, "setup", root], { encoding: "utf8" });
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
const LOCK = "lockfileVersion: '9.0'\n\nsettings:\n  autoInstallPeers: true\n  excludeLinksFromLockfile: false\n\nimporters:\n\n  .: {}\n\n  packages/a: {}\n";

/** A git repository with a pnpm workspace of the root and packages/a, its lockfile, and .githooks unless hooks is false. */
function repository(t, { hooks = true, lock = true } = {}) {
  const holder = temporaryFolder("kit-setup-");
  t.after(() => rmSync(holder, { recursive: true, force: true }));
  const root = join(holder, "repository");
  mkdirSync(join(root, "packages", "a"), { recursive: true });
  execFileSync("git", ["init", "-q", root]);
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "fixture", version: "0.0.0", private: true }));
  writeFileSync(join(root, "packages", "a", "package.json"), JSON.stringify({ name: "a", version: "0.0.0" }));
  writeFileSync(join(root, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
  writeFileSync(join(root, ".gitignore"), "node_modules/\n");
  if (lock) writeFileSync(join(root, "pnpm-lock.yaml"), LOCK);
  if (hooks) {
    mkdirSync(join(root, ".githooks"));
    writeFileSync(join(root, ".githooks", "pre-commit"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  }
  git(root, "add", "-A");
  git(root, "-c", "user.name=kit", "-c", "user.email=kit@example.invalid", "commit", "-q", "-m", "fixture");
  return { holder, root };
}

const hooksPath = (root) => spawnSync("git", ["-C", root, "config", "--get", "core.hooksPath"], { encoding: "utf8" }).stdout.trim();

test("setup installs the lockfile and sets the hook folder of a repository with .githooks (KR82)", { timeout: 60000 }, (t) => {
  const { root } = repository(t);
  const done = setup(root);
  assert.equal(done.status, 0, done.stderr);
  assert.ok(lstatSync(join(root, "node_modules")).isDirectory(), "setup installs node_modules");
  assert.equal(hooksPath(root), ".githooks");
  assert.equal(readFileSync(join(root, "pnpm-lock.yaml"), "utf8"), LOCK);
});

test("setup sets no hook folder for a repository without .githooks (KR82)", { timeout: 60000 }, (t) => {
  const { root } = repository(t, { hooks: false });
  const done = setup(root);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(hooksPath(root), "");
});

test("a second setup changes no tracked file, no lockfile and no install, and exits 0 (KR82)", { timeout: 60000 }, (t) => {
  const { root } = repository(t);
  assert.equal(setup(root).status, 0);
  const listing = () => execFileSync("find", [join(root, "node_modules"), "-print"], { encoding: "utf8" }).split("\n").sort().join("\n");
  const before = { install: listing(), config: git(root, "config", "--list", "--local") };
  const done = setup(root);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(git(root, "status", "--porcelain", "--ignored=no"), "");
  assert.equal(readFileSync(join(root, "pnpm-lock.yaml"), "utf8"), LOCK);
  assert.equal(listing(), before.install);
  assert.equal(git(root, "config", "--list", "--local"), before.config);
});

/** An environment whose PATH holds only git, so a run of pnpm fails. */
function withoutPnpm(holder) {
  const bin = join(holder, "bin");
  mkdirSync(bin, { recursive: true });
  symlinkSync(execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim(), join(bin, "git"));
  return { HOME: process.env.HOME, PATH: bin };
}

const setupWith = (root, env) => spawnSync(process.execPath, [command, "setup", root], { encoding: "utf8", env });

/** The install of another checkout, with the folders of the root and packages/a, each with one file that must stay. */
function otherInstalls(holder) {
  return Object.fromEntries([".", join("packages", "a")].map((place) => {
    const other = join(holder, "other-checkout", place, "node_modules");
    mkdirSync(join(other, "kept"), { recursive: true });
    writeFileSync(join(other, "kept", "index.js"), "export default 1;\n");
    return [place, other];
  }));
}

test("setup keeps each node_modules that is a symbolic link and its target, runs no pnpm, and sets the hook folder (KR82)", { timeout: 60000 }, (t) => {
  const { holder, root } = repository(t);
  const others = otherInstalls(holder);
  for (const [place, other] of Object.entries(others)) symlinkSync(other, join(root, place, "node_modules"));
  for (const run of [1, 2]) {
    const done = setupWith(root, withoutPnpm(join(holder, `run-${run}`)));
    assert.equal(done.status, 0, `run ${run}: ${done.stderr}`);
    for (const [place, other] of Object.entries(others)) {
      assert.equal(readlinkSync(join(root, place, "node_modules")), other, `run ${run}: setup keeps the link of ${place}`);
      assert.equal(readFileSync(join(other, "kept", "index.js"), "utf8"), "export default 1;\n", `run ${run}: setup keeps the install of ${place}`);
    }
    assert.equal(hooksPath(root), ".githooks");
  }
});

test("setup refuses a linked node_modules of a workspace package when the root has no install, names it, and keeps it (KR82)", { timeout: 60000 }, (t) => {
  const { holder, root } = repository(t);
  const other = otherInstalls(holder)[join("packages", "a")];
  const link = join(root, "packages", "a", "node_modules");
  symlinkSync(other, link);
  const done = setup(root);
  assert.equal(done.status, 1);
  assert.ok(done.stderr.includes(`${join(root, "node_modules")} does not exist, and pnpm install would remove ${link}`), done.stderr);
  assert.equal(readlinkSync(link), other, "setup keeps the link");
  assert.equal(existsSync(join(root, "node_modules")), false, "setup runs no pnpm");
});

test("setup keeps an install that is a folder and runs no pnpm (KR82)", { timeout: 60000 }, (t) => {
  const { holder, root } = repository(t);
  assert.equal(setup(root).status, 0);
  const done = setupWith(root, withoutPnpm(holder));
  assert.equal(done.status, 0, done.stderr);
});

test("setup refuses a node_modules that is a symbolic link to a missing folder, names it, and keeps it (KR82)", { timeout: 60000 }, (t) => {
  const { holder, root } = repository(t);
  const missing = join(holder, "removed-checkout", "node_modules");
  const link = join(root, "node_modules");
  symlinkSync(missing, link);
  const done = setup(root);
  assert.equal(done.status, 1);
  assert.ok(done.stderr.includes(`${link} is a symbolic link to ${missing}, which does not exist`), done.stderr);
  assert.equal(readlinkSync(link), missing, "setup keeps the link");
});

test("setup of a repository without pnpm-lock.yaml exits 1 and names the missing lockfile (KR82)", { timeout: 60000 }, (t) => {
  const { root } = repository(t, { lock: false });
  const done = setup(root);
  assert.equal(done.status, 1);
  assert.ok(done.stderr.includes(`${join(root, "pnpm-lock.yaml")} does not exist`), done.stderr);
  assert.equal(existsSync(join(root, "node_modules")), false, "setup installs nothing without a lockfile");
  assert.equal(existsSync(join(root, "pnpm-lock.yaml")), false, "setup writes no lockfile");
});

test("setup of a repository whose lockfile does not match its manifests exits 1 and says so (KR82)", { timeout: 60000 }, (t) => {
  const { root } = repository(t);
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "fixture", version: "0.0.0", private: true, dependencies: { a: "workspace:*" } }));
  const done = setup(root);
  assert.equal(done.status, 1);
  assert.match(done.stderr, /pnpm-lock\.yaml does not match the manifests/);
  assert.equal(readFileSync(join(root, "pnpm-lock.yaml"), "utf8"), LOCK);
});

test("setup of a checkout without an install and without pnpm on PATH exits 1 and says that it needs pnpm (KR82)", { timeout: 60000 }, (t) => {
  const { holder, root } = repository(t);
  const done = setupWith(root, withoutPnpm(holder));
  assert.equal(done.status, 1);
  assert.match(done.stderr, /setup needs pnpm on PATH/);
  assert.equal(existsSync(join(root, "node_modules")), false);
});
