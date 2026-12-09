// Checks that records state only facts about the repository. Documents are checked on every line outside code blocks, and configuration files (workflow, Makefile) only on comment lines,
// a link of a document to a heading of a local Markdown document must name a heading that the document has, and violations are reported as `path:line`.
// Each repository checks its own records with this command. A closed item keeps its state unless the commit retires it,
// renames it as a branch-only identifier, or holds it with its Cause in the commit body: the command compares the working tree with HEAD, and with --range it compares each commit of a range, except the published commits that kept-commits.txt names (KR73), with its first
// parent, because no pre-commit hook runs in a rebase and a tree in CI equals its HEAD.
//
//   sok-check docs [repository]
//   sok-check docs --range <revision range> [repository]
import { commitPinViolations } from "./commit-pins.js";
import { KEPT_COMMITS, keptCommits } from "./kept-commits.js";
import { checkChecklistChange, checklist, itemIdentifier, retiredChecklistItems } from "./checklist.js";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";

// The pattern source that matches text literally.
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The pattern source of a synonym followed by its plural ending: `ies` in place of a final `y` after a consonant, otherwise `s`.
const withPlural = (source) => (/[^aeiou]y$/i.test(source) ? `${source.slice(0, -1)}(?:y|ies)` : `${source}s?`);

// The first word of a rejected synonym, without the final `y` of a one-word synonym that its plural replaces with `ies`.
const firstWordOf = (word) => {
  const parts = word.split(/[\s-]+/);
  return parts.length === 1 && /[^aeiou]y$/i.test(word) ? word.slice(0, -1) : parts[0];
};

/**
 * The rejected synonyms of terms.json, each with the term to use, the names that may hold it, such as names of external
 * libraries, and a pattern that also matches it in identifiers.
 */
export const REJECTED_TERMS = JSON.parse(readFileSync(new URL("./terms.json", import.meta.url), "utf8")).terms
  .flatMap(({ term, rejected, allowed }) => rejected.map((word) => ({
    word,
    term,
    // The allowed names with their patterns, compiled once: a name holds the word without using it.
    allowed: allowed.map((name) => ({ name, pattern: new RegExp(escapeRegExp(name), "g") })),
    pattern: new RegExp(`(?<![A-Za-z0-9])${withPlural(word.split(/[\s-]+/).map(escapeRegExp).join("[\\s_-]?"))}(?![A-Za-z0-9]|\\.json)`, "gi"),
    // The same words joined with capital initials inside an identifier.
    camel: new RegExp(`(?<=[a-z0-9])${withPlural(word.split(/[\s-]+/).map((part) => escapeRegExp(part[0].toUpperCase() + part.slice(1))).join(""))}(?![a-z])`, "g"),
    // Every match of the word contains its first word in any case, so a line without it holds no match of the word.
    first: new RegExp(escapeRegExp(firstWordOf(word)), "i"),
  })));

// One pattern of the first words of all rejected synonyms: a line that it does not match holds no match, so the check skips it.
const CANDIDATE_LINE = new RegExp(REJECTED_TERMS.map(({ word }) => escapeRegExp(firstWordOf(word))).join("|"), "i");

/**
 * Lines of text that use a rejected synonym, as `file:line: rejected term "<word>", use "<term>": <match>`. A synonym
 * also matches in its plural, which ends in `ies` in place of a final `y` after a consonant and in `s` otherwise; one
 * followed by `.json` names a file such as package.json and is not a use.
 */
export function termViolations(text, file) {
  const errors = [];
  text.split("\n").forEach((line, index) => {
    if (!CANDIDATE_LINE.test(line)) return;
    const found = REJECTED_TERMS.flatMap(({ word, term, allowed, pattern, camel, first }) => {
      if (!first.test(line)) return [];
      // An allowed name, such as the name of an external library, holds the word without using it.
      const spans = allowed.flatMap(({ name, pattern: namePattern }) => [...line.matchAll(namePattern)]
        .map((match) => [match.index, match.index + name.length]));
      return [...line.matchAll(pattern), ...line.matchAll(camel)]
        .filter((match) => !spans.some(([start, end]) => match.index >= start && match.index < end))
        .map((match) => ({ word, term, text: match[0], start: match.index, end: match.index + match[0].length }));
    });
    // A match inside a longer match of another rejected synonym is the same use, so only the longer one is reported.
    for (const item of found) {
      if (found.some((other) => other !== item && other.start <= item.start && other.end >= item.end && other.end - other.start > item.end - item.start)) continue;
      errors.push(`${file}:${index + 1}: rejected term "${item.word}", use "${item.term}": ${item.text}`);
    }
  });
  return errors;
}

/**
 * Whether a file is checked for rejected terms: every tracked text file of these kinds except the term list, the
 * tests of this check, whose fixtures hold rejected synonyms, and the changelogs and checklists, which record earlier
 * changes in the words of their time.
 */
export function termChecked(file) {
  if (/(?:^|\/)terms\.json$/.test(file) || /(?:^|\/)docs\.test\.mjs$/.test(file) || /(?:^|\/)CHANGELOG(?:\.[a-z]+)?\.md$/.test(file) || /(?:^|\/)features(?:\.[a-z]+)?\.md$/.test(file)) return false;
  if (/\.(?:md|js|mjs|cjs|ts|go|rs|m|h|json|ya?ml|toml)$/.test(file)) return true;
  return /(?:^|\/)Makefile$/.test(file);
}

/** The expressions that records do not use, with their categories. Hexadecimal values such as color codes and UUIDs are not commit references. */
export const DOC_PATTERNS = [
  ["commit reference", /\((?:[0-9a-f]{7,40})\)|`[0-9a-f]{7,40}`|\b(?:commit|pin) [0-9a-f]{7,40}\b|\b[0-9a-f]{7,40}\.\.[0-9a-f]{7,40}\b/i],
  ["pull request number", /\bPR #?\d+\b|\bpull request #?\d+\b/i],
  ["CI run number", /\brun \d{8,}\b/i],
  ["personal path", /\/Users\/|~\/backup/],
  ["local build log", /\bbuild\/logs\//],
  ["temporary log", /\/tmp\/[^\s`]*\.(?:log|txt)/],
  ["account of who found or requested", /(?<=^\s*(?:(?:#{1,6}|[-+*]|\d+[.)]|>)\s+)*|[.!?:;—]\s+)Found on\b|(?<=\b(?:defects?|bugs?|issues?|failures?|problems?|regressions?|errors?|faults?|crashes|it|this|that|these|those)\s+(?:was|were|is|are|has been|have been|had been)\s+)Found on\b|\bFound on (?=\d{4}-\d{2}-\d{2}\b)|\bFound while\b|(?<=^\s*(?:(?:#{1,6}|[-+*]|\d+[.)]|>)\s+)*|[.!?:;—]\s+)(?:Requested|Reported|Found|Decided) by\b|\b(?:requested|reported|found|decided) by (?:the |a |an |our |my )?(?:users?|persons?|people|operators?|owners?|maintainers?|reviewers?|customers?|testers?|developers?|team|someone|colleagues?)\b|\bthe user's (?:decision|request|report)\b|사용자 결정|사용자가 (?:보고|발견|결정)|\bas the user asked\b|\bthe user (?:asked|decided|requested)\b|사용자 요청|사용자가 요청|발견:|\d{4}-\d{2}-\d{2}(?:[^.\n]|\.(?! )){0,80}?발견했|사용자가(?:[^.\n]|\.(?! )){0,120}?보고했/i],
  // macOS is an operating system name. "Mac" refers to that computer only when no letter follows it.
  ["local environment", /\b[Tt]his (?:machine|Mac)(?![A-Za-z])|이 (?:머신|Mac)(?![A-Za-z])/],
];

// Replaces a Markdown code block with the same number of blank lines. The line numbers of violations stay equal to the original.
const withoutCode = (text) => text.replace(/^(`{3,}|~{3,}).*\n[\s\S]*?^\1\s*$/gm, (block) => block.replace(/[^\n]/g, ""));

/** Replaces each character of a Markdown code block or code span with a space, so positions in the result match the source. */
const maskCode = (text) => {
  const blank = (part) => part.replace(/[^\n]/g, " ");
  return text.replace(/^(`{3,}|~{3,}).*\n[\s\S]*?^\1\s*$/gm, blank).replace(/(`+)[^`\n][\s\S]*?\1/g, blank);
};

/** The inline links of a Markdown text outside code blocks and code spans as { start, end, target }, where start and end bound the target inside its parentheses. */
export function markdownLinks(text) {
  return [...maskCode(text).matchAll(/\[[^\]]*\]\(([^)]+)\)/g)].map((match) => {
    const start = match.index + match[0].length - 1 - match[1].length;
    return { start, end: start + match[1].length, target: text.slice(start, start + match[1].length) };
  });
}

/**
 * The anchors of the headings of a Markdown text outside code blocks. An anchor is the heading text in lower case without
 * the characters that are not a letter, a number, whitespace, `_` or `-`, trimmed, with each whitespace character as `-`;
 * a heading whose anchor an earlier heading has takes the first free one of `<anchor>-1`, `<anchor>-2`, ….
 */
export function headingAnchors(text) {
  const found = new Set();
  for (const match of withoutCode(text).matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const base = match[1].toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
    let anchor = base, count = 0;
    while (found.has(anchor)) anchor = `${base}-${++count}`;
    found.add(anchor);
  }
  return found;
}

/** The explicit anchors `<a id="name"></a>` of a Markdown text outside code blocks, which a section reference names like a heading anchor. */
export function explicitAnchors(text) {
  return new Set([...withoutCode(text).matchAll(/<a id="([^"]+)"><\/a>/g)].map((match) => match[1]));
}

/** The anchors that a section reference of a Markdown text can name: its heading anchors and its explicit anchors. */
export function targetAnchors(text) {
  return new Set([...headingAnchors(text), ...explicitAnchors(text)]);
}

// A section reference in plain text or a code span is `docs/<path>.md#<anchor>`; its anchor ends at the first character that is not a
// letter, a number, `-` or `_`. Hangul is a letter, so a Korean particle after an anchor in plain text is part of the anchor and needs a
// code span.
const SECTION_REFERENCE = /(?<![\w./-])(docs\/(?:[\w.-]+\/)*[\w.-]+\.md)#([\p{L}\p{N}_-]+)/gu;

/**
 * The section references of a Markdown document outside its code blocks, which are checked like a link: `file:line: missing link
 * target <target>#<anchor>` when the target does not exist, and `file:line: missing heading <target>#<anchor>` when the target has no
 * such anchor. A reference inside the target of a Markdown link is the link's own, and anchorViolations checks it.
 */
export function sectionReferenceViolations(text, file, repository) {
  const errors = [];
  const anchors = new Map();
  for (const [index, line] of withoutCode(text).split("\n").entries()) {
    for (const match of line.matchAll(SECTION_REFERENCE)) {
      if (match.index >= 2 && line[match.index - 1] === "(" && line[match.index - 2] === "]") continue;
      const [, target, anchor] = match;
      const full = resolve(repository, target);
      if (!existsSync(full)) {
        errors.push(`${file}:${index + 1}: missing link target ${target}#${anchor}`);
        continue;
      }
      if (!anchors.has(full)) anchors.set(full, targetAnchors(readFileSync(full, "utf8")));
      if (!anchors.get(full).has(anchor)) errors.push(`${file}:${index + 1}: missing heading ${target}#${anchor}`);
    }
  }
  return errors;
}

/**
 * The links of a Markdown document, a path relative to repository, whose target is a local Markdown document with a
 * fragment: `file:line: missing link target <target>` when the target does not exist, and `file:line: missing heading
 * <target>` when the fragment, URI-decoded, is no anchor of its headings. A fragment alone names a heading of the document itself.
 */
export function anchorViolations(text, file, repository) {
  const errors = [];
  const anchors = new Map();
  for (const link of markdownLinks(text)) {
    const target = link.target.replace(/^<|>$/g, "");
    // A target with a scheme, such as https:, is an address outside the repository.
    if (/^[a-z][a-z\d+.-]*:/i.test(target)) continue;
    const [path, fragment] = target.split("#");
    if (!fragment) continue;
    const line = text.slice(0, link.start).split("\n").length;
    const decode = (part) => {
      try {
        return decodeURIComponent(part);
      } catch (error) {
        throw new Error(`${file}:${line}: link target ${target} is not URI-encoded: ${error.message}`, { cause: error });
      }
    };
    const full = path ? resolve(repository, dirname(file), decode(path)) : resolve(repository, file);
    if (extname(full) !== ".md") continue;
    if (!existsSync(full)) {
      errors.push(`${file}:${line}: missing link target ${target}`);
      continue;
    }
    if (!anchors.has(full)) anchors.set(full, targetAnchors(readFileSync(full, "utf8")));
    if (!anchors.get(full).has(decode(fragment))) errors.push(`${file}:${line}: missing heading ${target}`);
  }
  return errors;
}

/** Returns the lines of text that break a record rule as `file:line: category: match`. kind is `document` or `config`. */
export function docViolations(text, file, kind = "document") {
  const lines = (kind === "document" ? withoutCode(text) : text).split("\n");
  const errors = [];
  lines.forEach((line, index) => {
    if (kind === "config" && !/^\s*#/.test(line)) return;
    for (const [category, pattern] of DOC_PATTERNS) {
      const match = pattern.exec(line);
      if (match) errors.push(`${file}:${index + 1}: ${category}: ${match[0]}`);
    }
  });
  return errors;
}

/**
 * The errors of the checklist grammar of a features file (checklist.js): each duplicate identifier, invalid state,
 * incomplete hold or closure record, and closed item that holds an open item below it, as `file:line: <error>`.
 */
export function checklistViolations(text, file) {
  const errors = [];
  checklist(text, file, errors);
  return errors;
}

/**
 * The lines of a text that a merge left as conflict markers, as `file:line: conflict marker`: a line that starts with seven
 * `<`, `|` or `>` followed by a space or its end, or a line of exactly seven `=`. A code block is no exception, and a longer
 * rule or a heading underline of another length is no marker.
 */
export function conflictMarkerViolations(text, file) {
  const errors = [];
  text.split("\n").forEach((line, index) => {
    if (/^(?:[<|>]{7}(?: |$)|={7}$)/.test(line.replace(/\r$/, "")) && /^(.)\1{6}/.test(line)) errors.push(`${file}:${index + 1}: conflict marker`);
  });
  return errors;
}

/** The kind of a file to check. A document is `.md`, and a configuration is a workflow or a Makefile. Any other file is null. */
export function docKind(file) {
  if (file.endsWith(".md")) return "document";
  if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(file) || /(?:^|\/)Makefile$/.test(file)) return "config";
  return null;
}

const COMMIT_TYPES = ["feat", "fix", "docs", "style", "refactor", "test", "chore"];
const SUBJECT_LIMIT = 60;
const FOOTER = /^(?:Refs|Co-Authored-By|Signed-off-by|Generated(?: with| by)?|Reviewed-by)\b|^🤖|claude\.ai\/code/i;

/** Checks that a commit message has the form `type(scope): Subject (#ID)`, a blank line, a body wrapped at 72 characters and no footer. */
export function commitMessageErrors(message) {
  const lines = message.replace(/\n+$/, "").split("\n");
  const errors = [];
  const subject = /^([a-z]+)\(([a-z0-9-]+)\): (.+) \(#([A-Z][A-Za-z0-9]*(?:[.-][A-Za-z0-9]+)*)\)$/.exec(lines[0]);
  if (!subject) errors.push(`subject must be "type(scope): Subject (#ID)": ${lines[0]}`);
  else {
    const [, type, , text] = subject;
    if (!COMMIT_TYPES.includes(type)) errors.push(`type must be one of ${COMMIT_TYPES.join(", ")}: ${type}`);
    // The whole line counts, so the type, the scope and the identifier take from the same 60 characters (KR82).
    if (lines[0].length > SUBJECT_LIMIT) errors.push(`subject line is ${lines[0].length} characters, above ${SUBJECT_LIMIT}: ${lines[0]}`);
    if (!/^[A-Z]/.test(text)) errors.push(`subject must start with a capital letter: ${text}`);
    if (text.endsWith(".")) errors.push(`subject must not end with a period: ${text}`);
  }
  if (lines.length < 3 || lines[1] !== "" || !lines.slice(2).some((line) => line.trim())) {
    errors.push("a blank line and a non-empty body must follow the subject");
  }
  lines.slice(2).forEach((line, index) => {
    if (line.length > 72) errors.push(`body line ${index + 3} is ${line.length} characters, above 72`);
    if (FOOTER.test(line)) errors.push(`body line ${index + 3} is a footer: ${line}`);
  });
  for (const error of docViolations(lines.join("\n"), "message")) errors.push(error.replace(/^message:/, "line "));
  for (const error of termViolations(lines.join("\n"), "message")) errors.push(error.replace(/^message:/, "line "));
  return errors;
}

/** The violations of the record files that the repository tracks. */
/** The tracked files of the repository that its event source declaration does not exclude; an excluded file, a vendored third-party bundle, is not a record of the repository. */
function declaredFiles(repository, tracked) {
  const declarationFile = join(repository, "event-sources.json");
  // default: a event source declaration without an exclude excludes nothing, so every tracked file is a record of the repository.
  const declaration = existsSync(declarationFile) ? JSON.parse(readFileSync(declarationFile, "utf8")) : undefined;
  if (declaration !== undefined && (declaration === null || typeof declaration !== "object" || Array.isArray(declaration))) {
    throw new Error(`${declarationFile}: declaration must be an object; found ${declaration === null ? "null" : Array.isArray(declaration) ? "array" : typeof declaration} ${JSON.stringify(declaration)}`);
  }
  if (declaration && Object.hasOwn(declaration, "exclude") && typeof declaration.exclude !== "string") {
    throw new Error(`${declarationFile}: exclude must be a string; found ${typeof declaration.exclude} ${JSON.stringify(declaration.exclude)}`);
  }
  let exclude = null;
  if (declaration && Object.hasOwn(declaration, "exclude")) {
    try {
      exclude = new RegExp(declaration.exclude);
    } catch (error) {
      throw new Error(`${declarationFile}: exclude pattern ${JSON.stringify(declaration.exclude)} is invalid: ${error.message}`, { cause: error });
    }
  }
  return exclude ? tracked.filter((file) => !exclude.test(file)) : tracked;
}

const FEATURES = ["docs/features.md", "docs/features.ko.md"];
const CHANGELOGS = ["CHANGELOG.md", "CHANGELOG.ko.md"];
// The checklists of the releases (checklist-release.js): docs/features/<release>/features.md and its translation.
const RELEASE_CHECKLIST = /^docs\/features\/v\d+\.\d+\.\d+\/features(?:\.ko)?\.md$/;
const RECORD_PATHS = [...FEATURES, "docs/features", ...CHANGELOGS];

/**
 * The checklist files of one language among `names`, in the order of checklistFiles: the open checklist, then the
 * checklists of the releases in name order.
 */
function languageFiles(names, korean) {
  const ofLanguage = (file) => file.endsWith(".ko.md") === korean;
  return [FEATURES[korean ? 1 : 0], ...[...names].filter((file) => RELEASE_CHECKLIST.test(file) && ofLanguage(file)).sort()];
}

/** The text of all the checklist files of one language, joined in file order, so an item that moves between them keeps its state. */
const languageText = (text, names, korean) => languageFiles(names, korean).map((file) => text(file)).join("\n");

/**
 * The blobs and texts of the checklist pair and the changelog pair at a revision, by file; no revision holds none. A blob
 * that `earlier` holds is not read again.
 */
function snapshot(repository, revision, earlier = new Map()) {
  const git = (args, options) => execFileSync("git", args, { cwd: repository, encoding: "utf8", ...options });
  const files = new Map();
  const listing = revision ? git(["ls-tree", "-r", "--long", revision, "--", ...RECORD_PATHS]).split("\n").filter(Boolean) : [];
  for (const listed of listing) {
    const [, , blob, size, ...rest] = listed.split(/\s+/);
    const file = rest.join(" ");
    if (!FEATURES.includes(file) && !CHANGELOGS.includes(file) && !RELEASE_CHECKLIST.test(file)) continue;
    const held = [...files.values(), ...earlier.values()].find((entry) => entry.blob === blob);
    // The default output limit of execFileSync (1 MiB) is smaller than a checklist, so the size of the file is the limit.
    files.set(file, held ?? { blob, text: git(["cat-file", "blob", blob], { maxBuffer: Number(size) + 1 }) });
  }
  return files;
}

/** The text of a file of a snapshot, and the empty text where it holds no such file. */
const textOf = (files) => (file) => files.get(file)?.text ?? "";

/**
 * The errors of one change of the checklist pair, whose texts `before` and `after` give by file. `commit` is the body of
 * the commit and `carried` the identifiers that the base of its range carries (null without a base); a working tree has no commit.
 */
function changeViolations(before, after, commit = null, names = FEATURES) {
  const retired = retiredChecklistItems(after(CHANGELOGS[0]), after(CHANGELOGS[1]));
  const earlier = retiredChecklistItems(before(CHANGELOGS[0]), before(CHANGELOGS[1])).ids;
  const retiredHere = new Set([...retired.ids].filter((id) => !earlier.has(id)));
  const context = commit && { ...commit, changelog: after(CHANGELOGS[0]) };
  return [...retired.errors, ...FEATURES.map((file, korean) => checkChecklistChange(languageText(before, names, Boolean(korean)),
    languageText(after, names, Boolean(korean)), file, retiredHere, retired.ids, context)).flat()];
}

/**
 * The identifiers that the base of a range `<base>..<tip>` carries, as an object whose `has(id)` tells whether a commit
 * reachable from the base adds or removes a checklist line of that identifier. A range without one base, such as `HEAD`
 * or a symmetric range, carries null. Only a commit that removes an identifier asks, so a commit that removes none runs
 * no history query, and each question is one `git log -G` of that identifier that stops at its first commit; the whole
 * history patch of the checklists, above a gigabyte in a large repository, is never held (KR81).
 */
function carriedIdentifiers(repository, range) {
  const match = range.match(/^(\S+)\.\.(\S+)$/);
  if (!match || range.includes("...")) return null;
  const answers = new Map();
  return {
    has(id) {
      if (!answers.has(id)) {
        // A line of the item: a list mark, a state and the identifier, which ends where no identifier character follows.
        const pattern = `^[[:space:]]*- \\[[^]]*\\] ${id.replace(/[.\\[\]()*+?{}|^$]/g, "\\$&")}([^A-Za-z0-9.-]|$)`;
        const found = execFileSync("git", ["log", "-1", "--format=%H", "-E", `-G${pattern}`, match[1], "--", ...FEATURES, "docs/features"], { cwd: repository, encoding: "utf8" });
        answers.set(id, found.trim() !== "");
      }
      return answers.get(id);
    },
  };
}

/** The commit that a revision resolves to, or null. */
function resolved(repository, revision) {
  try {
    return execFileSync("git", ["rev-parse", "-q", "--verify", `${revision}^{commit}`], { cwd: repository, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch (error) {
    if (error.status === 1) return null;
    throw error;
  }
}

/** The checklist files of the releases in the working tree of a repository. */
function presentChecklists(repository) {
  const folder = join(repository, "docs/features");
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true }).map((file) => `docs/features/${file}`).filter((file) => RELEASE_CHECKLIST.test(file));
}

/**
 * The identifiers that two checklist files of one language state, as `<first file>: duplicate checklist identifier <id>
 * (also stated in <later file>)`, so the open checklist and the checklists of the releases state each item once.
 */
function crossChecklistViolations(repository) {
  const names = new Set([...FEATURES, ...presentChecklists(repository)]);
  return [false, true].flatMap((korean) => {
    const first = new Map();
    const errors = [];
    for (const file of languageFiles(names, korean)) {
      if (!existsSync(join(repository, file))) continue;
      const seen = new Set();
      for (const line of readFileSync(join(repository, file), "utf8").split("\n")) {
        const label = line.match(/^\s*- \[[^\]]*\] (.*)$/)?.[1];
        const id = label === undefined ? null : itemIdentifier(label).id;
        if (!id || seen.has(id)) continue;
        seen.add(id);
        if (first.has(id)) errors.push(`${first.get(id)}: duplicate checklist identifier ${id} (also stated in ${file})`);
        else first.set(id, file);
      }
    }
    return errors;
  });
}

/** The errors of the working tree against HEAD. */
function workingTreeViolations(repository, message) {
  const head = resolved(repository, "HEAD");
  const present = (file) => (existsSync(join(repository, file)) ? readFileSync(join(repository, file), "utf8") : "");
  const earlier = snapshot(repository, head);
  const names = new Set([...earlier.keys(), ...presentChecklists(repository)]);
  return changeViolations(textOf(earlier), present, { body: bodyOf(message), carried: carriedOnTarget(repository) }, names);
}

/** The body of a commit message: the lines after its subject, so that a subject alone names no identifier of the change. */
const bodyOf = (message) => message.split("\n").slice(1).join("\n");

/**
 * The identifiers that origin/main carries, the target of a commit that is not pushed yet, or null when the repository has
 * no origin/main or no commit. A push judges its range against the same target, through rangeDocViolations.
 */
function carriedOnTarget(repository) {
  return resolved(repository, "origin/main") && resolved(repository, "HEAD") ? carriedIdentifiers(repository, "origin/main..HEAD") : null;
}

/**
 * The errors of each commit of a range against its first parent, as `<commit>: <error>`, one commit at a time. Only the
 * commits that change the checklist or the changelog pair read their texts, so memory follows the largest pair.
 */
export function rangeDocViolations(repository, range) {
  const git = (...args) => execFileSync("git", args, { cwd: repository, encoding: "utf8" });
  const kept = keptCommits(repository);
  if (kept.errors.length) return { commits: 0, kept: 0, errors: kept.errors };
  const all = git("rev-list", "--reverse", ...range.split(" ")).split("\n").filter(Boolean);
  // A commit that kept-commits.txt names is published and kept, so its change is not judged; the next commit is judged
  // against it as its parent.
  const commits = all.filter((commit) => !kept.ids.has(commit));
  const carried = carriedIdentifiers(repository, range);
  // Only the snapshot of the last compared commit stays: it is usually the parent of the next commit.
  let last = new Map();
  const errors = commits.flatMap((commit) => {
    const parent = resolved(repository, `${commit}^`);
    const changed = git("diff-tree", "--root", "--no-commit-id", "--name-only", "-r", ...(parent ? [parent] : []), commit, "--", ...RECORD_PATHS);
    if (!changed.trim()) return [];
    const before = snapshot(repository, parent, last);
    last = snapshot(repository, commit, before);
    const body = bodyOf(git("log", "-1", "--format=%B", commit));
    const names = new Set([...before.keys(), ...last.keys()]);
    return changeViolations(textOf(before), textOf(last), { body, carried }, names).map((error) => `${commit.slice(0, 12)}: ${error}`);
  });
  return { commits: commits.length, kept: all.length - commits.length, errors };
}

/**
 * The record violations of the working tree, and with `message` (the text of a commit message) the checklist changes of
 * the working tree against HEAD that the message judges. The pre-commit hook runs before the message exists and checks the
 * records only; the commit-msg hook judges the changes with the message.
 */
export function repositoryDocViolations(repository, message = null) {
  const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: repository, encoding: "utf8" })
    .split("\0").filter((file) => file && existsSync(join(repository, file)));
  const files = declaredFiles(repository, tracked).filter((file) => docKind(file) !== null || termChecked(file));
  // A log or a script of a run belongs to the temporary folder, so a repository holds only tracked and ignored files.
  const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard", "-z"], { cwd: repository, encoding: "utf8" })
    .split("\0").filter(Boolean).map((file) => `${file}: untracked file: commit it, ignore it or remove it`);
  // A conflict leaves its markers in any text file, a record or not; a file with a NUL byte is binary and holds no lines, and a
  // symbolic link holds no text of its own.
  const conflicts = tracked.filter((file) => lstatSync(join(repository, file)).isFile()).flatMap((file) => {
    const bytes = readFileSync(join(repository, file));
    return bytes.includes(0) ? [] : conflictMarkerViolations(bytes.toString("utf8"), file);
  });
  // untracked is also in errors; a caller that labels the findings of each kind reads it separately.
  return { files, untracked, errors: [...untracked, ...conflicts, ...files.flatMap((file) => {
    const text = readFileSync(join(repository, file), "utf8");
    return [
      ...(docKind(file) ? docViolations(text, file, docKind(file)) : []),
      ...(docKind(file) === "document" ? anchorViolations(text, file, repository) : []),
      ...(docKind(file) === "document" ? sectionReferenceViolations(text, file, repository) : []),
      ...(termChecked(file) ? termViolations(text, file) : []),
      ...(/(?:^|\/)features(?:\.[a-z]+)?\.md$/.test(file) ? checklistViolations(text, file) : []),
    ];
  }), ...tracked.filter((file) => /(?:^|\/)(?:package\.json|Cargo\.toml|go\.mod)$/.test(file))
    .flatMap((file) => commitPinViolations(readFileSync(join(repository, file), "utf8"), file)),
  ...crossChecklistViolations(repository), ...(message === null ? [] : workingTreeViolations(repository, message))] };
}

/** Checks the records of repository, or of each commit of range when a range is given, reports each violation, and returns the exit code. */
export function checkDocs(repository, range, messageFile) {
  // default: when [repository] of the usage is omitted, the repository in the current folder is checked.
  const root = resolve(repository ?? ".");
  if (range && messageFile !== undefined) throw new Error("docs: --range and --message are exclusive");
  if (range) {
    const { commits, kept, errors } = rangeDocViolations(root, range);
    if (errors.length) {
      process.stderr.write(errors.map((error) => `${error}\n`).join(""));
      return 1;
    }
    process.stdout.write(`Checklist history checks passed: ${commits} commits${kept ? `, ${kept} kept by ${KEPT_COMMITS}` : ""}\n`);
    return 0;
  }
  const message = messageFile === undefined ? null : readFileSync(resolve(messageFile), "utf8");
  const { files, untracked, errors } = repositoryDocViolations(root, message);
  if (errors.length) {
    process.stderr.write(errors.map((error) => `${error}\n`).join(""));
    // Each kind of finding has its own label: an untracked file is not a record line.
    const records = errors.length - untracked.length;
    if (untracked.length) process.stderr.write(`${untracked.length} untracked ${untracked.length === 1 ? "file" : "files"}: commit each, ignore it or remove it\n`);
    if (records) process.stderr.write(`${records} record lines state something other than facts about this repository\n`);
    return 1;
  }
  process.stdout.write(`Document checks passed: ${files.length} files\n`);
  return 0;
}
