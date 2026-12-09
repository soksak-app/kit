// The identifiers that the base of a range carries come from the history of the checklists, which grows with every commit;
// the check asks git about one removed identifier at a time and never holds that history (KR81).
import { after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { clearHookGitVariables } from "./git-env.mjs";
import { removeTemporaryFolders, temporaryFolder } from "./temporary-folder.mjs";

after(removeTemporaryFolders);

test("the carried identifiers do not hold a checklist history larger than the heap (KR81)", () => {
  clearHookGitVariables();
  const folder = temporaryFolder("kit-carried-memory-");
  const git = (...args) => execFileSync("git", args, { cwd: folder, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  mkdirSync(join(folder, "docs"));
  const commit = (text) => {
    writeFileSync(join(folder, "docs/features.md"), text);
    writeFileSync(join(folder, "docs/features.ko.md"), text);
    git("add", "docs");
    git("-c", "user.name=test", "-c", "user.email=test@example.com", "commit", "-q", "-m", "change the checklist");
  };
  // Four commits of about 12 MB each in both files make a history patch of about 100 MB.
  for (let round = 0; round < 4; round += 1) commit(`- [o] F${round + 1} — P2: item\n${`filler line ${round} of the checklist history\n`.repeat(300000)}`);
  commit("- [o] F1 — P2: item\n");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  const script = `import(${JSON.stringify(new URL("../docs.js", import.meta.url).href)}).then((m) => { m.repositoryDocViolations(${JSON.stringify(folder)}, "docs(features): Change (#F1)\\n\\nBody.\\n"); });`;
  const run = spawnSync(process.execPath, ["--max-old-space-size=32", "--input-type=module", "-e", script], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr.slice(-2000));
});

test("a commit that removes no identifier runs no history query, and a rename of an unpublished one is excused (KR81)", () => {
  clearHookGitVariables();
  const folder = temporaryFolder("kit-carried-query-");
  const git = (...args) => execFileSync("git", args, { cwd: folder, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  mkdirSync(join(folder, "docs"));
  const write = (text, changelog = "# Changelog\n") => {
    writeFileSync(join(folder, "docs/features.md"), text);
    writeFileSync(join(folder, "docs/features.ko.md"), text);
    writeFileSync(join(folder, "CHANGELOG.md"), changelog);
    writeFileSync(join(folder, "CHANGELOG.ko.md"), "# 변경 기록\n");
  };
  write("- [o] F1 — P2: first\n");
  git("add", "-A");
  git("-c", "user.name=test", "-c", "user.email=test@example.com", "commit", "-q", "-m", "first");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  const check = (message) => {
    const trace = join(folder, "..", `${folder.split("/").pop()}-trace-${Math.random().toString(36).slice(2)}`);
    const script = `import(${JSON.stringify(new URL("../docs.js", import.meta.url).href)}).then((m) => { console.log(JSON.stringify(m.repositoryDocViolations(${JSON.stringify(folder)}, ${JSON.stringify(message)}).errors)); });`;
    const run = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env: { ...process.env, GIT_TRACE: trace } });
    assert.equal(run.status, 0, run.stderr);
    const queries = existsSync(trace) ? readFileSync(trace, "utf8").split("\n").filter((line) => line.includes("built-in: git log") && line.includes("-G")).length : 0;
    return { errors: JSON.parse(run.stdout).filter((error) => !error.includes("untracked file")), queries };
  };
  write("- [o] F1 — P2: first\n- [o] F2 — P2: second\n");
  assert.deepEqual(check("docs(features): Add F2 (#F2)\n\nAdd an item.\n"), { errors: [], queries: 0 });
  // F2 was never on main, so its rename to F3 is excused after one query of F2.
  git("add", "-A");
  git("-c", "user.name=test", "-c", "user.email=test@example.com", "commit", "-q", "-m", "second");
  write("- [o] F1 — P2: first\n- [o] F3 — P2: second\n", "# Changelog\n\n- F2 is renamed to F3.\n");
  const renamed = check("docs(features): Rename F2 (#F3)\n\nF2 is renamed to F3.\n");
  assert.equal(renamed.queries, 1);
  assert.deepEqual(renamed.errors, []);
});
