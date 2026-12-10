// Prepares a checkout for its git hooks (KR82), the same in every soksak repository:
//
//   sok-check setup [repository]
//
// A checkout has an install when its root node_modules exists, as a folder or as a symbolic link to the install of another
// checkout of the same lockfile, which core scripts/link-install.sh makes (core F2151). Setup keeps an install as it is and
// runs no pnpm, since pnpm removes a linked node_modules for an install of its own. Only a checkout without an install gets
// one: pnpm installs exactly pnpm-lock.yaml, without network when the store holds the packages and without install scripts.
// A link to a folder that does not exist, and a linked node_modules of a workspace package beside a root without an install,
// are refused with their paths and kept. Then core.hooksPath is set to .githooks when the repository has that folder. A
// second run changes nothing. The check needs only Node, and pnpm for an install, so it runs from the release file of the kit
// through npx before anything is installed.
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

/** The node_modules of each package folder that exists, as { path, link }, where link is the target of a symbolic link. */
export function installs(root) {
  return packageFolders(root).map((folder) => join(root, folder, "node_modules")).flatMap((path) => {
    try {
      return [{ path, link: lstatSync(path).isSymbolicLink() ? readlinkSync(path) : null }];
    } catch {
      return [];
    }
  });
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
  const found = installs(root);
  const broken = found.filter(({ path, link }) => link !== null && !existsSync(path))
    .map(({ path, link }) => `${path} is a symbolic link to ${link}, which does not exist: link it to an install of the same lockfile or remove it`);
  if (broken.length) return fail(broken);
  const rootInstall = join(root, "node_modules");
  if (found.some(({ path }) => path === rootInstall)) {
    process.stdout.write(`setup: ${rootInstall} is an install, kept as it is; ${setHooks(root)}\n`);
    return 0;
  }
  const linked = found.filter(({ link }) => link !== null)
    .map(({ path }) => `${rootInstall} does not exist, and pnpm install would remove ${path}: link the root as well or remove that link`);
  if (linked.length) return fail(linked);
  const errors = install(root);
  if (errors.length) return fail(errors);
  process.stdout.write(`setup: installed ${lock}; ${setHooks(root)}\n`);
  return 0;
}
