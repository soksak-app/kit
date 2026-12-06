// Checks that a commit message has the form `type(scope): Subject (#ID)`, a blank line, a non-empty body and no footer. When the argument is a file, it checks that
// message (commit-msg hook); otherwise it checks each commit of the git ranges given as arguments. A published commit is kept, so
// kept-commits.txt at the root of the repository names each published commit whose message breaks the form, one per line as
// `<full commit id> <reason>`, and the range check passes over it; `#` starts a comment line (KR72).
//
//   sok-check commits <message file | revision range...>
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { commitMessageErrors } from "./docs.js";

/** [name, message, commit] for each message of targets. A single file is that one message; ranges give each commit that is not a merge. */
export function commitMessages(targets) {
  const [target] = targets;
  if (targets.length === 1 && existsSync(target)) return [["message", readFileSync(target, "utf8").replace(/^#.*\n?/gm, "")]];
  return execFileSync("git", ["rev-list", "--no-merges", ...targets], { encoding: "utf8" }).split("\n").filter(Boolean)
    .map((commit) => [commit.slice(0, 12), execFileSync("git", ["log", "-1", "--format=%B", commit], { encoding: "utf8" }), commit]);
}

export const KEPT_COMMITS = "kept-commits.txt";

/** The full ids of the commits that kept-commits.txt of the repository of the current folder names, or the errors of its lines. */
export function keptCommits() {
  const file = join(execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim(), KEPT_COMMITS);
  const ids = new Set();
  const errors = [];
  if (!existsSync(file)) return { ids, errors };
  for (const [index, line] of readFileSync(file, "utf8").split("\n").entries()) {
    if (!line.trim() || line.startsWith("#")) continue;
    const match = /^([0-9a-f]{40}) +\S/.exec(line);
    if (match) ids.add(match[1]);
    else errors.push(`${KEPT_COMMITS}:${index + 1}: a line is a full commit id and the reason its message is kept`);
  }
  return { ids, errors };
}

/** Checks the messages of targets, reports each error, and returns the exit code. A range passes over the commits that kept-commits.txt names. */
export function checkCommits(targets) {
  const file = targets.length === 1 && existsSync(targets[0]);
  const kept = file ? { ids: new Set(), errors: [] } : keptCommits();
  if (kept.errors.length) {
    process.stderr.write(kept.errors.map((error) => `${error}\n`).join(""));
    return 1;
  }
  const all = commitMessages(targets);
  const messages = all.filter(([, , id]) => !kept.ids.has(id));
  const errors = messages.flatMap(([name, message]) => commitMessageErrors(message).map((error) => `${name}: ${error}`));
  if (errors.length) {
    process.stderr.write(errors.map((error) => `${error}\n`).join(""));
    return 1;
  }
  const passed = all.length - messages.length;
  process.stdout.write(`Commit message checks passed: ${messages.length} messages${passed ? `, ${passed} kept by ${KEPT_COMMITS}` : ""}\n`);
  return 0;
}
