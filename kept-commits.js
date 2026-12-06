// A published commit is kept, so kept-commits.txt at the root of a repository names each published commit that a range
// check passes over, one per line as `<full commit id> <reason>`; `#` starts a comment line. The commit message check
// (KR72) and the checklist history of `sok-check docs --range` (KR73) read this one list.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const KEPT_COMMITS = "kept-commits.txt";

/** The full ids of the commits that kept-commits.txt of the repository of folder names, or the errors of its lines. */
export function keptCommits(folder = ".") {
  const file = join(execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: folder, encoding: "utf8" }).trim(), KEPT_COMMITS);
  const ids = new Set();
  const errors = [];
  if (!existsSync(file)) return { ids, errors };
  for (const [index, line] of readFileSync(file, "utf8").split("\n").entries()) {
    if (!line.trim() || line.startsWith("#")) continue;
    const match = /^([0-9a-f]{40}) +\S/.exec(line);
    if (match) ids.add(match[1]);
    else errors.push(`${KEPT_COMMITS}:${index + 1}: a line is a full commit id and the reason the commit is kept`);
  }
  return { ids, errors };
}
