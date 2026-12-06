import { after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import "./git-env.mjs";
import { removeTemporaryFolders, temporaryFolder } from "./temporary-folder.mjs";

after(removeTemporaryFolders);

const command = fileURLToPath(new URL("../check.js", import.meta.url));
const run = (args, cwd) => spawnSync(process.execPath, [command, ...args], { cwd, encoding: "utf8" });
const GOOD = "fix(kit): Reject an unknown check (#KR7)\n\nThe executable names each check, so an unknown name is an error.\n";

function folder(t) {
  const path = temporaryFolder("kit-");
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

test("the kit has one executable, sok-check", () => {
  const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(manifest.name, "@soksak/kit");
  assert.deepEqual(manifest.bin, { "sok-check": "./check.js" });
});

test("the earlier check name is unknown", () => {
  assert.equal(run(["records"]).status, 2);
});

test("a missing or an unknown check name is rejected with the usage", () => {
  for (const args of [[], ["unknown"], ["--unknown"]]) {
    const result = run(args);
    assert.equal(result.status, 2, args.join(" "));
    assert.match(result.stderr, /usage: sok-check commits/);
  }
});

test("an option or a count of arguments that a check does not declare is rejected with its usage", () => {
  for (const [args, usage] of [
    [["commits"], /usage: sok-check commits/],
    [["commits", "--unknown", "HEAD"], /usage: sok-check commits/],
    [["docs", "a", "b"], /usage: sok-check docs/],
    [["events", "--unknown", "event-sources.json"], /usage: sok-check events/],
    [["events", "--config"], /usage: sok-check events/],
    [["release", "package.json"], /usage: sok-check release/],
  ]) {
    const result = run(args);
    assert.equal(result.status, 2, args.join(" "));
    assert.match(result.stderr, usage);
  }
});

test("commits checks a message file", (t) => {
  const path = folder(t);
  writeFileSync(join(path, "good"), GOOD);
  writeFileSync(join(path, "bad"), "bad message\n");
  const good = run(["commits", join(path, "good")]);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /Commit message checks passed: 1 messages/);
  assert.equal(run(["commits", join(path, "bad")]).status, 1);
});

// A published commit is kept, so a range that holds a published commit whose message breaks the form names it in
// kept-commits.txt of the repository, with the reason, and the range check passes over it (KR72).
test("commits passes over a published commit that kept-commits.txt names, and refuses one that it does not name (KR72)", (t) => {
  const path = folder(t);
  const git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args], { cwd: path, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("commit", "-q", "--allow-empty", "-m", GOOD);
  git("tag", "v0.0.1");
  git("commit", "-q", "--allow-empty", "-m", "docs(features): Close an item (#KR7)");
  const kept = git("rev-parse", "HEAD");
  git("commit", "-q", "--allow-empty", "-m", GOOD);
  const refused = run(["commits", "v0.0.1..HEAD"], path);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, new RegExp(`^${kept.slice(0, 12)}: a blank line and a non-empty body must follow the subject$`, "m"));
  writeFileSync(join(path, "kept-commits.txt"), `# Published commits whose messages are kept as they are.\n\n${kept} published without a body\n`);
  const passed = run(["commits", "v0.0.1..HEAD"], path);
  assert.equal(passed.status, 0, passed.stderr);
  assert.equal(passed.stdout, "Commit message checks passed: 1 messages, 1 kept by kept-commits.txt\n");
});

test("a line of kept-commits.txt without a full commit id and a reason is an error with its line (KR72)", (t) => {
  const path = folder(t);
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: path });
  execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", "commit", "-q", "--allow-empty", "-m", GOOD], { cwd: path });
  for (const line of ["c1f3e9f208a4 short id", `${"a".repeat(40)}`]) {
    writeFileSync(join(path, "kept-commits.txt"), `${line}\n`);
    const result = run(["commits", "HEAD"], path);
    assert.equal(result.status, 1, line);
    assert.equal(result.stderr, "kept-commits.txt:1: a line is a full commit id and the reason the commit is kept\n");
  }
});

// kept-commits.txt is the one list of published commits that a range check passes over, so the checklist history of
// docs --range passes over the commits that it names as well (KR73).
test("docs --range passes over a published commit that kept-commits.txt names, and refuses one that it does not name (KR73)", (t) => {
  const path = folder(t);
  const git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args], { cwd: path, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  mkdirSync(join(path, "docs"));
  const features = (state) => writeFileSync(join(path, "docs", "features.md"), `# Features\n\n- [${state}] F1 — P2: An item. Cause: a reason. Retry when: a condition.\n`);
  features("o");
  git("add", ".");
  git("commit", "-q", "-m", GOOD);
  git("tag", "v0.0.1");
  features("!");
  git("commit", "-q", "-am", GOOD);
  const kept = git("rev-parse", "HEAD");
  features("o");
  git("commit", "-q", "-am", GOOD);
  const refused = run(["docs", "--range", "v0.0.1..HEAD", path]);
  assert.equal(refused.status, 1);
  assert.equal(refused.stderr, `${kept.slice(0, 12)}: docs/features.md: completed checklist item F1 must remain complete; add a linked follow-up identifier\n`);
  writeFileSync(join(path, "kept-commits.txt"), `# Published commits that are kept as they are.\n\n${kept} set a completed item to held by mistake\n`);
  const passed = run(["docs", "--range", "v0.0.1..HEAD", path]);
  assert.equal(passed.status, 0, passed.stderr);
  assert.equal(passed.stdout, "Checklist history checks passed: 1 commits, 1 kept by kept-commits.txt\n");
  writeFileSync(join(path, "kept-commits.txt"), "c1f3e9f208a4 short id\n");
  const malformed = run(["docs", "--range", "v0.0.1..HEAD", path]);
  assert.equal(malformed.status, 1);
  assert.equal(malformed.stderr, "kept-commits.txt:1: a line is a full commit id and the reason the commit is kept\n");
});

test("docs checks the repository that it names and the current folder without one", (t) => {
  const path = folder(t);
  execFileSync("git", ["init", "-q"], { cwd: path });
  for (const result of [run(["docs", path]), run(["docs"], path)]) {
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Document checks passed/);
  }
});

test("event source check reads its declaration from --config", (t) => {
  const path = folder(t);
  execFileSync("git", ["init", "-q"], { cwd: path });
  writeFileSync(join(path, "a.rs"), "fn f() {\n    let v = x.unwrap_or(0);\n}\n");
  writeFileSync(join(path, "event-sources.json"), JSON.stringify({ pending: { "rs.unwrap-or": "F1" } }));
  execFileSync("git", ["add", "a.rs", "event-sources.json"], { cwd: path });
  assert.equal(run(["events"], path).status, 1);
  const declared = run(["events", "--config", "event-sources.json"], path);
  assert.equal(declared.status, 0, declared.stderr);
  assert.match(declared.stdout, /pending F1: rs.unwrap-or is not enforced/);
});

test("release reports an error of its input and exits with 1", (t) => {
  const path = folder(t);
  const result = run(["release", join(path, "package.json"), join(path, "features.md")]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /release gate: /);
});

test("a check loads only its own module, so commits runs without an installed dependency and event source check names what is missing", (t) => {
  const path = folder(t);
  for (const file of ["event-rules.json", "events.js", "check.js", "checklist.js", "commands.js", "commit-pins.js", "commits.js", "docs.js", "kept-commits.js", "release.js", "terms.json"]) {
    copyFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), join(path, file));
  }
  writeFileSync(join(path, "package.json"), '{ "type": "module" }');
  writeFileSync(join(path, "message"), GOOD);
  const start = (args) => spawnSync(process.execPath, [join(path, "check.js"), ...args], { cwd: path, encoding: "utf8" });
  const commits = start(["commits", join(path, "message")]);
  assert.equal(commits.status, 0, commits.stderr);
  const events = start(["events"]);
  assert.equal(events.status, 1);
  assert.match(events.stderr, /ajv/);
});
