import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import "./git-env.mjs";

const { terms } = JSON.parse(readFileSync(new URL("../terms.json", import.meta.url), "utf8"));

test("each term has a definition and a list of rejected synonyms", () => {
  assert.ok(terms.length > 0);
  for (const entry of terms) {
    assert.deepEqual(Object.keys(entry).sort(), ["allowed", "definition", "rejected", "term"], JSON.stringify(entry));
    assert.ok(typeof entry.term === "string" && entry.term !== "", JSON.stringify(entry));
    assert.ok(typeof entry.definition === "string" && entry.definition !== "", JSON.stringify(entry));
    assert.ok(Array.isArray(entry.rejected) && entry.rejected.every((word) => typeof word === "string" && word !== ""), JSON.stringify(entry));
    assert.ok(Array.isArray(entry.allowed) && entry.allowed.every((name) => typeof name === "string" && name !== ""), JSON.stringify(entry));
  }
});

test("the replay and screen hash terms name no terminal", () => {
  for (const name of ["replay", "screen hash"]) {
    const entry = terms.find((term) => term.term === name);
    assert.ok(entry, name);
    assert.ok(!/terminal/i.test(entry.definition), `${name}: ${entry.definition}`);
  }
});

test("a term is listed once and is no rejected synonym", () => {
  const names = terms.map((entry) => entry.term.toLowerCase());
  assert.equal(new Set(names).size, names.length);
  const rejected = terms.flatMap((entry) => entry.rejected.map((word) => word.toLowerCase()));
  assert.equal(new Set(rejected).size, rejected.length);
  for (const word of rejected) assert.ok(!names.includes(word), `${word} is a term and a rejected synonym`);
});

test("the kit term names a tool of the repositories that the application does not install", () => {
  const entry = terms.find((term) => term.term === "kit");
  assert.ok(entry, "the term list defines kit");
  assert.match(entry.definition, /build input/);
  assert.doesNotMatch(entry.definition, /static library|link/, "a kit holds tools of the repositories; a library that sidecars share belongs to core");
  assert.match(entry.definition, /never installs/);
});

test("the drawing term names when a supplier draws the raster of an image region", () => {
  const entry = terms.find((term) => term.term === "drawing");
  assert.ok(entry, "the term list defines drawing");
  assert.match(entry.definition, /image region/);
  assert.match(entry.definition, /occluded/);
  assert.match(entry.definition, /minimized/);
});

test("the presentation mode and lease terms name how the host presents the image of an image region", () => {
  const mode = terms.find((term) => term.term === "presentation mode");
  assert.ok(mode, "the term list defines presentation mode");
  assert.match(mode.definition, /copy/);
  assert.match(mode.definition, /lease/);
  const lease = terms.find((term) => term.term === "lease");
  assert.ok(lease, "the term list defines lease");
  assert.match(lease.definition, /IOSurface/);
  assert.match(lease.definition, /released/);
});

test("the mygo host terms name its host packages, its native workbench, its allowed difference tables and the hosts it is measured against", () => {
  const meanings = {
    "language host library": [/names no framework/, /framework port/],
    "framework adapter": [/framework port/, /language host library/],
    "framework port": [/`Framework`/, /`Frontend`/],
    "native workbench": [/native UI/, /main page/],
    "native view of the window": [/surface hosts/],
    "native view element": [/hole/, /covers/],
    "presentation notice": [/presented nothing/, /layout transaction/],
    "settled presentation": [/current state/, /presentation notice/],
    "workbench call channel": [/`Frontend`/, /call/],
    "language table": [/Go/, /Rust/],
    "framework table": [/framework adapters/],
    "baseline host": [/revision/, /regression/],
    "other host": [/same revision/],
    "element tree": [/binder audit/, /actions/],
  };
  for (const [name, patterns] of Object.entries(meanings)) {
    const entry = terms.find((term) => term.term === name);
    assert.ok(entry, `the term list defines ${name}`);
    assert.equal(entry.definition.split(/\.(?=\s|$)/).filter((part) => part.trim()).length, 1, `${name} is defined in one sentence: ${entry.definition}`);
    for (const pattern of patterns) assert.match(entry.definition, pattern, name);
  }
});

test("the element entry and element name terms name an exposure entry of the kind element and its name", () => {
  const entry = terms.find((term) => term.term === "element entry");
  assert.ok(entry, "the term list defines element entry");
  assert.match(entry.definition, /exposure entry of the kind `element`/);
  assert.match(entry.definition, /workbench or of a view/);
  assert.equal(entry.rejected.length, 1, "element entry rejects one phrase");
  const name = terms.find((term) => term.term === "element name");
  assert.ok(name, "the term list defines element name");
  assert.match(name.definition, /name of an element entry/);
  assert.equal(name.rejected.length, 1, "element name rejects one phrase");
});

test("the stream term states the collection rule of the document streams", () => {
  // The rule of core docs/spec/native-surfaces.md, section Document streams.
  const rule = "The element tree is collected only while a page subscribes to the `elements` stream, so a region without an `elements` subscription posts no element data. The requests of a region are collected from its attach to its close, from the start of each of its documents, so a subscription that starts later receives the requests that the document made before it.";
  const entry = terms.find((term) => term.term === "stream");
  assert.ok(entry, "the term list defines stream");
  assert.match(entry.definition, /element tree only while a page subscribes to the `elements` stream/, rule);
  assert.match(entry.definition, /requests of the region from its attach to its close/, rule);
});

test("the sidebar order term names the order of the four sides that the setting holds", () => {
  const entry = terms.find((term) => term.term === "sidebar order");
  assert.ok(entry, "the term list defines sidebar order");
  assert.match(entry.definition, /sidebarOrder/);
  for (const side of ["left", "right", "top", "bottom"]) assert.match(entry.definition, new RegExp(`\\b${side}\\b`), side);
});

test("the sidebar instance term names the sidebar of each of the four sides and of a card", () => {
  const entry = terms.find((term) => term.term === "sidebar instance");
  assert.ok(entry, "the term list defines sidebar instance");
  assert.match(entry.definition, /left, right, top, bottom, or cardId:side/);
});

test("the party and leader terms name the touching cards of one space and the leader card", () => {
  const party = terms.find((term) => term.term === "party");
  assert.ok(party, "the term list defines party");
  assert.match(party.definition, /two or more touching content cards of one space/);
  assert.match(party.definition, /one outer outline/);
  assert.match(party.definition, /optional leader card/);
  const leader = terms.find((term) => term.term === "leader");
  assert.ok(leader, "the term list defines leader");
  assert.match(leader.definition, /one card of a party/);
  assert.match(leader.definition, /leader mark and the leader color/);
  assert.match(leader.definition, /or none/);
});

test("the card, content card and space terms name the layout of a space and its saved storage", () => {
  const card = terms.find((term) => term.term === "card");
  assert.ok(card, "the term list defines card");
  assert.match(card.definition, /layout of a space/);
  assert.match(card.definition, /content card/);
  assert.match(card.definition, /window sidebar/);
  const contentCard = terms.find((term) => term.term === "content card");
  assert.ok(contentCard, "the term list defines content card");
  assert.match(contentCard.definition, /one or more tabs/);
  assert.match(contentCard.definition, /as opposed to a window sidebar/);
  const space = terms.find((term) => term.term === "space");
  assert.ok(space, "the term list defines space");
  assert.match(space.definition, /arrangement of the cards of a project/);
  assert.match(space.definition, /focused card/);
  assert.match(space.definition, /projects\.json/);
});

test("the owned session and owner terms name a session that a surface opens and the surface that owns it", () => {
  // The contract of core docs/spec/plugins.md, section Owned sessions.
  const session = terms.find((term) => term.term === "owned session");
  assert.ok(session, "the term list defines owned session");
  assert.match(session.definition, /core\.session\.open/);
  assert.match(session.definition, /no tab shows/);
  const owner = terms.find((term) => term.term === "owner");
  assert.ok(owner, "the term list defines owner");
  assert.match(owner.definition, /surface/);
  assert.match(owner.definition, /owned session/);
});

test("the global term names the scope of a computer setting and rejects its synonyms", () => {
  const entry = terms.find((term) => term.term === "global");
  assert.ok(entry, "the term list defines global");
  assert.match(entry.definition, /computer/);
  assert.match(entry.definition, /not to a project/);
  assert.ok(entry.rejected.length > 0, "global lists its rejected synonyms");
  assert.ok(!entry.rejected.includes("global"), "global is no rejected synonym of itself");
});

test("the folder grant term names the declaration, its folder setting, its bounded operations and the root of its request", () => {
  const entry = terms.find((term) => term.term === "folder grant");
  assert.ok(entry, "the term list defines folder grant");
  assert.match(entry.definition, /plugin\.json/);
  assert.match(entry.definition, /global folder setting/);
  assert.match(entry.definition, /operations/);
  assert.match(entry.definition, /root/);
  assert.ok(entry.rejected.length > 0, "the term rejects its synonyms");
});
