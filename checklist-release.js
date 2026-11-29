// Moves the ended items of the checklist of a repository to the checklist of a release, and finds an item in either.
//
// The checklist of a repository is docs/features.md with its translation docs/features.ko.md, and holds the items that have
// not ended. The checklist of a release is docs/features/<release>/features.md with its translation, and holds the trees that
// ended before that release. A tree is a top-level item with every item below it; it moves whole, so an item and its parent
// are always in the same file. Markdown libraries rewrite every line of a file they render, and this module changes only the
// lines it moves, so it edits the lines itself.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checklist } from "./checklist.js";

export const CHECKLIST = { en: "docs/features.md", ko: "docs/features.ko.md" };
const RELEASE = /^v\d+\.\d+\.\d+$/;
const ENDED = new Set(["o", "-"]);

/** The files of the checklist of a release, by language. */
export const releaseChecklist = (release) => ({ en: `docs/features/${release}/features.md`, ko: `docs/features/${release}/features.ko.md` });

/** The checklist files of a repository by language: the open checklist first, then the release checklists in name order. */
export function checklistFiles(repository) {
  const folder = join(repository, "docs/features");
  const releases = existsSync(folder) ? readdirSync(folder).filter((name) => RELEASE.test(name)).sort() : [];
  return {
    en: [CHECKLIST.en, ...releases.map((release) => releaseChecklist(release).en)],
    ko: [CHECKLIST.ko, ...releases.map((release) => releaseChecklist(release).ko)],
  };
}

/** The trees of a checklist text: for each top-level item, its root identifier, its lines and whether every item ended. */
function trees(text, file) {
  const errors = [];
  checklist(text, file, errors);
  if (errors.length) throw new Error(errors.join("\n"));
  const found = [];
  text.split("\n").forEach((line, index) => {
    const match = line.match(/^(\s*)- \[([^\]]*)\] (.*)$/);
    if (!match) return;
    const [, indent, state] = match;
    const entry = checklist(`${line.trimStart()}\n`, file, [])[0];
    if (indent.length === 0) found.push({ root: entry.id, lines: [index], ids: [entry.id], ended: ENDED.has(state) });
    else {
      const tree = found.at(-1);
      if (!tree) throw new Error(`${file}:${index + 1}: an indented checklist item stands before the first top-level item`);
      tree.lines.push(index);
      tree.ids.push(entry.id);
      tree.ended &&= ENDED.has(state);
    }
  });
  return found;
}

/**
 * A line of docs/features.md with its relative link targets named from docs/features/<release>/, two folders deeper, so a
 * moved item links the same files. A target with a scheme, an anchor alone or an absolute path, and a code span, are kept.
 */
export function relink(line) {
  return line.split(/(`[^`]*`)/).map((part, index) => (index % 2 === 1 ? part
    : part.replace(/\]\(([^)\s]+)\)/g, (whole, target) => (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(target) ? whole : `](../../${target})`)))).join("");
}

const headers = (release) => ({
  en: `# Features of ${release}\n\n[한국어](features.ko.md)\n\nThe items that ended before the release ${release}.\n\n`,
  ko: `# ${release}의 기능\n\n[English](features.md)\n\nrelease ${release} 전에 끝난 항목이다.\n\n`,
});

/**
 * Moves each tree whose items all ended from the checklist of the repository to the checklist of the release, in both
 * languages, and returns the identifiers of the moved roots. A run that finds no ended tree changes no file.
 */
export function moveEndedItems(repository, release) {
  if (!RELEASE.test(release)) throw new Error(`release ${JSON.stringify(release)} is not of the form v<major>.<minor>.<patch>`);
  const read = (file) => readFileSync(join(repository, file), "utf8");
  const text = { en: read(CHECKLIST.en), ko: read(CHECKLIST.ko) };
  const found = { en: trees(text.en, CHECKLIST.en), ko: trees(text.ko, CHECKLIST.ko) };
  const ko = new Map(found.ko.map((tree) => [tree.root, tree]));
  const moving = found.en.filter((tree) => tree.ended);
  for (const tree of moving) {
    const other = ko.get(tree.root);
    if (!other || JSON.stringify(other.ids) !== JSON.stringify(tree.ids) || !other.ended) {
      throw new Error(`${CHECKLIST.ko}: the tree of ${tree.root} does not hold the items ${tree.ids.join(", ")} of ${CHECKLIST.en} with the same ended states`);
    }
  }
  if (moving.length === 0) return [];
  const target = releaseChecklist(release);
  mkdirSync(join(repository, `docs/features/${release}`), { recursive: true });
  for (const language of ["en", "ko"]) {
    const lines = text[language].split("\n");
    const taken = new Set(moving.flatMap((tree) => (language === "en" ? tree : ko.get(tree.root)).lines));
    const moved = lines.filter((_, index) => taken.has(index)).map(relink);
    const file = join(repository, target[language]);
    const earlier = existsSync(file) ? readFileSync(file, "utf8") : headers(release)[language];
    writeFileSync(file, `${earlier}${moved.join("\n")}\n`);
    writeFileSync(join(repository, CHECKLIST[language]), lines.filter((_, index) => !taken.has(index)).join("\n"));
  }
  return moving.map((tree) => tree.root);
}

/** The places of an identifier in the checklist files of a repository, as `<file>:<line>` in the order of the files. */
export function findChecklistItem(repository, id) {
  const files = checklistFiles(repository);
  return [...files.en, ...files.ko].flatMap((file) => {
    if (!existsSync(join(repository, file))) return [];
    const entries = [];
    readFileSync(join(repository, file), "utf8").split("\n").forEach((line, index) => {
      const label = line.match(/^\s*- \[[^\]]*\] (.*)$/)?.[1];
      if (label !== undefined && checklist(`- [o] ${label}\n`, file, [])[0]?.id === id) entries.push(`${file}:${index + 1}`);
    });
    return entries;
  });
}

/** Moves the ended items to the checklist of a release and reports the moved trees; returns the exit code. */
export function runMove(release, repository = ".") {
  const moved = moveEndedItems(repository, release);
  process.stdout.write(moved.length === 0
    ? `no ended tree: ${CHECKLIST.en} is unchanged\n`
    : `moved ${moved.length} ended trees to ${releaseChecklist(release).en} and ${releaseChecklist(release).ko}\n`);
  return 0;
}

/** Prints the places of an identifier; returns 1 when no checklist file states it. */
export function runFind(id, repository = ".") {
  const places = findChecklistItem(repository, id);
  if (places.length === 0) {
    process.stderr.write(`${id}: no checklist file states it\n`);
    return 1;
  }
  process.stdout.write(`${places.join("\n")}\n`);
  return 0;
}
