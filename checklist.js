// Parses the canonical checklist of a repository: each `- [<state>] <label>` line, its identifier, depth and state, and the
// errors of the state records. The release gate, the record checks of every repository and the documentation checks of core
// read checklists through this module, so one grammar decides what an item and its identifier are.
/**
 * The identifier of a checklist label. An identifier is a letter prefix and a number followed by dot or hyphen segments of
 * letters and digits (F212.10-core-3-16, F238-c-11, F212.6a-1). A label that starts with one states it as `<identifier> — `:
 * `leading` is the identifier at the start of the label and `id` is it only when that form follows.
 */
export function itemIdentifier(label) {
  // default: a label that does not start with an identifier has none.
  const leading = label.match(/^([A-Z]+\d+[a-z]?(?:[.-][0-9A-Za-z]+)*)(?=[\s:(]|$)/)?.[1] ?? null;
  const id = leading && label.slice(leading.length).match(/^\s+—\s+/) ? leading : null;
  return { leading, id };
}

function unavailableEvidenceErrors(label, file, line, id, korean) {
  const prefix = korean ? "근거 복구 불가:" : "Evidence unavailable:";
  const fields = korean
    ? ["범위:", "근거:", "결과:", "후속 조건:"]
    : ["Scope:", "Evidence:", "Result:", "Follow-up when:"];
  const prefixMention = korean ? label.includes("근거 복구 불가:") : /Evidence unavailable:/i.test(label);
  if (!prefixMention) return null;

  const errors = [];
  // default: an item without an identifier is named by that fact in the error.
  const item = id ?? "without an identifier";
  const prefixAt = label.indexOf(prefix);
  if (prefixAt < 0 || label.split(prefix).length !== 2) {
    errors.push(`${file}:${line}: closed checklist item ${item} requires one canonical ${prefix.trim()} prefix`);
    return errors;
  }

  const body = label.slice(prefixAt + prefix.length).trimStart();
  const occurrences = fields.map((field) => body.split(field).length - 1);
  for (let index = 0; index < fields.length; index++) {
    if (occurrences[index] === 0) {
      errors.push(`${file}:${line}: closed checklist item ${item} requires a nonempty ${fields[index]} field`);
    } else if (occurrences[index] > 1) {
      errors.push(`${file}:${line}: closed checklist item ${item} repeats ${fields[index]} field`);
    }
  }
  const positions = fields.map((field) => body.indexOf(field));
  const present = positions.map((position, index) => ({ position, index })).filter(({ position }) => position >= 0);
  const ordered = present.every((entry, index) => entry.index === index && (index === 0
    ? entry.position === 0 : entry.position > present[index - 1].position));
  if (!ordered) {
    errors.push(`${file}:${line}: closed checklist item ${item} requires fields in canonical order ${fields.join(" ")}`);
  }
  if (errors.length) return errors;

  const values = fields.map((field, index) => body.slice(positions[index] + field.length,
    index + 1 < fields.length ? positions[index + 1] : body.length).trim());
  for (let index = 0; index < values.length; index++) {
    if (!/[\p{L}\p{N}]/u.test(values[index])) {
      errors.push(`${file}:${line}: closed checklist item ${item} requires nonempty ${fields[index]} field`);
    }
  }
  const result = values[2];
  const explicitlyUnverified = korean ? result.startsWith("미검증") : /^Unverified(?:\b|:)/u.test(result);
  if (!explicitlyUnverified) {
    errors.push(`${file}:${line}: closed checklist item ${item} requires Result: to begin with ${korean ? "미검증" : "Unverified"}`);
  }
  const passingResult = korean ? /(?:검증 완료|검증됨|검증되었|통과|성공)/u.test(result)
    : /\b(?:verified|pass(?:ed|es|ing)?)\b/iu.test(result);
  if (passingResult) {
    errors.push(`${file}:${line}: closed checklist item ${item} cannot state a verified or passing Result:`);
  }
  return errors;
}

/** The states of an item that has not ended: waiting, active and held. */
const OPEN_STATES = new Set([" ", "~", "!"]);

/** The Cause value of a held label, in the language of its file: the text between `Cause:` and `Retry when:`, or `원인:` and `재시도 조건:`. */
function holdCause(label, korean) {
  return label.match(korean ? /원인:\s*(.*?)\s+재시도 조건:/u : /Cause:\s*(.*?)\s+Retry when:/i)?.[1]?.trim();
}

/** Whether a text names an identifier as a whole word, so that `F1` is not named by `F10` or `F1.2`. */
export function namesIdentifier(text, id) {
  return new RegExp(`(?<![0-9A-Za-z.-])${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![0-9A-Za-z]|[.-][0-9A-Za-z])`).test(text);
}

export function checklist(text, file, errors) {
  const entries = [], identifiers = new Map(), rows = [];
  // The items above the current line, outermost first: an item is below every earlier item whose indent is smaller and that no
  // item of a smaller or equal indent ends.
  const above = [];
  const lines = text.split("\n");
  for (const [index, line] of lines.entries()) {
    const match = line.match(/^(\s*)- \[([^\]]*)\] (.*)$/);
    if (!match) continue;
    const [, indent, state, label] = match;
    if (![" ", "~", "o", "!", "-"].includes(state)) errors.push(`${file}:${index + 1}: invalid checklist state [${state}]`);
    const { leading, id } = itemIdentifier(label);
    if (leading && !id) errors.push(`${file}:${index + 1}: checklist item ${leading} must state its identifier as \`${leading} — \``);
    if (state === "!") {
      const korean = file.endsWith(".ko.md");
      const retry = korean ? /재시도 조건:\s*(.+)$/u : /Retry when:\s*(.+)$/i;
      const causeValue = holdCause(label, korean);
      const retryValue = label.match(retry)?.[1]?.trim();
      const hasContent = (value) => value && /[\p{L}\p{N}]/u.test(value);
      const missing = [!hasContent(causeValue) && (korean ? "원인" : "cause"), !hasContent(retryValue) && (korean ? "재시도 조건" : "retry condition")].filter(Boolean);
      // default: an item without an identifier is named by that fact in the error.
      if (missing.length) errors.push(`${file}:${index + 1}: blocked checklist item ${id ?? "without an identifier"} requires nonempty ${missing.join(" and ")}`);
    }
    // [-] records a Closed: reason, non-reproduction, an authorized unavailable-evidence audit, or a scoped Windows/Linux exclusion.
    if (state === "-") {
      const korean = file.endsWith(".ko.md");
      const unavailable = unavailableEvidenceErrors(label, file, index + 1, id, korean);
      if (unavailable !== null) {
        errors.push(...unavailable);
      } else {
        const record = (korean ? /재현되지 않음:\s*(.+)$/u : /Not reproduced:\s*(.+)$/i).exec(label)?.[1]?.trim();
        const hasAttemptRecord = record && /[\p{L}\p{N}]/u.test(record);
        const reason = /Closed:\s*(.+)$/.exec(label)?.[1]?.trim();
        const hasClosedReason = reason && /[\p{L}\p{N}]/u.test(reason);
        const scopeRecord = (korean ? /플랫폼 범위 제외:\s*(.+)$/u : /Platform excluded:\s*(.+)$/i).exec(label)?.[1]?.trim();
        const hasScopedPlatformRecord = scopeRecord
          && /\b(?:Windows|Linux)\b/i.test(scopeRecord)
          && (korean
            ? /(?:환경이 없|구현되지 않|사용할 수 없|실행할 수 없)/u.test(scopeRecord) && /(?:미검증|검증되지 않)/u.test(scopeRecord)
            : /(?:unavailable|not implemented|not available)/i.test(scopeRecord) && /(?:unverified|not verified)/i.test(scopeRecord));
        if (!hasAttemptRecord && !hasScopedPlatformRecord && !hasClosedReason) {
          // default: an item without an identifier is named by that fact in the error.
          errors.push(`${file}:${index + 1}: closed checklist item ${id ?? "without an identifier"} requires a nonempty Closed: reason, a nonempty ${korean ? "재현되지 않음" : "Not reproduced"} record or a complete ${korean ? "플랫폼 범위 제외" : "Platform excluded"} record`);
        }
      }
    }
    // An identifier that two lines state is refused whatever its form, with the line of its first statement.
    if (id && identifiers.has(id)) errors.push(`${file}:${index + 1}: duplicate checklist identifier ${id} (first stated on line ${identifiers.get(id)})`);
    if (id && !identifiers.has(id)) identifiers.set(id, index + 1);
    // A closed item ends only after every item below it ended, so an open item below a closed one is refused at each depth.
    while (above.length && above.at(-1).indent >= indent.length) above.pop();
    const closedAbove = above.find((item) => item.state === "o" || item.state === "-");
    // default: an item without an identifier is named by that fact in the error.
    if (closedAbove && OPEN_STATES.has(state)) errors.push(`${file}:${index + 1}: closed checklist item ${closedAbove.id ?? "without an identifier"} holds the open item ${id ?? "without an identifier"}; close each item below it first`);
    // An active item is work in progress, so it states what remains, in the one term of its language.
    if (state === "~") {
      const korean = file.endsWith(".ko.md");
      const remains = korean ? /남은 것:\s*\S/u : /Remains:\s*\S/;
      // default: an item without an identifier is named by that fact in the error.
      if (!remains.test(label)) errors.push(`${file}:${index + 1}: active checklist item ${id ?? "without an identifier"} states no remaining work with \`${korean ? "남은 것:" : "Remains:"}\``);
    }
    above.push({ id, indent: indent.length, state });
    entries.push({ id, indent: indent.length, state, label });
    rows.push({ line: index + 1, id, indent: indent.length, state });
  }
  // A parent is active only while an item directly below it is active; an active item without items below it is active work itself.
  for (const [i, row] of rows.entries()) {
    if (row.state !== "~" || i + 1 >= rows.length || rows[i + 1].indent <= row.indent) continue;
    const childIndent = rows[i + 1].indent;
    let active = false;
    for (let j = i + 1; j < rows.length && rows[j].indent > row.indent; j += 1) if (rows[j].indent === childIndent && rows[j].state === "~") active = true;
    // default: an item without an identifier is named by that fact in the error.
    if (!active) errors.push(`${file}:${row.line}: active checklist item ${row.id ?? "without an identifier"} holds no active item below it`);
  }
  return entries;
}

/**
 * Compares a checklist with its earlier text. A closed item keeps its state on every line of its identifier, and an open
 * item leaves the checklist through a recorded state, unless retiredIds retires its identifier.
 */
export function checkCompletedItems(previous, current, file, retiredIds = new Set()) {
  return completedItemErrors(checklist(previous, file, []), checklist(current, file, []), file, retiredIds, NO_EXCUSES);
}

const NO_EXCUSES = { renamed: new Set(), held: new Set() };

/** The entries of a checklist grouped by identifier, in the order of the checklist. */
function entriesById(entries) {
  const grouped = new Map();
  for (const entry of entries) {
    if (!entry.id) continue;
    if (!grouped.has(entry.id)) grouped.set(entry.id, []);
    grouped.get(entry.id).push(entry);
  }
  return grouped;
}

/**
 * The identifiers that one commit excuses from the completion check, given the context of the commit: `body` is its
 * message body, `changelog` the English changelog of its tree and `carried` the identifiers that the base of its range
 * carries, or null when the range has no base. Without a context nothing is excused. A removed identifier is renamed
 * when the base does not carry it, the body names it and the identifier that replaces it, the changelog names it, and
 * the new identifier has its state. A closed identifier becomes held when the body states the Cause of its new label.
 */
export function commitExcuses(earlierEntries, entries, file, context) {
  const renamed = new Set(), held = new Set();
  if (!context) return { renamed, held };
  const { body, changelog, carried } = context;
  const text = body.replace(/\s+/g, " ");
  const earlier = entriesById(earlierEntries), now = entriesById(entries);
  for (const [id, before] of earlier) {
    const state = before[0].state;
    const after = now.get(id);
    if (!after) {
      const replacement = [...now].find(([other, lines]) => !earlier.has(other)
        && lines.every((line) => line.state === state) && namesIdentifier(text, other));
      if (carried && !carried.has(id) && before.every((line) => line.state === state) && replacement
        && namesIdentifier(text, id) && namesIdentifier(changelog, id)) renamed.add(id);
    } else if (before.every((line) => line.state === "-") && after.every((line) => line.state === "!")) {
      const cause = holdCause(after[0].label, file.endsWith(".ko.md"));
      if (cause && text.includes(cause.replace(/\s+/g, " "))) held.add(id);
    }
  }
  return { renamed, held };
}

function completedItemErrors(earlierEntries, entries, file, retiredIds, excused) {
  const errors = [];
  const after = new Map();
  for (const { id, state } of entries) {
    if (!id) continue;
    if (!after.has(id)) after.set(id, []);
    after.get(id).push(state);
  }
  for (const { id, state } of earlierEntries) {
    if (!id || retiredIds.has(id) || excused.renamed.has(id)) continue;
    const states = after.get(id);
    if (state === "o" && !(states && states.every((other) => other === "o"))) {
      errors.push(`${file}: completed checklist item ${id} must remain complete; add a linked follow-up identifier`);
    }
    if (state === "-" && !(states && states.every((other) => other === "-" || (excused.held.has(id) && other === "!")))) {
      errors.push(`${file}: closed checklist item ${id} must remain closed; add a linked follow-up identifier`);
    }
    if ([" ", "~", "!"].includes(state) && !states) {
      errors.push(`${file}: open checklist item ${id} was removed; record its completion or closure, or retire it`);
    }
  }
  return errors;
}

/** Compares a checklist with its earlier text: a line that the earlier text did not state takes no retired identifier. */
export function checkRetiredIdentifiers(previous, current, file, retiredIds) {
  return retiredIdentifierErrors(checklist(previous, file, []), checklist(current, file, []), file, retiredIds);
}

function retiredIdentifierErrors(earlierEntries, entries, file, retiredIds) {
  const earlier = new Set(earlierEntries.map(({ id }) => id));
  return [...new Set(entries.map(({ id }) => id))]
    .filter((id) => id && !earlier.has(id) && retiredIds.has(id))
    .map((id) => `${file}: retired checklist identifier ${id} must not name a new item; take the next free identifier`);
}

/**
 * Both comparisons of one change of a checklist, which parse each text once. `context` is the commit context of
 * commitExcuses, or null for a working tree, whose commit has no message yet.
 */
export function checkChecklistChange(previous, current, file, retiredHere, retired, context = null) {
  const [earlierEntries, entries] = [checklist(previous, file, []), checklist(current, file, [])];
  const excused = commitExcuses(earlierEntries, entries, file, context);
  return [...completedItemErrors(earlierEntries, entries, file, retiredHere, excused), ...retiredIdentifierErrors(earlierEntries, entries, file, retired)];
}

/**
 * The identifiers that a changelog pair retires, with the errors of its retirement lines. The identifier of a line is the
 * one of itemIdentifier. Any error leaves no identifier retired, so a defective line excuses no removal.
 */
export function retiredChecklistItems(english, korean) {
  const parse = (text, pattern, file) => {
    const entries = new Set();
    const errors = [];
    for (const [, id, reason] of text.matchAll(pattern)) {
      if (itemIdentifier(`${id} — `).id !== id) errors.push(`${file}: retired checklist entry ${id} is not an identifier`);
      if (!reason.trim()) errors.push(`${file}: retired checklist entry ${id} requires a reason`);
      if (entries.has(id)) errors.push(`${file}: duplicate retired checklist entry ${id}`);
      entries.add(id);
    }
    return { entries, errors };
  };
  const en = parse(english, /^- Retired checklist entry `([^`]+)`:(.*)$/gm, "CHANGELOG.md");
  const ko = parse(korean, /^- 체크리스트 항목 `([^`]+)` 폐기:(.*)$/gm, "CHANGELOG.ko.md");
  const errors = [...en.errors, ...ko.errors];
  const sorted = (entries) => JSON.stringify([...entries].sort());
  if (sorted(en.entries) !== sorted(ko.entries)) errors.push("retired checklist entries differ between changelog translations");
  return { ids: errors.length ? new Set() : en.entries, errors };
}
