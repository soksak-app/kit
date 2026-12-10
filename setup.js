// Prepares a checkout for its git hooks (KR82), the same in every soksak repository:
//
//   sok-check setup [repository]
//
// A node_modules of the root or of a workspace package of pnpm-workspace.yaml that is a symbolic link is refused with its path and
// target, and the link and its target stay as they are: pnpm takes the link for the install of another checkout and removes it,
// and the hooks of core refuse the same form (core F918). Then pnpm installs exactly pnpm-lock.yaml, without network when the
// store holds the packages and without install scripts, and core.hooksPath is set to .githooks when the repository has that
// folder. A second run changes no tracked file, no lockfile and no install. The check needs only Node and pnpm, so it runs from
// the release file of the kit through npx before anything is installed.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, globSync, lstatSync, readFileSync, readlinkSync } from "node:fs";
import { join, resolve } from "node:path";

const INSTALL = ["install", "--frozen-lockfile", "--prefer-offline", "--ignore-scripts"];
const HOOKS = ".githooks";

/** The patterns of the `packages:` list of pnpm-workspace.yaml, with the negated patterns, which start with `!`. */
export function workspacePatterns(text) {
  const patterns = [];
  let inside = false;
  for (const line of text.split("\n")) {
    if (/^\S/.test(line)) inside = /^packages:\s*$/.test(line);
    const item = inside && /^\s+-\s+(.+?)\s*$/.exec(line.replace(/\s+#.*$/, ""));
    if (item) patterns.push(item[1].replace(/^(["'])(.*)\1$/, "$2"));
  }
  return patterns;
}

/** The folders of the root and of each workspace package of pnpm-workspace.yaml, relative to root, the root as ".". */
export function packageFolders(root) {
  const file = join(root, "pnpm-workspace.yaml");
  if (!existsSync(file)) return ["."];
  const patterns = workspacePatterns(readFileSync(file, "utf8"));
  const include = patterns.filter((pattern) => !pattern.startsWith("!"));
  const exclude = ["**/node_modules/**", ...patterns.filter((pattern) => pattern.startsWith("!")).map((pattern) => pattern.slice(1))];
  const folders = globSync(include, { cwd: root, exclude }).filter((folder) => existsSync(join(root, folder, "package.json")));
  return [".", ...[...new Set(folders)].sort()];
}

/** Each node_modules of the package folders that is a symbolic link, as `<path> is a symbolic link to <target>`. */
export function linkedInstalls(root) {
  return packageFolders(root).map((folder) => join(root, folder, "node_modules"))
    .filter((path) => { try { return lstatSync(path).isSymbolicLink(); } catch { return false; } })
    .map((path) => `${path} is a symbolic link to ${readlinkSync(path)}; this checkout needs its own install: remove the link and run sok-check setup`);
}

/** Runs pnpm install in root and returns the errors; the output of pnpm goes to the output of this process. */
function install(root) {
  const run = spawnSync("pnpm", INSTALL, { cwd: root, encoding: "utf8" });
  if (run.error?.code === "ENOENT") return ["setup needs pnpm on PATH: install pnpm (the version of packageManager in package.json) and run it again"];
  if (run.error) return [`pnpm ${INSTALL.join(" ")}: ${run.error.message}`];
  process.stdout.write(run.stdout);
  process.stderr.write(run.stderr);
  if (run.status === 0) return [];
  if (/ERR_PNPM_OUTDATED_LOCKFILE/.test(run.stdout + run.stderr)) {
    return [`${join(root, "pnpm-lock.yaml")} does not match the manifests: update the lockfile with pnpm install in the checkout that changed them`];
  }
  return [`pnpm ${INSTALL.join(" ")} exited with ${run.status}`];
}

/** Sets core.hooksPath to .githooks when the repository has that folder and the value differs; returns what it did. */
function setHooks(root) {
  if (!existsSync(join(root, HOOKS))) return "no .githooks folder, core.hooksPath unchanged";
  const current = spawnSync("git", ["-C", root, "config", "--get", "core.hooksPath"], { encoding: "utf8" }).stdout?.trim();
  if (current === HOOKS) return `core.hooksPath is ${HOOKS}`;
  execFileSync("git", ["-C", root, "config", "core.hooksPath", HOOKS]);
  return `core.hooksPath set to ${HOOKS}`;
}

/** Prepares the checkout at repository (default: the current folder), reports each step, and returns the exit code. */
export function runSetup(repository) {
  const root = resolve(repository ?? ".");
  const fail = (errors) => {
    process.stderr.write(errors.map((error) => `setup: ${error}\n`).join(""));
    return 1;
  };
  const lock = join(root, "pnpm-lock.yaml");
  if (!existsSync(lock)) return fail([`${lock} does not exist: setup installs only what the lockfile states`]);
  const links = linkedInstalls(root);
  if (links.length) return fail(links);
  const errors = install(root);
  if (errors.length) return fail(errors);
  process.stdout.write(`setup: installed ${lock}; ${setHooks(root)}\n`);
  return 0;
}
