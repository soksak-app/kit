// Refuses a dependency declaration that names a commit, so a relation between repositories is a release tag name. A manifest
// parser would add a dependency for one regular expression per form: package.json is read with JSON.parse, and a Cargo.toml
// dependency line and a go.mod requirement line are each one line.
const SECTIONS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const PSEUDO_VERSION = /^\s*(?:replace\s+\S+(?:\s+\S+)?\s+=>\s+)?(?:require\s+)?(\S+)\s+v\d+\.\d+\.\d+-(?:[0-9a-z.]+\.)?\d{14}-([0-9a-f]{12})\b/;

/** The commit that a package.json source names, or null. */
function sourceCommit(source) {
  if (typeof source !== "string") return null;
  const hash = source.match(/#([0-9a-f]{7,40})$/)?.[1];
  return hash && /^(?:git\+|git:|github:|gitlab:|bitbucket:|[^:/\s]+\/[^/\s]+#)/.test(source) ? hash : null;
}

/** The errors of the commit pins of a package.json, Cargo.toml or go.mod text, as `file[:line]: ...`. */
export function commitPinViolations(text, file) {
  if (file.endsWith("package.json")) {
    let manifest;
    try {
      manifest = JSON.parse(text);
    } catch (error) {
      return [`${file}: not JSON: ${error.message}`];
    }
    return SECTIONS.flatMap((section) => Object.entries(manifest[section] ?? {})
      .map(([name, source]) => [name, sourceCommit(source)])
      .filter(([, commit]) => commit)
      .map(([name, commit]) => `${file}: dependency ${name} names the commit ${commit}; name a release artifact of a tag`));
  }
  const errors = [];
  text.split("\n").forEach((line, index) => {
    if (file.endsWith("Cargo.toml")) {
      const match = line.match(/^\s*([A-Za-z0-9_-]+)\s*=\s*\{.*\bgit\s*=.*\brev\s*=\s*"([^"]+)"/);
      if (match) errors.push(`${file}:${index + 1}: dependency ${match[1]} names the commit ${match[2]}; name a release tag`);
    } else if (file.endsWith("go.mod")) {
      const match = line.match(PSEUDO_VERSION);
      if (match) errors.push(`${file}:${index + 1}: dependency ${match[1]} names the commit ${match[2]}; name a release tag`);
    }
  });
  return errors;
}
